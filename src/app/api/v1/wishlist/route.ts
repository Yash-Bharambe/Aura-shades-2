import { NextResponse } from "next/server";
import { getCurrentCustomer } from "@/lib/auth";
import { SEED_PRODUCTS } from "@/lib/data/seed";
import { usersRepo } from "@/lib/repos/users";

export async function GET() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required." } },
      { status: 401 }
    );
  }
  const variantIds = await usersRepo.listWishlist(customer.customerId);
  const items = variantIds
    .map((vid) => {
      for (const p of SEED_PRODUCTS) {
        const v = p.variants.find((x) => x.productVariantId === vid);
        if (!v) continue;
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
        };
      }
      return null;
    })
    .filter(Boolean);

  return NextResponse.json({ variantIds, items });
}
