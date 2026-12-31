"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { ConfirmModal } from "@/components/admin/merchandising/ConfirmModal";
import { SideDrawer } from "@/components/admin/merchandising/SideDrawer";
import {
  getCategoryStatus,
  slugifyCategory,
  statusBadgeClasses,
  statusLabel,
} from "@/lib/admin/merchandising-utils";
import type { Category } from "@/lib/types";

interface CategoriesTabProps {
  categories: Category[];
  productCounts: Record<string, number>;
  onRefresh: () => Promise<void>;
  onToast: (type: "success" | "error", text: string) => void;
}

interface CategoryFormState {
  categoryId?: string;
  nameEn: string;
  nameHi: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

type FieldErrors = Partial<Record<keyof CategoryFormState, string>>;

export function CategoriesTab({
  categories,
  productCounts,
  onRefresh,
  onToast,
}: CategoriesTabProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">("");
  const [sortBy, setSortBy] = useState<"order" | "name" | "count">("order");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<CategoryFormState>({
    nameEn: "",
    nameHi: "",
    slug: "",
    sortOrder: 1,
    isActive: true,
  });
  const [initialSnap, setInitialSnap] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const dirty = drawerOpen && JSON.stringify(form) !== initialSnap;
  const isEditing = Boolean(form.categoryId);

  const ordered = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = ordered
      .map((c) => ({
        category: c,
        count: productCounts[c.slug] ?? 0,
        status: getCategoryStatus(c),
      }))
      .filter(({ category, status }) => {
        if (statusFilter && status !== statusFilter) return false;
        if (q) {
          if (
            !category.nameEn.toLowerCase().includes(q) &&
            !(category.nameHi ?? "").toLowerCase().includes(q) &&
            !category.slug.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      });

    list.sort((a, b) => {
      if (sortBy === "name") return a.category.nameEn.localeCompare(b.category.nameEn);
      if (sortBy === "count") return b.count - a.count;
      return a.category.sortOrder - b.category.sortOrder;
    });
    return list;
  }, [ordered, productCounts, search, statusFilter, sortBy]);

  const openNew = () => {
    const next: CategoryFormState = {
      nameEn: "",
      nameHi: "",
      slug: "",
      sortOrder: categories.length + 1,
      isActive: true,
    };
    setForm(next);
    setInitialSnap(JSON.stringify(next));
    setSlugTouched(false);
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (cat: Category) => {
    const next: CategoryFormState = {
      categoryId: cat.categoryId,
      nameEn: cat.nameEn,
      nameHi: cat.nameHi ?? "",
      slug: cat.slug,
      sortOrder: cat.sortOrder,
      isActive: cat.isActive,
    };
    setForm(next);
    setInitialSnap(JSON.stringify(next));
    setSlugTouched(true);
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleSave = async () => {
    const errs: FieldErrors = {};
    if (!form.nameEn.trim()) errs.nameEn = "English name is required.";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
      errs.slug = "Use lowercase kebab-case slug (e.g. polarized-sunglasses).";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setFormError(null);
    setSaving(true);

    try {
      const url = form.categoryId
        ? `/api/v1/admin/categories/${encodeURIComponent(form.categoryId)}`
        : "/api/v1/admin/categories";
      const method = form.categoryId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: {
            slug: form.slug.trim().toLowerCase(),
            nameEn: form.nameEn.trim(),
            nameHi: form.nameHi.trim() || null,
            sortOrder: form.sortOrder,
            isActive: form.isActive,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error?.message ?? "Could not save category.");
        return;
      }
      await onRefresh();
      setDrawerOpen(false);
      onToast(
        "success",
        form.categoryId ? "Category updated." : "Category created."
      );
    } catch {
      setFormError("Network error while saving category.");
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (categoryId: string, direction: -1 | 1) => {
    const ids = ordered.map((c) => c.categoryId);
    const idx = ids.indexOf(categoryId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    [ids[idx], ids[target]] = [ids[target], ids[idx]];

    const res = await fetch("/api/v1/admin/categories/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: ids }),
    });
    if (!res.ok) {
      onToast("error", "Could not reorder categories.");
      return;
    }
    await onRefresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/v1/admin/categories/${encodeURIComponent(deleteTarget.categoryId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        onToast("error", data?.error?.message ?? "Could not delete category.");
        return;
      }
      await onRefresh();
      onToast("success", `Deleted "${deleteTarget.nameEn}".`);
    } catch {
      onToast("error", "Network error deleting category.");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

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
              placeholder="Search category name or slug..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-slate-950 focus:bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "" | "active" | "inactive")
            }
            aria-label="Filter categories by status"
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "order" | "name" | "count")
            }
            aria-label="Sort categories"
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="order">Sort: Order</option>
            <option value="name">Sort: Name A–Z</option>
            <option value="count">Sort: Product count</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-bold text-amber-400 hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>New category</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No categories match your filter.
          </div>
        ) : (
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-950 text-xs uppercase tracking-wider text-slate-200">
              <tr>
                <th className="p-3">English name</th>
                <th className="p-3">Hindi name</th>
                <th className="p-3">Products</th>
                <th className="p-3">Order</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(({ category, count, status }) => {
                const pos = ordered.findIndex(
                  (c) => c.categoryId === category.categoryId
                );
                return (
                  <tr key={category.categoryId} className="hover:bg-slate-50">
                    <td className="p-3">
                      <p className="font-bold text-slate-950">
                        {category.nameEn}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        /{category.slug}
                      </p>
                    </td>
                    <td className="p-3 text-xs text-slate-700">
                      {category.nameHi || "—"}
                    </td>
                    <td className="p-3 text-xs font-semibold text-slate-800">
                      {count}
                    </td>
                    <td className="p-3">
                      <div className="inline-flex items-center gap-1">
                        <span className="w-5 text-xs font-semibold text-slate-600">
                          {category.sortOrder}
                        </span>
                        <button
                          type="button"
                          disabled={pos <= 0}
                          onClick={() => handleMove(category.categoryId, -1)}
                          aria-label={`Move ${category.nameEn} up`}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={pos >= ordered.length - 1}
                          onClick={() => handleMove(category.categoryId, 1)}
                          aria-label={`Move ${category.nameEn} down`}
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
                          onClick={() => openEdit(category)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={count > 0}
                          title={
                            count > 0
                              ? `Cannot delete while ${count} product(s) are assigned`
                              : "Delete category"
                          }
                          aria-label={`Delete ${category.nameEn}`}
                          onClick={() => setDeleteTarget(category)}
                          className="inline-flex min-h-[32px] items-center rounded-lg border border-rose-200 px-2 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-35"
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
        title={isEditing ? `Edit ${form.nameEn}` : "New category"}
        subtitle="Inactive categories are hidden from storefront filters; products stay on sale."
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
                {saving ? "Saving..." : "Save category"}
              </button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              English name *
            </span>
            <input
              value={form.nameEn}
              onChange={(e) => {
                const nameEn = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  nameEn,
                  slug:
                    !isEditing && !slugTouched
                      ? slugifyCategory(nameEn)
                      : prev.slug,
                }));
              }}
              placeholder="e.g., Aviators"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
            {fieldErrors.nameEn && (
              <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.nameEn}</p>
            )}
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              Hindi name
            </span>
            <input
              value={form.nameHi}
              onChange={(e) => setForm({ ...form, nameHi: e.target.value })}
              placeholder="जैसे: एविएटर"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              Slug {isEditing ? "(locked)" : "(auto-generated)"} *
            </span>
            <input
              value={form.slug}
              disabled={isEditing}
              onChange={(e) => {
                setSlugTouched(true);
                setForm({ ...form, slug: e.target.value.toLowerCase() });
              }}
              placeholder="e.g., aviators"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm disabled:bg-slate-100"
            />
            {fieldErrors.slug && (
              <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.slug}</p>
            )}
          </label>

          <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>Active (visible in storefront filters)</span>
          </label>
        </div>
      </SideDrawer>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete category "${deleteTarget?.nameEn ?? ""}"?`}
        description="This permanently removes the unused category."
        confirmLabel="Delete"
        danger
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
