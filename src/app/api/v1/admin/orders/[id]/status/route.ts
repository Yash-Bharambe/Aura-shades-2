import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { restockOrderItemsOnce } from "@/lib/repos/order-stock";
import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";
import { couponRepo } from "@/lib/repos/coupons";
import { ordersRepo, type OrderAuditEvent, type StoredOrder } from "@/lib/repos/orders";

const ALLOWED: Record<string, StoredOrder["orderStatus"][]> = {
  pending_payment: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: [],
  delivered: ["returned"],
};

function conflict(message: string, code = "ORDER_CHANGED") {
  return NextResponse.json(
    { error: { code, message } },
    { status: 409 }
  );
}

async function completeCancellationRestock(order: StoredOrder) {
  await restockOrderItemsOnce(order, "cancel");

  const current = await ordersRepo.findById(order.orderId);
  if (!current || current.restockStatus !== "pending") return current;
  const event: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp: new Date().toISOString(),
    action: "cancel_restock_completed",
    note:
      order.stockReservationStatus === "legacy_unreserved"
        ? "Legacy unreserved order cancelled; stock was unchanged."
        : "Cancelled order reservation released.",
    actor: "admin",
  };
  const result = await ordersRepo.updateIfUnchanged(
    current.orderId,
    current.updatedAt,
    {
      restockStatus: "completed",
      restockedAt: new Date().toISOString(),
      statusHistory: [...(current.statusHistory ?? []), event],
    }
  );
  return result.status === "updated" ? result.order : null;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  await expireOrdersAndReleaseCoupons();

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

  const expectedUpdatedAt =
    typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt : "";
  if (!expectedUpdatedAt) {
    return NextResponse.json(
      {
        error: {
          code: "EXPECTED_VERSION_REQUIRED",
          message: "Refresh this order before applying an update.",
        },
      },
      { status: 428 }
    );
  }

  const rawStatus = typeof body.status === "string" ? body.status : "";
  const validStatuses = new Set<StoredOrder["orderStatus"]>([
    "pending_payment",
    "confirmed",
    "packed",
    "shipped",
    "delivered",
    "cancelled",
    "returned",
  ]);
  if (!validStatuses.has(rawStatus as StoredOrder["orderStatus"])) {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Unknown order status." } },
      { status: 400 }
    );
  }
  const nextStatus = rawStatus as StoredOrder["orderStatus"];

  const order = await ordersRepo.findById(id);
  if (!order) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }

  if (
    order.orderStatus === "cancelled" &&
    nextStatus === "cancelled" &&
    order.restockStatus === "pending"
  ) {
    if (order.updatedAt !== expectedUpdatedAt) {
      return conflict("Another staff member changed this order. Refresh and retry.");
    }
    try {
      await couponRepo.releaseForOrder(order.orderId);
      const updated = await completeCancellationRestock(order);
      if (!updated) {
        return conflict("Order changed while inventory was being restocked.");
      }
      return NextResponse.json({ order: updated, resumed: true });
    } catch (error) {
      return NextResponse.json(
        {
          error: {
            code: "RESTOCK_PENDING",
            message:
              error instanceof Error
                ? error.message
                : "Restock is incomplete. Retry to safely resume it.",
          },
        },
        { status: 503 }
      );
    }
  }

  const allowedNext = ALLOWED[order.orderStatus] ?? [];
  if (!allowedNext.includes(nextStatus)) {
    return conflict(
      `Cannot move order from ${order.orderStatus} to ${nextStatus}.`,
      "INVALID_STATE_TRANSITION"
    );
  }

  if (nextStatus === "confirmed" && order.orderStatus === "pending_payment") {
    if (
      order.paymentMethod === "prepaid" &&
      order.paymentStatus !== "paid"
    ) {
      return conflict(
        "Razorpay payment must be captured before a prepaid order can be confirmed.",
        "PAYMENT_CAPTURE_REQUIRED"
      );
    }
    if (
      order.paymentMethod === "cod" &&
      order.codVerification?.result !== "verified"
    ) {
      return conflict(
        "Verify the COD order by phone or message before confirming it.",
        "COD_VERIFICATION_REQUIRED"
      );
    }
  }

  if (nextStatus === "cancelled" && !String(body.cancelReason ?? "").trim()) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: "Please select a cancellation reason.",
        },
      },
      { status: 400 }
    );
  }

  const bookingShipment = nextStatus === "shipped";
  if (
    bookingShipment &&
    (order.orderStatus !== "packed" || order.awbNumber || order.shipmentStatus)
  ) {
    return conflict(
      "This order must be packed and not already booked before creating a shipment.",
      "INVALID_STATE_TRANSITION"
    );
  }

  const patch: Partial<StoredOrder> = {
    orderStatus: bookingShipment ? "packed" : nextStatus,
  };
  let auditNote = String(body.note ?? "").trim() || undefined;

  if (nextStatus === "shipped") {
    const courierName = String(body.courierName ?? "").trim();
    const awbNumber = String(body.awbNumber ?? "").trim();
    if (!courierName || !awbNumber) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Courier name and AWB are required before shipment booking.",
          },
        },
        { status: 400 }
      );
    }
    if (courierName.toLowerCase() !== "shiprocket") {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Only Shiprocket shipments are supported.",
          },
        },
        { status: 400 }
      );
    }
    patch.courierName = "Shiprocket";
    patch.awbNumber = awbNumber;
    patch.trackingUrl = String(body.trackingUrl ?? "").trim() || null;
    patch.shipmentStatus = "packed";
    patch.notifyCustomerOnShip = Boolean(body.notifyCustomer);
    auditNote = `Shiprocket shipment booked; stock remains reserved until pickup · AWB ${awbNumber}`;
  }

  if (nextStatus === "delivered" && order.paymentMethod === "cod") {
    patch.paymentStatus = "paid";
    auditNote = auditNote || "COD collected on delivery; payment marked paid.";
  }

  if (nextStatus === "returned") {
    auditNote = auditNote || "Marked RTO / return for inspection.";
  }

  if (nextStatus === "cancelled") {
    patch.cancelReason = String(body.cancelReason).trim();
    if (order.awbNumber || order.shipmentStatus === "packed") {
      patch.shipmentStatus = "cancelled";
    }
    if (
      order.paymentMethod === "prepaid" &&
      order.paymentStatus === "pending"
    ) {
      patch.paymentStatus = "failed";
    }
    if (order.paymentMethod === "prepaid" && order.paymentStatus === "paid") {
      patch.refundReviewRequired = true;
      patch.refundStatus = "pending";
    }
    if (order.stockReservationStatus !== "legacy_unreserved") {
      patch.restockStatus = "pending";
    }
    auditNote = [
      `Reason: ${patch.cancelReason}`,
      patch.refundStatus ? "Refund task opened" : null,
      order.stockReservationStatus === "legacy_unreserved"
        ? "Legacy order had no reservation; stock unchanged"
        : "Reserved stock release queued",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  const event: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp: new Date().toISOString(),
    action: bookingShipment ? "shipment_booked" : `status_${nextStatus}`,
    fromStatus: order.orderStatus,
    toStatus: bookingShipment ? "packed" : nextStatus,
    note: auditNote,
    actor: "admin",
  };
  patch.statusHistory = [...(order.statusHistory ?? []), event];

  const result = await ordersRepo.updateIfUnchanged(
    order.orderId,
    expectedUpdatedAt,
    patch
  );
  if (result.status === "not_found") {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }
  if (result.status === "conflict") {
    return conflict("Another staff member changed this order. Refresh and retry.");
  }

  if (nextStatus === "cancelled") {
    try {
      await couponRepo.releaseForOrder(result.order.orderId);
    } catch (error) {
      return NextResponse.json(
        {
          error: {
            code: "COUPON_RELEASE_PENDING",
            message:
              error instanceof Error
                ? error.message
                : "Coupon release needs an admin retry.",
          },
          order: result.order,
        },
        { status: 503 }
      );
    }
  }

  if (result.order.restockStatus === "pending") {
    try {
      const updated = await completeCancellationRestock(result.order);
      if (!updated) {
        return conflict("Order changed while inventory was being restocked.");
      }
      return NextResponse.json({ order: updated });
    } catch (error) {
      return NextResponse.json(
        {
          error: {
            code: "RESTOCK_PENDING",
            message:
              error instanceof Error
                ? error.message
                : "Restock is incomplete. Retry to safely resume it.",
          },
        },
        { status: 503 }
      );
    }
  }

  return NextResponse.json({ order: result.order });
}
