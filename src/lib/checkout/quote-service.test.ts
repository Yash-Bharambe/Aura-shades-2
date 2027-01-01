import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CouponDef } from "@/lib/checkout/coupons";
import { SEED_PRODUCTS } from "@/lib/data/seed";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

const mocks = vi.hoisted(() => ({
  listAllProducts: vi.fn(),
  listCoupons: vi.fn(),
  listRedemptionCounts: vi.fn(),
  countCustomerRedemptions: vi.fn(),
  getSettings: vi.fn(),
}));

vi.mock("@/lib/repos/catalog", () => ({
  catalogRepo: { listAllProducts: mocks.listAllProducts },
}));

vi.mock("@/lib/repos/coupons", () => ({
  couponRepo: {
    list: mocks.listCoupons,
    listRedemptionCounts: mocks.listRedemptionCounts,
    countCustomerRedemptions: mocks.countCustomerRedemptions,
  },
}));

vi.mock("@/lib/repos/settings", () => ({
  settingsRepo: { get: mocks.getSettings },
}));

import { buildServerQuote } from "@/lib/checkout/quote-service";

function coupon(
  couponId: string,
  overrides: Partial<CouponDef> = {}
): CouponDef {
  return {
    couponId,
    code: couponId.toUpperCase(),
    discountType: "flat",
    discountValue: 100,
    maxDiscountAmount: null,
    minOrderValue: 0,
    isAutoPrepaid: false,
    isActive: true,
    descriptionEn: "English",
    descriptionHi: "हिंदी",
    startsAt: null,
    expiresAt: null,
    usageLimitTotal: null,
    usageLimitPerCustomer: null,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("server coupon quote", () => {
  beforeEach(() => {
    const product = {
      ...SEED_PRODUCTS[0],
      status: "active" as const,
      price: 1000,
      mrp: 1000,
      variants: [
        {
          ...SEED_PRODUCTS[0].variants[0],
          productVariantId: "variant-quote",
          isAvailable: true,
          availableStock: 5,
          priceOverride: null,
          mrpOverride: null,
        },
      ],
    };
    mocks.listAllProducts.mockReset().mockResolvedValue([product]);
    mocks.listRedemptionCounts.mockReset().mockResolvedValue({});
    mocks.countCustomerRedemptions.mockReset().mockResolvedValue(0);
    mocks.getSettings.mockReset().mockResolvedValue({ ...DEFAULT_SETTINGS });
    mocks.listCoupons.mockReset().mockResolvedValue([
      coupon("promo", {
        code: "SAVE100",
        discountType: "flat",
        discountValue: 100,
      }),
      coupon("auto", {
        code: "PREPAID5",
        isAutoPrepaid: true,
        discountType: "percentage",
        discountValue: 5,
      }),
    ]);
  });

  it("applies the automatic prepaid coupon after the manual promo", async () => {
    const result = await buildServerQuote({
      items: [{ productVariantId: "variant-quote", quantity: 1 }],
      paymentMethod: "prepaid",
      couponCode: "SAVE100",
      shippingState: "MH",
      pincode: "411001",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.promoCoupon?.code).toBe("SAVE100");
    expect(result.prepaidCoupon?.code).toBe("PREPAID5");
    expect(result.quote.promoDiscountInclusivePaise).toBe(10_000);
    expect(result.quote.prepaidDiscountInclusivePaise).toBe(4_500);
  });

  it("rejects a manually entered automatic prepaid coupon code", async () => {
    const result = await buildServerQuote({
      items: [{ productVariantId: "variant-quote", quantity: 1 }],
      paymentMethod: "prepaid",
      couponCode: "PREPAID5",
      shippingState: "MH",
      pincode: "411001",
    });

    expect(result).toMatchObject({
      ok: false,
      status: 422,
      code: "COUPON_INVALID",
    });
  });

  it("uses configured shipping fees and disables COD and prepaid discounts", async () => {
    mocks.getSettings.mockResolvedValue({
      ...DEFAULT_SETTINGS,
      fallbackShippingFee: 25,
      freeShippingThreshold: 0,
      codEnabled: false,
      autoPrepaidDiscountEnabled: false,
    });

    const cod = await buildServerQuote({
      items: [{ productVariantId: "variant-quote", quantity: 1 }],
      paymentMethod: "cod",
    });
    expect(cod).toMatchObject({ ok: false, code: "COD_DISABLED" });

    const prepaid = await buildServerQuote({
      items: [{ productVariantId: "variant-quote", quantity: 1 }],
      paymentMethod: "prepaid",
      pincode: "411001",
    });
    expect(prepaid.ok).toBe(true);
    if (!prepaid.ok) return;
    expect(prepaid.quote.shippingFeePaise).toBe(2500);
    expect(prepaid.prepaidCoupon).toBeNull();
  });
});
