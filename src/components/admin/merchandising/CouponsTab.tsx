"use client";

import { useMemo, useState } from "react";
import { Copy, Pencil, Plus, Power, Search } from "lucide-react";
import { ConfirmModal } from "@/components/admin/merchandising/ConfirmModal";
import { SideDrawer } from "@/components/admin/merchandising/SideDrawer";
import {
  formatCouponOfferSummary,
  formatValidityRangeIst,
  getCouponStatus,
  isoToIstInput,
  istInputToIso,
  statusBadgeClasses,
  statusLabel,
  type MerchandisingStatus,
} from "@/lib/admin/merchandising-utils";
import type { CouponDef } from "@/lib/checkout/coupons";

interface CouponsTabProps {
  coupons: CouponDef[];
  usageCounts: Record<string, number>;
  onRefresh: () => Promise<void>;
  onToast: (type: "success" | "error", text: string) => void;
}

interface CouponFormState {
  couponId?: string;
  code: string;
  discountType: "flat" | "percentage";
  discountValue: string;
  maxDiscountAmount: string;
  minOrderValue: string;
  startsAt: string;
  expiresAt: string;
  usageLimitTotal: string;
  usageLimitPerCustomer: string;
  descriptionEn: string;
  descriptionHi: string;
  isAutoPrepaid: boolean;
  isActive: boolean;
}

type FieldErrors = Partial<Record<keyof CouponFormState, string>>;

function emptyForm(): CouponFormState {
  return {
    code: "",
    discountType: "percentage",
    discountValue: "",
    maxDiscountAmount: "",
    minOrderValue: "0",
    startsAt: "",
    expiresAt: "",
    usageLimitTotal: "",
    usageLimitPerCustomer: "",
    descriptionEn: "",
    descriptionHi: "",
    isAutoPrepaid: false,
    isActive: true,
  };
}

function couponToForm(c: CouponDef): CouponFormState {
  return {
    couponId: c.couponId,
    code: c.code,
    discountType: c.discountType,
    discountValue: String(c.discountValue),
    maxDiscountAmount:
      c.maxDiscountAmount !== null ? String(c.maxDiscountAmount) : "",
    minOrderValue: String(c.minOrderValue),
    startsAt: isoToIstInput(c.startsAt),
    expiresAt: isoToIstInput(c.expiresAt),
    usageLimitTotal:
      c.usageLimitTotal !== null ? String(c.usageLimitTotal) : "",
    usageLimitPerCustomer:
      c.usageLimitPerCustomer !== null ? String(c.usageLimitPerCustomer) : "",
    descriptionEn: c.descriptionEn,
    descriptionHi: c.descriptionHi,
    isAutoPrepaid: c.isAutoPrepaid,
    isActive: c.isActive,
  };
}

function validateForm(form: CouponFormState): FieldErrors {
  const errs: FieldErrors = {};
  const code = form.code.trim().toUpperCase();
  if (!code || !/^[A-Z0-9_-]+$/.test(code)) {
    errs.code = "Use uppercase letters, numbers, _ or - only.";
  }

  const val = Number(form.discountValue);
  if (!form.discountValue.trim() || !Number.isFinite(val) || val <= 0) {
    errs.discountValue = "Enter a discount value greater than 0.";
  } else if (form.discountType === "percentage" && val > 100) {
    errs.discountValue = "Percentage must be between 1 and 100.";
  }

  if (form.discountType === "percentage" && form.maxDiscountAmount.trim()) {
    const cap = Number(form.maxDiscountAmount);
    if (!Number.isFinite(cap) || cap < 0) {
      errs.maxDiscountAmount = "Must be 0 or greater.";
    }
  }

  const minVal = Number(form.minOrderValue || "0");
  if (!Number.isFinite(minVal) || minVal < 0) {
    errs.minOrderValue = "Minimum order cannot be negative.";
  }

  if (form.usageLimitTotal.trim()) {
    const n = Number(form.usageLimitTotal);
    if (!Number.isInteger(n) || n < 1) {
      errs.usageLimitTotal = "Must be a whole number (1 or more).";
    }
  }
  if (form.usageLimitPerCustomer.trim()) {
    const n = Number(form.usageLimitPerCustomer);
    if (!Number.isInteger(n) || n < 1) {
      errs.usageLimitPerCustomer = "Must be a whole number (1 or more).";
    }
  }

  const startIso = form.startsAt ? istInputToIso(form.startsAt) : null;
  const expIso = form.expiresAt ? istInputToIso(form.expiresAt) : null;
  if (form.startsAt && !startIso) errs.startsAt = "Invalid IST start date.";
  if (form.expiresAt && !expIso) errs.expiresAt = "Invalid IST expiry date.";
  if (startIso && expIso && Date.parse(expIso) <= Date.parse(startIso)) {
    errs.expiresAt = "Expiry must be after start date.";
  }

  if (!form.descriptionEn.trim()) {
    errs.descriptionEn = "English description is required.";
  }
  if (!form.descriptionHi.trim()) {
    errs.descriptionHi = "Hindi description is required.";
  }
  return errs;
}

export function CouponsTab({
  coupons,
  usageCounts,
  onRefresh,
  onToast,
}: CouponsTabProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | MerchandisingStatus>("");
  const [sortBy, setSortBy] = useState<"code" | "status" | "used">("code");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<CouponFormState>(emptyForm());
  const [initialSnap, setInitialSnap] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deactivateTarget, setDeactivateTarget] = useState<CouponDef | null>(null);
  const [toggling, setToggling] = useState(false);

  const dirty = drawerOpen && JSON.stringify(form) !== initialSnap;
  const editingUsedCount = form.couponId ? usageCounts[form.couponId] ?? 0 : 0;
  const lockedIdentity = Boolean(form.couponId && editingUsedCount > 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = coupons
      .map((c) => {
        const used = usageCounts[c.couponId] ?? 0;
        return { coupon: c, used, status: getCouponStatus(c, used) };
      })
      .filter(({ coupon, status }) => {
        if (statusFilter && status !== statusFilter) return false;
        if (q) {
          const summary = formatCouponOfferSummary(coupon).toLowerCase();
          if (
            !coupon.code.toLowerCase().includes(q) &&
            !coupon.descriptionEn.toLowerCase().includes(q) &&
            !summary.includes(q)
          ) {
            return false;
          }
        }
        return true;
      });

    list.sort((a, b) => {
      if (sortBy === "used") return b.used - a.used;
      if (sortBy === "status") return a.status.localeCompare(b.status);
      return a.coupon.code.localeCompare(b.coupon.code);
    });
    return list;
  }, [coupons, usageCounts, search, statusFilter, sortBy]);

  const openNew = () => {
    const next = emptyForm();
    setForm(next);
    setInitialSnap(JSON.stringify(next));
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (coupon: CouponDef) => {
    const next = couponToForm(coupon);
    setForm(next);
    setInitialSnap(JSON.stringify(next));
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  };

  const openDuplicate = (coupon: CouponDef) => {
    const next: CouponFormState = {
      ...couponToForm(coupon),
      couponId: undefined,
      code: `${coupon.code}_COPY`,
      isActive: false,
      isAutoPrepaid: false,
    };
    setForm(next);
    setInitialSnap(JSON.stringify(emptyForm()));
    setFieldErrors({});
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    const errs = validateForm(form);
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setSaving(true);

    try {
      const payload = {
        coupon: {
          code: form.code.trim().toUpperCase(),
          discountType: form.discountType,
          discountValue: Number(form.discountValue),
          maxDiscountAmount:
            form.discountType === "percentage" && form.maxDiscountAmount.trim()
              ? Number(form.maxDiscountAmount)
              : null,
          minOrderValue: Number(form.minOrderValue || "0"),
          startsAt: form.startsAt ? istInputToIso(form.startsAt) : null,
          expiresAt: form.expiresAt ? istInputToIso(form.expiresAt) : null,
          usageLimitTotal: form.usageLimitTotal.trim()
            ? Number(form.usageLimitTotal)
            : null,
          usageLimitPerCustomer: form.usageLimitPerCustomer.trim()
            ? Number(form.usageLimitPerCustomer)
            : null,
          descriptionEn: form.descriptionEn.trim(),
          descriptionHi: form.descriptionHi.trim(),
          isAutoPrepaid: form.isAutoPrepaid,
          isActive: form.isActive,
        },
      };

      const url = form.couponId
        ? `/api/v1/admin/coupons/${encodeURIComponent(form.couponId)}`
        : "/api/v1/admin/coupons";
      const method = form.couponId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error?.message ?? "Could not save coupon.");
        return;
      }
      await onRefresh();
      setDrawerOpen(false);
      onToast(
        "success",
        form.couponId ? "Coupon updated." : "Coupon created."
      );
    } catch {
      setFormError("Network error while saving coupon.");
    } finally {
      setSaving(false);
    }
  };

  const setActiveState = async (coupon: CouponDef, isActive: boolean) => {
    setToggling(true);
    try {
      const res = await fetch(
        `/api/v1/admin/coupons/${encodeURIComponent(coupon.couponId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ coupon: { isActive } }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        onToast("error", data?.error?.message ?? "Could not update status.");
        return;
      }
      await onRefresh();
      onToast(
        "success",
        isActive ? `${coupon.code} activated.` : `${coupon.code} deactivated.`
      );
    } catch {
      onToast("error", "Network error updating coupon status.");
    } finally {
      setToggling(false);
      setDeactivateTarget(null);
    }
  };

  const livePreview = formatCouponOfferSummary({
    discountType: form.discountType,
    discountValue: Number(form.discountValue || 0),
    maxDiscountAmount: form.maxDiscountAmount.trim()
      ? Number(form.maxDiscountAmount)
      : null,
    minOrderValue: Number(form.minOrderValue || 0),
    isAutoPrepaid: form.isAutoPrepaid,
  });

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or offer..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-slate-950 focus:bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "" | MerchandisingStatus)
            }
            aria-label="Filter coupons by status"
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="scheduled">Scheduled</option>
            <option value="expired">Expired</option>
            <option value="used_up">Used up</option>
            <option value="inactive">Inactive</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "code" | "status" | "used")
            }
            aria-label="Sort coupons"
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium"
          >
            <option value="code">Sort: Code A–Z</option>
            <option value="status">Sort: Status</option>
            <option value="used">Sort: Most used</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-bold text-amber-400 hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>New coupon</span>
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No coupons match your filter.
          </div>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-950 text-xs uppercase tracking-wider text-slate-200">
              <tr>
                <th className="p-3">Code</th>
                <th className="p-3">Offer summary</th>
                <th className="p-3">Validity (IST)</th>
                <th className="p-3">Used / Limit</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(({ coupon, used, status }) => (
                <tr key={coupon.couponId} className="hover:bg-slate-50">
                  <td className="p-3">
                    <span className="font-mono font-bold text-slate-950">
                      {coupon.code}
                    </span>
                    {coupon.isAutoPrepaid && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        Auto Prepaid
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-xs text-slate-700">
                    {formatCouponOfferSummary(coupon)}
                  </td>
                  <td className="p-3 text-xs text-slate-600">
                    {formatValidityRangeIst(coupon.startsAt, coupon.expiresAt)}
                  </td>
                  <td className="p-3 text-xs font-semibold text-slate-800">
                    {used} / {coupon.usageLimitTotal ?? "∞"}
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
                        onClick={() => openEdit(coupon)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => openDuplicate(coupon)}
                        title="Duplicate"
                        aria-label={`Duplicate ${coupon.code}`}
                        className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 px-2 text-slate-600 hover:bg-slate-100"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          coupon.isActive
                            ? setDeactivateTarget(coupon)
                            : setActiveState(coupon, true)
                        }
                        title={coupon.isActive ? "Deactivate" : "Activate"}
                        aria-label={
                          coupon.isActive
                            ? `Deactivate ${coupon.code}`
                            : `Activate ${coupon.code}`
                        }
                        className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                          coupon.isActive
                            ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                            : "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        <span>{coupon.isActive ? "Deactivate" : "Activate"}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Create/Edit Drawer */}
      <SideDrawer
        open={drawerOpen}
        title={form.couponId ? `Edit coupon ${form.code}` : "New coupon"}
        subtitle="Dates and times are entered and displayed in IST (UTC+05:30)."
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
                {saving ? "Saving..." : "Save coupon"}
              </button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          {/* Live Preview */}
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-amber-800">
              Live offer preview
            </p>
            <p className="mt-1 text-sm font-bold text-slate-950">{livePreview}</p>
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          {lockedIdentity && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              This coupon has been used ({editingUsedCount} redemption
              {editingUsedCount === 1 ? "" : "s"}). Code and discount type are locked.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Coupon code *
              </span>
              <input
                value={form.code}
                disabled={lockedIdentity}
                onChange={(e) =>
                  setForm({ ...form, code: e.target.value.toUpperCase() })
                }
                placeholder="e.g., SAVE100"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm uppercase disabled:bg-slate-100"
              />
              {fieldErrors.code && (
                <p className="mt-1 text-[11px] text-rose-600">{fieldErrors.code}</p>
              )}
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Discount type *
              </span>
              <select
                value={form.discountType}
                disabled={lockedIdentity}
                onChange={(e) =>
                  setForm({
                    ...form,
                    discountType: e.target.value as "flat" | "percentage",
                    maxDiscountAmount:
                      e.target.value === "flat" ? "" : form.maxDiscountAmount,
                  })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm disabled:bg-slate-100"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="flat">Flat (₹)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Value *
              </span>
              <input
                type="number"
                step="0.01"
                value={form.discountValue}
                onChange={(e) =>
                  setForm({ ...form, discountValue: e.target.value })
                }
                placeholder={form.discountType === "percentage" ? "10" : "100"}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
              {fieldErrors.discountValue && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {fieldErrors.discountValue}
                </p>
              )}
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Max discount (₹)
              </span>
              <input
                type="number"
                step="0.01"
                disabled={form.discountType === "flat"}
                value={form.maxDiscountAmount}
                onChange={(e) =>
                  setForm({ ...form, maxDiscountAmount: e.target.value })
                }
                placeholder="No cap"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100"
              />
              {fieldErrors.maxDiscountAmount && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {fieldErrors.maxDiscountAmount}
                </p>
              )}
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Min order (₹)
              </span>
              <input
                type="number"
                step="0.01"
                value={form.minOrderValue}
                onChange={(e) =>
                  setForm({ ...form, minOrderValue: e.target.value })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
              {fieldErrors.minOrderValue && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {fieldErrors.minOrderValue}
                </p>
              )}
            </label>
          </div>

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
              {fieldErrors.startsAt && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {fieldErrors.startsAt}
                </p>
              )}
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Expiry (IST)
              </span>
              <input
                type="datetime-local"
                value={form.expiresAt}
                onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-xs"
              />
              {fieldErrors.expiresAt && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {fieldErrors.expiresAt}
                </p>
              )}
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Total usage limit
              </span>
              <input
                type="number"
                min="1"
                step="1"
                value={form.usageLimitTotal}
                onChange={(e) =>
                  setForm({ ...form, usageLimitTotal: e.target.value })
                }
                placeholder="Unlimited"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
              {fieldErrors.usageLimitTotal && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {fieldErrors.usageLimitTotal}
                </p>
              )}
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-700">
                Per-customer limit
              </span>
              <input
                type="number"
                min="1"
                step="1"
                value={form.usageLimitPerCustomer}
                onChange={(e) =>
                  setForm({ ...form, usageLimitPerCustomer: e.target.value })
                }
                placeholder="Unlimited"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
              {fieldErrors.usageLimitPerCustomer && (
                <p className="mt-1 text-[11px] text-rose-600">
                  {fieldErrors.usageLimitPerCustomer}
                </p>
              )}
            </label>
          </div>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              Description (English) *
            </span>
            <input
              value={form.descriptionEn}
              onChange={(e) =>
                setForm({ ...form, descriptionEn: e.target.value })
              }
              placeholder="e.g., 10% off above ₹499, up to ₹100"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
            {fieldErrors.descriptionEn && (
              <p className="mt-1 text-[11px] text-rose-600">
                {fieldErrors.descriptionEn}
              </p>
            )}
          </label>

          <label className="block text-xs">
            <span className="mb-1 block font-semibold text-slate-700">
              Description (Hindi) *
            </span>
            <input
              value={form.descriptionHi}
              onChange={(e) =>
                setForm({ ...form, descriptionHi: e.target.value })
              }
              placeholder="जैसे: ₹499 से ऊपर 10% छूट"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
            {fieldErrors.descriptionHi && (
              <p className="mt-1 text-[11px] text-rose-600">
                {fieldErrors.descriptionHi}
              </p>
            )}
          </label>

          <div className="flex flex-wrap gap-6 pt-1 text-sm">
            <label className="flex cursor-pointer items-center gap-2 text-slate-800">
              <input
                type="checkbox"
                checked={form.isAutoPrepaid}
                onChange={(e) =>
                  setForm({ ...form, isAutoPrepaid: e.target.checked })
                }
                className="h-4 w-4 accent-amber-500"
              />
              <span>Auto-prepaid coupon</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-slate-800">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-600"
              />
              <span>Active</span>
            </label>
          </div>
        </div>
      </SideDrawer>

      <ConfirmModal
        open={Boolean(deactivateTarget)}
        title={`Deactivate ${deactivateTarget?.code ?? "coupon"}?`}
        description="Customers will no longer be able to apply this coupon. Past orders keep their discount."
        confirmLabel="Deactivate"
        danger
        busy={toggling}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) void setActiveState(deactivateTarget, false);
        }}
      />
    </div>
  );
}
