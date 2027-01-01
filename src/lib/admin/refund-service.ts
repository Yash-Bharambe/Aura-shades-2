import { randomUUID } from "node:crypto";
import { refundExecutor } from "@/lib/adapters/refunds";
import { ordersRepo, type StoredOrder } from "@/lib/repos/orders";
import {
  RefundRepoError,
  computeRefundSummary,
  getRefundMode,
  inrToPaise,
  paiseToInr,
  refundRepo,
  type RefundReasonCode,
  type RefundRecord,
} from "@/lib/repos/refunds";

export function isRefundEligiblePrepaidOrder(order: StoredOrder): boolean {
  return (
    order.paymentMethod === "prepaid" &&
    (order.paymentStatus === "paid" ||
      order.paymentStatus === "partially_refunded")
  );
}

/**
 * Ensures an existing flagged order like AS-100003 (cancelled + paid + refundStatus pending)
 * has a real `initiated` refund row when opened in the Refunds tab.
 */
export async function ensureOrderRefundTask(
  order: StoredOrder
): Promise<RefundRecord[]> {
  const existing = await refundRepo.listForOrder(order.orderId);
  if (
    existing.length === 0 &&
    order.paymentMethod === "prepaid" &&
    (order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded") &&
    (order.refundReviewRequired ||
      order.refundStatus === "pending" ||
      order.orderStatus === "cancelled")
  ) {
    const amountPaise = inrToPaise(order.totalAmount);
    if (amountPaise > 0) {
      await refundRepo.createRefund({
        order,
        amountPaise,
        reasonCode:
          order.cancelReason === "checkout_expired"
            ? "late_capture"
            : "cancelled_order",
        note: "Auto-created from refund review task.",
        idempotencyKey: `auto-task-${order.orderId}`,
        actorType: "system",
      });
      return refundRepo.listForOrder(order.orderId);
    }
  }
  return existing;
}

export async function syncOrderAfterRefunds(
  orderId: string,
  auditAction: string,
  auditNote: string
): Promise<StoredOrder | null> {
  const order = await ordersRepo.findById(orderId);
  if (!order) return null;

  const refunds = await refundRepo.listForOrder(orderId);
  const summary = computeRefundSummary(order, refunds);

  let nextPaymentStatus = order.paymentStatus;
  let nextRefundStatus: StoredOrder["refundStatus"] = order.refundStatus;
  let nextRefundReviewRequired = order.refundReviewRequired;

  if (summary.processedPaise >= summary.orderTotalPaise && summary.orderTotalPaise > 0) {
    if (order.paymentMethod === "prepaid") {
      nextPaymentStatus = "refunded";
    }
    nextRefundStatus = "completed";
    nextRefundReviewRequired = false;
  } else if (summary.processedPaise > 0) {
    if (order.paymentMethod === "prepaid") {
      nextPaymentStatus = "partially_refunded";
    }
    nextRefundStatus =
      summary.initiatedPaise > 0
        ? "pending"
        : summary.processingPaise > 0
        ? "processing"
        : "completed";
    nextRefundReviewRequired = summary.initiatedPaise > 0 || summary.processingPaise > 0;
  } else if (summary.processingPaise > 0) {
    nextRefundStatus = "processing";
    nextRefundReviewRequired = true;
  } else if (summary.initiatedPaise > 0) {
    nextRefundStatus = "pending";
    nextRefundReviewRequired = true;
  } else if (summary.failedPaise > 0) {
    nextRefundStatus = "failed";
    nextRefundReviewRequired = true;
  } else {
    nextRefundStatus = undefined;
    nextRefundReviewRequired = false;
  }

  return ordersRepo.update(orderId, {
    paymentStatus: nextPaymentStatus,
    refundStatus: nextRefundStatus,
    refundReviewRequired: nextRefundReviewRequired,
    statusHistory: [
      ...(order.statusHistory ?? []),
      {
        eventId: randomUUID(),
        timestamp: new Date().toISOString(),
        action: auditAction,
        note: auditNote,
        actor: "admin",
      },
    ],
  });
}

export async function approveAndExecuteRefund(input: {
  orderId: string;
  refundId: string;
  simulateFailure?: boolean;
}): Promise<{ order: StoredOrder; refund: RefundRecord; summary: ReturnType<typeof computeRefundSummary> }> {
  const order = await ordersRepo.findById(input.orderId);
  if (!order) {
    throw new RefundRepoError("NOT_FOUND", "Order not found.", 404);
  }

  const now = new Date().toISOString();
  // Step 1: lock & transition initiated -> processing (approved_at = now)
  const approved = await refundRepo.transitionRefund(
    input.refundId,
    { status: "processing", approvedAt: now },
    {
      action: "approve",
      note: `Approved refund of ₹${(await refundRepo.findById(input.refundId))?.amount ?? "0.00"}`,
    },
    ["initiated"]
  );

  // Step 2: execute outside lock
  const result = await refundExecutor.executeRefund(approved, order, {
    simulateFailure: input.simulateFailure,
  });

  // Step 3: finalize refund row
  const finalized =
    result.status === "processed"
      ? await refundRepo.transitionRefund(
          approved.refundId,
          {
            status: "processed",
            gatewayRefundId: result.gatewayRefundId,
            processedAt: new Date().toISOString(),
            failureReason: null,
          },
          {
            action: "refund",
            note: `Refund processed (${result.gatewayRefundId ?? getRefundMode()}).`,
          },
          ["processing"]
        )
      : result.status === "failed"
      ? await refundRepo.transitionRefund(
          approved.refundId,
          {
            status: "failed",
            failureReason: result.failureReason ?? "Refund failed.",
          },
          {
            action: "fail",
            note: result.failureReason ?? "Refund execution failed.",
          },
          ["processing"]
        )
      : await refundRepo.transitionRefund(
          approved.refundId,
          {
            status: "processing",
            gatewayRefundId: result.gatewayRefundId,
          },
          {
            action: "approve",
            note: "Submitted to Razorpay; awaiting webhook confirmation.",
          },
          ["processing"]
        );

  // Step 4: sync parent order
  const updatedOrder =
    (await syncOrderAfterRefunds(
      order.orderId,
      finalized.status === "processed"
        ? "refund_processed"
        : finalized.status === "failed"
        ? "refund_failed"
        : "refund_processing",
      finalized.status === "processed"
        ? `Refund ₹${finalized.amount} processed (${finalized.gatewayRefundId ?? "mock"}).`
        : finalized.status === "failed"
        ? `Refund ₹${finalized.amount} failed: ${finalized.failureReason ?? "gateway error"}.`
        : `Refund ₹${finalized.amount} submitted (${finalized.gatewayRefundId ?? "pending"}).`
    )) ?? order;

  const allRefunds = await refundRepo.listForOrder(order.orderId);
  return {
    order: updatedOrder,
    refund: finalized,
    summary: computeRefundSummary(updatedOrder, allRefunds),
  };
}

export async function initiateNewRefund(input: {
  orderId: string;
  mode: "full" | "partial";
  amount?: number;
  reasonCode: RefundReasonCode;
  note?: string;
  idempotencyKey: string;
  restockItems?: boolean;
}) {
  const order = await ordersRepo.findById(input.orderId);
  if (!order) {
    throw new RefundRepoError("NOT_FOUND", "Order not found.", 404);
  }

  const existing = await refundRepo.listForOrder(order.orderId);
  const summary = computeRefundSummary(order, existing);

  const amountPaise =
    input.mode === "full"
      ? summary.remainingCapPaise
      : inrToPaise(input.amount ?? 0);

  if (amountPaise <= 0) {
    throw new RefundRepoError(
      "VALIDATION_FAILED",
      "Refund amount must be greater than ₹0.00.",
      400
    );
  }
  if (amountPaise > summary.remainingCapPaise) {
    throw new RefundRepoError(
      "REFUND_CAP_EXCEEDED",
      `Refund amount ₹${paiseToInr(amountPaise)} exceeds remaining refundable cap ₹${paiseToInr(summary.remainingCapPaise)}.`,
      409
    );
  }

  const refund = await refundRepo.createRefund({
    order,
    amountPaise,
    reasonCode: input.reasonCode,
    note: input.note,
    idempotencyKey: input.idempotencyKey,
    restockItems: input.restockItems,
  });

  const updatedOrder =
    (await syncOrderAfterRefunds(
      order.orderId,
      "refund_initiated",
      `Refund ₹${refund.amount} initiated (${input.reasonCode}).`
    )) ?? order;

  const allRefunds = await refundRepo.listForOrder(order.orderId);
  return {
    order: updatedOrder,
    refund,
    summary: computeRefundSummary(updatedOrder, allRefunds),
  };
}
