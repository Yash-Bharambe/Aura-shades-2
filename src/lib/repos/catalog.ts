import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { SEED_BANNERS, SEED_CATEGORIES, SEED_PRODUCTS } from "@/lib/data/seed";
import type { Banner, CatalogQuery, Category, Product } from "@/lib/types";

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
  deleteProduct(productId: string): Promise<boolean>;
  adjustVariantStock(productVariantId: string, delta: number): Promise<number | null>;
}

interface CatalogFileSchema {
  banners: Banner[];
  categories: Category[];
  products: Product[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const CATALOG_FILE = path.join(DATA_DIR, "catalog.json");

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
        products: parsed.products,
      };
    }
  } catch {
    // First read: initialize from seed
  }
  return {
    banners: SEED_BANNERS,
    categories: SEED_CATEGORIES,
    products: SEED_PRODUCTS,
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
    return store.products.filter((p) => p.status === "active" && p.isFeatured);
  },

  async listProducts(query: CatalogQuery) {
    const store = await readStore();
    let items = store.products.filter((p) => p.status === "active");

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
    return (
      store.products.find((p) => p.status === "active" && p.slug === slug) ??
      null
    );
  },

  async getProductById(productId: string) {
    const store = await readStore();
    return store.products.find((p) => p.productId === productId) ?? null;
  },

  async upsertProduct(product: Product) {
    const store = await readStore();
    const idx = store.products.findIndex((p) => p.productId === product.productId);
    if (idx === -1) {
      store.products.unshift(product);
    } else {
      store.products[idx] = product;
    }
    await writeStore(store);
    return product;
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
        store.products.unshift(prod);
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
          };
        } else {
          mergedVariants.push(incomingVar);
        }

        store.products[existingIdx] = {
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
        };
        updated++;
      }
    }

    await writeStore(store);
    return { created, updated };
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
    const store = await readStore();
    for (const product of store.products) {
      const variant = product.variants.find(
        (v) => v.productVariantId === productVariantId
      );
      if (!variant) continue;
      const next = Math.max(0, variant.availableStock + delta);
      variant.availableStock = next;
      await writeStore(store);
      return next;
    }
    return null;
  },
};

export const catalogRepo: CatalogRepo = localCatalogRepo;
