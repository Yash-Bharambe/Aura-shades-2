import { getRefundMode, type RefundRecord } from "@/lib/repos/refunds";
import type { StoredOrder } from "@/lib/repos/orders";

export interface RefundExecutionResult {
  status: "processed" | "processing" | "failed";
  gatewayRefundId: string | null;
  failureReason?: string;
}

export interface RefundExecutor {
  mode: "mock" | "live";
  executeRefund(
    refund: RefundRecord,
    order: StoredOrder,
    options?: { simulateFailure?: boolean }
  ): Promise<RefundExecutionResult>;
}

/**
 * Default Refund Executor:
 * - Mock mode (local JSON): generates `rfnd_mock_...` immediately and marks processed.
 * - Live mode: calls Razorpay refund API using refundId receipt/idempotency;
 *   webhooks / reconciliation finalize `processed`.
 */
export const refundExecutor: RefundExecutor = {
  get mode() {
    return getRefundMode();
  },

  async executeRefund(refund, order, options) {
    if (options?.simulateFailure) {
      return {
        status: "failed",
        gatewayRefundId: null,
        failureReason: "Simulated gateway refund failure.",
      };
    }

    if (getRefundMode() === "mock" || refund.gateway === "cod") {
      const suffix = refund.refundId.replace(/[^a-z0-9]/gi, "").slice(-10);
      return {
        status: "processed",
        gatewayRefundId: `rfnd_mock_${suffix}`,
      };
    }

    // Live Razorpay refund path
    const keyId = process.env.RAZORPAY_KEY_ID!;
    const keySecret = process.env.RAZORPAY_KEY_SECRET!;
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const paymentId = order.gatewayPaymentId;

    if (!paymentId) {
      return {
        status: "failed",
        gatewayRefundId: null,
        failureReason: "Missing Razorpay payment ID on order.",
      };
    }

    const res = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: refund.amountPaise,
          receipt: refund.refundId,
          notes: {
            orderNumber: order.orderNumber,
            reason: refund.reasonCode,
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "Razorpay refund error");
      return {
        status: "failed",
        gatewayRefundId: null,
        failureReason: errText.slice(0, 200),
      };
    }

    const data = (await res.json()) as { id?: string; status?: string };
    return {
      status: data.status === "processed" ? "processed" : "processing",
      gatewayRefundId: data.id ?? null,
    };
  },
};
