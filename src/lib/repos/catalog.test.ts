import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEED_PRODUCTS } from "@/lib/data/seed";
import type { Product } from "@/lib/types";

const storage = vi.hoisted(() => ({
  contents: "",
  pending: "",
  failRename: false,
}));

vi.mock("node:fs/promises", () => ({
  default: {
    readFile: vi.fn(async () => {
      if (!storage.contents) {
        const error = new Error("File not found") as NodeJS.ErrnoException;
        error.code = "ENOENT";
        throw error;
      }
      return storage.contents;
    }),
    mkdir: vi.fn(async () => undefined),
    writeFile: vi.fn(async (_path: string, data: string) => {
      storage.pending = data;
    }),
    rename: vi.fn(async () => {
      if (storage.failRename) throw new Error("Simulated catalog write failure");
      storage.contents = storage.pending;
    }),
  },
}));

import { catalogRepo } from "@/lib/repos/catalog";

function makeProduct(availableStock = 1): Product {
  const seed = SEED_PRODUCTS[0];
  return {
    ...seed,
    productId: "product-test",
    slug: "product-test",
    variants: [
      {
        ...seed.variants[0],
        productId: "product-test",
        productVariantId: "variant-test",
        sku: "TEST-1",
        availableStock,
      },
    ],
  };
}

function seedCatalog(product = makeProduct()) {
  storage.contents = JSON.stringify({
    banners: [],
    categories: [],
    products: [product],
    stockAdjustments: [],
    stockOperations: [],
    inventory: [
      {
        warehouseId: "local-default",
        productVariantId: "variant-test",
        quantityOnHand: 1,
        quantityReserved: 0,
        reorderLevel: 5,
        updatedAt: "2026-12-29T00:00:00.000Z",
      },
    ],
    stockMovements: [],
  });
  storage.pending = "";
  storage.failRename = false;
}

describe("catalog stock operations", () => {
  beforeEach(() => seedCatalog());

  it("serializes competing reservations for the last unit", async () => {
    const attempts = await Promise.allSettled([
      catalogRepo.applyStockOperation({
        operationId: "reserve-order-a",
        kind: "reserve",
        items: [{ productVariantId: "variant-test", quantity: 1 }],
      }),
      catalogRepo.applyStockOperation({
        operationId: "reserve-order-b",
        kind: "reserve",
        items: [{ productVariantId: "variant-test", quantity: 1 }],
      }),
    ]);

    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(JSON.parse(storage.contents).inventory[0]).toMatchObject({
      quantityOnHand: 1,
      quantityReserved: 1,
    });
    expect((await catalogRepo.listAllProducts())[0].variants[0].availableStock).toBe(0);
  });

  it("preserves reserved units when product edits and imports set available stock", async () => {
    await catalogRepo.applyStockOperation({
      operationId: "reserve-one",
      kind: "reserve",
      items: [{ productVariantId: "variant-test", quantity: 1 }],
    });

    await catalogRepo.upsertProduct(makeProduct(0));
    expect(JSON.parse(storage.contents).inventory[0]).toMatchObject({
      quantityOnHand: 1,
      quantityReserved: 1,
    });

    const edited = makeProduct(0);
    edited.variants[0].availableStock = 0;
    await catalogRepo.upsertManyBySku([edited]);
    expect(JSON.parse(storage.contents).inventory[0]).toMatchObject({
      quantityOnHand: 1,
      quantityReserved: 1,
    });
    expect((await catalogRepo.listInventory())[0]).toMatchObject({
      quantityOnHand: 1,
      quantityReserved: 1,
    });

    await expect(
      catalogRepo.updateInventory({
        productVariantId: "variant-test",
        deltaOnHand: -1,
        movementType: "damage_writeoff",
        notes: "Attempted reserved-stock writeoff",
      })
    ).resolves.toMatchObject({ error: expect.stringContaining("reserved"), status: 409 });
    expect(JSON.parse(storage.contents).inventory[0]).toMatchObject({
      quantityOnHand: 1,
      quantityReserved: 1,
    });
  });

  it("does not persist a stock operation when the catalog write fails and allows a safe retry", async () => {
    storage.failRename = true;
    const operation = {
      operationId: "reserve-retry",
      kind: "reserve" as const,
      items: [{ productVariantId: "variant-test", quantity: 1 }],
    };

    await expect(catalogRepo.applyStockOperation(operation)).rejects.toThrow(
      "Simulated catalog write failure"
    );
    expect(JSON.parse(storage.contents).inventory[0].quantityReserved).toBe(0);

    storage.failRename = false;
    await expect(catalogRepo.applyStockOperation(operation)).resolves.toEqual({
      alreadyApplied: false,
    });
    expect(JSON.parse(storage.contents).inventory[0].quantityReserved).toBe(1);
  });

  it("only exposes active banners inside their configured schedule", async () => {
    seedCatalog();
    storage.contents = JSON.stringify({
      ...JSON.parse(storage.contents),
      banners: [
        {
          bannerId: "future",
          titleEn: "Future",
          sortOrder: 1,
          isActive: true,
          startsAt: "2099-01-01T00:00:00.000Z",
          endsAt: null,
        },
        {
          bannerId: "visible",
          titleEn: "Visible",
          sortOrder: 2,
          isActive: true,
          startsAt: null,
          endsAt: "2099-01-01T00:00:00.000Z",
        },
        {
          bannerId: "disabled",
          titleEn: "Disabled",
          sortOrder: 3,
          isActive: false,
          startsAt: null,
          endsAt: null,
        },
      ],
    });

    await expect(catalogRepo.getBanners()).resolves.toMatchObject([
      { bannerId: "visible" },
    ]);
  });

  it("keeps category slugs unique and immutable after creation", async () => {
    seedCatalog();
    const category = {
      categoryId: "cat-first",
      slug: "first",
      nameEn: "First",
      nameHi: null,
      sortOrder: 1,
      isActive: true,
    };
    await catalogRepo.saveCategory(category);
    await expect(
      catalogRepo.saveCategory({
        ...category,
        categoryId: "cat-duplicate",
      })
    ).rejects.toThrow("DUPLICATE_SLUG");
    await expect(
      catalogRepo.saveCategory({ ...category, slug: "changed" })
    ).rejects.toThrow("CATEGORY_SLUG_IMMUTABLE");
  });
});
