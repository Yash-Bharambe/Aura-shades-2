import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { StoredOrder } from "@/lib/repos/orders";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  commitOrderReservation: vi.fn(),
  consumeCoupons: vi.fn(),
  findById: vi.fn(),
  updateIfUnchanged: vi.fn(),
  order: null as StoredOrder | null,
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/repos/order-stock", () => ({
  commitOrderReservation: mocks.commitOrderReservation,
}));

vi.mock("@/lib/repos/orders", () => ({
  ordersRepo: {
    findById: mocks.findById,
    updateIfUnchanged: mocks.updateIfUnchanged,
  },
}));

vi.mock("@/lib/repos/coupons", () => ({
  couponRepo: { consumeForOrder: mocks.consumeCoupons },
}));

import { POST } from "./[id]/shipment-status/route";

function makeOrder(overrides: Partial<StoredOrder> = {}): StoredOrder {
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
    courierName: "Shiprocket",
    awbNumber: "AWB-1",
    shipmentStatus: "packed",
    stockReservationStatus: "reserved",
    items: [],
    placedAt: "2026-12-30T00:00:00.000Z",
    expiresAt: null,
    updatedAt: "2026-12-30T00:00:00.000Z",
    ...overrides,
  };
}

function request(expectedUpdatedAt: string) {
  return new NextRequest("http://localhost/api/v1/admin/orders/order-1/shipment-status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "picked_up", expectedUpdatedAt }),
  });
}

describe("mock courier pickup", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockResolvedValue(null);
    mocks.commitOrderReservation.mockReset().mockResolvedValue(undefined);
    mocks.consumeCoupons.mockReset().mockResolvedValue(true);
    mocks.order = makeOrder();
    mocks.findById.mockImplementation(async () => mocks.order);
    mocks.updateIfUnchanged.mockImplementation(
      async (_id: string, expected: string, patch: Partial<StoredOrder>) => {
        if (!mocks.order) return { status: "not_found" };
        if (mocks.order.updatedAt !== expected) return { status: "conflict" };
        mocks.order = {
          ...mocks.order,
          ...patch,
          updatedAt: "2026-12-30T00:00:00.001Z",
        };
        return { status: "updated", order: mocks.order };
      }
    );
  });

  it("commits once when pickup is submitted twice", async () => {
    const first = await POST(request("2026-12-30T00:00:00.000Z"), {
      params: Promise.resolve({ id: "order-1" }),
    });
    expect(first.status).toBe(200);
    expect((await first.json()).order).toMatchObject({
      orderStatus: "shipped",
      shipmentStatus: "picked_up",
    });

    const second = await POST(request("2026-12-30T00:00:00.001Z"), {
      params: Promise.resolve({ id: "order-1" }),
    });
    expect(second.status).toBe(200);
    expect(mocks.commitOrderReservation).toHaveBeenCalledTimes(1);
    expect(mocks.consumeCoupons).toHaveBeenCalledTimes(2);
  });

  it("does not commit stock when a cancelled or pre-pickup order is submitted", async () => {
    mocks.order = makeOrder({
      orderStatus: "cancelled",
      shipmentStatus: "cancelled",
      stockReservationStatus: "released",
    });

    const response = await POST(request("2026-12-30T00:00:00.000Z"), {
      params: Promise.resolve({ id: "order-1" }),
    });

    expect(response.status).toBe(409);
    expect(mocks.commitOrderReservation).not.toHaveBeenCalled();
  });
});
