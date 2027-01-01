import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listInventory: vi.fn(),
  listStockMovements: vi.fn(),
  updateInventory: vi.fn(),
  getSettings: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/repos/catalog", () => ({
  catalogRepo: {
    listInventory: mocks.listInventory,
    listStockMovements: mocks.listStockMovements,
    updateInventory: mocks.updateInventory,
  },
}));

vi.mock("@/lib/repos/settings", () => ({
  settingsRepo: { get: mocks.getSettings },
}));

import { GET, POST } from "./route";

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/v1/admin/inventory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("admin inventory workflow", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset().mockResolvedValue(null);
    mocks.listInventory.mockReset().mockResolvedValue([
      {
        productVariantId: "variant-1",
        quantityOnHand: 5,
        quantityReserved: 2,
        reorderLevel: 1,
        productName: "Frame",
        sku: "FRAME-1",
        variantLabel: "Black",
      },
    ]);
    mocks.listStockMovements.mockReset().mockResolvedValue([]);
    mocks.getSettings.mockReset().mockResolvedValue({ lowStockAlertThreshold: 5 });
    mocks.updateInventory.mockReset().mockResolvedValue({
      quantityOnHand: 6,
      quantityReserved: 2,
      reorderLevel: 1,
    });
  });

  it("returns on-hand, reserved, available, and recent movement data", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      rows: [
        {
          quantityOnHand: 5,
          quantityReserved: 2,
          quantityAvailable: 3,
          lowStockAlertThreshold: 5,
          isLowStock: true,
        },
      ],
      movements: [],
    });
  });

  it("records a validated stock receipt with its movement reason", async () => {
    const response = await POST(
      request({
        productVariantId: "variant-1",
        deltaOnHand: 1,
        movementType: "purchase_receipt",
        notes: "Supplier delivery",
      })
    );

    expect(response.status).toBe(200);
    expect(mocks.updateInventory).toHaveBeenCalledWith({
      productVariantId: "variant-1",
      deltaOnHand: 1,
      reorderLevel: undefined,
      movementType: "purchase_receipt",
      notes: "Supplier delivery",
    });
  });

  it("rejects non-integer stock changes", async () => {
    const response = await POST(
      request({
        productVariantId: "variant-1",
        deltaOnHand: 0.5,
        movementType: "manual_adjust",
      })
    );

    expect(response.status).toBe(400);
    expect(mocks.updateInventory).not.toHaveBeenCalled();
  });
});
