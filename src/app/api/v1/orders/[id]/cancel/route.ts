import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { ordersRepo } from "@/lib/repos/orders";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  const { id } = await context.params;
  const order = await ordersRepo.findById(id);
  if (!order || order.customerId !== customer.customerId) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }
  if (!["pending_payment", "confirmed", "packed"].includes(order.orderStatus)) {
    return NextResponse.json(
      { error: { code: "INVALID_STATE_TRANSITION", message: "Order cannot be cancelled after pickup." } },
      { status: 409 }
    );
  }
  const updated = await ordersRepo.update(order.orderId, {
    orderStatus: "cancelled",
  });
  return NextResponse.json({ order: updated });
}
