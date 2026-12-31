import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { computeRefundSummary, refundRepo } from "@/lib/repos/refunds";
import { ordersRepo } from "@/lib/repos/orders";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string; refundId: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id, refundId } = await context.params;
  const order = await ordersRepo.findById(id);
  const refund = await refundRepo.findById(refundId);
  if (!order || !refund || refund.orderId !== id) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Refund not found." } },
      { status: 404 }
    );
  }

  const refunds = await refundRepo.listForOrder(id);
  return NextResponse.json({
    refund,
    summary: computeRefundSummary(order, refunds),
  });
}
