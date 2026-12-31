export type RefundStatus =
  | "initiated"
  | "processing"
  | "processed"
  | "failed"
  | "rejected";

export type RefundReasonCode =
  | "cancelled_order"
  | "late_capture"
  | "customer_return"
  | "damaged_defective"
  | "partial_adjustment"
  | "other";

export const REFUND_REASONS: Array<{ value: RefundReasonCode; label: string }> = [
  { value: "cancelled_order", label: "Cancelled prepaid order" },
  { value: "late_capture", label: "Late capture after expiry" },
  { value: "customer_return", label: "Customer return (QC passed)" },
  { value: "damaged_defective", label: "Damaged / defective item" },
  { value: "partial_adjustment", label: "Partial price adjustment" },
  { value: "other", label: "Other" },
];

export interface RefundRecord {
  refundId: string;
  orderId: string;
  orderNumber: string;
  gateway: "razorpay" | "cod";
  gatewayRefundId: string | null;
  amountPaise: number;
  amount: string; // decimal INR string e.g. "534.05"
  status: RefundStatus;
  reasonCode: RefundReasonCode;
  note: string | null;
  rejectionReason?: string | null;
  payoutMethod?: "upi" | "bank_transfer" | null;
  utrReference?: string | null;
  payoutDetailsMasked?: string | null;
  idempotencyKey: string;
  restockItems?: boolean;
  approvedAt: string | null;
  processedAt: string | null;
  failureReason?: string | null;
  retriedFromRefundId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RefundSummary {
  orderTotalPaise: number;
  shippingFeePaise: number;
  processedPaise: number;
  processingPaise: number;
  initiatedPaise: number;
  failedPaise: number;
  /** Remaining amount not yet processed (for display / payment_status) */
  remainingUnrefundedPaise: number;
  /** Remaining cap available for creating a NEW refund row */
  remainingCapPaise: number;
  pendingRefundCount: number;
  mode: "mock" | "live";
}

export function paiseToInr(paise: number): string {
  return (paise / 100).toFixed(2);
}

export function inrToPaise(amount: string | number): number {
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}
