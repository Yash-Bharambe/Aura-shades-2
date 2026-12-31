"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CouponDef } from "@/lib/checkout/coupons";
import type { Banner, Category } from "@/lib/types";

type Tab = "categories" | "banners" | "coupons";
type CategoryDraft = Omit<Category, "categoryId"> & { categoryId?: string };
type BannerDraft = Omit<Banner, "bannerId"> & { bannerId?: string };
type CouponDraft = Omit<CouponDef, "couponId" | "updatedAt"> & {
  couponId?: string;
};

const EMPTY_CATEGORY: CategoryDraft = {
  slug: "",
  nameEn: "",
  nameHi: "",
  sortOrder: 1,
  isActive: true,
};

const EMPTY_BANNER: BannerDraft = {
  titleEn: "",
  titleHi: "",
  subtitleEn: "",
  subtitleHi: "",
  ctaLabelEn: "",
  ctaLabelHi: "",
  linkUrl: "/products",
  imageUrl: null,
  imageUrlHi: null,
  accentHex: "#0f172a",
  frameHex: "#d97706",
  lensHex: "#1e293b",
  sortOrder: 1,
  isActive: true,
  startsAt: null,
  endsAt: null,
};

const EMPTY_COUPON: CouponDraft = {
  code: "",
  discountType: "percentage",
  discountValue: 5,
  maxDiscountAmount: null,
  minOrderValue: 0,
  isAutoPrepaid: false,
  isActive: true,
  descriptionEn: "",
  descriptionHi: "",
  startsAt: null,
  expiresAt: null,
  usageLimitTotal: null,
  usageLimitPerCustomer: null,
};

function localDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function dateTimeValue(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  min,
  max,
  step,
  disabled = false,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="mb-1 block">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal disabled:bg-slate-100"
      />
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="mb-1 block">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        rows={3}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
      />
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-slate-900"
      />
      {label}
    </label>
  );
}

async function responseData<T>(response: Response): Promise<T> {
  const data = (await response.json()) as {
    error?: { message?: string };
  } & T;
  if (!response.ok) {
    throw new Error(data.error?.message ?? "Could not save changes.");
  }
  return data;
}

function resourceName(tab: Tab): "category" | "banner" | "coupon" {
  if (tab === "categories") return "category";
  if (tab === "banners") return "banner";
  return "coupon";
}

export default function MerchandisingManager() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("categories");
  const [categories, setCategories] = useState<Category[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [coupons, setCoupons] = useState<CouponDef[]>([]);
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft | null>(null);
  const [bannerDraft, setBannerDraft] = useState<BannerDraft | null>(null);
  const [couponDraft, setCouponDraft] = useState<CouponDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const responses = await Promise.all([
        fetch("/api/v1/admin/categories", { cache: "no-store" }),
        fetch("/api/v1/admin/banners", { cache: "no-store" }),
        fetch("/api/v1/admin/coupons", { cache: "no-store" }),
      ]);
      if (responses.some((response) => response.status === 401)) {
        router.push("/admin/login");
        return;
      }
      const [categoryData, bannerData, couponData] = await Promise.all([
        responseData<{ categories: Category[] }>(responses[0]),
        responseData<{ banners: Banner[] }>(responses[1]),
        responseData<{ coupons: CouponDef[] }>(responses[2]),
      ]);
      setCategories(categoryData.categories);
      setBanners(bannerData.banners);
      setCoupons(couponData.coupons);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Could not load catalog data."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save<T>(
    resource: Tab,
    id: string | undefined,
    value: T
  ): Promise<void> {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/v1/admin/${resource}${id ? `/${encodeURIComponent(id)}` : ""}`,
        {
          method: id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [resourceName(resource)]: value }),
        }
      );
      await responseData<Record<string, unknown>>(response);
      await load();
      setNotice("Changes saved.");
      setCategoryDraft(null);
      setBannerDraft(null);
      setCouponDraft(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  const panelClass = "rounded-xl border border-slate-200 bg-white p-5";
  const inputGrid = "grid gap-3 md:grid-cols-2";

  return (
    <section className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Merchandising</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage customer-facing categories, scheduled banners, and checkout coupons.
        </p>
      </header>

      <div className="flex gap-2 border-b border-slate-200">
        {(["categories", "banners", "coupons"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setTab(value);
              setError(null);
              setNotice(null);
            }}
            className={`rounded-t-lg px-4 py-2 text-sm font-semibold capitalize ${
              tab === value
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-200"
            }`}
          >
            {value}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
          <button type="button" onClick={() => void load()} className="ml-3 font-bold underline">
            Retry
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}
      {loading ? (
        <p className="text-sm text-slate-500">Loading merchandising data...</p>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
          <div className={`${panelClass} space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold capitalize">{tab}</h2>
              <button
                type="button"
                onClick={() => {
                  setCategoryDraft(tab === "categories" ? { ...EMPTY_CATEGORY } : null);
                  setBannerDraft(tab === "banners" ? { ...EMPTY_BANNER } : null);
                  setCouponDraft(tab === "coupons" ? { ...EMPTY_COUPON } : null);
                }}
                className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950"
              >
                New {tab.slice(0, -1)}
              </button>
            </div>

            {tab === "categories" &&
              (categories.length ? (
                categories.map((category) => (
                  <article key={category.categoryId} className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-semibold">{category.nameEn}</p>
                      <p className="text-xs text-slate-500">
                        {category.slug} · {category.nameHi || "No Hindi name"} ·{" "}
                        {category.isActive ? "Active" : "Archived"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCategoryDraft({ ...category })}
                      className="rounded-md border px-3 py-1.5 text-xs font-semibold"
                    >
                      Edit
                    </button>
                  </article>
                ))
              ) : (
                <p className="py-6 text-sm text-slate-500">No categories yet.</p>
              ))}

            {tab === "banners" &&
              (banners.length ? (
                banners.map((banner) => (
                  <article key={banner.bannerId} className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-semibold">{banner.titleEn}</p>
                      <p className="text-xs text-slate-500">
                        Order {banner.sortOrder} · {banner.isActive ? "Enabled" : "Disabled"} ·{" "}
                        {banner.startsAt ? new Date(banner.startsAt).toLocaleString() : "No start"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBannerDraft({ ...banner })}
                      className="rounded-md border px-3 py-1.5 text-xs font-semibold"
                    >
                      Edit
                    </button>
                  </article>
                ))
              ) : (
                <p className="py-6 text-sm text-slate-500">No banners yet.</p>
              ))}

            {tab === "coupons" &&
              (coupons.length ? (
                coupons.map((coupon) => (
                  <article key={coupon.couponId} className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-semibold">{coupon.code}</p>
                      <p className="text-xs text-slate-500">
                        {coupon.isAutoPrepaid ? "Automatic prepaid" : "Manual promo"} ·{" "}
                        {coupon.discountType === "percentage"
                          ? `${coupon.discountValue}%`
                          : `₹${coupon.discountValue}`}{" "}
                        · {coupon.isActive ? "Enabled" : "Disabled"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCouponDraft({ ...coupon })}
                      className="rounded-md border px-3 py-1.5 text-xs font-semibold"
                    >
                      Edit
                    </button>
                  </article>
                ))
              ) : (
                <p className="py-6 text-sm text-slate-500">No coupons yet.</p>
              ))}
          </div>

          <div className={`${panelClass} space-y-4`}>
            {tab === "categories" && categoryDraft && (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save("categories", categoryDraft.categoryId, categoryDraft);
                }}
              >
                <h2 className="font-bold">{categoryDraft.categoryId ? "Edit category" : "New category"}</h2>
                <div className={inputGrid}>
                  <Field label="Slug" value={categoryDraft.slug} disabled={Boolean(categoryDraft.categoryId)} required onChange={(slug) => setCategoryDraft({ ...categoryDraft, slug })} />
                  <Field label="Name (English)" value={categoryDraft.nameEn} required onChange={(nameEn) => setCategoryDraft({ ...categoryDraft, nameEn })} />
                  <Field label="Name (Hindi)" value={categoryDraft.nameHi ?? ""} onChange={(nameHi) => setCategoryDraft({ ...categoryDraft, nameHi })} />
                  <Field label="Sort order" type="number" min={1} value={categoryDraft.sortOrder} onChange={(value) => setCategoryDraft({ ...categoryDraft, sortOrder: Number(value) })} />
                </div>
                <Toggle label="Active on storefront" checked={categoryDraft.isActive} onChange={(isActive) => setCategoryDraft({ ...categoryDraft, isActive })} />
                <button disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                  {saving ? "Saving..." : "Save category"}
                </button>
              </form>
            )}

            {tab === "banners" && bannerDraft && (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save("banners", bannerDraft.bannerId, bannerDraft);
                }}
              >
                <h2 className="font-bold">{bannerDraft.bannerId ? "Edit banner" : "New banner"}</h2>
                <div className={inputGrid}>
                  <Field label="Title (English)" value={bannerDraft.titleEn} required onChange={(titleEn) => setBannerDraft({ ...bannerDraft, titleEn })} />
                  <Field label="Title (Hindi)" value={bannerDraft.titleHi ?? ""} onChange={(titleHi) => setBannerDraft({ ...bannerDraft, titleHi })} />
                  <Field label="CTA (English)" value={bannerDraft.ctaLabelEn} required onChange={(ctaLabelEn) => setBannerDraft({ ...bannerDraft, ctaLabelEn })} />
                  <Field label="CTA (Hindi)" value={bannerDraft.ctaLabelHi ?? ""} onChange={(ctaLabelHi) => setBannerDraft({ ...bannerDraft, ctaLabelHi })} />
                  <Field label="Store link" value={bannerDraft.linkUrl} required onChange={(linkUrl) => setBannerDraft({ ...bannerDraft, linkUrl })} />
                  <Field label="Sort order" type="number" min={1} value={bannerDraft.sortOrder} onChange={(value) => setBannerDraft({ ...bannerDraft, sortOrder: Number(value) })} />
                  <Field label="Image path (English)" value={bannerDraft.imageUrl ?? ""} required onChange={(value) => setBannerDraft({ ...bannerDraft, imageUrl: value || null })} />
                  <Field label="Image path (Hindi)" value={bannerDraft.imageUrlHi ?? ""} onChange={(value) => setBannerDraft({ ...bannerDraft, imageUrlHi: value || null })} />
                  <Field label="Starts at (local time)" type="datetime-local" value={localDateTime(bannerDraft.startsAt)} onChange={(value) => setBannerDraft({ ...bannerDraft, startsAt: dateTimeValue(value) })} />
                  <Field label="Ends at (local time)" type="datetime-local" value={localDateTime(bannerDraft.endsAt)} onChange={(value) => setBannerDraft({ ...bannerDraft, endsAt: dateTimeValue(value) })} />
                  <Field label="Accent hex" value={bannerDraft.accentHex} required onChange={(accentHex) => setBannerDraft({ ...bannerDraft, accentHex })} />
                  <Field label="Frame hex" value={bannerDraft.frameHex} required onChange={(frameHex) => setBannerDraft({ ...bannerDraft, frameHex })} />
                  <Field label="Lens hex" value={bannerDraft.lensHex} required onChange={(lensHex) => setBannerDraft({ ...bannerDraft, lensHex })} />
                </div>
                <TextArea label="Subtitle (English)" value={bannerDraft.subtitleEn} required onChange={(subtitleEn) => setBannerDraft({ ...bannerDraft, subtitleEn })} />
                <TextArea label="Subtitle (Hindi)" value={bannerDraft.subtitleHi ?? ""} onChange={(subtitleHi) => setBannerDraft({ ...bannerDraft, subtitleHi })} />
                <Toggle label="Active during schedule" checked={bannerDraft.isActive} onChange={(isActive) => setBannerDraft({ ...bannerDraft, isActive })} />
                <button disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                  {saving ? "Saving..." : "Save banner"}
                </button>
              </form>
            )}

            {tab === "coupons" && couponDraft && (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save("coupons", couponDraft.couponId, couponDraft);
                }}
              >
                <h2 className="font-bold">{couponDraft.couponId ? "Edit coupon" : "New coupon"}</h2>
                <div className={inputGrid}>
                  <Field label="Code" value={couponDraft.code} required onChange={(code) => setCouponDraft({ ...couponDraft, code: code.toUpperCase() })} />
                  <label className="block text-xs font-semibold text-slate-700">
                    <span className="mb-1 block">Discount type</span>
                    <select value={couponDraft.discountType} onChange={(event) => setCouponDraft({ ...couponDraft, discountType: event.target.value === "flat" ? "flat" : "percentage" })} className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal">
                      <option value="percentage">Percentage</option>
                      <option value="flat">Flat INR</option>
                    </select>
                  </label>
                  <Field label="Discount value" type="number" min={0.01} max={couponDraft.discountType === "percentage" ? 100 : undefined} step={0.01} value={couponDraft.discountValue} onChange={(value) => setCouponDraft({ ...couponDraft, discountValue: Number(value) })} />
                  <Field label="Maximum discount (₹; percentage only)" type="number" min={0} step={0.01} value={couponDraft.maxDiscountAmount ?? ""} onChange={(value) => setCouponDraft({ ...couponDraft, maxDiscountAmount: value === "" ? null : Number(value) })} />
                  <Field label="Minimum order (₹)" type="number" min={0} step={0.01} value={couponDraft.minOrderValue} onChange={(value) => setCouponDraft({ ...couponDraft, minOrderValue: Number(value) })} />
                  <Field label="Total usage limit (blank = unlimited)" type="number" min={1} value={couponDraft.usageLimitTotal ?? ""} onChange={(value) => setCouponDraft({ ...couponDraft, usageLimitTotal: value === "" ? null : Number(value) })} />
                  <Field label="Per-customer limit (blank = unlimited)" type="number" min={1} value={couponDraft.usageLimitPerCustomer ?? ""} onChange={(value) => setCouponDraft({ ...couponDraft, usageLimitPerCustomer: value === "" ? null : Number(value) })} />
                  <Field label="Starts at (local time)" type="datetime-local" value={localDateTime(couponDraft.startsAt)} onChange={(value) => setCouponDraft({ ...couponDraft, startsAt: dateTimeValue(value) })} />
                  <Field label="Expires at (local time)" type="datetime-local" value={localDateTime(couponDraft.expiresAt)} onChange={(value) => setCouponDraft({ ...couponDraft, expiresAt: dateTimeValue(value) })} />
                </div>
                <TextArea label="Description (English)" value={couponDraft.descriptionEn} required onChange={(descriptionEn) => setCouponDraft({ ...couponDraft, descriptionEn })} />
                <TextArea label="Description (Hindi)" value={couponDraft.descriptionHi} required onChange={(descriptionHi) => setCouponDraft({ ...couponDraft, descriptionHi })} />
                <Toggle label="Automatic prepaid coupon" checked={couponDraft.isAutoPrepaid} onChange={(isAutoPrepaid) => setCouponDraft({ ...couponDraft, isAutoPrepaid })} />
                <Toggle label="Active" checked={couponDraft.isActive} onChange={(isActive) => setCouponDraft({ ...couponDraft, isActive })} />
                {couponDraft.isAutoPrepaid && (
                  <p className="text-xs text-amber-800">
                    Only one active automatic prepaid coupon can be enabled.
                  </p>
                )}
                <button disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                  {saving ? "Saving..." : "Save coupon"}
                </button>
              </form>
            )}
            {!categoryDraft && tab === "categories" && (
              <p className="text-sm text-slate-500">Select a category or create one.</p>
            )}
            {!bannerDraft && tab === "banners" && (
              <p className="text-sm text-slate-500">Select a banner or create one.</p>
            )}
            {!couponDraft && tab === "coupons" && (
              <p className="text-sm text-slate-500">Select a coupon or create one.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
