import { NextRequest, NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { SEED_PRODUCTS } from "@/lib/data/seed";
import { usersRepo } from "@/lib/repos/users";

export async function POST(req: NextRequest) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const incoming = Array.isArray(body.items) ? body.items : [];
    const merged = await usersRepo.mergeCart(
      customer.customerId,
      incoming.map((i: { productVariantId?: string; quantity?: number }) => ({
        productVariantId: String(i.productVariantId ?? ""),
        quantity: Number(i.quantity ?? 1),
      }))
    );

    // Hydrate with live catalog data so client localStorage gets full item details
    const hydrated = merged
      .map((entry) => {
        for (const p of SEED_PRODUCTS) {
          const v = p.variants.find((x) => x.productVariantId === entry.productVariantId);
          if (!v || !v.isAvailable || v.availableStock <= 0) continue;
          return {
            productVariantId: v.productVariantId,
            productId: p.productId,
            slug: p.slug,
            sku: v.sku,
            nameEn: p.nameEn,
            nameHi: p.nameHi,
            variantLabel: v.variantLabel,
            frameColorEn: v.frameColorEn,
            frameColorHi: v.frameColorHi,
            lensColorEn: v.lensColorEn,
            lensColorHi: v.lensColorHi,
            frameHex: v.frameHex,
            lensHex: v.lensHex,
            frameType: p.frameType,
            unitPrice: v.priceOverride ?? p.price,
            unitMrp: v.mrpOverride ?? p.mrp,
            maxStock: v.availableStock,
            quantity: Math.min(v.availableStock, entry.quantity),
          };
        }
        return null;
      })
      .filter(Boolean);

    return NextResponse.json({ items: hydrated });
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid cart merge payload." } },
      { status: 400 }
    );
  }
}
