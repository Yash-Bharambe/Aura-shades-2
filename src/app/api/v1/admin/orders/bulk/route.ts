import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { restockOrderItemsOnce } from "@/lib/repos/order-stock";
import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";
import { couponRepo } from "@/lib/repos/coupons";
import { ordersRepo, type OrderAuditEvent, type StoredOrder } from "@/lib/repos/orders";

type BulkAction = "confirm" | "pack" | "ship" | "cancel";

interface BulkOutcome {
  orderId: string;
  orderNumber: string;
  success: boolean;
  message: string;
}

async function completeCancelRestock(order: StoredOrder): Promise<StoredOrder> {
  await restockOrderItemsOnce(order, "cancel");
  const current = await ordersRepo.findById(order.orderId);
  if (!current) throw new Error("Order disappeared while restock was pending.");
  if (current.restockStatus === "completed") return current;
  const timestamp = new Date().toISOString();
  const event: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp,
    action: "cancel_restock_completed",
    note:
      order.stockReservationStatus === "legacy_unreserved"
        ? "Legacy unreserved order cancelled; stock was unchanged."
        : "Cancelled order reservation released.",
    actor: "admin",
  };
  const update = await ordersRepo.updateIfUnchanged(
    current.orderId,
    current.updatedAt,
    {
      restockStatus: "completed",
      restockedAt: timestamp,
      statusHistory: [...(current.statusHistory ?? []), event],
    }
  );
  if (update.status !== "updated") {
    throw new Error("Order changed while inventory was being restocked.");
  }
  return update.order;
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  await expireOrdersAndReleaseCoupons();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid JSON payload." } },
      { status: 400 }
    );
  }

  const orderIds = Array.isArray(body.orderIds)
    ? Array.from(new Set(body.orderIds.map(String)))
    : [];
  const action = String(body.action ?? "");
  const cancelReason = String(body.cancelReason ?? "").trim();
  const expectedVersions =
    body.expectedVersions &&
    typeof body.expectedVersions === "object" &&
    !Array.isArray(body.expectedVersions)
      ? (body.expectedVersions as Record<string, unknown>)
      : {};
  const shipments =
    body.shipments &&
    typeof body.shipments === "object" &&
    !Array.isArray(body.shipments)
      ? (body.shipments as Record<string, unknown>)
      : {};

  if (!["confirm", "pack", "ship", "cancel"].includes(action)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Unsupported bulk action." } },
      { status: 400 }
    );
  }
  if (orderIds.length === 0) {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Select at least one order." } },
      { status: 400 }
    );
  }
  if (action === "cancel" && !cancelReason) {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Cancellation reason is required." } },
      { status: 400 }
    );
  }

  const results: BulkOutcome[] = [];
  const updatedOrders: StoredOrder[] = [];

  for (const id of orderIds) {
    const order = await ordersRepo.findById(id);
    if (!order) {
      results.push({
        orderId: id,
        orderNumber: id,
        success: false,
        message: "Order not found.",
      });
      continue;
    }

    const expectedUpdatedAt = expectedVersions[id];
    if (typeof expectedUpdatedAt !== "string" || !expectedUpdatedAt) {
      results.push({
        orderId: id,
        orderNumber: order.orderNumber,
        success: false,
        message: "Order version missing. Refresh and retry.",
      });
      continue;
    }

    if (
      action === "cancel" &&
      order.orderStatus === "cancelled" &&
      order.restockStatus === "pending"
    ) {
      if (order.updatedAt !== expectedUpdatedAt) {
        results.push({
          orderId: id,
          orderNumber: order.orderNumber,
          success: false,
          message: "Changed by another staff member. Refresh and retry.",
        });
        continue;
      }
      try {
        await couponRepo.releaseForOrder(order.orderId);
        const updated = await completeCancelRestock(order);
        updatedOrders.push(updated);
        results.push({
          orderId: id,
          orderNumber: order.orderNumber,
          success: true,
          message: "Pending restock completed.",
        });
      } catch (error) {
        results.push({
          orderId: id,
          orderNumber: order.orderNumber,
          success: false,
          message:
            error instanceof Error ? error.message : "Restock remains pending.",
        });
      }
      continue;
    }

    let nextStatus: StoredOrder["orderStatus"] | null = null;
    let failureReason = "";
    const patch: Partial<StoredOrder> = {};
    if (action === "confirm") {
      if (order.orderStatus !== "pending_payment") {
        failureReason = "Order is no longer awaiting confirmation.";
      } else if (
        order.paymentMethod === "prepaid" &&
        order.paymentStatus !== "paid"
      ) {
        failureReason = "Razorpay payment has not been captured.";
      } else if (
        order.paymentMethod === "cod" &&
        order.codVerification?.result !== "verified"
      ) {
        failureReason = "COD phone/message verification is required.";
      } else {
        nextStatus = "confirmed";
      }
    } else if (action === "pack") {
      if (order.orderStatus === "confirmed") nextStatus = "packed";
      else failureReason = "Only confirmed orders can be packed.";
    } else if (action === "ship") {
      if (order.orderStatus !== "packed") {
        failureReason = "Only packed orders can be booked for shipment.";
      } else {
        const booking = shipments[id];
        const bookingRecord =
          booking && typeof booking === "object" && !Array.isArray(booking)
            ? (booking as Record<string, unknown>)
            : {};
        const courierName = String(bookingRecord.courierName ?? "").trim();
        const awbNumber = String(bookingRecord.awbNumber ?? "").trim();
        if (!courierName || !awbNumber) {
          failureReason = "Courier name and AWB are required.";
        } else if (courierName.toLowerCase() !== "shiprocket") {
          failureReason = "Only Shiprocket shipments are supported.";
        } else {
          nextStatus = "shipped";
          patch.courierName = "Shiprocket";
          patch.awbNumber = awbNumber;
          patch.trackingUrl =
            String(bookingRecord.trackingUrl ?? "").trim() || null;
          patch.shipmentStatus = "packed";
        }
      }
    } else if (action === "cancel") {
      if (["pending_payment", "confirmed", "packed"].includes(order.orderStatus)) {
        nextStatus = "cancelled";
      } else {
        failureReason = "This order cannot be cancelled from its current status.";
      }
    }

    if (!nextStatus) {
      results.push({
        orderId: id,
        orderNumber: order.orderNumber,
        success: false,
        message: failureReason,
      });
      continue;
    }

    const timestamp = new Date().toISOString();
    patch.orderStatus = action === "ship" ? "packed" : nextStatus;
    if (action === "cancel") {
      patch.cancelReason = cancelReason;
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
    }
    const event: OrderAuditEvent = {
      eventId: randomUUID(),
      timestamp,
      action: `bulk_${action}`,
      fromStatus: order.orderStatus,
      toStatus: action === "ship" ? "packed" : nextStatus,
      note:
        action === "cancel"
          ? `Bulk cancel · Reason: ${cancelReason} · ${
              order.stockReservationStatus === "legacy_unreserved"
                ? "legacy stock unchanged"
                : "reserved stock release queued"
            }`
          : action === "ship"
          ? `Shiprocket shipment booked; stock remains reserved until pickup · AWB ${String(patch.awbNumber)}`
          : `Bulk ${action}`,
      actor: "admin",
    };
    patch.statusHistory = [...(order.statusHistory ?? []), event];
    const update = await ordersRepo.updateIfUnchanged(
      order.orderId,
      expectedUpdatedAt,
      patch
    );
    if (update.status !== "updated") {
      results.push({
        orderId: id,
        orderNumber: order.orderNumber,
        success: false,
        message:
          update.status === "conflict"
            ? "Changed by another staff member. Refresh and retry."
            : "Order not found.",
      });
      continue;
    }

    if (action === "cancel") {
      try {
        await couponRepo.releaseForOrder(update.order.orderId);
      } catch (error) {
        updatedOrders.push(update.order);
        results.push({
          orderId: id,
          orderNumber: order.orderNumber,
          success: false,
          message:
            error instanceof Error
              ? `Cancelled; coupon release pending: ${error.message}`
              : "Cancelled; coupon release pending.",
        });
        continue;
      }
      if (update.order.stockReservationStatus === "legacy_unreserved") {
        updatedOrders.push(update.order);
        results.push({
          orderId: id,
          orderNumber: order.orderNumber,
          success: true,
          message: "Cancelled; no legacy stock reservation existed, so inventory was unchanged.",
        });
        continue;
      }
      try {
        const updated = await completeCancelRestock(update.order);
        updatedOrders.push(updated);
        results.push({
          orderId: id,
          orderNumber: order.orderNumber,
          success: true,
          message: "Cancelled and restocked.",
        });
      } catch (error) {
        updatedOrders.push(update.order);
        results.push({
          orderId: id,
          orderNumber: order.orderNumber,
          success: false,
          message:
            error instanceof Error
              ? `Cancelled; restock pending: ${error.message}`
              : "Cancelled; restock pending. Resume from order details.",
        });
      }
    } else {
      updatedOrders.push(update.order);
      results.push({
        orderId: id,
        orderNumber: order.orderNumber,
        success: true,
        message: action === "ship" ? "Shipment booked; stock remains reserved." : `Moved to ${nextStatus}.`,
      });
    }
  }

  const updatedCount = results.filter((result) => result.success).length;
  return NextResponse.json({
    updatedCount,
    failedCount: results.length - updatedCount,
    results,
    updatedOrders,
  });
}
