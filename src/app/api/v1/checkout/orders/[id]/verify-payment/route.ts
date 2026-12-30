import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { mockPaymentProvider } from "@/lib/adapters/mock";
import { ordersRepo, type OrderAuditEvent } from "@/lib/repos/orders";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const order = await ordersRepo.findById(id);

    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 }
      );
    }

    if (order.orderStatus === "confirmed" && order.paymentStatus === "paid") {
      return NextResponse.json({ order });
    }
    if (
      order.orderStatus !== "pending_payment" ||
      order.paymentMethod !== "prepaid"
    ) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_PAYMENT_STATE",
            message: "Payment cannot be recorded for this order state.",
          },
        },
        { status: 409 }
      );
    }

    const valid = await mockPaymentProvider.verifyCallback({
      razorpayOrderId: String(body.razorpayOrderId ?? ""),
      razorpayPaymentId: String(body.razorpayPaymentId ?? ""),
      razorpaySignature: String(body.razorpaySignature ?? ""),
    });

    if (!valid) {
      return NextResponse.json(
        {
          error: {
            code: "PAYMENT_SIGNATURE_INVALID",
            message: "Mock payment signature verification failed.",
          },
        },
        { status: 400 }
      );
    }

    const methodDetail =
      body.method === "credit_card" || body.method === "debit_card"
        ? body.method
        : "upi";
    const capturedAt = new Date().toISOString();
    const paymentEvent: OrderAuditEvent = {
      eventId: randomUUID(),
      timestamp: capturedAt,
      action: "payment_captured",
      note: `Mock Razorpay capture · ${String(body.razorpayPaymentId)}`,
      actor: "system",
    };

    const update = await ordersRepo.updateIfUnchanged(order.orderId, order.updatedAt, {
      orderStatus: "confirmed",
      paymentStatus: "paid",
      paymentMethodDetail: methodDetail,
      gatewayPaymentId: String(body.razorpayPaymentId),
      expiresAt: null,
      statusHistory: [...(order.statusHistory ?? []), paymentEvent],
    });
    if (update.status !== "updated") {
      const latest = await ordersRepo.findById(order.orderId);
      if (latest?.orderStatus === "confirmed" && latest.paymentStatus === "paid") {
        return NextResponse.json({ order: latest });
      }
      return NextResponse.json(
        {
          error: {
            code: "ORDER_CHANGED",
            message: "Order changed while payment was being verified.",
          },
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ order: update.order });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid payment payload." } },
      { status: 400 }
    );
  }
}
