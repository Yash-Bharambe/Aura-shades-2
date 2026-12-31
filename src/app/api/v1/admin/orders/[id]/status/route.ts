import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ordersRepo, type StoredOrder } from "@/lib/repos/orders";

const ALLOWED: Record<string, StoredOrder["orderStatus"][]> = {
  pending_payment: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned"],
};

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const nextStatus = String(body.status ?? "") as StoredOrder["orderStatus"];

    const order = await ordersRepo.findById(id);
    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 }
      );
    }

    const allowedNext = ALLOWED[order.orderStatus] ?? [];
    if (!allowedNext.includes(nextStatus)) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE_TRANSITION",
            message: `Cannot move order from ${order.orderStatus} to ${nextStatus}.`,
          },
        },
        { status: 409 }
      );
    }

    const patch: Partial<StoredOrder> = { orderStatus: nextStatus };
    if (nextStatus === "delivered" && order.paymentMethod === "cod") {
      patch.paymentStatus = "paid";
    }
    if (nextStatus === "cancelled" && order.paymentStatus === "pending") {
      patch.paymentStatus = "failed";
    }

    const updated = await ordersRepo.update(order.orderId, patch);
    return NextResponse.json({ order: updated });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid status update." } },
      { status: 400 }
    );
  }
}
