"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { ConfirmModal } from "@/components/admin/merchandising/ConfirmModal";
import { SideDrawer } from "@/components/admin/merchandising/SideDrawer";
import {
  formatValidityRangeIst,
  getBannerStatus,
  isoToIstInput,
  istInputToIso,
  statusBadgeClasses,
  statusLabel,
  type MerchandisingStatus,
} from "@/lib/admin/merchandising-utils";
import type { Banner } from "@/lib/types";

interface BannersTabProps {
  banners: Banner[];
  onRefresh: () => Promise<void>;
  onToast: (type: "success" | "error", text: string) => void;
}

/**
 * Migration 005 fields ONLY (no subtitle or CTA fields):
 * title_en, title_hi, image_url, image_url_hi, link_url, sort_order, is_active, starts_at, ends_at
 */
interface BannerFormState {
  bannerId?: string;
  titleEn: string;
  titleHi: string;
  imageUrl: string;
  imageUrlHi: string;
  linkUrl: string;
  sortOrder: number;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
}

type FieldErrors = Partial<Record<keyof BannerFormState, string>>;

export function BannersTab({ banners, onRefresh, onToast }: BannersTabProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | MerchandisingStatus>("");
  const [sortBy, setSortBy] = useState<"order" | "title" | "status">("order");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [previewLang, setPreviewLang] = useState<"en" | "hi">("en");
  const [form, setForm] = useState<BannerFormState>({
    titleEn: "",
    titleHi: "",
    imageUrl: "",
    imageUrlHi: "",
    linkUrl: "/products",
    sortOrder: 1,
    isActive: true,
    startsAt: "",
    endsAt: "",
  });
  const [initialSnap, setInitialSnap] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<"en" | "hi" | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Banner | null>(null);
  const [deleting, setDeleting] = useState(false);

  const dirty = drawerOpen && JSON.stringify(form) !== initialSnap;

  const ordered = useMemo(
    () => [...banners].sort((a, b) => a.sortOrder - b.sortOrder),
    [banners]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = ordered
      .map((b) => ({ banner: b, status: getBannerStatus(b) }))
      .filter(({ banner, status }) => {
        if (statusFilter && status !== statusFilter) return false;
        if (q) {
          if (
            !banner.titleEn.toLowerCase().includes(q) &&
            !(banner.titleHi ?? "").toLowerCase().includes(q) &&
            !banner.linkUrl.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      });

    list.sort((a, b) => {
      if (sortBy === "title") return a.banner.titleEn.localeCompare(b.banner.titleEn);
      if (sortBy === "status") return a.status.localeCompare(b.status);
      return a.banner.sortOrder - b.banner.sortOrder;
    });
    return list;
  }, [ordered, search, statusFilter, sortBy]);

  const openNew = () => {
    const next: BannerFormState = {
      titleEn: "",
      titleHi: "",
      imageUrl: "",
      imageUrlHi: "",
      linkUrl: "/products",
      sortOrder: banners.length + 1,
      isActive: true,
      startsAt: "",
      endsAt: "",
    };
    setForm(next);
    setInitialSnap(JSON.stringify(next));
    setFieldErrors({});
    setFormError(null);
    setPreviewLang("en");
    setDrawerOpen(true);
  };

  const openEdit = (banner: Banner) => {
    const next: BannerFormState = {
      bannerId: banner.bannerId,
      titleEn: banner.titleEn,
      titleHi: banner.titleHi ?? "",
      imageUrl: banner.imageUrl ?? "",
      imageUrlHi: banner.imageUrlHi ?? "",
      linkUrl: banner.linkUrl || "/products",
      sortOrder: banner.sortOrder,
      isActive: banner.isActive,
      startsAt: isoToIstInput(banner.startsAt),
      endsAt: isoToIstInput(banner.endsAt),
    };
    setForm(next);
    setInitialSnap(JSON.stringify(next));
    setFieldErrors({});
    setFormError(null);
    setPreviewLang("en");
    setDrawerOpen(true);
  };

  const handleUpload = async (
    target: "en" | "hi",
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        [target === "en" ? "imageUrl" : "imageUrlHi"]:
          "Only JPEG, PNG, and WebP images are allowed.",
      }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        [target === "en" ? "imageUrl" : "imageUrlHi"]:
          "Image must be 5 MB or smaller.",
      }));
      return;
    }

    setUploadingField(target);
    setFieldErrors((prev) => ({
      ...prev,
      [target === "en" ? "imageUrl" : "imageUrlHi"]: undefined,
    }));

    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/admin/uploads", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setFieldErrors((prev) => ({
          ...prev,
          [target === "en" ? "imageUrl" : "imageUrlHi"]:
            data?.error?.message ?? "Upload failed.",
        }));
        return;
      }
      setForm((prev) => ({
        ...prev,
        ...(target === "en"
          ? { imageUrl: String(data.url) }
          : { imageUrlHi: String(data.url) }),
      }));
    } catch {
      setFieldErrors((prev) => ({
        ...prev,
        [target === "en" ? "imageUrl" : "imageUrlHi"]:
          "Network error uploading image.",
      }));
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async () => {
    const errs: FieldErrors = {};
    if (!form.titleEn.trim()) errs.titleEn = "English title is required.";
    if (!form.imageUrl.trim()) errs.imageUrl = "English banner image is required.";
    if (
      form.linkUrl.trim() &&
      (!form.linkUrl.trim().startsWith("/") || form.linkUrl.trim().startsWith("//"))
    ) {
      errs.linkUrl = "Use a store path starting with / (e.g. /products).";
    }
    const startIso = form.startsAt ? istInputToIso(form.startsAt) : null;
    const endIso = form.endsAt ? istInputToIso(form.endsAt) : null;
    if (startIso && endIso && Date.parse(endIso) <= Date.parse(startIso)) {
      errs.endsAt = "End date must be after start date.";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setSaving(true);

    try {
      const url = form.bannerId
        ? `/api/v1/admin/banners/${encodeURIComponent(form.bannerId)}`
        : "/api/v1/admin/banners";
      const method = form.bannerId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          banner: {
            titleEn: form.titleEn.trim(),
            titleHi: form.titleHi.trim() || null,
            imageUrl: form.imageUrl.trim(),
            imageUrlHi: form.imageUrlHi.trim() || null,
            linkUrl: form.linkUrl.trim() || "/products",
            sortOrder: form.sortOrder,
            isActive: form.isActive,
            startsAt: startIso,
            endsAt: endIso,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error?.message ?? "Could not save banner.");
        return;
      }
      await onRefresh();
      setDrawerOpen(false);
      onToast(
        "success",
        form.bannerId ? "Banner updated." : "Banner created."
      );
    } catch {
      setFormError("Network error while saving banner.");
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (bannerId: string, direction: -1 | 1) => {
    const ids = ordered.map((b) => b.bannerId);
    const idx = ids.indexOf(bannerId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    [ids[idx], ids[target]] = [ids[target], ids[idx]];

    const res = await fetch("/api/v1/admin/banners/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: ids }),
    });
    if (!res.ok) {
      onToast("error", "Could not reorder banners.");
      return;
    }
    await onRefresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/v1/admin/banners/${encodeURIComponent(deleteTarget.bannerId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        onToast("error", "Could not delete banner.");
        return;
      }
      await onRefresh();
      onToast("success", `Deleted "${deleteTarget.titleEn}".`);
    } catch {
      onToast("error", "Network error deleting banner.");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const previewTitle =
    previewLang === "hi"
      ? form.titleHi.trim() || form.titleEn.trim() || "Banner title"
      : form.titleEn.trim() || "Banner title";
  const previewImage =
    previewLang === "hi"
      ? form.imageUrlHi.trim() || form.imageUrl.trim()
      : form.imageUrl.trim();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search banner title or link..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-slate-950 focus:bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "" | MerchandisingStatus)
            }
            aria-label="Filter banners by status"
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="scheduled">Scheduled</option>
            <option value="expired">Expired</option>
            <option value="inactive">Inactive</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "order" | "title" | "status")
            }
            aria-label="Sort banners"
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="order">Sort: Order</option>
            <option value="title">Sort: Title A–Z</option>
            <option value="status">Sort: Status</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-bold text-amber-400 hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>New banner</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No banners match your filter.
          </div>
        ) : (
          <table className="w-full min-w-[740px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-950 text-xs uppercase tracking-wider text-slate-200">
              <tr>
                <th className="p-3">Thumbnail</th>
                <th className="p-3">Title</th>
                <th className="p-3">Schedule (IST)</th>
                <th className="p-3">Order</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(({ banner, status }) => {
                const pos = ordered.findIndex(
                  (b) => b.bannerId === banner.bannerId
                );
                return (
                  <tr key={banner.bannerId} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="h-12 w-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        {banner.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={banner.imageUrl}
                            alt={banner.titleEn}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
                            No img
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <p className="font-bold text-slate-950">{banner.titleEn}</p>
                      {banner.titleHi && (
                        <p className="text-xs text-slate-500">{banner.titleHi}</p>
                      )}
                      <p className="font-mono text-[11px] text-slate-400">
                        {banner.linkUrl}
                      </p>
                    </td>
                    <td className="p-3 text-xs text-slate-600">
                      {formatValidityRangeIst(banner.startsAt, banner.endsAt)}
                    </td>
                    <td className="p-3">
                      <div className="inline-flex items-center gap-1">
                        <span className="w-5 text-xs font-semibold text-slate-600">
                          {banner.sortOrder}
                        </span>
                        <button
                          type="button"
                          disabled={pos <= 0}
                          onClick={() => handleMove(banner.bannerId, -1)}
                          aria-label={`Move ${banner.titleEn} up`}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={pos >= ordered.length - 1}
                          onClick={() => handleMove(banner.bannerId, 1)}
                          aria-label={`Move ${banner.titleEn} down`}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClasses(
                          status
                        )}`}
                      >
                        {statusLabel(status)}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(banner)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${banner.titleEn}`}
                          onClick={() => setDeleteTarget(banner)}
                          className="inline-flex min-h-[32px] items-center rounded-lg border border-rose-200 px-2 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <SideDrawer
        open={drawerOpen}
        title={form.bannerId ? "Edit banner" : "New banner"}
        subtitle="Uses migration 005 fields only. Dates are in IST (UTC+05:30)."
        dirty={dirty}
        onClose={() => setDrawerOpen(false)}
        footer={
          <>
            <span className="text-xs text-slate-500">
              {dirty ? "Unsaved changes" : "Ready"}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!dirty || window.confirm("Discard unsaved changes?")) {
                    setDrawerOpen(false);
                  }
                }}
                className="min-h-[40px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="min-h-[40px] rounded-xl bg-slate-950 px-5 text-xs font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save banner"}
              </button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          {/* Bilingual Preview */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Preview
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPreviewLang("en")}
                  className={`rounded px-2.5 py-1 ${
                    previewLang === "en"
                      ? "bg-slate-950 text-amber-400"
                      : "text-slate-600"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLang("hi")}
                  className={`rounded px-2.5 py-1 ${
                    previewLang === "hi"
                      ? "bg-slate-950 text-amber-400"
                      : "text-slate-600"
                  }`}
                >
                  HI
                </button>
              </div>
            </div>
            <div className="relative h-32 w-full overflow-hidden rounded-lg bg-slate-900">
              {previewImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewImage}
                  alt={previewTitle}
                  className="h-full w-full object-cover opacity-80"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                  No image selected
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
              <p className="absolute bottom-2.5 left-3 right-3 truncate text-sm font-bold text-white">
                {previewTitle}
              </p>
            </div>
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              Title (English) *
            </span>
            <input
              value={form.titleEn}
              onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
              placeholder="e.g., Clear Vision. Bold Style."
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
            {fieldErrors.titleEn && (
              <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.titleEn}</p>
            )}
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              Title (Hindi)
            </span>
            <input
              value={form.titleHi}
              onChange={(e) => setForm({ ...form, titleHi: e.target.value })}
              placeholder="जैसे: साफ़ नज़रिया, दमदार स्टाइल"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </label>

          {/* English Image */}
          <div className="space-y-1.5 text-xs">
            <span className="block font-semibold text-slate-700">
              Image URL (English) *
            </span>
            <div className="flex gap-2">
              <input
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="/images/hero-banner.jpg"
                className="min-h-[40px] flex-1 rounded-lg border border-slate-300 px-3 text-xs"
              />
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-lg bg-slate-950 px-3 text-xs font-bold text-amber-400 hover:bg-slate-800">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{uploadingField === "en" ? "..." : "Upload"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleUpload("en", e)}
                  className="hidden"
                />
              </label>
            </div>
            {fieldErrors.imageUrl && (
              <p className="text-[11px] text-rose-600">{fieldErrors.imageUrl}</p>
            )}
          </div>

          {/* Hindi Image */}
          <div className="space-y-1.5 text-xs">
            <span className="block font-semibold text-slate-700">
              Image URL (Hindi, optional)
            </span>
            <div className="flex gap-2">
              <input
                value={form.imageUrlHi}
                onChange={(e) => setForm({ ...form, imageUrlHi: e.target.value })}
                placeholder="Falls back to English image"
                className="min-h-[40px] flex-1 rounded-lg border border-slate-300 px-3 text-xs"
              />
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{uploadingField === "hi" ? "..." : "Upload"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleUpload("hi", e)}
                  className="hidden"
                />
              </label>
            </div>
            {fieldErrors.imageUrlHi && (
              <p className="text-[11px] text-rose-600">{fieldErrors.imageUrlHi}</p>
            )}
          </div>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              Link path (keeps visitor language)
            </span>
            <input
              value={form.linkUrl}
              onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
              placeholder="/products"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-xs"
            />
            {fieldErrors.linkUrl && (
              <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.linkUrl}</p>
            )}
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Start (IST)
              </span>
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                End (IST)
              </span>
              <input
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              {fieldErrors.endsAt && (
                <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.endsAt}</p>
              )}
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>Active</span>
          </label>
        </div>
      </SideDrawer>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete banner "${deleteTarget?.titleEn ?? ""}"?`}
        description="This removes the banner from the storefront permanently."
        confirmLabel="Delete"
        danger
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
