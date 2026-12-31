import type { CouponDef } from "@/lib/checkout/coupons";
import type { Banner, Category } from "@/lib/types";

export type MerchandisingStatus =
  | "active"
  | "scheduled"
  | "expired"
  | "inactive"
  | "used_up";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Convert an ISO timestamp to `YYYY-MM-DDTHH:mm` in IST (UTC+05:30)
 * for `<input type="datetime-local">`.
 */
export function isoToIstInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/**
 * Convert a `YYYY-MM-DDTHH:mm` string entered in IST into a UTC ISO string.
 */
export function istInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Already has timezone info
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
  }
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  const parsed = Date.parse(`${withSeconds}+05:30`);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return "Always";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Invalid";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(ts));
}

export function formatValidityRangeIst(
  startsAt: string | null | undefined,
  expiresAt: string | null | undefined
): string {
  if (!startsAt && !expiresAt) return "No expiry";
  if (startsAt && !expiresAt) return `From ${formatIstDateTime(startsAt)}`;
  if (!startsAt && expiresAt) return `Until ${formatIstDateTime(expiresAt)}`;
  return `${formatIstDateTime(startsAt)} → ${formatIstDateTime(expiresAt)}`;
}

export function getCouponStatus(
  coupon: CouponDef,
  usedCount: number,
  now = new Date()
): MerchandisingStatus {
  if (!coupon.isActive) return "inactive";
  const ts = now.getTime();
  if (coupon.startsAt && Date.parse(coupon.startsAt) > ts) return "scheduled";
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) <= ts) return "expired";
  if (coupon.usageLimitTotal !== null && usedCount >= coupon.usageLimitTotal) {
    return "used_up";
  }
  return "active";
}

export function getCategoryStatus(category: Category): MerchandisingStatus {
  return category.isActive ? "active" : "inactive";
}

export function getBannerStatus(
  banner: Banner,
  now = new Date()
): MerchandisingStatus {
  if (!banner.isActive) return "inactive";
  const ts = now.getTime();
  if (banner.startsAt && Date.parse(banner.startsAt) > ts) return "scheduled";
  if (banner.endsAt && Date.parse(banner.endsAt) <= ts) return "expired";
  return "active";
}

export function isBannerLive(banner: Banner, now = new Date()): boolean {
  return getBannerStatus(banner, now) === "active";
}

function fmtInr(amount: number): string {
  return `₹${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount)}`;
}

export function formatCouponOfferSummary(coupon: {
  discountType: "percentage" | "flat";
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderValue: number;
  isAutoPrepaid?: boolean;
}): string {
  const valueNum = Number(coupon.discountValue);
  const minNum = Number(coupon.minOrderValue);
  const maxNum =
    coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount !== undefined
      ? Number(coupon.maxDiscountAmount)
      : null;

  const base =
    coupon.discountType === "percentage"
      ? `${Number.isFinite(valueNum) && valueNum > 0 ? valueNum : 0}% off`
      : `${fmtInr(Number.isFinite(valueNum) && valueNum > 0 ? valueNum : 0)} off`;

  const minPart =
    Number.isFinite(minNum) && minNum > 0 ? ` above ${fmtInr(minNum)}` : "";

  const capPart =
    coupon.discountType === "percentage" &&
    maxNum !== null &&
    Number.isFinite(maxNum) &&
    maxNum > 0
      ? `, up to ${fmtInr(maxNum)}`
      : "";

  const autoPart = coupon.isAutoPrepaid ? " (auto prepaid)" : "";

  return `${base}${minPart}${capPart}${autoPart}`;
}

export function slugifyCategory(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function statusBadgeClasses(status: MerchandisingStatus): string {
  switch (status) {
    case "active":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "scheduled":
      return "bg-sky-100 text-sky-800 border-sky-200";
    case "expired":
      return "bg-amber-100 text-amber-900 border-amber-200";
    case "used_up":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "inactive":
    default:
      return "bg-slate-200 text-slate-700 border-slate-300";
  }
}

export function statusLabel(status: MerchandisingStatus): string {
  switch (status) {
    case "active":
      return "Active";
    case "scheduled":
      return "Scheduled";
    case "expired":
      return "Expired";
    case "used_up":
      return "Used up";
    case "inactive":
    default:
      return "Inactive";
  }
}
