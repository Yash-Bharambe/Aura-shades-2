import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { SEED_BANNERS, SEED_CATEGORIES, SEED_PRODUCTS } from "@/lib/data/seed";
import { usersRepo } from "@/lib/repos/users";
import type { Banner, CatalogQuery, Category, Product, ProductVariant } from "@/lib/types";

export interface CatalogRepo {
  getBanners(): Promise<Banner[]>;
  getCategories(): Promise<Category[]>;
  getFeaturedProducts(): Promise<Product[]>;
  listProducts(query: CatalogQuery): Promise<Product[]>;
  listAllProducts(): Promise<Product[]>;
  getProductBySlug(slug: string): Promise<Product | null>;
  getProductById(productId: string): Promise<Product | null>;
  upsertProduct(product: Product): Promise<Product>;
  upsertManyBySku(products: Product[]): Promise<{ created: number; updated: number }>;
  setProductStatus(productId: string, status: Product["status"]): Promise<Product | null>;
  duplicateProduct(productId: string): Promise<Product | null>;
  updateVariantInline(
    productId: string,
    productVariantId: string,
    patch: { price?: number; mrp?: number; availableStock?: number; isAvailable?: boolean }
  ): Promise<{ product: Product; variant: ProductVariant } | { error: string; status: number }>;
  deleteProduct(productId: string): Promise<boolean>;
  adjustVariantStock(productVariantId: string, delta: number): Promise<number | null>;
  adjustVariantStockOnce(
    adjustmentId: string,
    productVariantId: string,
    delta: number
  ): Promise<number | null>;
  listInventory(): Promise<Array<InventoryRecord & { productName: string; sku: string; variantLabel: string }>>;
  updateInventory(input: { productVariantId: string; deltaOnHand: number; reorderLevel?: number; movementType: StockMovementType; notes?: string }): Promise<{ error: string; status: number } | { quantityOnHand: number; quantityReserved: number; reorderLevel: number }>;
  listStockMovements(limit?: number): Promise<Array<StockMovement & { productName: string; sku: string; variantLabel: string }>>;
}

interface StockAdjustment {
  adjustmentId: string;
  productVariantId: string;
  delta: number;
  createdAt: string;
}

export interface InventoryRecord {
  warehouseId: string;
  productVariantId: string;
  quantityOnHand: number;
  quantityReserved: number;
  reorderLevel: number;
  updatedAt: string;
}

export type StockMovementType = "opening_stock" | "purchase_receipt" | "damage_writeoff" | "manual_adjust";

export interface StockMovement {
  movementId: string;
  warehouseId: string;
  productVariantId: string;
  movementType: StockMovementType;
  deltaOnHand: number;
  deltaReserved: number;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  createdAt: string;
}

interface CatalogFileSchema {
  banners: Banner[];
  categories: Category[];
  products: Product[];
  stockAdjustments: StockAdjustment[];
  inventory: InventoryRecord[];
  stockMovements: StockMovement[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const CATALOG_FILE = path.join(DATA_DIR, "catalog.json");

function normalizeProduct(raw: Product): Product {
  const variants: ProductVariant[] = (raw.variants ?? []).map((v) => {
    const existingImages = Array.isArray(v.images)
      ? v.images
          .filter((img) => img && typeof img.imageUrl === "string" && img.imageUrl.trim())
          .map((img, i) => ({
            ...img,
            productVariantId: v.productVariantId,
            sortOrder: i + 1,
            isPrimary: i === 0,
            mediaType: "image" as const,
          }))
      : [];

    const images =
      existingImages.length > 0
        ? existingImages
        : v.imageUrl && v.imageUrl.trim()
        ? [
            {
              imageId: `legacy-${v.productVariantId}`,
              productVariantId: v.productVariantId,
              imageUrl: v.imageUrl.trim(),
              blobPath: null,
              altText: null,
              sortOrder: 1,
              isPrimary: true,
              mediaType: "image" as const,
            },
          ]
        : [];

    return {
      ...v,
      size: v.size ?? raw.size ?? "medium",
      images,
      imageUrl: images[0]?.imageUrl ?? null,
    };
  });

  return {
    ...raw,
    variants,
  };
}

function syncHeaderPricesFromVariants(product: Product): Product {
  if (product.variants.length === 0) return product;
  const activeVariants = product.variants.filter((v) => v.isAvailable);
  const pool = activeVariants.length > 0 ? activeVariants : product.variants;

  let lowest = pool[0];
  let lowestPrice = lowest.priceOverride ?? product.price;
  for (const v of pool) {
    const p = v.priceOverride ?? product.price;
    if (p > 0 && (lowestPrice <= 0 || p < lowestPrice)) {
      lowest = v;
      lowestPrice = p;
    }
  }

  const lowestMrp = lowest.mrpOverride ?? product.mrp;
  return {
    ...product,
    price: lowestPrice,
    mrp: Math.max(lowestPrice, lowestMrp),
  };
}

async function readStore(): Promise<CatalogFileSchema> {
  try {
    const raw = await fs.readFile(CATALOG_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<CatalogFileSchema>;
    if (Array.isArray(parsed.products)) {
      return {
        banners: Array.isArray(parsed.banners) ? parsed.banners : SEED_BANNERS,
        categories: Array.isArray(parsed.categories)
          ? parsed.categories
          : SEED_CATEGORIES,
        products: parsed.products.map(normalizeProduct),
        stockAdjustments: Array.isArray(parsed.stockAdjustments)
          ? parsed.stockAdjustments
          : [],
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
        stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [],
      };
    }
  } catch {
    // First read: initialize from seed
  }
  return {
    banners: SEED_BANNERS,
    categories: SEED_CATEGORIES,
    products: SEED_PRODUCTS.map(normalizeProduct),
    stockAdjustments: [],
    inventory: [],
    stockMovements: [],
  };
}

async function writeStore(store: CatalogFileSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${CATALOG_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmp, CATALOG_FILE);
}

function matchesSearch(product: Product, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return true;
  const haystacks = [
    product.nameEn,
    product.nameHi ?? "",
    product.brand,
    product.frameType,
    product.descriptionEn,
    product.descriptionHi ?? "",
    ...product.variants.flatMap((v) => [
      v.sku,
      v.frameColorEn,
      v.frameColorHi ?? "",
      v.lensColorEn,
      v.lensColorHi ?? "",
    ]),
  ];
  return haystacks.some((h) => h.toLowerCase().includes(q));
}

let stockAdjustmentQueue: Promise<void> = Promise.resolve();

function serializeStockAdjustment<T>(operation: () => Promise<T>): Promise<T> {
  const result = stockAdjustmentQueue.then(operation, operation);
  stockAdjustmentQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

async function withPublishedRatingSummaries(
  products: Product[]
): Promise<Product[]> {
  const summaries = await usersRepo.getPublishedRatingSummaries();
  return products.map((product) => ({
    ...product,
    ratingSummary: summaries[product.productId] ?? {
      reviewCount: 0,
      avgRating: 0,
    },
  }));
}

export const localCatalogRepo: CatalogRepo = {
  async getBanners() {
    const store = await readStore();
    return store.banners
      .filter((b) => b.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getCategories() {
    const store = await readStore();
    return store.categories
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getFeaturedProducts() {
    const store = await readStore();
    return withPublishedRatingSummaries(
      store.products.filter((p) => p.status === "active" && p.isFeatured)
    );
  },

  async listProducts(query: CatalogQuery) {
    const store = await readStore();
    let items = await withPublishedRatingSummaries(
      store.products.filter((p) => p.status === "active")
    );

    if (query.q && query.q.trim().length >= 2) {
      items = items.filter((p) => matchesSearch(p, query.q!));
    }

    if (query.category) {
      items = items.filter((p) => p.categorySlugs.includes(query.category!));
    }

    if (query.gender && query.gender !== "all") {
      items = items.filter((p) => p.gender === query.gender);
    }

    if (query.polarized) {
      items = items.filter((p) => p.polarized);
    }

    if (query.maxPrice && query.maxPrice > 0) {
      items = items.filter((p) => p.price <= query.maxPrice!);
    }

    switch (query.sort) {
      case "price_asc":
        items = [...items].sort((a, b) => a.price - b.price);
        break;
      case "price_desc":
        items = [...items].sort((a, b) => b.price - a.price);
        break;
      case "rating":
        items = [...items].sort(
          (a, b) => b.ratingSummary.avgRating - a.ratingSummary.avgRating
        );
        break;
      case "newest":
      default:
        items = [...items].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        break;
    }

    return items;
  },

  async listAllProducts() {
    const store = await readStore();
    return store.products;
  },

  async getProductBySlug(slug: string) {
    const store = await readStore();
    const product =
      store.products.find((p) => p.status === "active" && p.slug === slug) ??
      null;
    if (!product) return null;
    return (await withPublishedRatingSummaries([product]))[0];
  },

  async getProductById(productId: string) {
    const store = await readStore();
    return store.products.find((p) => p.productId === productId) ?? null;
  },

  async upsertProduct(product: Product) {
    const store = await readStore();
    const synced = syncHeaderPricesFromVariants(normalizeProduct(product));
    const idx = store.products.findIndex((p) => p.productId === synced.productId);
    if (idx === -1) {
      store.products.unshift(synced);
    } else {
      store.products[idx] = synced;
    }
    await writeStore(store);
    return synced;
  },

  async upsertManyBySku(incoming: Product[]) {
    const store = await readStore();
    let created = 0;
    let updated = 0;

    for (const prod of incoming) {
      const firstSku = prod.variants[0]?.sku?.trim().toUpperCase();
      if (!firstSku) continue;

      const existingIdx = store.products.findIndex((p) =>
        p.variants.some((v) => v.sku.trim().toUpperCase() === firstSku)
      );

      if (existingIdx === -1) {
        store.products.unshift(normalizeProduct(prod));
        created++;
      } else {
        const existing = store.products[existingIdx];
        const incomingVar = prod.variants[0];
        const varIdx = existing.variants.findIndex(
          (v) => v.sku.trim().toUpperCase() === firstSku
        );
        const mergedVariants = [...existing.variants];
        if (varIdx !== -1) {
          mergedVariants[varIdx] = {
            ...mergedVariants[varIdx],
            ...incomingVar,
            productVariantId: mergedVariants[varIdx].productVariantId,
            images: [...(mergedVariants[varIdx].images ?? []), ...(incomingVar.images ?? [])].filter((image, index, all) => all.findIndex((candidate) => candidate.imageUrl === image.imageUrl) === index),
          };
        } else {
          mergedVariants.push(incomingVar);
        }

        store.products[existingIdx] = syncHeaderPricesFromVariants(
          normalizeProduct({
            ...existing,
            nameEn: prod.nameEn,
            brand: prod.brand || existing.brand,
            frameType: prod.frameType,
            size: prod.size,
            gender: prod.gender,
            material: prod.material || existing.material,
            lensStyle: prod.lensStyle || existing.lensStyle,
            rimType: prod.rimType || existing.rimType,
            polarized: prod.polarized,
            price: prod.price,
            mrp: prod.mrp,
            variants: mergedVariants,
          })
        );
        updated++;
      }
    }

    await writeStore(store);
    return { created, updated };
  },

  async setProductStatus(productId: string, status: Product["status"]) {
    const store = await readStore();
    const idx = store.products.findIndex((p) => p.productId === productId);
    if (idx === -1) return null;
    store.products[idx] = { ...store.products[idx], status };
    await writeStore(store);
    return store.products[idx];
  },

  async duplicateProduct(productId: string) {
    const store = await readStore();
    const source = store.products.find((p) => p.productId === productId);
    if (!source) return null;

    const newProductId = `prod-${randomUUID().slice(0, 8)}`;
    const copyName = `${source.nameEn} (Copy)`;
    const slugBase = source.slug.replace(/-copy-[a-z0-9]+$/i, "");
    const newSlug = `${slugBase}-copy-${randomUUID().slice(0, 4)}`;

    // Prompt requirement: copy details into a new draft with SKUs, stock, and photos empty
    const duplicated: Product = {
      ...source,
      productId: newProductId,
      slug: newSlug,
      status: "draft",
      nameEn: copyName,
      isFeatured: false,
      ratingSummary: { reviewCount: 0, avgRating: 0 },
      createdAt: new Date().toISOString(),
      variants: source.variants.map((v) => ({
        ...v,
        productVariantId: `var-${randomUUID().slice(0, 8)}`,
        productId: newProductId,
        sku: "",
        availableStock: 0,
        imageUrl: null,
        images: [],
      })),
    };

    store.products.unshift(duplicated);
    await writeStore(store);
    return duplicated;
  },

  async updateVariantInline(productId, productVariantId, patch) {
    const store = await readStore();
    const pIdx = store.products.findIndex((p) => p.productId === productId);
    if (pIdx === -1) return { error: "Product not found.", status: 404 };

    const product = store.products[pIdx];
    const vIdx = product.variants.findIndex(
      (v) => v.productVariantId === productVariantId
    );
    if (vIdx === -1) return { error: "Variant not found.", status: 404 };

    const current = product.variants[vIdx];
    const nextPrice =
      patch.price !== undefined ? patch.price : current.priceOverride ?? product.price;
    const nextMrp =
      patch.mrp !== undefined ? patch.mrp : current.mrpOverride ?? product.mrp;
    const nextStock =
      patch.availableStock !== undefined
        ? patch.availableStock
        : current.availableStock;

    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      return { error: "Selling price must be greater than 0.", status: 400 };
    }
    if (!Number.isFinite(nextMrp) || nextMrp < nextPrice) {
      return { error: "MRP must be at least the selling price.", status: 400 };
    }
    if (!Number.isInteger(nextStock) || nextStock < 0) {
      return { error: "Stock must be a whole number, 0 or more.", status: 400 };
    }

    const updatedVariant: ProductVariant = {
      ...current,
      priceOverride: nextPrice,
      mrpOverride: nextMrp,
      availableStock: nextStock,
      isAvailable:
        patch.isAvailable !== undefined ? patch.isAvailable : current.isAvailable,
    };

    const nextVariants = [...product.variants];
    nextVariants[vIdx] = updatedVariant;
    const updatedProduct = syncHeaderPricesFromVariants({
      ...product,
      variants: nextVariants,
    });
    store.products[pIdx] = updatedProduct;
    await writeStore(store);
    return { product: updatedProduct, variant: updatedVariant };
  },

  async deleteProduct(productId: string) {
    const store = await readStore();
    const before = store.products.length;
    store.products = store.products.filter((p) => p.productId !== productId);
    if (store.products.length === before) return false;
    await writeStore(store);
    return true;
  },

  async adjustVariantStock(productVariantId: string, delta: number) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      for (const product of store.products) {
        const variant = product.variants.find((v) => v.productVariantId === productVariantId);
        if (!variant) continue;
        let record = store.inventory.find((item) => item.productVariantId === productVariantId);
        if (!record) {
          record = { warehouseId: "local-default", productVariantId, quantityOnHand: variant.availableStock, quantityReserved: 0, reorderLevel: 5, updatedAt: new Date().toISOString() };
          store.inventory.push(record);
        }
        const previousOnHand = record.quantityOnHand;
        record.quantityOnHand = Math.max(record.quantityReserved, record.quantityOnHand + delta);
        record.updatedAt = new Date().toISOString();
        variant.availableStock = record.quantityOnHand - record.quantityReserved;
        if (record.quantityOnHand !== previousOnHand) {
          store.stockMovements.push({ movementId: `mov-${randomUUID().slice(0, 12)}`, warehouseId: record.warehouseId, productVariantId, movementType: delta >= 0 ? "purchase_receipt" : "manual_adjust", deltaOnHand: record.quantityOnHand - previousOnHand, deltaReserved: 0, referenceType: "admin", referenceId: null, notes: null, createdAt: record.updatedAt });
        }
        await writeStore(store);
        return variant.availableStock;
      }
      return null;
    });
  },

  async adjustVariantStockOnce(adjustmentId, productVariantId, delta) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const priorAdjustment = store.stockAdjustments.find(
        (adjustment) => adjustment.adjustmentId === adjustmentId
      );
      if (priorAdjustment) {
        for (const product of store.products) {
          const variant = product.variants.find(
            (item) => item.productVariantId === productVariantId
          );
          if (variant) return variant.availableStock;
        }
        return null;
      }

      for (const product of store.products) {
        const variant = product.variants.find(
          (item) => item.productVariantId === productVariantId
        );
        if (!variant) continue;
        let record = store.inventory.find((item) => item.productVariantId === productVariantId);
        if (!record) {
          record = { warehouseId: "local-default", productVariantId, quantityOnHand: variant.availableStock, quantityReserved: 0, reorderLevel: 5, updatedAt: new Date().toISOString() };
          store.inventory.push(record);
        }
        const previousOnHand = record.quantityOnHand;
        record.quantityOnHand = Math.max(record.quantityReserved, record.quantityOnHand + delta);
        record.updatedAt = new Date().toISOString();
        variant.availableStock = record.quantityOnHand - record.quantityReserved;
        store.stockAdjustments.push({
          adjustmentId,
          productVariantId,
          delta,
          createdAt: new Date().toISOString(),
        });
        store.stockMovements.push({ movementId: `mov-${randomUUID().slice(0, 12)}`, warehouseId: record.warehouseId, productVariantId, movementType: delta >= 0 ? "purchase_receipt" : "manual_adjust", deltaOnHand: record.quantityOnHand - previousOnHand, deltaReserved: 0, referenceType: "admin", referenceId: null, notes: null, createdAt: record.updatedAt });
        await writeStore(store);
        return variant.availableStock;
      }
      return null;
    });
  },

  async listInventory() {
    const store = await readStore();
    const output: Array<InventoryRecord & { productName: string; sku: string; variantLabel: string }> = [];
    for (const product of store.products) {
      for (const variant of product.variants) {
        let record = store.inventory.find((item) => item.productVariantId === variant.productVariantId);
        if (!record) {
          record = { warehouseId: "local-default", productVariantId: variant.productVariantId, quantityOnHand: variant.availableStock, quantityReserved: 0, reorderLevel: 5, updatedAt: new Date().toISOString() };
          store.inventory.push(record);
        }
        record.quantityOnHand = Math.max(record.quantityOnHand, record.quantityReserved);
        output.push({ ...record, productName: product.nameEn, sku: variant.sku, variantLabel: variant.variantLabel });
      }
    }
    await writeStore(store);
    return output;
  },

  async updateInventory({ productVariantId, deltaOnHand, reorderLevel, movementType, notes }) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const product = store.products.find((item) => item.variants.some((variant) => variant.productVariantId === productVariantId));
      const variant = product?.variants.find((item) => item.productVariantId === productVariantId);
      if (!product || !variant) return { error: "Variant not found.", status: 404 };
      let record = store.inventory.find((item) => item.productVariantId === productVariantId);
      if (!record) {
        record = { warehouseId: "local-default", productVariantId, quantityOnHand: variant.availableStock, quantityReserved: 0, reorderLevel: 5, updatedAt: new Date().toISOString() };
        store.inventory.push(record);
      }
      if (!Number.isInteger(deltaOnHand) || (deltaOnHand === 0 && reorderLevel === undefined)) return { error: "Enter a non-zero whole-number stock change or a reorder level.", status: 400 };
      if (reorderLevel !== undefined && (!Number.isInteger(reorderLevel) || reorderLevel < 0)) return { error: "Reorder level must be a whole number, 0 or more.", status: 400 };
      if (movementType === "damage_writeoff" && deltaOnHand > 0) return { error: "Damaged stock write-offs must reduce stock.", status: 400 };
      if (movementType === "purchase_receipt" && deltaOnHand < 0) return { error: "Purchase receipts must add stock.", status: 400 };
      const nextQuantity = record.quantityOnHand + deltaOnHand;
      if (nextQuantity < record.quantityReserved) return { error: `Stock cannot go below ${record.quantityReserved} reserved units.`, status: 409 };
      if (nextQuantity < 0) return { error: "Stock cannot be negative.", status: 400 };
      record.quantityOnHand = nextQuantity;
      if (reorderLevel !== undefined) record.reorderLevel = reorderLevel;
      record.updatedAt = new Date().toISOString();
      variant.availableStock = Math.max(0, record.quantityOnHand - record.quantityReserved);
      if (deltaOnHand !== 0) store.stockMovements.push({ movementId: `mov-${randomUUID().slice(0, 12)}`, warehouseId: record.warehouseId, productVariantId, movementType, deltaOnHand, deltaReserved: 0, referenceType: "admin", referenceId: null, notes: notes?.trim() || null, createdAt: record.updatedAt });
      await writeStore(store);
      return { quantityOnHand: record.quantityOnHand, quantityReserved: record.quantityReserved, reorderLevel: record.reorderLevel };
    });
  },

  async listStockMovements(limit = 100) {
    const store = await readStore();
    return store.stockMovements.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).flatMap((movement) => {
      const product = store.products.find((item) => item.variants.some((variant) => variant.productVariantId === movement.productVariantId));
      const variant = product?.variants.find((item) => item.productVariantId === movement.productVariantId);
      return product && variant ? [{ ...movement, productName: product.nameEn, sku: variant.sku, variantLabel: variant.variantLabel }] : [];
    });
  },
};

export const catalogRepo: CatalogRepo = localCatalogRepo;
