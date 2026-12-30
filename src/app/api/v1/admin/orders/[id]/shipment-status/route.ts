import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ordersRepo, type OrderAuditEvent, type ShipmentStatus } from "@/lib/repos/orders";

const NEXT: Record<ShipmentStatus, ShipmentStatus[]> = {
  booked: ["in_transit"],
  in_transit: ["out_for_delivery", "ndr"],
  out_for_delivery: ["delivered", "ndr"],
  ndr: ["in_transit", "rto_initiated"],
  rto_initiated: ["rto_delivered"],
  rto_delivered: [],
  delivered: [],
};

const VALID_STATUSES = new Set<ShipmentStatus>([
  "booked",
  "in_transit",
  "out_for_delivery",
  "ndr",
  "rto_initiated",
  "rto_delivered",
  "delivered",
]);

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
    !VALID_STATUSES.has(next as ShipmentStatus) ||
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

  const order = await ordersRepo.findById(id);
  if (!order) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }
  if (order.orderStatus !== "shipped" || !order.awbNumber) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_STATE_TRANSITION",
          message: "A booked shipment with an AWB is required.",
        },
      },
      { status: 409 }
    );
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

  const current = order.shipmentStatus ?? "booked";
  if (!NEXT[current].includes(next as ShipmentStatus)) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_STATE_TRANSITION",
          message: `Cannot move shipment from ${current} to ${next}.`,
        },
      },
      { status: 409 }
    );
  }

  const note = String(body.note ?? "").trim();
  if (next === "ndr" && !note) {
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
  const event: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp,
    action: `shipment_status_${next}`,
    fromStatus: current,
    toStatus: next,
    note:
      next === "ndr"
        ? note
        : undefined,
    actor: "admin",
  };
  const patch: Parameters<typeof ordersRepo.updateIfUnchanged>[2] = {
    shipmentStatus: next as ShipmentStatus,
    statusHistory: [...(order.statusHistory ?? []), event],
  };
  if (next === "delivered") {
    patch.orderStatus = "delivered";
    if (order.paymentMethod === "cod") patch.paymentStatus = "paid";
  }
  if (next === "rto_delivered") {
    patch.orderStatus = "returned";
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
