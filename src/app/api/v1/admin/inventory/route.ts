import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo } from "@/lib/repos/catalog";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const products = await catalogRepo.listAllProducts();
  const rows = products.flatMap((p) =>
    p.variants.map((v) => ({
      productId: p.productId,
      productName: p.nameEn,
      productVariantId: v.productVariantId,
      sku: v.sku,
      variantLabel: v.variantLabel,
      availableStock: v.availableStock,
      isLowStock: v.availableStock <= 10,
    }))
  );
  return NextResponse.json({ rows });
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const productVariantId = String(body.productVariantId ?? "");
    const delta = Number(body.delta);
    if (!productVariantId || !Number.isInteger(delta) || delta === 0) {
      return NextResponse.json(
        { error: { code: "VALIDATION_FAILED", message: "Variant ID and non-zero integer delta required." } },
        { status: 400 }
      );
    }
    const nextStock = await catalogRepo.adjustVariantStock(productVariantId, delta);
    if (nextStock === null) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Variant not found." } },
        { status: 404 }
      );
    }
    return NextResponse.json({ productVariantId, availableStock: nextStock });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not adjust stock." } },
      { status: 500 }
    );
  }
}
