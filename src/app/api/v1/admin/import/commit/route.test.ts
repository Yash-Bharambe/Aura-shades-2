import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { CANONICAL_IMPORT_FIELDS, type ColumnMapping } from "@/lib/admin/bulk-import";
import type { Product } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  upsertManyBySku: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/repos/catalog", () => ({
  catalogRepo: { upsertManyBySku: mocks.upsertManyBySku },
}));

import { POST } from "./route";

const mapping = Object.fromEntries(
  CANONICAL_IMPORT_FIELDS.map((field, index) => [field, index])
) as ColumnMapping;

const dataRows = [
  [
    "Sunglasses",
    "SKU-1",
    "Aura",
    "M-1",
    "Aviator",
    "Aviator",
    "Medium",
    "Metal",
    "Polarized",
    "Black",
    "Grey",
    "Full",
    "Unisex",
    "1000",
    "800",
  ],
];

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/v1/admin/import/commit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("admin import commit", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset().mockResolvedValue(null);
    mocks.upsertManyBySku.mockReset().mockResolvedValue({ created: 1, updated: 0 });
  });

  it("attaches uploaded local images to their matching SKU", async () => {
    const response = await POST(
      request({
        dataRows,
        mapping,
        imagesBySku: {
          "SKU-1": [
            {
              name: "SKU-1.jpg",
              sku: "SKU-1",
              url: "/uploads/products/1700000000-a1b2c3d4.jpg",
              blobPath: "products/1700000000-a1b2c3d4.jpg",
            },
          ],
        },
      })
    );

    expect(response.status).toBe(200);
    const products = mocks.upsertManyBySku.mock.calls[0][0] as Product[];
    expect(products[0].variants[0].images).toEqual([
      expect.objectContaining({
        imageUrl: "/uploads/products/1700000000-a1b2c3d4.jpg",
        blobPath: "products/1700000000-a1b2c3d4.jpg",
        isPrimary: true,
        sortOrder: 1,
      }),
    ]);
  });

  it("rejects non-local image URLs before changing the catalog", async () => {
    const response = await POST(
      request({
        dataRows,
        mapping,
        imagesBySku: {
          "SKU-1": [{ url: "https://example.test/unsafe.jpg" }],
        },
      })
    );

    expect(response.status).toBe(400);
    expect(mocks.upsertManyBySku).not.toHaveBeenCalled();
  });
});
