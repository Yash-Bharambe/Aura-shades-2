import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  ensureOrderRefundTask,
  initiateNewRefund,
} from "@/lib/admin/refund-service";
import { ordersRepo } from "@/lib/repos/orders";
import {
  RefundRepoError,
  computeRefundSummary,
  getRefundMode,
  hashRequestPayload,
  refundRepo,
  type RefundReasonCode,
} from "@/lib/repos/refunds";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  const order = await ordersRepo.findById(id);
  if (!order) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }

  const refunds = await ensureOrderRefundTask(order);
  const auditLogs = await refundRepo.listAuditLogsForOrder(order.orderId);
  const summary = computeRefundSummary(order, refunds);

  return NextResponse.json({
    refunds,
    summary,
    auditLogs,
    mode: getRefundMode(),
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const idempotencyKey =
      req.headers.get("Idempotency-Key")?.trim() ||
      String(body.idempotencyKey ?? "").trim() ||
      randomUUID();
    const requestHash = hashRequestPayload({
      orderId: id,
      mode: body.mode,
      amount: body.amount,
      reasonCode: body.reasonCode,
      note: body.note,
    });

    const cached = await refundRepo.checkIdempotency(
      `refund:create:${id}`,
      idempotencyKey,
      requestHash
    );
    if (cached) {
      return NextResponse.json(cached.responseBody, {
        status: cached.statusCode,
      });
    }

    const result = await initiateNewRefund({
      orderId: id,
      mode: body.mode === "partial" ? "partial" : "full",
      amount:
        body.amount !== undefined && body.amount !== ""
          ? Number(body.amount)
          : undefined,
      reasonCode: (body.reasonCode as RefundReasonCode) ?? "cancelled_order",
      note: body.note ? String(body.note) : undefined,
      idempotencyKey,
      restockItems: Boolean(body.restockItems),
    });

    await refundRepo.saveIdempotency(
      `refund:create:${id}`,
      idempotencyKey,
      requestHash,
      201,
      result as unknown as Record<string, unknown>
    );

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof RefundRepoError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.httpStatus }
      );
    }
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not initiate refund." } },
      { status: 500 }
    );
  }
}
