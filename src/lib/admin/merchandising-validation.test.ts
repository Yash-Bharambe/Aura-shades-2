import { describe, expect, it } from "vitest";
import {
  validateBanner,
  validateCategory,
  validateCoupon,
} from "@/lib/admin/merchandising-validation";

describe("merchandising validation", () => {
  it("requires stable category slugs and a valid sort order", () => {
    expect(
      validateCategory(
        {
          slug: "Good-Category",
          nameEn: "Good",
          nameHi: "अच्छा",
          sortOrder: 1,
          isActive: true,
        },
        "cat-1"
      )
    ).toMatchObject({ ok: true, value: { slug: "good-category" } });
    expect(
      validateCategory(
        { slug: "bad_slug", nameEn: "Bad", sortOrder: 0 },
        "cat-2"
      ).ok
    ).toBe(false);
  });

  it("rejects invalid banner windows and non-local images", () => {
    const base = {
      titleEn: "Sale",
      subtitleEn: "Save today",
      ctaLabelEn: "Shop",
      linkUrl: "/products",
      sortOrder: 1,
      accentHex: "#000000",
      frameHex: "#ffffff",
      lensHex: "#333333",
      isActive: true,
    };
    expect(
      validateBanner(
        {
          ...base,
          imageUrl: "https://external.test/banner.jpg",
          startsAt: "2026-12-31T12:00:00.000Z",
          endsAt: "2026-12-31T11:00:00.000Z",
        },
        "ban-1"
      ).ok
    ).toBe(false);
    expect(
      validateBanner(
        {
          ...base,
          imageUrl: "/uploads/banner.jpg",
          startsAt: "2026-12-31T11:00:00.000Z",
          endsAt: "2026-12-31T12:00:00.000Z",
        },
        "ban-1"
      ).ok
    ).toBe(true);
  });

  it("allows an empty Hindi coupon description and validates usage limits", () => {
    expect(
      validateCoupon(
        {
          code: "SAVE10",
          discountType: "percentage",
          discountValue: 10,
          maxDiscountAmount: 100,
          minOrderValue: 0,
          descriptionEn: "Save ten percent",
          descriptionHi: "दस प्रतिशत छूट",
          usageLimitTotal: 10,
          usageLimitPerCustomer: 1,
          startsAt: null,
          expiresAt: null,
          isActive: true,
          isAutoPrepaid: false,
        },
        "cpn-1"
      ).ok
    ).toBe(true);
    expect(
      validateCoupon(
        {
          code: "SAVE10",
          discountType: "percentage",
          discountValue: 10,
          maxDiscountAmount: null,
          minOrderValue: 0,
          descriptionEn: "Save",
          descriptionHi: "",
          usageLimitTotal: null,
          usageLimitPerCustomer: null,
          startsAt: null,
          expiresAt: null,
          isActive: true,
          isAutoPrepaid: false,
        },
        "cpn-2"
      )
    ).toMatchObject({ ok: true, value: { descriptionHi: "" } });
  });
});
