import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getVariantImages } from "@/lib/product-presentation";
import { catalogRepo } from "@/lib/repos/catalog";
import { expireOrdersAndReleaseCoupons } from "@/lib/repos/order-coupon-lifecycle";
import { ordersRepo } from "@/lib/repos/orders";
import { settingsRepo } from "@/lib/repos/settings";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  await expireOrdersAndReleaseCoupons();
  const [orders, products, settings] = await Promise.all([
    ordersRepo.listAll(),
    catalogRepo.listAllProducts(),
    settingsRepo.get(),
  ]);

  const variantThumbnails: Record<string, string> = {};
  for (const p of products) {
    for (const v of p.variants) {
      const firstImg = getVariantImages(v)[0];
      if (firstImg?.imageUrl) {
        variantThumbnails[v.productVariantId] = firstImg.imageUrl;
      }
    }
  }

  return NextResponse.json({
    orders,
    variantThumbnails,
    storeContact: {
      storeDisplayName: settings.storeDisplayName,
      legalBusinessName: settings.legalBusinessName,
      businessAddress: settings.businessAddress,
      supportPhone: settings.supportPhone,
      refundShippingFeeByDefault: settings.refundShippingFeeByDefault,
    },
  });
}
