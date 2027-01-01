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
import type { Product, ProductVariant } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const product = await catalogRepo.getProductById(id);
  if (!product) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Product not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ product });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  const existing = await catalogRepo.getProductById(id);
  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Product not found." } },
      { status: 404 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }

  const mode: "draft" | "publish" =
    body.mode === "publish" ||
    body.status === "active" ||
    (!body.mode && !body.status && existing.status === "active")
      ? "publish"
      : "draft";

  const nextStatus: Product["status"] =
    body.status === "archived"
      ? "archived"
      : mode === "publish"
      ? "active"
      : "draft";

  const input: EditorProductInput = {
    productId: existing.productId,
    status: nextStatus,
    nameEn: String(body.nameEn ?? existing.nameEn),
    nameHi: String(body.nameHi ?? existing.nameHi ?? ""),
    brand: String(body.brand ?? existing.brand),
    frameType: (body.frameType ?? existing.frameType) as EditorProductInput["frameType"],
    gender: (body.gender ?? existing.gender) as EditorProductInput["gender"],
    descriptionEn: String(body.descriptionEn ?? existing.descriptionEn),
    descriptionHi: String(body.descriptionHi ?? existing.descriptionHi ?? ""),
    categorySlugs: Array.isArray(body.categorySlugs)
      ? body.categorySlugs.map(String)
      : existing.categorySlugs,
    polarized:
      body.polarized !== undefined ? Boolean(body.polarized) : existing.polarized,
    isFeatured:
      body.isFeatured !== undefined ? Boolean(body.isFeatured) : existing.isFeatured,
    material: String(body.material ?? existing.material),
    lensStyle: String(body.lensStyle ?? existing.lensStyle),
    rimType: String(body.rimType ?? existing.rimType),
    variants: Array.isArray(body.variants)
      ? body.variants.map((raw) => {
          const v = raw as Record<string, unknown>;
          return {
            productVariantId: String(
              v.productVariantId ?? `var-${randomUUID().slice(0, 8)}`
            ),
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
            images: Array.isArray(v.images)
              ? (v.images as EditorProductInput["variants"][number]["images"])
              : [],
          };
        })
      : [],
  };
  const [nameHi, descriptionHi, translatedVariants] = await Promise.all([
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
  input.variants = translatedVariants;

  const allProducts = await catalogRepo.listAllProducts();
  const errors = validateProductInput(
    input,
    nextStatus === "archived" ? "draft" : mode,
    allProducts,
    existing.productId
  );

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

  const variants: ProductVariant[] = input.variants.map((v) => {
    const vid = v.productVariantId.trim() || `var-${randomUUID().slice(0, 8)}`;
    const priceVal = v.price.trim() ? Number(v.price) : 0;
    const mrpVal = v.mrp.trim() ? Number(v.mrp) : priceVal;
    const stockVal = v.availableStock.trim() ? Number(v.availableStock) : 0;
    const images = normalizeVariantImagesForSave(vid, v.images);
    const frameColor = v.frameColorEn.trim();
    const lensColor = v.lensColorEn.trim();

    return {
      productVariantId: vid,
      productId: existing.productId,
      sku: v.sku.trim().toUpperCase(),
      size: (v.size || existing.size || "medium") as Product["size"],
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

  const updatedProduct: Product = {
    ...existing,
    status: nextStatus,
    nameEn: input.nameEn.trim(),
    nameHi: input.nameHi.trim() || null,
    descriptionEn: input.descriptionEn.trim(),
    descriptionHi: input.descriptionHi.trim() || null,
    categorySlugs: Array.isArray(input.categorySlugs)
      ? input.categorySlugs
      : existing.categorySlugs,
    brand: input.brand.trim(),
    frameType: (input.frameType || existing.frameType) as Product["frameType"],
    gender: (input.gender || existing.gender) as Product["gender"],
    size: variants[0]?.size ?? existing.size,
    material: input.material.trim(),
    lensStyle: input.lensStyle.trim(),
    rimType: input.rimType.trim(),
    polarized: input.polarized,
    isFeatured: input.isFeatured,
    variants,
  };

  try {
    const saved = await catalogRepo.upsertProduct(updatedProduct);
    return NextResponse.json({ product: saved });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not save changes." } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  // Archive instead of hard-deleting to preserve order history
  const archived = await catalogRepo.setProductStatus(id, "archived");
  if (!archived) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Product not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ product: archived });
}
