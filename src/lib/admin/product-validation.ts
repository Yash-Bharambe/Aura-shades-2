import type { Product, ProductVariant, ProductVariantImage } from "@/lib/types";

export const FRAME_SHAPES = [
  { value: "aviator", label: "Aviator" },
  { value: "wayfarer", label: "Wayfarer" },
  { value: "round", label: "Round" },
  { value: "cat_eye", label: "Cat Eye" },
  { value: "square", label: "Square" },
  { value: "sport", label: "Sport" },
] as const;

export const GENDERS = [
  { value: "men", label: "Men" },
  { value: "women", label: "Women" },
  { value: "unisex", label: "Unisex" },
] as const;

export const VARIANT_SIZES = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "free", label: "Free Size" },
] as const;

export interface EditorImageInput {
  imageId: string;
  imageUrl: string;
  blobPath?: string | null;
  altText: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface EditorVariantInput {
  productVariantId: string;
  sku: string;
  frameColorEn: string;
  frameColorHi: string;
  lensColorEn: string;
  lensColorHi: string;
  size: "" | "small" | "medium" | "large" | "free";
  price: string; // raw input string to keep typed values and never prefill
  mrp: string;
  availableStock: string;
  isAvailable: boolean;
  modelNum: string;
  images: EditorImageInput[];
}

export interface EditorProductInput {
  productId?: string;
  status: "draft" | "active" | "archived";
  nameEn: string;
  nameHi: string;
  brand: string;
  frameType: "" | Product["frameType"];
  gender: "" | Product["gender"];
  descriptionEn: string;
  descriptionHi: string;
  categorySlugs?: string[];
  polarized: boolean;
  isFeatured: boolean;
  material: string;
  lensStyle: string;
  rimType: string;
  variants: EditorVariantInput[];
}

export interface VariantValidationErrors {
  sku?: string;
  frameColorEn?: string;
  lensColorEn?: string;
  size?: string;
  price?: string;
  mrp?: string;
  availableStock?: string;
  images?: string;
}

export interface ProductValidationErrors {
  nameEn?: string;
  brand?: string;
  frameType?: string;
  gender?: string;
  variants?: string;
  variantErrors: Record<string, VariantValidationErrors>;
}

export function hasValidationErrors(errors: ProductValidationErrors): boolean {
  if (
    errors.nameEn ||
    errors.brand ||
    errors.frameType ||
    errors.gender ||
    errors.variants
  ) {
    return true;
  }
  return Object.values(errors.variantErrors).some(
    (ve) => Object.keys(ve).length > 0
  );
}

export function validateProductInput(
  input: EditorProductInput,
  mode: "draft" | "publish",
  existingProducts: Product[] = [],
  currentProductId?: string
): ProductValidationErrors {
  const errors: ProductValidationErrors = { variantErrors: {} };

  if (!input.nameEn.trim()) {
    errors.nameEn = "Product name in English is required.";
  }

  // Collect all SKUs from OTHER products for global uniqueness
  const otherSkus = new Set<string>();
  for (const prod of existingProducts) {
    if (currentProductId && prod.productId === currentProductId) continue;
    for (const v of prod.variants) {
      const normalized = v.sku.trim().toUpperCase();
      if (normalized) otherSkus.add(normalized);
    }
  }

  if (mode === "publish" && input.variants.length === 0) {
    errors.variants = "Add at least one variant before publishing.";
  }

  const seenInForm = new Map<string, string>();
  let publishReadyVariantCount = 0;

  for (const v of input.variants) {
    const ve: VariantValidationErrors = {};
    const sku = v.sku.trim().toUpperCase();

    if (sku) {
      if (seenInForm.has(sku)) {
        ve.sku = `Duplicate SKU "${sku}" in this product.`;
      } else if (otherSkus.has(sku)) {
        ve.sku = `SKU "${sku}" is already used by another product.`;
      } else {
        seenInForm.set(sku, v.productVariantId);
      }
    } else if (mode === "publish") {
      ve.sku = "SKU is required to publish.";
    }

    const priceTrim = v.price.trim();
    const mrpTrim = v.mrp.trim();
    const stockTrim = v.availableStock.trim();

    let priceNum: number | null = null;
    if (priceTrim !== "") {
      const parsed = Number(priceTrim);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        ve.price = "Selling price must be greater than 0.";
      } else {
        priceNum = parsed;
      }
    } else if (mode === "publish") {
      ve.price = "Selling price is required.";
    }

    if (mrpTrim !== "") {
      const parsed = Number(mrpTrim);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        ve.mrp = "MRP must be greater than 0.";
      } else if (priceNum !== null && parsed < priceNum) {
        ve.mrp = "MRP must be at least the selling price.";
      }
    } else if (mode === "publish" && priceNum !== null) {
      // Optional if blank -> defaults to price? No, prompt says validate MRP >= price.
      ve.mrp = "MRP is required to publish (must be at least selling price).";
    }

    if (stockTrim !== "") {
      const parsed = Number(stockTrim);
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
        ve.availableStock = "Stock must be a whole number, 0 or more.";
      }
    } else if (mode === "publish") {
      ve.availableStock = "Stock is required (0 or more).";
    }

    if (mode === "publish" && v.images.length === 0) {
      ve.images = "Upload at least one photo for this variant to publish.";
    }

    const hasVariantData =
      sku.length > 0 &&
      priceNum !== null &&
      priceNum > 0 &&
      stockTrim !== "" &&
      !ve.availableStock &&
      v.images.length > 0;

    if (hasVariantData && Object.keys(ve).length === 0 && v.isAvailable) {
      publishReadyVariantCount++;
    }

    if (Object.keys(ve).length > 0) {
      errors.variantErrors[v.productVariantId] = ve;
    }
  }

  if (mode === "publish" && input.variants.length > 0 && publishReadyVariantCount === 0) {
    if (!errors.variants) {
      errors.variants =
        "Publishing requires at least one active variant with SKU, price, stock, and a photo.";
    }
  }

  return errors;
}

export function formatINRAdmin(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function getEffectiveVariantPrice(
  product: Product,
  variant: ProductVariant
): number {
  return variant.priceOverride ?? product.price;
}

export function getEffectiveVariantMrp(
  product: Product,
  variant: ProductVariant
): number {
  return variant.mrpOverride ?? product.mrp;
}

export function getVariantPriceRange(product: Product): {
  min: number;
  max: number;
} {
  if (product.variants.length === 0) {
    return { min: product.price, max: product.price };
  }
  const prices = product.variants.map((v) =>
    getEffectiveVariantPrice(product, v)
  );
  return {
    min: Math.min(...prices),
    max: Math.max(...prices),
  };
}

export function deriveColorHex(colorName: string, fallback = "#1f2937"): string {
  const c = colorName.toLowerCase();
  if (c.includes("gold")) return "#b45309";
  if (c.includes("silver") || c.includes("grey") || c.includes("gray")) return "#64748b";
  if (c.includes("blue") || c.includes("navy")) return "#0284c7";
  if (c.includes("green")) return "#15803d";
  if (c.includes("brown") || c.includes("tortoise") || c.includes("amber")) return "#78350f";
  if (c.includes("red") || c.includes("wine") || c.includes("maroon")) return "#9f1239";
  if (c.includes("pink") || c.includes("rose")) return "#e11d48";
  if (c.includes("black") || c.includes("smoke")) return "#111827";
  if (c.includes("orange") || c.includes("fire")) return "#ea580c";
  if (c.includes("yellow")) return "#ca8a04";
  return fallback;
}

export function buildVariantLabel(frameColor: string, lensColor: string): string {
  const parts = [frameColor.trim(), lensColor.trim()].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : "Default";
}

export function normalizeVariantImagesForSave(
  productVariantId: string,
  images: EditorImageInput[]
): ProductVariantImage[] {
  return images
    .filter((img) => img.imageUrl.trim().length > 0)
    .map((img, index) => ({
      imageId: img.imageId,
      productVariantId,
      imageUrl: img.imageUrl.trim(),
      blobPath: img.blobPath ?? null,
      altText: img.altText.trim() || null,
      sortOrder: index + 1,
      isPrimary: index === 0,
      mediaType: "image" as const,
    }));
}
