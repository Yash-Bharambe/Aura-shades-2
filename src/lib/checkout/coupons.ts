export interface CouponDef {
  couponId: string;
  code: string;
  discountType: "percentage" | "flat";
  discountValue: number; // % (1-100) or INR flat
  maxDiscountAmount: number | null; // INR cap for percentage coupons
  minOrderValue: number; // INR against GST-inclusive item total
  isAutoPrepaid: boolean;
  isActive: boolean;
  descriptionEn: string;
  descriptionHi: string;
}

export const SEED_COUPONS: CouponDef[] = [
  {
    couponId: "cpn-save100",
    code: "SAVE100",
    discountType: "flat",
    discountValue: 100,
    maxDiscountAmount: null,
    minOrderValue: 500,
    isAutoPrepaid: false,
    isActive: true,
    descriptionEn: "Flat ₹100 off on orders ₹500+",
    descriptionHi: "₹500+ के ऑर्डर पर ₹100 की छूट",
  },
  {
    couponId: "cpn-welcome10",
    code: "WELCOME10",
    discountType: "percentage",
    discountValue: 10,
    maxDiscountAmount: 200,
    minOrderValue: 399,
    isAutoPrepaid: false,
    isActive: true,
    descriptionEn: "10% off up to ₹200 on orders ₹399+",
    descriptionHi: "₹399+ के ऑर्डर पर 10% छूट (अधिकतम ₹200)",
  },
  {
    couponId: "cpn-prepaid5",
    code: "PREPAID5",
    discountType: "percentage",
    discountValue: 5,
    maxDiscountAmount: null,
    minOrderValue: 0,
    isAutoPrepaid: true,
    isActive: true,
    descriptionEn: "Extra 5% off on UPI / Card prepaid orders",
    descriptionHi: "UPI / कार्ड प्रीपेड ऑर्डर पर अतिरिक्त 5% छूट",
  },
];

export type CouponValidationResult =
  | { ok: true; coupon: CouponDef }
  | { ok: false; code: "COUPON_INVALID" | "MIN_ORDER_NOT_MET"; message: string; minOrder?: number };

export function validatePromoCoupon(
  rawCode: string,
  itemTotalInclusiveINR: number
): CouponValidationResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { ok: false, code: "COUPON_INVALID", message: "Enter a coupon code." };
  }

  const coupon = SEED_COUPONS.find((c) => c.code === code && c.isActive);
  if (!coupon || coupon.isAutoPrepaid) {
    // SRS FR-CPN-02: auto-prepaid coupon code is rejected if typed manually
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

export function getActiveAutoPrepaidCoupon(): CouponDef | null {
  return SEED_COUPONS.find((c) => c.isAutoPrepaid && c.isActive) ?? null;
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
    // Round half up for percentage
    discount = Math.floor((baseInclusivePaise * coupon.discountValue + 50) / 100);
    if (coupon.maxDiscountAmount !== null) {
      const cap = Math.round(coupon.maxDiscountAmount * 100);
      discount = Math.min(discount, cap);
    }
  }

  return Math.min(discount, baseInclusivePaise);
}
