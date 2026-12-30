import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  normalizeImportRows,
  type ColumnMapping,
} from "@/lib/admin/bulk-import";
import { catalogRepo } from "@/lib/repos/catalog";
import type { Product } from "@/lib/types";

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await req.json();
    const dataRows = Array.isArray(body.dataRows) ? (body.dataRows as string[][]) : [];
    const mapping = (body.mapping ?? {}) as ColumnMapping;
    const imagesBySku = body.imagesBySku && typeof body.imagesBySku === "object" ? body.imagesBySku as Record<string, Array<{ url: string; blobPath?: string }>> : {};

    const normalized = normalizeImportRows(dataRows, mapping);
    const validProducts: Product[] = normalized
      .filter((r) => !r.skipped && r.errors.length === 0 && r.product !== null)
      .map((r) => {
        const product = r.product!;
        const sku = product.variants[0]?.sku.toUpperCase();
        const images = Array.isArray(imagesBySku[sku]) ? imagesBySku[sku].slice(0, 5) : [];
        product.variants[0].images = images.map((image, index) => ({ imageId: `import-${Date.now()}-${index}`, productVariantId: product.variants[0].productVariantId, imageUrl: image.url, blobPath: image.blobPath ?? null, altText: product.nameEn, sortOrder: index + 1, isPrimary: index === 0, mediaType: "image" as const }));
        product.variants[0].imageUrl = images[0]?.url ?? null;
        return product;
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
