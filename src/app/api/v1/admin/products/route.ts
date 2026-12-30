import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo } from "@/lib/repos/catalog";
import type { Product } from "@/lib/types";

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
    const nameEn = String(body.nameEn ?? "").trim();
    const sku = String(body.sku ?? "").trim().toUpperCase();
    const price = Number(body.price);
    const mrp = Number(body.mrp || price);

    if (!nameEn || !sku || !Number.isFinite(price) || price <= 0) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Name, SKU, and valid price are required." } },
        { status: 400 }
      );
    }

    const productId = body.productId ? String(body.productId) : `prod-${randomUUID().slice(0, 8)}`;
    const slug =
      String(body.slug ?? "").trim() ||
      `${nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${sku.toLowerCase()}`;
    const productVariantId = body.productVariantId
      ? String(body.productVariantId)
      : `var-${randomUUID().slice(0, 8)}`;
    const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;

    const product: Product = {
      productId,
      slug,
      status: body.status === "draft" || body.status === "archived" ? body.status : "active",
      nameEn,
      nameHi: body.nameHi ? String(body.nameHi).trim() : null,
      descriptionEn: String(body.descriptionEn ?? "").trim(),
      descriptionHi: body.descriptionHi ? String(body.descriptionHi).trim() : null,
      categorySlugs: Array.isArray(body.categorySlugs) && body.categorySlugs.length > 0
        ? body.categorySlugs
        : ["wayfarers"],
      gender: body.gender === "men" || body.gender === "women" ? body.gender : "unisex",
      frameType: ["aviator", "wayfarer", "round", "cat_eye", "square", "sport"].includes(body.frameType)
        ? body.frameType
        : "wayfarer",
      size: ["small", "medium", "large", "free"].includes(body.size) ? body.size : "medium",
      material: String(body.material ?? ""),
      lensStyle: String(body.lensStyle ?? "UV400"),
      rimType: String(body.rimType ?? "Full Rim"),
      polarized: Boolean(body.polarized),
      brand: String(body.brand ?? "Aura Shades").trim() || "Aura Shades",
      hsnCode: "9004",
      gstRate: 18,
      price,
      mrp: Math.max(price, mrp),
      isFeatured: Boolean(body.isFeatured),
      ratingSummary: { reviewCount: 0, avgRating: 0 },
      createdAt: new Date().toISOString(),
      variants: [
        {
          productVariantId,
          productId,
          sku,
          variantLabel: `${body.frameColorEn || "Black"} / ${body.lensColorEn || "Smoke"}`,
          frameColorEn: String(body.frameColorEn || "Black"),
          frameColorHi: body.frameColorHi ? String(body.frameColorHi) : null,
          lensColorEn: String(body.lensColorEn || "Smoke"),
          lensColorHi: body.lensColorHi ? String(body.lensColorHi) : null,
          frameHex: String(body.frameHex || "#1f2937"),
          lensHex: String(body.lensHex || "#374151"),
          priceOverride: null,
          mrpOverride: null,
          imageUrl,
          images: imageUrl
            ? [
                {
                  imageId: randomUUID(),
                  productVariantId,
                  imageUrl,
                  altText: null,
                  sortOrder: 1,
                  isPrimary: true,
                  mediaType: "image",
                },
              ]
            : [],
          isAvailable: true,
          availableStock: Math.max(0, Number(body.availableStock ?? 20)),
        },
      ],
    };

    const saved = await catalogRepo.upsertProduct(product);
    return NextResponse.json({ product: saved }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not save product." } },
      { status: 500 }
    );
  }
}
