import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { syncOrderAfterRefunds } from "@/lib/admin/refund-service";
import { ordersRepo } from "@/lib/repos/orders";
import {
  RefundRepoError,
  computeRefundSummary,
  refundRepo,
} from "@/lib/repos/refunds";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string; refundId: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id, refundId } = await context.params;
  try {
    const order = await ordersRepo.findById(id);
    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 }
      );
    }
    const failed = await refundRepo.findById(refundId);
    if (!failed || failed.orderId !== id) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Refund not found." } },
        { status: 404 }
      );
    }
    if (failed.status !== "failed") {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE_TRANSITION",
            message: "Only failed refunds can be retried as a new row.",
          },
        },
        { status: 409 }
      );
    }

    // Create a NEW refund row with a fresh Idempotency-Key (never mutate failed row)
    const freshKey = randomUUID();
    const retried = await refundRepo.createRefund({
      order,
      amountPaise: failed.amountPaise,
      reasonCode: failed.reasonCode,
      note: `Retry of failed refund ${failed.refundId}`,
      idempotencyKey: freshKey,
      retriedFromRefundId: failed.refundId,
    });

    const updatedOrder = await syncOrderAfterRefunds(
      id,
      "refund_retried",
      `New refund row ₹${retried.amount} created to retry ${failed.refundId}.`
    );
    const refunds = await refundRepo.listForOrder(id);

    return NextResponse.json(
      {
        refund: retried,
        order: updatedOrder,
        summary: updatedOrder
          ? computeRefundSummary(updatedOrder, refunds)
          : null,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof RefundRepoError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.httpStatus }
      );
    }
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not retry refund." } },
      { status: 500 }
    );
  }
}
