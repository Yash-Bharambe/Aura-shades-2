import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  expirePendingOrders: vi.fn(),
  listAll: vi.fn(),
  releaseForOrders: vi.fn(),
}));

vi.mock("@/lib/repos/order-stock", () => ({
  expirePendingOrders: mocks.expirePendingOrders,
}));

vi.mock("@/lib/repos/orders", () => ({
  ordersRepo: { listAll: mocks.listAll },
}));

vi.mock("@/lib/repos/coupons", () => ({
  couponRepo: { releaseForOrders: mocks.releaseForOrders },
}));

import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";

describe("order coupon expiry lifecycle", () => {
  beforeEach(() => {
    mocks.expirePendingOrders.mockReset().mockResolvedValue({
      expired: 1,
      resumed: 0,
    });
    mocks.listAll.mockReset().mockResolvedValue([
      {
        orderId: "expired",
        orderStatus: "cancelled",
        cancelReason: "checkout_expired",
      },
      {
        orderId: "customer-cancelled",
        orderStatus: "cancelled",
        cancelReason: "customer_request",
      },
      { orderId: "active", orderStatus: "pending_payment" },
    ]);
    mocks.releaseForOrders.mockReset().mockResolvedValue(1);
  });

  it("releases coupon reservations for expired and cancelled orders", async () => {
    const now = new Date("2026-12-31T12:00:00.000Z");
    await expect(expireOrdersAndReleaseCoupons(now)).resolves.toEqual({
      expired: 1,
      resumed: 0,
    });
    expect(mocks.expirePendingOrders).toHaveBeenCalledWith(now);
    expect(mocks.releaseForOrders).toHaveBeenCalledWith(
      new Set(["expired", "customer-cancelled"])
    );
  });
});
