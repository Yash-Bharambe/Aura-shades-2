import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ordersRepo, type OrderAuditEvent } from "@/lib/repos/orders";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid JSON payload." } },
      { status: 400 }
    );
  }

  const result = body.result;
  const channel = body.channel;
  const expectedUpdatedAt =
    typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt : "";
  if (
    (result !== "verified" && result !== "failed") ||
    (channel !== "phone" && channel !== "message") ||
    !expectedUpdatedAt
  ) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: "Choose a verification result and channel, then refresh if needed.",
        },
      },
      { status: 400 }
    );
  }

  const order = await ordersRepo.findById(id);
  if (!order) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }
  if (order.paymentMethod !== "cod" || order.orderStatus !== "pending_payment") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_STATE_TRANSITION",
          message: "COD verification is only available before order confirmation.",
        },
      },
      { status: 409 }
    );
  }
  if (order.updatedAt !== expectedUpdatedAt) {
    return NextResponse.json(
      {
        error: {
          code: "ORDER_CHANGED",
          message: "Another staff member changed this order. Refresh and retry.",
        },
      },
      { status: 409 }
    );
  }

  const note = String(body.note ?? "").trim();
  const verifiedAt = new Date().toISOString();
  const event: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp: verifiedAt,
    action: `cod_verification_${result}`,
    note: `COD ${result} by ${channel}${note ? ` · ${note}` : ""}`,
    actor: "admin",
  };
  const update = await ordersRepo.updateIfUnchanged(id, expectedUpdatedAt, {
    codVerification: {
      result,
      channel,
      verifiedAt,
      verifiedBy: "admin",
      note: note || undefined,
    },
    statusHistory: [...(order.statusHistory ?? []), event],
  });

  if (update.status === "conflict") {
    return NextResponse.json(
      {
        error: {
          code: "ORDER_CHANGED",
          message: "Another staff member changed this order. Refresh and retry.",
        },
      },
      { status: 409 }
    );
  }
  if (update.status === "not_found") {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ order: update.order });
}
