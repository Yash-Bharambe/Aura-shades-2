import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { ordersRepo } from "@/lib/repos/orders";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  const order = await ordersRepo.findById(id);
  if (!order) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Order not found." } },
      { status: 404 }
    );
  }

  try {
    const body = await req.json();
    const staffNotes = String(body.staffNotes ?? "").trim();
    const expectedUpdatedAt = String(body.expectedUpdatedAt ?? "");
    if (!expectedUpdatedAt) {
      return NextResponse.json(
        {
          error: {
            code: "EXPECTED_VERSION_REQUIRED",
            message: "Refresh this order before saving notes.",
          },
        },
        { status: 428 }
      );
    }
    const update = await ordersRepo.updateIfUnchanged(id, expectedUpdatedAt, {
      staffNotes,
      statusHistory: [
        ...(order.statusHistory ?? []),
        {
          eventId: randomUUID(),
          timestamp: new Date().toISOString(),
          action: "staff_note",
          note: staffNotes ? "Staff note updated" : "Staff note cleared",
          actor: "admin",
        },
      ],
    });
    if (update.status === "conflict") {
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
    if (update.status === "not_found") {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ order: update.order });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid notes payload." } },
      { status: 400 }
    );
  }
}
