import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { StoredOrder } from "@/lib/repos/orders";

const mocks = vi.hoisted(() => ({
  verifyCallback: vi.fn(),
  releaseOrderReservation: vi.fn(),
  releaseCoupon: vi.fn(),
  createRefund: vi.fn(),
  findById: vi.fn(),
  updateIfUnchanged: vi.fn(),
  order: null as StoredOrder | null,
}));

vi.mock("@/lib/adapters/mock", () => ({
  mockPaymentProvider: { verifyCallback: mocks.verifyCallback },
}));

vi.mock("@/lib/repos/order-stock", () => ({
  releaseOrderReservation: mocks.releaseOrderReservation,
}));

vi.mock("@/lib/repos/orders", () => ({
  ordersRepo: {
    findById: mocks.findById,
    updateIfUnchanged: mocks.updateIfUnchanged,
  },
}));

vi.mock("@/lib/repos/coupons", () => ({
  couponRepo: { releaseForOrder: mocks.releaseCoupon },
}));

vi.mock("@/lib/repos/refunds", () => ({
  inrToPaise: (value: string | number) => Math.round(Number(value) * 100),
  refundRepo: { createRefund: mocks.createRefund },
}));

import { POST } from "./[id]/verify-payment/route";

function makeOrder(overrides: Partial<StoredOrder> = {}): StoredOrder {
  return {
    orderId: "order-1",
    orderNumber: "AS-100001",
    orderType: "standard",
    orderStatus: "pending_payment",
    paymentMethod: "prepaid",
    paymentMethodDetail: "upi",
    paymentStatus: "pending",
    gateway: "razorpay",
    gatewayOrderId: "gateway-1",
    gatewayPaymentId: null,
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
    stockOperationId: "stock:reserve:order-1",
    items: [],
    placedAt: "2026-12-30T00:00:00.000Z",
    expiresAt: "2026-12-30T01:00:00.000Z",
    updatedAt: "2026-12-30T00:30:00.000Z",
    ...overrides,
  };
}

function request() {
  return new NextRequest("http://localhost/api/v1/checkout/orders/order-1/verify-payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      razorpayOrderId: "gateway-1",
      razorpayPaymentId: "payment-late",
      razorpaySignature: "signature",
    }),
  });
}

describe("late prepaid payment", () => {
  beforeEach(() => {
    mocks.order = makeOrder();
    mocks.verifyCallback.mockReset().mockResolvedValue(true);
    mocks.releaseOrderReservation.mockReset().mockResolvedValue(undefined);
    mocks.releaseCoupon.mockReset().mockResolvedValue(true);
    mocks.createRefund.mockReset().mockResolvedValue({ refund: {}, replayed: false });
    mocks.findById.mockImplementation(async () => mocks.order);
    mocks.updateIfUnchanged.mockImplementation(
      async (_id: string, expected: string, patch: Partial<StoredOrder>) => {
        if (!mocks.order) return { status: "not_found" };
        if (mocks.order.updatedAt !== expected) return { status: "conflict" };
        mocks.order = {
          ...mocks.order,
          ...patch,
          updatedAt: "2026-12-31T12:00:00.000Z",
        };
        return { status: "updated", order: mocks.order };
      }
    );
  });

  it("records late capture without reviving the order and opens a full refund review", async () => {
    const response = await POST(request(), {
      params: Promise.resolve({ id: "order-1" }),
    });

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.order).toMatchObject({
      orderStatus: "cancelled",
      paymentStatus: "paid",
      gatewayPaymentId: "payment-late",
      refundReviewRequired: true,
      refundStatus: "pending",
    });
    expect(mocks.createRefund).toHaveBeenCalledWith(
      expect.objectContaining({
        amountPaise: 10000,
        reasonCode: "late_capture",
        idempotencyKey: "late-capture-order-1-payment-late",
      })
    );
    expect(data.order.statusHistory.at(-1).action).toBe(
      "late_payment_captured_refund_required"
    );
    expect(mocks.releaseOrderReservation).toHaveBeenCalledTimes(1);
    expect(mocks.releaseCoupon).toHaveBeenCalledWith("order-1");
  });

  it("keeps failed signature callbacks from changing payment or releasing stock", async () => {
    mocks.verifyCallback.mockResolvedValue(false);

    const response = await POST(request(), {
      params: Promise.resolve({ id: "order-1" }),
    });

    expect(response.status).toBe(400);
    expect(mocks.order?.paymentStatus).toBe("pending");
    expect(mocks.releaseOrderReservation).not.toHaveBeenCalled();
    expect(mocks.releaseCoupon).not.toHaveBeenCalled();
  });
});
