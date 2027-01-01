import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  buildVariantLabel,
  deriveColorHex,
  hasValidationErrors,
  normalizeVariantImagesForSave,
  validateProductInput,
  type EditorProductInput,
} from "@/lib/admin/product-validation";
import { fillMissingHindi } from "@/lib/admin/server-translation";
import { catalogRepo } from "@/lib/repos/catalog";
import { settingsRepo } from "@/lib/repos/settings";
import type { Product, ProductVariant } from "@/lib/types";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function mapEditorToProduct(
  input: EditorProductInput,
  mode: "draft" | "publish",
  existing: Product | undefined,
  defaults: { defaultHsnCode: string; defaultGstRate: number }
): Product {
  const productId = existing?.productId ?? `prod-${randomUUID().slice(0, 8)}`;
  const slug =
    existing?.slug ??
    `${slugify(input.nameEn) || "product"}-${productId.slice(-6)}`;

  const frameType = (input.frameType || existing?.frameType || "wayfarer") as Product["frameType"];
  const gender = (input.gender || existing?.gender || "unisex") as Product["gender"];

  const variants: ProductVariant[] = input.variants.map((v) => {
    const vid = v.productVariantId?.trim() || `var-${randomUUID().slice(0, 8)}`;
    const priceVal = v.price.trim() ? Number(v.price) : 0;
    const mrpVal = v.mrp.trim() ? Number(v.mrp) : priceVal;
    const stockVal = v.availableStock.trim() ? Number(v.availableStock) : 0;
    const images = normalizeVariantImagesForSave(vid, v.images);
    const frameColor = v.frameColorEn.trim();
    const lensColor = v.lensColorEn.trim();

    return {
      productVariantId: vid,
      productId,
      sku: v.sku.trim().toUpperCase(),
      size: (v.size || existing?.size || "medium") as Product["size"],
      modelNum: v.modelNum.trim() || null,
      variantLabel: buildVariantLabel(frameColor, lensColor),
      frameColorEn: frameColor,
      frameColorHi: v.frameColorHi.trim() || null,
      lensColorEn: lensColor,
      lensColorHi: v.lensColorHi.trim() || null,
      frameHex: deriveColorHex(frameColor, "#1f2937"),
      lensHex: deriveColorHex(lensColor, "#374151"),
      priceOverride: priceVal > 0 ? priceVal : null,
      mrpOverride: mrpVal > 0 ? mrpVal : null,
      imageUrl: images[0]?.imageUrl ?? null,
      images,
      isAvailable: Boolean(v.isAvailable),
      availableStock: Number.isInteger(stockVal) && stockVal >= 0 ? stockVal : 0,
    };
  });

  const pricedVariants = variants.filter((v) => (v.priceOverride ?? 0) > 0);
  const lowestPrice =
    pricedVariants.length > 0
      ? Math.min(...pricedVariants.map((v) => v.priceOverride!))
      : existing?.price ?? 0;
  const lowestVariant = pricedVariants.find((v) => v.priceOverride === lowestPrice);
  const lowestMrp =
    lowestVariant?.mrpOverride ?? Math.max(lowestPrice, existing?.mrp ?? 0);

  const categorySlugs: string[] = [];
  if (frameType === "aviator") categorySlugs.push("aviators");
  if (frameType === "wayfarer" || frameType === "square") categorySlugs.push("wayfarers");
  if (frameType === "cat_eye" || frameType === "round" || gender === "women") {
    categorySlugs.push("retro-women");
  }
  if (input.polarized) categorySlugs.push("polarized");
  if (categorySlugs.length === 0) categorySlugs.push("wayfarers");

  return {
    productId,
    slug,
    status: mode === "publish" ? "active" : input.status === "archived" ? "archived" : "draft",
    nameEn: input.nameEn.trim(),
    nameHi: input.nameHi.trim() || null,
    descriptionEn: input.descriptionEn.trim(),
    descriptionHi: input.descriptionHi.trim() || null,
    categorySlugs:
      Array.isArray(input.categorySlugs) && input.categorySlugs.length > 0
        ? input.categorySlugs
        : existing?.categorySlugs?.length
        ? existing.categorySlugs
        : categorySlugs,
    gender,
    frameType,
    size: variants[0]?.size ?? existing?.size ?? "medium",
    material: input.material.trim(),
    lensStyle: input.lensStyle.trim(),
    rimType: input.rimType.trim(),
    polarized: Boolean(input.polarized),
    brand: input.brand.trim(),
    hsnCode: existing?.hsnCode ?? defaults.defaultHsnCode,
    gstRate: existing?.gstRate ?? defaults.defaultGstRate,
    price: lowestPrice,
    mrp: Math.max(lowestPrice, lowestMrp),
    isFeatured: Boolean(input.isFeatured),
    ratingSummary: existing?.ratingSummary ?? { reviewCount: 0, avgRating: 0 },
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    variants,
  };
}

async function translateMissingProductFields(
  input: EditorProductInput
): Promise<void> {
  const [nameHi, descriptionHi, variants] = await Promise.all([
    fillMissingHindi(input.nameEn, input.nameHi),
    fillMissingHindi(input.descriptionEn, input.descriptionHi),
    Promise.all(
      input.variants.map(async (variant) => {
        const [frameColorHi, lensColorHi] = await Promise.all([
          fillMissingHindi(variant.frameColorEn, variant.frameColorHi),
          fillMissingHindi(variant.lensColorEn, variant.lensColorHi),
        ]);
        return { ...variant, frameColorHi, lensColorHi };
      })
    ),
  ]);
  input.nameHi = nameHi;
  input.descriptionHi = descriptionHi;
  input.variants = variants;
}

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const products = await catalogRepo.listAllProducts();
  return NextResponse.json({ products });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await req.json();
    const mode: "draft" | "publish" =
      body.mode === "publish" || body.status === "active" ? "publish" : "draft";

    const input: EditorProductInput = {
      status: mode === "publish" ? "active" : "draft",
      nameEn: String(body.nameEn ?? ""),
      nameHi: String(body.nameHi ?? ""),
      brand: String(body.brand ?? ""),
      frameType: (body.frameType ?? "") as EditorProductInput["frameType"],
      gender: (body.gender ?? "") as EditorProductInput["gender"],
      descriptionEn: String(body.descriptionEn ?? ""),
      descriptionHi: String(body.descriptionHi ?? ""),
      categorySlugs: Array.isArray(body.categorySlugs)
        ? body.categorySlugs.map(String)
        : undefined,
      polarized: Boolean(body.polarized),
      isFeatured: Boolean(body.isFeatured),
      material: String(body.material ?? ""),
      lensStyle: String(body.lensStyle ?? ""),
      rimType: String(body.rimType ?? ""),
      variants: Array.isArray(body.variants)
        ? body.variants.map((v: Record<string, unknown>) => ({
            productVariantId: String(v.productVariantId ?? `var-${randomUUID().slice(0, 8)}`),
            sku: String(v.sku ?? ""),
            frameColorEn: String(v.frameColorEn ?? ""),
            frameColorHi: String(v.frameColorHi ?? ""),
            lensColorEn: String(v.lensColorEn ?? ""),
            lensColorHi: String(v.lensColorHi ?? ""),
            size: (v.size ?? "") as EditorProductInput["variants"][number]["size"],
            price: v.price !== undefined && v.price !== null ? String(v.price) : "",
            mrp: v.mrp !== undefined && v.mrp !== null ? String(v.mrp) : "",
            availableStock:
              v.availableStock !== undefined && v.availableStock !== null
                ? String(v.availableStock)
                : "",
            isAvailable: v.isAvailable !== false,
            modelNum: String(v.modelNum ?? ""),
            images: Array.isArray(v.images) ? v.images : [],
          }))
        : [],
    };
    await translateMissingProductFields(input);

    const existingProducts = await catalogRepo.listAllProducts();
    const errors = validateProductInput(input, mode, existingProducts);
    if (hasValidationErrors(errors)) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Please fix the highlighted fields.",
            fieldErrors: errors,
          },
        },
        { status: 400 }
      );
    }

    const settings = await settingsRepo.get();
    const product = mapEditorToProduct(input, mode, undefined, {
      defaultHsnCode: settings.defaultHsnCode,
      defaultGstRate: settings.defaultGstRate,
    });
    const saved = await catalogRepo.upsertProduct(product);
    return NextResponse.json({ product: saved }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not save product." } },
      { status: 500 }
    );
  }
}
