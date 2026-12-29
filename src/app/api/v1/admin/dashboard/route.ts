import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo } from "@/lib/repos/catalog";
import { ordersRepo } from "@/lib/repos/orders";
import { usersRepo } from "@/lib/repos/users";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  const [products, orders, reviews] = await Promise.all([
    catalogRepo.listAllProducts(),
    ordersRepo.listAll(),
    usersRepo.listAllReviews(),
  ]);

  const activeProducts = products.filter((p) => p.status === "active").length;
  const lowStockCount = products.reduce(
    (acc, p) =>
      acc + p.variants.filter((v) => v.availableStock <= 10).length,
    0
  );
  const confirmedOrders = orders.filter((o) => o.orderStatus !== "cancelled");
  const gmv = confirmedOrders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
  const prepaidCount = orders.filter((o) => o.paymentMethod === "prepaid").length;
  const codCount = orders.filter((o) => o.paymentMethod === "cod").length;

  return NextResponse.json({
    kpis: {
      totalOrders: orders.length,
      gmv: Number(gmv.toFixed(2)),
      prepaidCount,
      codCount,
      activeProducts,
      lowStockCount,
      totalReviews: reviews.length,
    },
    recentOrders: orders.slice(0, 5),
  });
}
