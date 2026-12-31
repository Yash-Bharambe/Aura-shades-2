import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { StoredOrder } from "@/lib/repos/orders";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  expirePendingOrders: vi.fn(),
  releaseCoupons: vi.fn(),
  findById: vi.fn(),
  updateIfUnchanged: vi.fn(),
  restockOrderItemsOnce: vi.fn(),
  order: null as StoredOrder | null,
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/repos/order-stock", () => ({
  expirePendingOrders: mocks.expirePendingOrders,
  restockOrderItemsOnce: mocks.restockOrderItemsOnce,
}));

vi.mock("@/lib/repos/order-coupon-lifecycle", () => ({
  expireOrdersAndReleaseCoupons: vi.fn(),
}));

vi.mock("@/lib/repos/coupons", () => ({
  couponRepo: { releaseForOrder: mocks.releaseCoupons },
}));

vi.mock("@/lib/repos/orders", () => ({
  ordersRepo: {
    findById: mocks.findById,
    updateIfUnchanged: mocks.updateIfUnchanged,
  },
}));

import { POST } from "./[id]/status/route";

function makePackedOrder(): StoredOrder {
  return {
    orderId: "order-1",
    orderNumber: "AS-100001",
    orderType: "standard",
    orderStatus: "packed",
    paymentMethod: "prepaid",
    paymentMethodDetail: "upi",
    paymentStatus: "paid",
    gateway: "razorpay",
    gatewayOrderId: "gateway-1",
    gatewayPaymentId: "payment-1",
    couponCodeSnapshot: null,
    prepaidDiscountAmount: "0",
    subtotalAmount: "100",
    discountAmount: "0",
    shippingFee: "0",
    codFeeAmount: "0",
    taxAmount: "0",
    cgstAmount: "0",
    sgstAmount: "0",
    igstAmount: "0",
    totalAmount: "100",
    gstType: "intra_state",
    dispatchStateSnapshot: "MH",
    shippingAddressSnapshot: {
      recipient: "Asha Rao",
      mobile: "9876543210",
      line1: "123 Main Road",
      city: "Pune",
      state: "MH",
      pincode: "411001",
    },
    locale: "en",
    stockReservationStatus: "reserved",
    items: [],
    placedAt: "2026-12-30T00:00:00.000Z",
    expiresAt: null,
    updatedAt: "2026-12-30T00:00:00.000Z",
  };
}

describe("shipment booking status action", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockResolvedValue(null);
    mocks.expirePendingOrders.mockResolvedValue({ expired: 0, resumed: 0 });
    mocks.order = makePackedOrder();
    mocks.findById.mockImplementation(async () => mocks.order);
    mocks.restockOrderItemsOnce.mockReset();
    mocks.releaseCoupons.mockReset().mockResolvedValue(false);
    mocks.updateIfUnchanged.mockImplementation(
      async (_id: string, _expected: string, patch: Partial<StoredOrder>) => {
        mocks.order = { ...mocks.order!, ...patch };
        return { status: "updated", order: mocks.order };
      }
    );
  });

  it("books Shiprocket without marking shipped or committing stock", async () => {
    const request = new NextRequest(
      "http://localhost/api/v1/admin/orders/order-1/status",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "shipped",
          expectedUpdatedAt: "2026-12-30T00:00:00.000Z",
          courierName: "Shiprocket",
          awbNumber: "AWB-1",
        }),
      }
    );
    const response = await POST(request, {
      params: Promise.resolve({ id: "order-1" }),
    });

    expect(response.status).toBe(200);
    expect((await response.json()).order).toMatchObject({
      orderStatus: "packed",
      shipmentStatus: "packed",
      stockReservationStatus: "reserved",
    });
    expect(mocks.restockOrderItemsOnce).not.toHaveBeenCalled();
  });
});
