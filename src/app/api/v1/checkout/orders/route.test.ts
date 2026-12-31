import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getCurrentCustomer: vi.fn(),
  buildServerQuote: vi.fn(),
  reserveOrderItems: vi.fn(),
  expirePendingOrders: vi.fn(),
  create: vi.fn(),
  findById: vi.fn(),
  update: vi.fn(),
  updateIfUnchanged: vi.fn(),
  claimCoupons: vi.fn(),
  releaseCoupons: vi.fn(),
  createPaymentOrder: vi.fn(),
  sequence: 0,
  order: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentCustomer: mocks.getCurrentCustomer,
}));

vi.mock("@/lib/checkout/quote-service", () => ({
  buildServerQuote: mocks.buildServerQuote,
}));

vi.mock("@/lib/repos/order-stock", () => ({
  reserveOrderItems: mocks.reserveOrderItems,
  expirePendingOrders: mocks.expirePendingOrders,
}));

vi.mock("@/lib/repos/orders", () => ({
  ordersRepo: {
    create: mocks.create,
    findById: mocks.findById,
    update: mocks.update,
    updateIfUnchanged: mocks.updateIfUnchanged,
  },
}));

vi.mock("@/lib/repos/order-coupon-lifecycle", () => ({
  expireOrdersAndReleaseCoupons: vi.fn(),
}));

vi.mock("@/lib/repos/coupons", () => ({
  CouponRepoError: class CouponRepoError extends Error {
    code = "COUPON_LIMIT_REACHED";
  },
  couponRepo: {
    claimForOrder: mocks.claimCoupons,
    releaseForOrder: mocks.releaseCoupons,
  },
}));

vi.mock("@/lib/adapters/mock", () => ({
  mockOtpProvider: { sendOtp: vi.fn() },
  mockPaymentProvider: { createOrder: mocks.createPaymentOrder },
}));

import { POST } from "./route";

const quote = {
  subtotalAmountPaise: 10000,
  discountAmountPaise: 0,
  shippingFeePaise: 0,
  codFeeAmountPaise: 0,
  taxAmountPaise: 0,
  cgstAmountPaise: 0,
  sgstAmountPaise: 0,
  igstAmountPaise: 0,
  totalAmountPaise: 10000,
  prepaidDiscountInclusivePaise: 0,
  gstType: "intra_state" as const,
  dispatchState: "MH",
  lines: [
    {
      productVariantId: "variant-last",
      sku: "LAST-1",
      productName: "Last frame",
      hsnCode: "9004",
      quantity: 1,
      unitMrpPaise: 10000,
      unitPricePaise: 10000,
      discountSharePaise: 0,
      gstRate: 0,
      lineTaxPaise: 0,
      lineTotalPaise: 10000,
    },
  ],
};

function request() {
  return new NextRequest("http://localhost/api/v1/checkout/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      paymentMethod: "prepaid",
      items: [{ productVariantId: "variant-last", quantity: 1 }],
      address: {
        recipient: "Asha Rao",
        mobile: "9876543210",
        line1: "123 Main Road",
        city: "Pune",
        state: "MH",
        pincode: "411001",
      },
    }),
  });
}

describe("checkout reservation gate", () => {
  beforeEach(() => {
    mocks.sequence = 0;
    mocks.order = null;
    mocks.getCurrentCustomer.mockResolvedValue(null);
    mocks.buildServerQuote.mockResolvedValue({ ok: true, quote, promoCoupon: null });
    mocks.claimCoupons.mockReset().mockResolvedValue([]);
    mocks.releaseCoupons.mockReset().mockResolvedValue(false);
    mocks.expirePendingOrders.mockResolvedValue({ expired: 0, resumed: 0 });
    mocks.reserveOrderItems.mockReset().mockImplementation(
      async (order: Record<string, unknown>) => order
    );
    mocks.create.mockImplementation(async (input: Record<string, unknown>) => {
      mocks.sequence++;
      const created = {
        ...input,
        orderId: `order-${mocks.sequence}`,
        orderNumber: `AS-${mocks.sequence}`,
        placedAt: "2026-12-31T12:00:00.000Z",
        updatedAt: `2026-12-31T12:00:0${mocks.sequence}.000Z`,
      };
      mocks.order = created;
      return created;
    });
    mocks.findById.mockImplementation(async () => mocks.order);
    mocks.update.mockImplementation(async (_id: string, patch: Record<string, unknown>) => {
      mocks.order = { ...mocks.order, ...patch };
      return mocks.order;
    });
    mocks.updateIfUnchanged.mockImplementation(
      async (_id: string, _expected: string, patch: Record<string, unknown>) => {
        mocks.order = { ...mocks.order, ...patch };
        return { status: "updated", order: mocks.order };
      }
    );
    mocks.createPaymentOrder.mockResolvedValue({
      providerOrderId: "gateway-order",
    });
  });

  it("allows only one concurrent checkout to reserve the final unit", async () => {
    mocks.reserveOrderItems.mockImplementation(async (order: Record<string, unknown>) => {
      if (mocks.sequence > 1) {
        const { InsufficientStockError } = await import("@/lib/repos/catalog");
        throw new InsufficientStockError("variant-last");
      }
      return order;
    });

    const firstResponse = await POST(request());
    const secondResponse = await POST(request());

    expect(firstResponse.status).toBe(201);
    expect(secondResponse.status).toBe(409);
    expect((await secondResponse.json()).error.code).toBe("INSUFFICIENT_STOCK");
    expect(mocks.reserveOrderItems).toHaveBeenCalledTimes(2);
  });

  it("claims both manual and automatic prepaid coupons for the order", async () => {
    mocks.buildServerQuote.mockResolvedValue({
      ok: true,
      quote: {
        ...quote,
        promoDiscountInclusivePaise: 1000,
        prepaidDiscountInclusivePaise: 500,
      },
      promoCoupon: { couponId: "promo-1", code: "SAVE10" },
      prepaidCoupon: { couponId: "auto-1", code: "PREPAID5" },
    });

    const response = await POST(request());
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(mocks.claimCoupons).toHaveBeenCalledWith(
      "order-1",
      "guest:9876543210",
      ["promo-1", "auto-1"]
    );
    expect(data.order.couponApplications).toEqual([
      {
        couponId: "promo-1",
        code: "SAVE10",
        kind: "promo",
        discountAmount: "10.00",
      },
      {
        couponId: "auto-1",
        code: "PREPAID5",
        kind: "auto_prepaid",
        discountAmount: "5.00",
      },
    ]);
  });

  it("leaves no orphaned coupon claim if order write fails", async () => {
    mocks.buildServerQuote.mockResolvedValue({
      ok: true,
      quote: { ...quote, promoDiscountInclusivePaise: 1000 },
      promoCoupon: { couponId: "promo-1", code: "SAVE10" },
      prepaidCoupon: null,
    });
    mocks.create.mockRejectedValueOnce(new Error("disk write failed"));

    const response = await POST(request());

    expect(response.status).toBe(500);
    expect(mocks.claimCoupons).not.toHaveBeenCalled();
  });

  it("releases claimed coupon when stock reservation fails with InsufficientStockError", async () => {
    mocks.buildServerQuote.mockResolvedValue({
      ok: true,
      quote: { ...quote, promoDiscountInclusivePaise: 1000 },
      promoCoupon: { couponId: "promo-1", code: "SAVE10" },
      prepaidCoupon: null,
    });
    mocks.reserveOrderItems.mockImplementationOnce(async () => {
      const { InsufficientStockError } = await import("@/lib/repos/catalog");
      throw new InsufficientStockError("variant-last");
    });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(mocks.claimCoupons).toHaveBeenCalledTimes(1);
    expect(mocks.releaseCoupons).toHaveBeenCalledWith("order-1");
  });
});
