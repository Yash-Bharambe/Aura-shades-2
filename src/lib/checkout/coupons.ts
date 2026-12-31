export interface CouponDef {
  couponId: string;
  code: string;
  discountType: "percentage" | "flat";
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderValue: number;
  isAutoPrepaid: boolean;
  isActive: boolean;
  descriptionEn: string;
  descriptionHi: string;
  startsAt: string | null;
  expiresAt: string | null;
  usageLimitTotal: number | null;
  usageLimitPerCustomer: number | null;
  updatedAt: string;
}

export interface CouponApplicationSnapshot {
  couponId: string;
  code: string;
  kind: "promo" | "auto_prepaid";
  discountAmount: string;
}

export type CouponValidationResult =
  | { ok: true; coupon: CouponDef }
  | {
      ok: false;
      code: "COUPON_INVALID" | "MIN_ORDER_NOT_MET";
      message: string;
      minOrder?: number;
    };

export function isCouponCurrentlyActive(
  coupon: CouponDef,
  now = new Date()
): boolean {
  const timestamp = now.getTime();
  return (
    coupon.isActive &&
    (!coupon.startsAt || Date.parse(coupon.startsAt) <= timestamp) &&
    (!coupon.expiresAt || Date.parse(coupon.expiresAt) > timestamp)
  );
}

export function validatePromoCoupon(
  rawCode: string,
  itemTotalInclusiveINR: number,
  coupons: CouponDef[],
  now = new Date()
): CouponValidationResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { ok: false, code: "COUPON_INVALID", message: "Enter a coupon code." };
  }

  const coupon = coupons.find(
    (candidate) =>
      candidate.code === code &&
      !candidate.isAutoPrepaid &&
      isCouponCurrentlyActive(candidate, now)
  );
  if (!coupon) {
    return {
      ok: false,
      code: "COUPON_INVALID",
      message: "Invalid or inactive coupon code.",
    };
  }

  if (itemTotalInclusiveINR < coupon.minOrderValue) {
    return {
      ok: false,
      code: "MIN_ORDER_NOT_MET",
      message: `Minimum order value is ₹${coupon.minOrderValue}.`,
      minOrder: coupon.minOrderValue,
    };
  }

  return { ok: true, coupon };
}

export function getActiveAutoPrepaidCoupon(
  coupons: CouponDef[],
  now = new Date()
): CouponDef | null {
  return (
    coupons.find(
      (coupon) => coupon.isAutoPrepaid && isCouponCurrentlyActive(coupon, now)
    ) ?? null
  );
}

export function computeCouponDiscountPaise(
  coupon: CouponDef,
  baseInclusivePaise: number
): number {
  if (baseInclusivePaise <= 0) return 0;

  let discount = 0;
  if (coupon.discountType === "flat") {
    discount = Math.round(coupon.discountValue * 100);
  } else {
    discount = Math.floor(
      (baseInclusivePaise * coupon.discountValue + 50) / 100
    );
    if (coupon.maxDiscountAmount !== null) {
      const cap = Math.round(coupon.maxDiscountAmount * 100);
      discount = Math.min(discount, cap);
    }
  }

  return Math.min(discount, baseInclusivePaise);
}
