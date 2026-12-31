import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";
import { ordersRepo, type OrderAuditEvent } from "@/lib/repos/orders";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid OTP request." } },
      { status: 400 }
    );
  }
  await expireOrdersAndReleaseCoupons();
  const order = await ordersRepo.findById(id);

  if (!order) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }

  if (order.paymentMethod !== "cod") {
    return NextResponse.json(
      { error: { code: "INVALID_STATE_TRANSITION", message: "Not a COD order." } },
      { status: 409 }
    );
  }

  if (order.orderStatus === "confirmed") {
    return NextResponse.json({ order });
  }
  if (order.orderStatus !== "pending_payment") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_STATE_TRANSITION",
          message: "This COD order can no longer be confirmed.",
        },
      },
      { status: 409 }
    );
  }

  const submitted = String(body.code ?? "").trim();
  if (!order.mockCodOtp || submitted !== order.mockCodOtp) {
    return NextResponse.json(
      { error: { code: "OTP_INVALID", message: "Incorrect OTP code. Please try again." } },
      { status: 400 }
    );
  }

  const verifiedAt = new Date().toISOString();
  const verificationEvent: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp: verifiedAt,
    action: "cod_verification_verified",
    note: "Customer OTP verified via message (mock).",
    actor: "system",
  };
  const statusEvent: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp: verifiedAt,
    action: "status_confirmed",
    fromStatus: order.orderStatus,
    toStatus: "confirmed",
    note: "Confirmed after COD OTP verification.",
    actor: "system",
  };
  const update = await ordersRepo.updateIfUnchanged(
    order.orderId,
    order.updatedAt,
    {
      orderStatus: "confirmed",
      expiresAt: null,
      mockCodOtp: undefined,
      codVerification: {
        result: "verified",
        channel: "message",
        verifiedAt,
        verifiedBy: "system",
        note: "Customer OTP verified.",
      },
      statusHistory: [
        ...(order.statusHistory ?? []),
        verificationEvent,
        statusEvent,
      ],
    }
  );
  if (update.status !== "updated") {
    const latest = await ordersRepo.findById(order.orderId);
    if (latest?.orderStatus === "confirmed") {
      return NextResponse.json({ order: latest });
    }
    return NextResponse.json(
      {
        error: {
          code: "ORDER_CHANGED",
          message: "Order changed while COD verification was being recorded.",
        },
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ order: update.order });
}
