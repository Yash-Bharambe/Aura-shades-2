import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { commitOrderReservation } from "@/lib/repos/order-stock";
import { couponRepo } from "@/lib/repos/coupons";
import {
  ordersRepo,
  type OrderAuditEvent,
  type ShipmentActionStatus,
  type ShipmentStatus,
} from "@/lib/repos/orders";

const VALID_ACTIONS = new Set<ShipmentActionStatus>([
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "ndr",
  "delivered",
  "rto_initiated",
  "rto_delivered",
]);

function invalidTransition(message: string) {
  return NextResponse.json(
    { error: { code: "INVALID_STATE_TRANSITION", message } },
    { status: 409 }
  );
}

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

  const next = body.status;
  const expectedUpdatedAt =
    typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt : "";
  if (
    typeof next !== "string" ||
    !VALID_ACTIONS.has(next as ShipmentActionStatus) ||
    !expectedUpdatedAt
  ) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: "Choose a valid shipment status and refresh if needed.",
        },
      },
      { status: 400 }
    );
  }

  let order = await ordersRepo.findById(id);
  if (!order) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }
  if (
    body.status === "picked_up" &&
    ["shipped", "delivered", "returned"].includes(order.orderStatus) &&
    ["picked_up", "in_transit", "out_for_delivery", "delivered", "rto_initiated", "rto_delivered"].includes(
      order.shipmentStatus ?? ""
    )
  ) {
    await couponRepo.consumeForOrder(order.orderId);
    return NextResponse.json({ order });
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
  if (!order.awbNumber || !order.courierName) {
    return invalidTransition("Book the Shiprocket shipment before updating it.");
  }

  const action = next as ShipmentActionStatus;
  if (action === "picked_up") {
    if (
      order.orderStatus !== "packed" ||
      order.shipmentStatus !== "packed"
    ) {
      return invalidTransition("Only a booked shipment can be marked picked up.");
    }
    try {
      await commitOrderReservation(order);
    } catch (error) {
      return NextResponse.json(
        {
          error: {
            code: "STOCK_COMMIT_PENDING",
            message:
              error instanceof Error
                ? error.message
                : "Pickup was not recorded because stock commit failed.",
          },
        },
        { status: 503 }
      );
    }
    order = (await ordersRepo.findById(id))!;
    const timestamp = new Date().toISOString();
    const event: OrderAuditEvent = {
      eventId: randomUUID(),
      timestamp,
      action: "courier_pickup_simulated",
      fromStatus: "packed",
      toStatus: "shipped",
      note: "Mock Shiprocket pickup recorded; reserved stock committed.",
      actor: "admin",
    };
    const update = await ordersRepo.updateIfUnchanged(order.orderId, order.updatedAt, {
      orderStatus: "shipped",
      shipmentStatus: "picked_up",
      statusHistory: [...(order.statusHistory ?? []), event],
    });
    if (update.status !== "updated") {
      const current = await ordersRepo.findById(order.orderId);
      if (
        current?.orderStatus === "shipped" &&
        current.shipmentStatus === "picked_up"
      ) {
        await couponRepo.consumeForOrder(current.orderId);
        return NextResponse.json({ order: current });
      }
      return NextResponse.json(
        {
          error: {
            code: "ORDER_CHANGED",
            message: "Stock was committed; refresh the order to resume pickup.",
          },
        },
        { status: 409 }
      );
    }
    try {
      await couponRepo.consumeForOrder(update.order.orderId);
    } catch (error) {
      return NextResponse.json(
        {
          error: {
            code: "COUPON_CONSUME_PENDING",
            message:
              error instanceof Error
                ? error.message
                : "Pickup was recorded; coupon consumption needs retry.",
          },
          order: update.order,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ order: update.order });
  }

  if (order.orderStatus !== "shipped") {
    return invalidTransition("Courier pickup must be recorded before tracking updates.");
  }

  const current = order.shipmentStatus ?? "picked_up";
  const note = String(body.note ?? "").trim();
  const hasNdr = order.shipmentException?.type === "ndr";
  const allowed =
    action === "ndr"
      ? !hasNdr && ["in_transit", "out_for_delivery"].includes(current)
      : hasNdr
      ? action === "in_transit" || action === "rto_initiated"
      : ({
          picked_up: ["in_transit"],
          in_transit: ["out_for_delivery"],
          out_for_delivery: ["delivered"],
          rto_initiated: ["rto_delivered"],
          delivered: [],
          rto_delivered: [],
          cancelled: [],
          pending: [],
          packed: [],
        } satisfies Record<ShipmentStatus, ShipmentActionStatus[]>)[
          current
        ].some((status) => status === action);
  if (!allowed) {
    return invalidTransition(`Cannot move shipment from ${current} to ${action}.`);
  }
  if (action === "ndr" && !note) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: "Add the delivery exception reason before recording NDR.",
        },
      },
      { status: 400 }
    );
  }

  const timestamp = new Date().toISOString();
  const isNdr = action === "ndr";
  const nextShipmentStatus: ShipmentStatus = isNdr
    ? current
    : (action as ShipmentStatus);
  const event: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp,
    action: isNdr ? "shipment_ndr_reported" : `shipment_status_${action}`,
    fromStatus: current,
    toStatus: isNdr ? "ndr_exception" : action,
    note: isNdr ? note : undefined,
    actor: "admin",
  };
  const patch: Parameters<typeof ordersRepo.updateIfUnchanged>[2] = {
    shipmentStatus: nextShipmentStatus,
    shipmentException: isNdr ? { type: "ndr", note, reportedAt: timestamp } : null,
    statusHistory: [...(order.statusHistory ?? []), event],
  };
  if (action === "delivered") {
    patch.orderStatus = "delivered";
    if (order.paymentMethod === "cod") patch.paymentStatus = "paid";
  }
  if (action === "rto_delivered") {
    patch.orderStatus = "returned";
    if (order.paymentMethod === "cod") patch.paymentStatus = "failed";
  }

  const update = await ordersRepo.updateIfUnchanged(
    order.orderId,
    expectedUpdatedAt,
    patch
  );
  if (update.status !== "updated") {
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
  return NextResponse.json({ order: update.order });
}
