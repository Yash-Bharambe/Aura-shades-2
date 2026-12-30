import { catalogRepo } from "@/lib/repos/catalog";
import type { StoredOrder } from "@/lib/repos/orders";

export async function restockOrderItemsOnce(
  order: StoredOrder,
  reason: "cancel" | "return"
): Promise<void> {
  for (const item of order.items) {
    const stock = await catalogRepo.adjustVariantStockOnce(
      `${reason}:${order.orderId}:${item.orderItemId}`,
      item.productVariantId,
      item.quantity
    );
    if (stock === null) {
      throw new Error(`Could not restock SKU ${item.skuSnapshot}.`);
    }
  }
}
