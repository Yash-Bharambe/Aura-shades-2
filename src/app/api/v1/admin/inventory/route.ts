import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo, type StockMovementType } from "@/lib/repos/catalog";
import { settingsRepo } from "@/lib/repos/settings";

const MOVEMENT_TYPES: StockMovementType[] = ["opening_stock", "purchase_receipt", "damage_writeoff", "manual_adjust"];

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const [rows, movements, settings] = await Promise.all([
    catalogRepo.listInventory(),
    catalogRepo.listStockMovements(),
    settingsRepo.get(),
  ]);
  return NextResponse.json({
    rows: rows.map((row) => {
      const quantityAvailable = row.quantityOnHand - row.quantityReserved;
      const lowStockAlertThreshold = Math.max(
        row.reorderLevel,
        settings.lowStockAlertThreshold
      );
      return {
        ...row,
        quantityAvailable,
        lowStockAlertThreshold,
        isLowStock:
          quantityAvailable > 0 && quantityAvailable <= lowStockAlertThreshold,
      };
    }),
    movements,
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const productVariantId = typeof body.productVariantId === "string" ? body.productVariantId : "";
    const deltaOnHand = body.deltaOnHand === undefined ? 0 : Number(body.deltaOnHand);
    const reorderLevel = body.reorderLevel === undefined ? undefined : Number(body.reorderLevel);
    const movementType = String(body.movementType ?? "manual_adjust") as StockMovementType;
    const notes = typeof body.notes === "string" ? body.notes.slice(0, 500) : undefined;
    if (!productVariantId || !Number.isInteger(deltaOnHand) || (reorderLevel !== undefined && !Number.isInteger(reorderLevel)) || !MOVEMENT_TYPES.includes(movementType)) {
      return NextResponse.json({ error: { code: "VALIDATION_FAILED", message: "A variant, whole-number quantity and valid movement type are required." } }, { status: 400 });
    }
    const result = await catalogRepo.updateInventory({ productVariantId, deltaOnHand, reorderLevel, movementType, notes });
    if ("error" in result) return NextResponse.json({ error: { code: result.status === 404 ? "NOT_FOUND" : "VALIDATION_FAILED", message: result.error } }, { status: result.status });
    return NextResponse.json({ productVariantId, ...result });
  } catch {
    return NextResponse.json({ error: { code: "INTERNAL", message: "Could not update inventory." } }, { status: 500 });
  }
}
