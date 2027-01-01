import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import type { StoredOrder } from "@/lib/repos/orders";
import {
  RefundRepoError,
  computeRefundSummary,
  createRefundRepo,
  hashRequestPayload,
  inrToPaise,
} from "@/lib/repos/refunds";

function makeOrder(overrides: Partial<StoredOrder> = {}): StoredOrder {
  return {
    orderId: "ord-100003",
    orderNumber: "AS-100003",
    orderType: "standard",
    orderStatus: "cancelled",
    paymentMethod: "prepaid",
    paymentMethodDetail: "upi",
    paymentStatus: "paid",
    gateway: "razorpay",
    gatewayOrderId: "order_mock_3",
    gatewayPaymentId: "pay_mock_3",
    couponCodeSnapshot: null,
    prepaidDiscountAmount: "0",
    subtotalAmount: "534.05",
    discountAmount: "0",
    shippingFee: "0",
    codFeeAmount: "0",
    taxAmount: "0",
    cgstAmount: "0",
    sgstAmount: "0",
    igstAmount: "0",
    totalAmount: "534.05",
    gstType: "intra_state",
    dispatchStateSnapshot: "MH",
    shippingAddressSnapshot: {
      recipient: "Priya Mehta",
      mobile: "9876543210",
      line1: "42 MG Road",
      city: "Mumbai",
      state: "MH",
      pincode: "400001",
    },
    locale: "en",
    stockReservationStatus: "released",
    items: [],
    refundReviewRequired: true,
    refundStatus: "pending",
    placedAt: "2026-12-30T00:00:00.000Z",
    expiresAt: null,
    updatedAt: "2026-12-30T00:30:00.000Z",
    ...overrides,
  };
}

describe("refundRepo core workflows", () => {
  let tmpDir: string;
  let storeFile: string;
  let repo: ReturnType<typeof createRefundRepo>;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aura-refunds-"));
    storeFile = path.join(tmpDir, "refunds.json");
    repo = createRefundRepo(storeFile);
  });

  it("approves full refund for CANCELLED + PAID order and clears remaining balance", async () => {
    const order = makeOrder();
    const refund = await repo.createRefund({
      order,
      amountPaise: inrToPaise("534.05"),
      reasonCode: "cancelled_order",
      note: "Customer cancelled",
      idempotencyKey: "key-full-1",
      actorType: "system",
    });

    expect(refund.status).toBe("initiated");
    expect(refund.amount).toBe("534.05");

    const processing = await repo.transitionRefund(
      refund.refundId,
      { status: "processing", approvedAt: new Date().toISOString() },
      { action: "approve", note: "Approved by admin" },
      ["initiated"]
    );
    expect(processing.status).toBe("processing");

    const processed = await repo.transitionRefund(
      refund.refundId,
      {
        status: "processed",
        gatewayRefundId: "rfnd_mock_123",
        processedAt: new Date().toISOString(),
      },
      { action: "refund", note: "Mock Razorpay refund processed" },
      ["processing"]
    );
    expect(processed.status).toBe("processed");

    const summary = computeRefundSummary(order, [processed]);
    expect(summary.processedPaise).toBe(53405);
    expect(summary.remainingUnrefundedPaise).toBe(0);
    expect(summary.remainingCapPaise).toBe(0);
    expect(summary.pendingRefundCount).toBe(0);
  });

  it("enforces partial refund cap and rejects overflow with 409 REFUND_CAP_EXCEEDED", async () => {
    const order = makeOrder();
    const first = await repo.createRefund({
      order,
      amountPaise: inrToPaise("234.05"),
      reasonCode: "partial_adjustment",
      note: "Partial refund",
      idempotencyKey: "key-part-1",
    });

    await repo.transitionRefund(
      first.refundId,
      { status: "processed", gatewayRefundId: "rfnd_mock_p1" },
      { action: "refund", note: "Partial done" },
      ["initiated", "processing"]
    );

    const afterFirst = computeRefundSummary(
      order,
      await repo.listForOrder(order.orderId)
    );
    expect(afterFirst.processedPaise).toBe(23405);
    expect(afterFirst.remainingCapPaise).toBe(30000);

    await expect(
      repo.createRefund({
        order,
        amountPaise: 30001,
        reasonCode: "partial_adjustment",
        note: "Exceeds remaining",
        idempotencyKey: "key-overflow",
      })
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof RefundRepoError &&
        err.code === "REFUND_CAP_EXCEEDED" &&
        err.httpStatus === 409
    );

    const second = await repo.createRefund({
      order,
      amountPaise: 30000,
      reasonCode: "partial_adjustment",
      note: "Remaining balance",
      idempotencyKey: "key-part-2",
    });
    await repo.transitionRefund(
      second.refundId,
      { status: "processed", gatewayRefundId: "rfnd_mock_p2" },
      { action: "refund", note: "Remaining done" },
      ["initiated", "processing"]
    );

    const afterSecond = computeRefundSummary(
      order,
      await repo.listForOrder(order.orderId)
    );
    expect(afterSecond.processedPaise).toBe(53405);
    expect(afterSecond.remainingCapPaise).toBe(0);
    expect(afterSecond.remainingUnrefundedPaise).toBe(0);
  });

  it("replays idempotent requests and creates a NEW row when retrying after failure", async () => {
    const order = makeOrder();
    const scope = `refund:${order.orderId}`;
    const payload = { amountPaise: 53405, reasonCode: "cancelled_order" };
    const reqHash = hashRequestPayload(payload);

    const first = await repo.createRefund({
      order,
      amountPaise: 53405,
      reasonCode: "cancelled_order",
      note: "Initial",
      idempotencyKey: "idem-replay-1",
    });
    await repo.saveIdempotency(scope, "idem-replay-1", reqHash, 201, {
      refund: first,
    });

    const replay = await repo.checkIdempotency(scope, "idem-replay-1", reqHash);
    expect(replay).not.toBeNull();
    expect(replay?.statusCode).toBe(201);
    expect((replay?.responseBody.refund as { refundId: string }).refundId).toBe(
      first.refundId
    );

    // Mismatched payload on same key throws 409 IDEMPOTENCY_CONFLICT
    await expect(
      repo.checkIdempotency(
        scope,
        "idem-replay-1",
        hashRequestPayload({ amountPaise: 100, reasonCode: "cancelled_order" })
      )
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof RefundRepoError &&
        err.code === "IDEMPOTENCY_CONFLICT" &&
        err.httpStatus === 409
    );

    const failed = await repo.transitionRefund(
      first.refundId,
      { status: "failed", failureReason: "Gateway timeout" },
      { action: "fail", note: "Mock gateway failure" },
      ["initiated", "processing"]
    );
    expect(failed.status).toBe("failed");

    const afterFail = computeRefundSummary(order, [failed]);
    expect(afterFail.remainingCapPaise).toBe(53405);

    const retried = await repo.createRefund({
      order,
      amountPaise: failed.amountPaise,
      reasonCode: failed.reasonCode,
      note: "Retry after timeout",
      idempotencyKey: "idem-retry-2",
      retriedFromRefundId: failed.refundId,
    });

    expect(retried.refundId).not.toBe(failed.refundId);
    expect(retried.retriedFromRefundId).toBe(failed.refundId);

    const all = await repo.listForOrder(order.orderId);
    expect(all).toHaveLength(2);
    expect(all.find((r) => r.refundId === failed.refundId)?.status).toBe("failed");
  });
});

describe("COD mark-paid & post-AWB/RTO guardrails", () => {
  it("rejects empty UTR reference with 400 for authenticated admin", async () => {
    vi.doMock("@/lib/admin-auth", () => ({
      requireAdmin: async () => null,
    }));
    vi.resetModules();
    const { POST } = await import(
      "@/app/api/v1/admin/orders/[id]/refunds/[refundId]/mark-paid/route"
    );
    const req = new NextRequest(
      "http://localhost/api/v1/admin/orders/ord-cod/refunds/rfnd-1/mark-paid",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payoutMethod: "upi", utrReference: "   " }),
      }
    );
    const res = await POST(req, {
      params: Promise.resolve({ id: "ord-cod", refundId: "rfnd-1" }),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error.code).toBe("VALIDATION_FAILED");
    vi.doUnmock("@/lib/admin-auth");
  });
});
