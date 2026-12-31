import { expirePendingOrders } from "@/lib/repos/order-stock";
import { couponRepo } from "@/lib/repos/coupons";
import { ordersRepo } from "@/lib/repos/orders";

export async function expireOrdersAndReleaseCoupons(now = new Date()) {
  const result = await expirePendingOrders(now);
  const orders = await ordersRepo.listAll();
  const cancelledOrderIds = new Set(
    orders
      .filter((order) => order.orderStatus === "cancelled")
      .map((order) => order.orderId)
  );
  await couponRepo.releaseForOrders(cancelledOrderIds);
  return result;
}
