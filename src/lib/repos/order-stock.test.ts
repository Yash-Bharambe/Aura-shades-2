import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredOrder } from "@/lib/repos/orders";

const mocks = vi.hoisted(() => ({
  applyStockOperation: vi.fn(),
  findById: vi.fn(),
  listAll: vi.fn(),
  updateIfUnchanged: vi.fn(),
  order: null as StoredOrder | null,
}));

vi.mock("@/lib/repos/catalog", () => ({
  catalogRepo: { applyStockOperation: mocks.applyStockOperation },
}));

vi.mock("@/lib/repos/orders", () => ({
  ordersRepo: {
    findById: mocks.findById,
    listAll: mocks.listAll,
    updateIfUnchanged: mocks.updateIfUnchanged,
  },
}));

import {
  expirePendingOrders,
  releaseOrderReservation,
  reserveOrderItems,
  restockOrderItemsOnce,
} from "@/lib/repos/order-stock";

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
    gatewayOrderId: "gateway-order-1",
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
    items: [
      {
        orderItemId: "item-1",
        productVariantId: "variant-1",
        skuSnapshot: "SKU-1",
        productNameSnapshot: "Frame",
        hsnCodeSnapshot: "9004",
        quantity: 1,
        unitMrp: "100",
        unitPrice: "100",
        discountShare: "0",
        gstRate: "0",
        taxAmount: "0",
        lineTotal: "100",
      },
    ],
    placedAt: "2026-12-30T00:00:00.000Z",
    expiresAt: null,
    updatedAt: "2026-12-30T00:00:00.000Z",
    stockReservationStatus: "reservation_pending",
    ...overrides,
  };
}

function setup(order = makeOrder()) {
  mocks.order = structuredClone(order);
  mocks.applyStockOperation.mockReset().mockResolvedValue({ alreadyApplied: false });
  mocks.findById.mockImplementation(async () => mocks.order);
  mocks.listAll.mockImplementation(async () => [mocks.order]);
  mocks.updateIfUnchanged.mockImplementation(
    async (_id: string, expected: string, patch: Partial<StoredOrder>) => {
      if (!mocks.order) return { status: "not_found" };
      if (mocks.order.updatedAt !== expected) return { status: "conflict" };
      mocks.order = {
        ...mocks.order,
        ...patch,
        updatedAt: new Date(Date.parse(mocks.order.updatedAt) + 1).toISOString(),
      };
      return { status: "updated", order: mocks.order };
    }
  );
}

describe("order stock lifecycle", () => {
  beforeEach(() => setup());

  it("resumes a reservation safely after the catalog JSON write fails", async () => {
    mocks.applyStockOperation.mockRejectedValueOnce(
      new Error("Simulated catalog write failure")
    );

    await expect(reserveOrderItems(mocks.order!)).rejects.toThrow(
      "Simulated catalog write failure"
    );
    expect(mocks.order?.stockReservationStatus).toBe("reservation_pending");
    const operationId = mocks.order?.stockOperationId;
    expect(operationId).toBeTruthy();

    await reserveOrderItems(mocks.order!);
    expect(mocks.applyStockOperation).toHaveBeenCalledTimes(2);
    expect(mocks.applyStockOperation).toHaveBeenLastCalledWith(
      expect.objectContaining({ operationId, kind: "reserve" })
    );
    expect(mocks.order?.stockReservationStatus).toBe("reserved");
  });

  it("releases a reservation on expiry, but does not release legacy-unreserved stock", async () => {
    setup(
      makeOrder({
        expiresAt: "2026-12-30T01:00:00.000Z",
        stockReservationStatus: "reserved",
        stockOperationId: "stock:reserve:order-1",
      })
    );
    await expirePendingOrders(new Date("2026-12-31T00:00:00.000Z"));
    expect(mocks.order?.orderStatus).toBe("cancelled");
    expect(mocks.order?.paymentStatus).toBe("failed");
    expect(mocks.order?.stockReservationStatus).toBe("released");
    expect(mocks.applyStockOperation).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "release" })
    );

    setup(
      makeOrder({
        expiresAt: "2026-12-30T01:00:00.000Z",
        stockReservationStatus: "legacy_unreserved",
      })
    );
    await expirePendingOrders(new Date("2026-12-31T00:00:00.000Z"));
    expect(mocks.order?.orderStatus).toBe("cancelled");
    expect(mocks.order?.stockReservationStatus).toBe("legacy_unreserved");
    expect(mocks.applyStockOperation).not.toHaveBeenCalled();
  });

  it("does not restock a legacy order without an explicit confirmation", async () => {
    const legacy = makeOrder({ stockReservationStatus: "legacy_unreserved" });
    await expect(restockOrderItemsOnce(legacy, "cancel")).resolves.toBe(legacy);
    await expect(restockOrderItemsOnce(legacy, "return")).rejects.toThrow(
      "Legacy order stock was never reserved"
    );
    expect(mocks.applyStockOperation).not.toHaveBeenCalled();

    await restockOrderItemsOnce(legacy, "return", true);
    expect(mocks.applyStockOperation).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "return_restock" })
    );
  });

  it("does not deduct or release stock on a legacy pre-pickup cancellation", async () => {
    const legacy = makeOrder({
      orderStatus: "packed",
      stockReservationStatus: "legacy_unreserved",
    });
    await expect(releaseOrderReservation(legacy)).resolves.toBe(legacy);
    expect(mocks.applyStockOperation).not.toHaveBeenCalled();
  });

  it("only restocks a modern return after its inventory was committed", async () => {
    const notPickedUp = makeOrder({ stockReservationStatus: "reserved" });
    await expect(restockOrderItemsOnce(notPickedUp, "return")).rejects.toThrow(
      "stock was not committed"
    );
    expect(mocks.applyStockOperation).not.toHaveBeenCalled();

    const pickedUp = makeOrder({ stockReservationStatus: "committed" });
    await restockOrderItemsOnce(pickedUp, "return");
    expect(mocks.applyStockOperation).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "return_restock" })
    );
  });
});
