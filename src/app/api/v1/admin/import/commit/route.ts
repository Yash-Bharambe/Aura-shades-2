import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  normalizeImportRows,
  type ColumnMapping,
} from "@/lib/admin/bulk-import";
import { catalogRepo } from "@/lib/repos/catalog";
import type { Product, ProductVariantImage } from "@/lib/types";

interface ImportedImage {
  url: string;
  blobPath: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseImagesBySku(
  value: unknown
): Record<string, ImportedImage[]> | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;

  const parsed: Record<string, ImportedImage[]> = {};
  for (const [rawSku, rawImages] of Object.entries(value)) {
    const sku = rawSku.trim().toUpperCase();
    if (!sku || !Array.isArray(rawImages) || rawImages.length > 5) return null;

    const images: ImportedImage[] = [];
    for (const rawImage of rawImages) {
      if (!isRecord(rawImage) || typeof rawImage.url !== "string") return null;
      const match = /^\/uploads\/products\/([A-Za-z0-9._-]+)$/.exec(rawImage.url);
      if (!match || match[1].includes("..")) return null;

      const expectedBlobPath = `products/${match[1]}`;
      const blobPath =
        typeof rawImage.blobPath === "string"
          ? rawImage.blobPath
          : expectedBlobPath;
      if (
        blobPath !== expectedBlobPath ||
        !/\.(?:jpe?g|png|webp)$/i.test(match[1])
      ) {
        return null;
      }
      images.push({ url: rawImage.url, blobPath });
    }

    parsed[sku] = images;
  }
  return parsed;
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await req.json();
    if (!isRecord(body)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Invalid import payload." } },
        { status: 400 }
      );
    }
    const dataRows = Array.isArray(body.dataRows) ? (body.dataRows as string[][]) : [];
    const mapping = (body.mapping ?? {}) as ColumnMapping;
    const imagesBySku = parseImagesBySku(body.imagesBySku);
    if (!imagesBySku) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Imported images must be local product uploads, up to five per SKU." } },
        { status: 400 }
      );
    }

    const normalized = normalizeImportRows(dataRows, mapping);
    const validProducts: Product[] = normalized
      .filter((r) => !r.skipped && r.errors.length === 0 && r.product !== null)
      .map((r) => {
        const product = r.product!;
        const variant = product.variants[0];
        const images = imagesBySku[variant?.sku.trim().toUpperCase() ?? ""];
        if (!variant || !images?.length) return product;

        const productImages: ProductVariantImage[] = images.map(
          (image, index) => ({
            imageId: randomUUID(),
            productVariantId: variant.productVariantId,
            imageUrl: image.url,
            blobPath: image.blobPath,
            altText: product.nameEn,
            sortOrder: index + 1,
            isPrimary: index === 0,
            mediaType: "image",
          })
        );
        return {
          ...product,
          variants: [
            {
              ...variant,
              imageUrl: productImages[0].imageUrl,
              images: productImages,
            },
            ...product.variants.slice(1),
          ],
        };
      });

    const { created, updated } = await catalogRepo.upsertManyBySku(validProducts);
    const skippedCount = normalized.filter((r) => r.skipped).length;
    const errorRows = normalized.filter((r) => !r.skipped && r.errors.length > 0);
    const warningCount = normalized.reduce((s, r) => s + r.warnings.length, 0);

    return NextResponse.json({
      created,
      updated,
      skipped: skippedCount,
      errors: errorRows.length,
      warningCount,
      details: errorRows.map((r) => ({ row: r.rowIndex, errors: r.errors })),
    });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Bulk import failed." } },
      { status: 500 }
    );
  }
}
