import { NextRequest, NextResponse } from "next/server";
import { mockPaymentProvider } from "@/lib/adapters/mock";
import { ordersRepo } from "@/lib/repos/orders";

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

    const updated = await ordersRepo.update(order.orderId, {
      orderStatus: "confirmed",
      paymentStatus: "paid",
      paymentMethodDetail: methodDetail,
      gatewayPaymentId: String(body.razorpayPaymentId),
      expiresAt: null,
    });

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid payment payload." } },
      { status: 400 }
    );
  }
}
