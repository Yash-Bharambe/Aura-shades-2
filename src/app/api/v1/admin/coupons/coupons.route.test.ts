import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  list: vi.fn(),
  listRedemptionCounts: vi.fn(),
  save: vi.fn(),
  fillMissingHindi: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/repos/coupons", () => ({
  CouponRepoError: class CouponRepoError extends Error {
    code = "DUPLICATE_CODE";
  },
  couponRepo: {
    list: mocks.list,
    listRedemptionCounts: mocks.listRedemptionCounts,
    save: mocks.save,
  },
}));

vi.mock("@/lib/admin/server-translation", () => ({
  fillMissingHindi: mocks.fillMissingHindi,
}));

import { GET, POST } from "./route";

function request(body: unknown) {
  return new NextRequest("http://localhost/api/v1/admin/coupons", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("admin coupon API", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset().mockResolvedValue(null);
    mocks.list.mockReset().mockResolvedValue([]);
    mocks.listRedemptionCounts.mockReset().mockResolvedValue({});
    mocks.save.mockReset().mockImplementation(async (coupon) => coupon);
    mocks.fillMissingHindi
      .mockReset()
      .mockImplementation(async (_english, hindi) => hindi?.trim() || "अनुवाद");
  });

  it("requires admin access for coupon reads", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 })
    );

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("fills a missing Hindi description and persists the coupon", async () => {
    const translated = await POST(
      request({
        coupon: {
          code: "SAVE10",
          discountType: "percentage",
          discountValue: 10,
          maxDiscountAmount: 100,
          descriptionEn: "Save",
          descriptionHi: "",
          minOrderValue: 0,
          usageLimitTotal: 10,
          usageLimitPerCustomer: 1,
          startsAt: null,
          expiresAt: null,
          isActive: true,
          isAutoPrepaid: false,
        },
      })
    );
    expect(translated.status).toBe(201);
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ descriptionHi: "अनुवाद" })
    );

    const valid = await POST(
      request({
        coupon: {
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
      })
    );

    expect(valid.status).toBe(201);
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "SAVE10",
        descriptionEn: "Save ten percent",
        descriptionHi: "दस प्रतिशत छूट",
        usageLimitTotal: 10,
        usageLimitPerCustomer: 1,
      })
    );
  });
});
