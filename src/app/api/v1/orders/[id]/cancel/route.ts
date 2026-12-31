import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCurrentCustomer } from "@/lib/auth";
import { releaseOrderReservation } from "@/lib/repos/order-stock";
import { couponRepo } from "@/lib/repos/coupons";
import { ordersRepo, type StoredOrder } from "@/lib/repos/orders";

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
  const reason = "customer_request";
  const update = await ordersRepo.updateIfUnchanged(order.orderId, order.updatedAt, {
    orderStatus: "cancelled",
    cancelReason: reason,
    paymentStatus:
      order.paymentMethod === "prepaid" && order.paymentStatus === "pending"
        ? "failed"
        : order.paymentStatus,
    refundReviewRequired:
      order.paymentMethod === "prepaid" && order.paymentStatus === "paid"
        ? true
        : order.refundReviewRequired,
    refundStatus:
      order.paymentMethod === "prepaid" && order.paymentStatus === "paid"
        ? "pending"
        : order.refundStatus,
    statusHistory: [
      ...(order.statusHistory ?? []),
      {
        eventId: randomUUID(),
        timestamp: new Date().toISOString(),
        action: "customer_cancelled",
        fromStatus: order.orderStatus,
        toStatus: "cancelled",
        note: reason,
        actor: "system" as const,
      },
    ],
  });
  if (update.status !== "updated") {
    return NextResponse.json(
      { error: { code: "ORDER_CHANGED", message: "Order changed. Refresh and retry." } },
      { status: 409 }
    );
  }
  let released: StoredOrder;
  try {
    released = await releaseOrderReservation(update.order);
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "STOCK_RELEASE_PENDING",
          message:
            error instanceof Error
              ? error.message
              : "Order cancelled; stock release needs an admin retry.",
        },
        order: update.order,
      },
      { status: 503 }
    );
  }
  try {
    await couponRepo.releaseForOrder(update.order.orderId);
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          code: "COUPON_RELEASE_PENDING",
          message:
            error instanceof Error
              ? error.message
              : "Order cancelled; coupon release needs an admin retry.",
        },
        order: released,
      },
      { status: 503 }
    );
  }
  return NextResponse.json({ order: released });
}
