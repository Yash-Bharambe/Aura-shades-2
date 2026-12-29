import { NextRequest, NextResponse } from "next/server";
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

    if (order.paymentMethod !== "cod") {
      return NextResponse.json(
        { error: { code: "INVALID_STATE_TRANSITION", message: "Not a COD order." } },
        { status: 409 }
      );
    }

    if (order.orderStatus === "confirmed") {
      return NextResponse.json({ order });
    }

    const submitted = String(body.code ?? "").trim();
    if (!order.mockCodOtp || submitted !== order.mockCodOtp) {
      return NextResponse.json(
        { error: { code: "OTP_INVALID", message: "Incorrect OTP code. Please try again." } },
        { status: 400 }
      );
    }

    const updated = await ordersRepo.update(order.orderId, {
      orderStatus: "confirmed",
      expiresAt: null,
      mockCodOtp: undefined,
    });

    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid OTP request." } },
      { status: 400 }
    );
  }
}
