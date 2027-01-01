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
    const body = (await req.json()) as Record<string, unknown>;
    const payoutMethod =
      body.payoutMethod === "bank_transfer" ? "bank_transfer" : "upi";
    const utrReference = String(body.utrReference ?? "").trim();

    if (!utrReference) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Transaction / UTR reference is required to mark COD payout paid.",
          },
        },
        { status: 400 }
      );
    }

    const existing = await refundRepo.findById(refundId);
    if (!existing || existing.orderId !== id) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Refund not found." } },
        { status: 404 }
      );
    }

    const updatedRefund = await refundRepo.transitionRefund(
      refundId,
      {
        status: "processed",
        payoutMethod,
        utrReference,
        gatewayRefundId: utrReference,
        processedAt: new Date().toISOString(),
        approvedAt: existing.approvedAt ?? new Date().toISOString(),
      },
      {
        action: "refund",
        note: `COD manual payout (${payoutMethod}) marked paid · Ref: ${utrReference}`,
      },
      ["initiated", "processing"]
    );

    const order = await syncOrderAfterRefunds(
      id,
      "cod_refund_paid",
      `COD manual refund ₹${updatedRefund.amount} paid via ${payoutMethod} (Ref: ${utrReference}).`
    );
    const refunds = await refundRepo.listForOrder(id);

    return NextResponse.json({
      refund: updatedRefund,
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
      { error: { code: "INTERNAL", message: "Could not mark COD payout paid." } },
      { status: 500 }
    );
  }
}
