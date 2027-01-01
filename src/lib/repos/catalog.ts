import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { SEED_BANNERS, SEED_CATEGORIES, SEED_PRODUCTS } from "@/lib/data/seed";
import { usersRepo } from "@/lib/repos/users";
import type { Banner, CatalogQuery, Category, Product, ProductVariant } from "@/lib/types";

export interface CatalogRepo {
  getBanners(): Promise<Banner[]>;
  listBanners(): Promise<Banner[]>;
  saveBanner(banner: Banner): Promise<Banner>;
  deleteBanner(bannerId: string): Promise<boolean>;
  reorderBanners(orderedIds: string[]): Promise<Banner[]>;
  getCategories(): Promise<Category[]>;
  listCategories(): Promise<Category[]>;
  saveCategory(category: Category): Promise<Category>;
  deleteCategory(
    categoryId: string
  ): Promise<
    | { ok: true }
    | { ok: false; code: "NOT_FOUND" | "CATEGORY_IN_USE"; productCount?: number }
  >;
  reorderCategories(orderedIds: string[]): Promise<Category[]>;
  getCategoryProductCounts(): Promise<Record<string, number>>;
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
  applyStockOperation(
    operation: StockOperationRequest
  ): Promise<{ alreadyApplied: boolean }>;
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

export type StockMovementType =
  | "opening_stock"
  | "purchase_receipt"
  | "damage_writeoff"
  | "manual_adjust"
  | "order_reserve"
  | "order_release"
  | "order_commit"
  | "rto_restock"
  | "return_restock";

export type StockOperationKind =
  | "reserve"
  | "release"
  | "commit"
  | "rto_restock"
  | "return_restock"
  | "adjust_on_hand"
  | "set_available";

export interface StockOperationItem {
  productVariantId: string;
  quantity?: number;
  deltaOnHand?: number;
  availableStock?: number;
}

export interface StockOperationRequest {
  operationId: string;
  kind: StockOperationKind;
  items: StockOperationItem[];
  movementType?: StockMovementType;
  notes?: string;
  reorderLevel?: number;
}

export class InsufficientStockError extends Error {
  constructor(productVariantId: string) {
    super(`Insufficient stock for variant ${productVariantId}.`);
    this.name = "InsufficientStockError";
  }
}

interface StockOperationRecord {
  operationId: string;
  kind: StockOperationKind;
  signature: string;
  createdAt: string;
}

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
  stockOperations: StockOperationRecord[];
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
  let raw: string;
  try {
    raw = await fs.readFile(CATALOG_FILE, "utf8");
  } catch (error) {
    if (
      !error ||
      typeof error !== "object" ||
      !("code" in error) ||
      error.code !== "ENOENT"
    ) {
      throw error;
    }
    return {
      banners: SEED_BANNERS.map((banner) => ({
        ...banner,
        imageUrl: banner.imageUrl ?? "/images/hero-banner.jpg",
        startsAt: null,
        endsAt: null,
      })),
      categories: SEED_CATEGORIES,
      products: SEED_PRODUCTS.map(normalizeProduct),
      stockAdjustments: [],
      stockOperations: [],
      inventory: [],
      stockMovements: [],
    };
  }
  const parsed = JSON.parse(raw) as Partial<CatalogFileSchema>;
  if (!Array.isArray(parsed.products)) {
    throw new Error("Catalog data must contain a products array.");
  };
  const store: CatalogFileSchema = {
    banners: (Array.isArray(parsed.banners) ? parsed.banners : SEED_BANNERS).map(
      (banner) => ({
        ...banner,
        imageUrl: banner.imageUrl ?? "/images/hero-banner.jpg",
        startsAt: banner.startsAt ?? null,
        endsAt: banner.endsAt ?? null,
      })
    ),
    categories: Array.isArray(parsed.categories)
      ? parsed.categories
      : SEED_CATEGORIES,
    products: parsed.products.map(normalizeProduct),
    stockAdjustments: Array.isArray(parsed.stockAdjustments)
      ? parsed.stockAdjustments
      : [],
    stockOperations: Array.isArray(parsed.stockOperations)
      ? parsed.stockOperations
      : [],
    inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
    stockMovements: Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [],
  };
  syncVariantStockFromInventory(store);
  return store;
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

function ensureInventoryRecord(
  store: CatalogFileSchema,
  variant: ProductVariant
): InventoryRecord {
  let record = store.inventory.find(
    (item) => item.productVariantId === variant.productVariantId
  );
  if (!record) {
    record = {
      warehouseId: "local-default",
      productVariantId: variant.productVariantId,
      quantityOnHand: variant.availableStock,
      quantityReserved: 0,
      reorderLevel: 5,
      updatedAt: new Date().toISOString(),
    };
    store.inventory.push(record);
  }
  if (
    !Number.isInteger(record.quantityOnHand) ||
    !Number.isInteger(record.quantityReserved) ||
    record.quantityOnHand < 0 ||
    record.quantityReserved < 0 ||
    record.quantityReserved > record.quantityOnHand
  ) {
    throw new Error(
      `Invalid inventory record for variant ${variant.productVariantId}.`
    );
  }
  return record;
}

function stockOperationSignature(
  operation: StockOperationRequest
): string {
  return JSON.stringify({
    kind: operation.kind,
    movementType: operation.movementType ?? null,
    reorderLevel: operation.reorderLevel ?? null,
    items: [...operation.items]
      .map((item) => ({
        productVariantId: item.productVariantId,
        quantity: item.quantity ?? null,
        deltaOnHand: item.deltaOnHand ?? null,
        availableStock: item.availableStock ?? null,
      }))
      .sort((a, b) => a.productVariantId.localeCompare(b.productVariantId)),
  });
}

function applyStockOperationToStore(
  store: CatalogFileSchema,
  operation: StockOperationRequest
): { alreadyApplied: boolean } {
  if (!operation.operationId.trim() || operation.items.length === 0) {
    throw new Error("A stock operation ID and at least one item are required.");
  }
  const signature = stockOperationSignature(operation);
  const previous = store.stockOperations.find(
    (item) => item.operationId === operation.operationId
  );
  if (previous) {
    if (previous.signature !== signature) {
      throw new Error(
        `Stock operation ${operation.operationId} was retried with different data.`
      );
    }
    return { alreadyApplied: true };
  }

  const combined = new Map<string, StockOperationItem>();
  for (const item of operation.items) {
    if (!item.productVariantId) {
      throw new Error("A product variant is required for each stock operation.");
    }
    const existing = combined.get(item.productVariantId);
    if (!existing) {
      combined.set(item.productVariantId, { ...item });
      continue;
    }
    if (operation.kind === "set_available") {
      throw new Error("A stock set operation cannot repeat a variant.");
    }
    existing.quantity =
      (existing.quantity ?? 0) + (item.quantity ?? 0);
    existing.deltaOnHand =
      (existing.deltaOnHand ?? 0) + (item.deltaOnHand ?? 0);
  }

  const changes: Array<{
    variant: ProductVariant;
    record: InventoryRecord;
    deltaOnHand: number;
    deltaReserved: number;
  }> = [];

  for (const item of combined.values()) {
    const product = store.products.find((candidate) =>
      candidate.variants.some(
        (variant) => variant.productVariantId === item.productVariantId
      )
    );
    const variant = product?.variants.find(
      (candidate) => candidate.productVariantId === item.productVariantId
    );
    if (!variant) {
      throw new Error(`Variant ${item.productVariantId} was not found.`);
    }
    const record = ensureInventoryRecord(store, variant);
    let deltaOnHand = 0;
    let deltaReserved = 0;
    const quantity = item.quantity;

    if (
      ["reserve", "release", "commit", "rto_restock", "return_restock"].includes(
        operation.kind
      )
    ) {
      if (!Number.isInteger(quantity) || (quantity ?? 0) <= 0) {
        throw new Error("Stock operation quantities must be positive integers.");
      }
    }

    switch (operation.kind) {
      case "reserve":
        if (record.quantityOnHand - record.quantityReserved < quantity!) {
          throw new InsufficientStockError(item.productVariantId);
        }
        deltaReserved = quantity!;
        break;
      case "release":
        if (record.quantityReserved < quantity!) {
          throw new Error(
            `Cannot release more than reserved for variant ${item.productVariantId}.`
          );
        }
        deltaReserved = -quantity!;
        break;
      case "commit":
        if (record.quantityReserved < quantity!) {
          throw new Error(
            `Cannot commit unreserved stock for variant ${item.productVariantId}.`
          );
        }
        deltaOnHand = -quantity!;
        deltaReserved = -quantity!;
        break;
      case "rto_restock":
      case "return_restock":
        deltaOnHand = quantity!;
        break;
      case "adjust_on_hand":
        if (!Number.isInteger(item.deltaOnHand)) {
          throw new Error("Stock changes must be whole numbers.");
        }
        deltaOnHand = item.deltaOnHand!;
        break;
      case "set_available":
        if (!Number.isInteger(item.availableStock) || item.availableStock! < 0) {
          throw new Error("Available stock must be a nonnegative whole number.");
        }
        deltaOnHand =
          item.availableStock! + record.quantityReserved - record.quantityOnHand;
        break;
    }

    const nextOnHand = record.quantityOnHand + deltaOnHand;
    const nextReserved = record.quantityReserved + deltaReserved;
    if (
      nextOnHand < 0 ||
      nextReserved < 0 ||
      nextOnHand < nextReserved
    ) {
      throw new Error(
        `Stock for variant ${item.productVariantId} cannot go below reserved quantity.`
      );
    }
    changes.push({ variant, record, deltaOnHand, deltaReserved });
  }

  const timestamp = new Date().toISOString();
  const movementType: StockMovementType = operation.movementType ?? ({
    reserve: "order_reserve",
    release: "order_release",
    commit: "order_commit",
    rto_restock: "rto_restock",
    return_restock: "return_restock",
    adjust_on_hand: "manual_adjust",
    set_available: "manual_adjust",
  } satisfies Record<StockOperationKind, StockMovementType>)[operation.kind];

  for (const change of changes) {
    change.record.quantityOnHand += change.deltaOnHand;
    change.record.quantityReserved += change.deltaReserved;
    change.record.updatedAt = timestamp;
    change.variant.availableStock =
      change.record.quantityOnHand - change.record.quantityReserved;
    if (change.deltaOnHand !== 0 || change.deltaReserved !== 0) {
      store.stockMovements.push({
        movementId: randomUUID(),
        warehouseId: change.record.warehouseId,
        productVariantId: change.record.productVariantId,
        movementType,
        deltaOnHand: change.deltaOnHand,
        deltaReserved: change.deltaReserved,
        referenceType: operation.kind === "adjust_on_hand" || operation.kind === "set_available"
          ? "admin"
          : "order",
        referenceId: operation.operationId,
        notes: operation.notes?.trim() || null,
        createdAt: timestamp,
      });
    }
  }

  store.stockOperations.push({
    operationId: operation.operationId,
    kind: operation.kind,
    signature,
    createdAt: timestamp,
  });
  return { alreadyApplied: false };
}

function syncVariantStockFromInventory(store: CatalogFileSchema): void {
  for (const product of store.products) {
    for (const variant of product.variants) {
      const record = store.inventory.find(
        (item) => item.productVariantId === variant.productVariantId
      );
      if (!record) continue;
      if (
        !Number.isInteger(record.quantityOnHand) ||
        !Number.isInteger(record.quantityReserved) ||
        record.quantityOnHand < record.quantityReserved ||
        record.quantityReserved < 0
      ) {
        throw new Error(
          `Invalid inventory record for variant ${variant.productVariantId}.`
        );
      }
      variant.availableStock =
        record.quantityOnHand - record.quantityReserved;
    }
  }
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
    const now = Date.now();
    return store.banners
      .filter(
        (banner) =>
          banner.isActive &&
          (!banner.startsAt || Date.parse(banner.startsAt) <= now) &&
          (!banner.endsAt || Date.parse(banner.endsAt) > now)
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async listBanners() {
    const store = await readStore();
    return [...store.banners].sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async saveBanner(banner: Banner) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const normalized = {
        ...banner,
        startsAt: banner.startsAt ?? null,
        endsAt: banner.endsAt ?? null,
      };
      const index = store.banners.findIndex(
        (candidate) => candidate.bannerId === banner.bannerId
      );
      if (index < 0) store.banners.push(normalized);
      else store.banners[index] = normalized;
      await writeStore(store);
      return normalized;
    });
  },

  async deleteBanner(bannerId: string) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const before = store.banners.length;
      store.banners = store.banners.filter((b) => b.bannerId !== bannerId);
      if (store.banners.length === before) return false;
      await writeStore(store);
      return true;
    });
  },

  async reorderBanners(orderedIds: string[]) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
      let nextOrder = orderedIds.length + 1;
      for (const banner of store.banners) {
        const assigned = orderMap.get(banner.bannerId);
        banner.sortOrder = assigned ?? nextOrder++;
      }
      store.banners.sort((a, b) => a.sortOrder - b.sortOrder);
      await writeStore(store);
      return [...store.banners];
    });
  },

  async getCategories() {
    const store = await readStore();
    return store.categories
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async listCategories() {
    const store = await readStore();
    return [...store.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async saveCategory(category: Category) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const normalizedSlug = category.slug.trim().toLowerCase();
      const duplicate = store.categories.find(
        (candidate) =>
          candidate.slug.toLowerCase() === normalizedSlug &&
          candidate.categoryId !== category.categoryId
      );
      if (duplicate) throw new Error("DUPLICATE_SLUG");
      const existing = store.categories.find(
        (candidate) => candidate.categoryId === category.categoryId
      );
      if (existing && existing.slug !== normalizedSlug) {
        throw new Error("CATEGORY_SLUG_IMMUTABLE");
      }
      const normalized = { ...category, slug: normalizedSlug };
      const index = store.categories.findIndex(
        (candidate) => candidate.categoryId === category.categoryId
      );
      if (index < 0) store.categories.push(normalized);
      else store.categories[index] = normalized;
      await writeStore(store);
      return normalized;
    });
  },

  async deleteCategory(categoryId: string) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const target = store.categories.find((c) => c.categoryId === categoryId);
      if (!target) return { ok: false as const, code: "NOT_FOUND" as const };
      const productCount = store.products.filter((p) =>
        p.categorySlugs.includes(target.slug)
      ).length;
      if (productCount > 0) {
        return {
          ok: false as const,
          code: "CATEGORY_IN_USE" as const,
          productCount,
        };
      }
      store.categories = store.categories.filter(
        (c) => c.categoryId !== categoryId
      );
      await writeStore(store);
      return { ok: true as const };
    });
  },

  async reorderCategories(orderedIds: string[]) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
      let nextOrder = orderedIds.length + 1;
      for (const category of store.categories) {
        const assigned = orderMap.get(category.categoryId);
        category.sortOrder = assigned ?? nextOrder++;
      }
      store.categories.sort((a, b) => a.sortOrder - b.sortOrder);
      await writeStore(store);
      return [...store.categories];
    });
  },

  async getCategoryProductCounts() {
    const store = await readStore();
    const counts: Record<string, number> = {};
    for (const product of store.products) {
      for (const slug of product.categorySlugs) {
        counts[slug] = (counts[slug] ?? 0) + 1;
      }
    }
    return counts;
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

    if (query.minPrice !== undefined && query.minPrice >= 0) {
      items = items.filter((p) => p.price >= query.minPrice!);
    }

    if (query.maxPrice && query.maxPrice > 0) {
      items = items.filter((p) => p.price <= query.maxPrice!);
    }

    if (query.brand) {
      items = items.filter((p) => p.brand === query.brand);
    }

    if (query.shape) {
      items = items.filter((p) => p.frameType === query.shape);
    }

    if (query.color) {
      items = items.filter((p) =>
        p.variants.some(
          (variant) =>
            variant.frameColorEn === query.color ||
            variant.frameColorHi === query.color
        )
      );
    }

    if (query.size) {
      items = items.filter((p) => p.size === query.size);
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
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const synced = syncHeaderPricesFromVariants(normalizeProduct(product));
      const idx = store.products.findIndex((p) => p.productId === synced.productId);
      if (idx === -1) {
        store.products.unshift(synced);
      } else {
        store.products[idx] = synced;
      }
      if (synced.variants.length > 0) {
        applyStockOperationToStore(store, {
          operationId: `product-save:${randomUUID()}`,
          kind: "set_available",
          items: synced.variants.map((variant) => ({
            productVariantId: variant.productVariantId,
            availableStock: variant.availableStock,
          })),
          notes: "Product stock updated",
        });
      }
      const saved = store.products.find((p) => p.productId === synced.productId)!;
      await writeStore(store);
      return saved;
    });
  },

  async upsertManyBySku(incoming: Product[]) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      let created = 0;
      let updated = 0;
      const stockTargets = new Map<string, number>();

      for (const prod of incoming) {
        const incomingVar = prod.variants[0];
        const firstSku = incomingVar?.sku?.trim().toUpperCase();
        if (!firstSku) continue;

        const existingIdx = store.products.findIndex((p) =>
          p.variants.some((v) => v.sku.trim().toUpperCase() === firstSku)
        );

        if (existingIdx === -1) {
          const normalized = normalizeProduct(prod);
          store.products.unshift(normalized);
          for (const variant of normalized.variants) {
            stockTargets.set(variant.productVariantId, variant.availableStock);
          }
          created++;
        } else {
          const existing = store.products[existingIdx];
          const varIdx = existing.variants.findIndex(
            (v) => v.sku.trim().toUpperCase() === firstSku
          );
          const mergedVariants = [...existing.variants];
          let stockVariantId = incomingVar.productVariantId;
          if (varIdx !== -1) {
            stockVariantId = mergedVariants[varIdx].productVariantId;
            mergedVariants[varIdx] = {
              ...mergedVariants[varIdx],
              ...incomingVar,
              productVariantId: stockVariantId,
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
          stockTargets.set(stockVariantId, incomingVar.availableStock);
          updated++;
        }
      }

      if (stockTargets.size > 0) {
        applyStockOperationToStore(store, {
          operationId: `import-stock:${randomUUID()}`,
          kind: "set_available",
          items: Array.from(stockTargets, ([productVariantId, availableStock]) => ({
            productVariantId,
            availableStock,
          })),
          notes: "Bulk import stock update",
        });
      }
      await writeStore(store);
      return { created, updated };
    });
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
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const source = store.products.find((p) => p.productId === productId);
      if (!source) return null;

      const newProductId = `prod-${randomUUID().slice(0, 8)}`;
      const copyName = `${source.nameEn} (Copy)`;
      const slugBase = source.slug.replace(/-copy-[a-z0-9]+$/i, "");
      const newSlug = `${slugBase}-copy-${randomUUID().slice(0, 4)}`;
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
      if (duplicated.variants.length > 0) {
        applyStockOperationToStore(store, {
          operationId: `product-duplicate:${randomUUID()}`,
          kind: "set_available",
          items: duplicated.variants.map((variant) => ({
            productVariantId: variant.productVariantId,
            availableStock: 0,
          })),
          notes: "Duplicated product initialized at zero stock",
        });
      }
      await writeStore(store);
      return duplicated;
    });
  },

  async updateVariantInline(productId, productVariantId, patch) {
    return serializeStockAdjustment(async () => {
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

      applyStockOperationToStore(store, {
        operationId: `product-variant-stock:${randomUUID()}`,
        kind: "set_available",
        items: [{ productVariantId, availableStock: nextStock }],
        notes: "Product variant stock updated",
      });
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
    });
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
      const variant = store.products.flatMap((product) => product.variants).find(
        (item) => item.productVariantId === productVariantId
      );
      if (!variant) return null;
      applyStockOperationToStore(store, {
        operationId: `adjust-stock:${randomUUID()}`,
        kind: "adjust_on_hand",
        items: [{ productVariantId, deltaOnHand: delta }],
        movementType: delta >= 0 ? "purchase_receipt" : "manual_adjust",
      });
      await writeStore(store);
      return variant.availableStock;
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
      const variant = store.products.flatMap((product) => product.variants).find(
        (item) => item.productVariantId === productVariantId
      );
      if (!variant) return null;
      applyStockOperationToStore(store, {
        operationId: adjustmentId,
        kind: "adjust_on_hand",
        items: [{ productVariantId, deltaOnHand: delta }],
        movementType: delta >= 0 ? "purchase_receipt" : "manual_adjust",
      });
      store.stockAdjustments.push({
        adjustmentId,
        productVariantId,
        delta,
        createdAt: new Date().toISOString(),
      });
      await writeStore(store);
      return variant.availableStock;
    });
  },

  async applyStockOperation(operation) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const result = applyStockOperationToStore(store, operation);
      if (!result.alreadyApplied) await writeStore(store);
      return result;
    });
  },

  async listInventory() {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const previousCount = store.inventory.length;
      const output: Array<InventoryRecord & { productName: string; sku: string; variantLabel: string }> = [];
      for (const product of store.products) {
        for (const variant of product.variants) {
          const record = ensureInventoryRecord(store, variant);
          variant.availableStock =
            record.quantityOnHand - record.quantityReserved;
          output.push({ ...record, productName: product.nameEn, sku: variant.sku, variantLabel: variant.variantLabel });
        }
      }
      if (store.inventory.length !== previousCount) await writeStore(store);
      return output;
    });
  },

  async updateInventory({ productVariantId, deltaOnHand, reorderLevel, movementType, notes }) {
    return serializeStockAdjustment(async () => {
      const store = await readStore();
      const product = store.products.find((item) => item.variants.some((variant) => variant.productVariantId === productVariantId));
      const variant = product?.variants.find((item) => item.productVariantId === productVariantId);
      if (!product || !variant) return { error: "Variant not found.", status: 404 };
      if (!Number.isInteger(deltaOnHand) || (deltaOnHand === 0 && reorderLevel === undefined)) return { error: "Enter a non-zero whole-number stock change or a reorder level.", status: 400 };
      if (reorderLevel !== undefined && (!Number.isInteger(reorderLevel) || reorderLevel < 0)) return { error: "Reorder level must be a whole number, 0 or more.", status: 400 };
      if (movementType === "damage_writeoff" && deltaOnHand > 0) return { error: "Damaged stock write-offs must reduce stock.", status: 400 };
      if (movementType === "purchase_receipt" && deltaOnHand < 0) return { error: "Purchase receipts must add stock.", status: 400 };
      try {
        applyStockOperationToStore(store, {
          operationId: `inventory-adjust:${randomUUID()}`,
          kind: "adjust_on_hand",
          items: [{ productVariantId, deltaOnHand }],
          movementType,
          reorderLevel,
          notes,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Stock update failed.";
        return {
          error: message,
          status: message.includes("reserved") ? 409 : 400,
        };
      }
      const record = ensureInventoryRecord(store, variant);
      if (reorderLevel !== undefined) record.reorderLevel = reorderLevel;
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
