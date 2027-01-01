import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { syncOrderAfterRefunds } from "@/lib/admin/refund-service";
import {
  RefundRepoError,
  computeRefundSummary,
  refundRepo,
} from "@/lib/repos/refunds";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; refundId: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id, refundId } = await context.params;
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const reason = String(body.reason ?? "").trim();
    if (!reason) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Rejection reason is required.",
          },
        },
        { status: 400 }
      );
    }

    const refund = await refundRepo.transitionRefund(
      refundId,
      { status: "rejected", rejectionReason: reason },
      { action: "reject", note: `Rejected refund task: ${reason}` },
      ["initiated"]
    );

    const order = await syncOrderAfterRefunds(
      id,
      "refund_rejected",
      `Refund task ₹${refund.amount} rejected: ${reason}`
    );
    const refunds = await refundRepo.listForOrder(id);
    return NextResponse.json({
      refund,
      order,
      summary: order ? computeRefundSummary(order, refunds) : null,
    });
  } catch (error) {
    if (error instanceof RefundRepoError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.httpStatus }
      );
    }
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not reject refund task." } },
      { status: 500 }
    );
  }
}
