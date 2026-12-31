import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  ordersRepo,
  type OrderAuditEvent,
  type ReturnInspection,
} from "@/lib/repos/orders";
import { restockOrderItemsOnce } from "@/lib/repos/order-stock";

async function restockInspectedReturn(orderId: string) {
  const order = await ordersRepo.findById(orderId);
  if (!order?.returnInspection || order.returnInspection.result !== "restock") {
    return order;
  }
  await restockOrderItemsOnce(
    order,
    "return",
    order.returnInspection.legacyRestockConfirmed === true
  );

  const current = await ordersRepo.findById(orderId);
  if (!current || current.returnInspection?.status !== "pending") return current;
  const timestamp = new Date().toISOString();
  const event: OrderAuditEvent = {
    eventId: randomUUID(),
    timestamp,
    action: "return_restock_completed",
    note: "Inspected return restocked.",
    actor: "admin",
  };
  const update = await ordersRepo.updateIfUnchanged(
    current.orderId,
    current.updatedAt,
    {
      restockStatus: "completed",
      restockedAt: timestamp,
      returnInspection: {
        ...current.returnInspection,
        status: "completed",
      },
      statusHistory: [...(current.statusHistory ?? []), event],
    }
  );
  return update.status === "updated" ? update.order : null;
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

  const result = body.result;
  const expectedUpdatedAt =
    typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt : "";
  if (
    (result !== "restock" && result !== "do_not_restock") ||
    !expectedUpdatedAt
  ) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: "Choose an inspection result and refresh if needed.",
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
  if (order.orderStatus !== "returned") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_STATE_TRANSITION",
          message: "Return inspection is available only for returned orders.",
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
  if (
    result === "restock" &&
    order.stockReservationStatus === "legacy_unreserved" &&
    body.confirmLegacyRestock !== true
  ) {
    return NextResponse.json(
      {
        error: {
          code: "LEGACY_UNRESERVED_RESTOCK_CONFIRMATION_REQUIRED",
          message:
            "This legacy order never reserved stock. Confirm before restocking to avoid duplicating inventory.",
        },
      },
      { status: 409 }
    );
  }

  let current = order;
  if (order.returnInspection?.status === "pending") {
    if (order.returnInspection.result !== result) {
      return NextResponse.json(
        {
          error: {
            code: "INSPECTION_ALREADY_STARTED",
            message: "The existing restock operation must be resumed with its original decision.",
          },
        },
        { status: 409 }
      );
    }
  } else if (order.returnInspection?.status === "completed") {
    return NextResponse.json(
      {
        error: {
          code: "INSPECTION_ALREADY_COMPLETED",
          message: "This return has already been inspected.",
        },
      },
      { status: 409 }
    );
  } else {
    const timestamp = new Date().toISOString();
    const inspection: ReturnInspection = {
      result,
      status: result === "restock" ? "pending" : "completed",
      inspectedAt: timestamp,
      inspectedBy: "admin",
      legacyRestockConfirmed:
        result === "restock" &&
        order.stockReservationStatus === "legacy_unreserved"
          ? body.confirmLegacyRestock === true
          : undefined,
      note: String(body.note ?? "").trim() || undefined,
    };
    const event: OrderAuditEvent = {
      eventId: randomUUID(),
      timestamp,
      action: "return_inspected",
      note:
        result === "restock"
          ? "Return inspected; restock started."
          : "Return inspected; items not eligible for restock.",
      actor: "admin",
    };
    const update = await ordersRepo.updateIfUnchanged(order.orderId, expectedUpdatedAt, {
      returnInspection: inspection,
      restockStatus: result === "restock" ? "pending" : order.restockStatus,
      statusHistory: [...(order.statusHistory ?? []), event],
    });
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
    current = update.order;
  }

  if (result === "do_not_restock") {
    return NextResponse.json({ order: current });
  }

  try {
    const updated = await restockInspectedReturn(current.orderId);
    if (!updated) {
      return NextResponse.json(
        {
          error: {
            code: "ORDER_CHANGED",
            message: "Order changed while the inspected return was being restocked.",
          },
        },
        { status: 409 }
      );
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
