import { randomUUID } from "node:crypto";
import { catalogRepo, type StockOperationKind } from "@/lib/repos/catalog";
import { ordersRepo, type StoredOrder } from "@/lib/repos/orders";

type PendingStockStatus =
  | "reservation_pending"
  | "release_pending"
  | "commit_pending"
  | "restock_pending";

type CompletedStockStatus = "reserved" | "released" | "committed" | "restocked";

const OPERATION_BY_PENDING_STATUS: Record<
  PendingStockStatus,
  { kind: StockOperationKind; completed: CompletedStockStatus }
> = {
  reservation_pending: { kind: "reserve", completed: "reserved" },
  release_pending: { kind: "release", completed: "released" },
  commit_pending: { kind: "commit", completed: "committed" },
  restock_pending: { kind: "return_restock", completed: "restocked" },
};

function stockItems(order: StoredOrder) {
  return order.items.map((item) => ({
    productVariantId: item.productVariantId,
    quantity: item.quantity,
  }));
}

async function runPendingStockOperation(order: StoredOrder): Promise<StoredOrder> {
  const pendingStatus = order.stockReservationStatus as PendingStockStatus;
  const operation = OPERATION_BY_PENDING_STATUS[pendingStatus];
  if (!operation || !order.stockOperationId) {
    throw new Error(`Order ${order.orderNumber} has no resumable stock operation.`);
  }

  await catalogRepo.applyStockOperation({
    operationId: order.stockOperationId,
    kind: operation.kind,
    items: stockItems(order),
    notes: `${operation.kind} for order ${order.orderNumber}`,
  });

  const latest = await ordersRepo.findById(order.orderId);
  if (!latest) throw new Error(`Order ${order.orderNumber} was not found.`);
  if (latest.stockReservationStatus === operation.completed) return latest;
  if (
    latest.stockReservationStatus !== pendingStatus ||
    latest.stockOperationId !== order.stockOperationId
  ) {
    throw new Error(`Order ${order.orderNumber} changed during its stock operation.`);
  }

  const update = await ordersRepo.updateIfUnchanged(
    latest.orderId,
    latest.updatedAt,
    { stockReservationStatus: operation.completed }
  );
  if (update.status === "updated") return update.order;
  const refreshed = await ordersRepo.findById(order.orderId);
  if (refreshed?.stockReservationStatus === operation.completed) return refreshed;
  throw new Error(`Could not finalize stock operation for ${order.orderNumber}.`);
}

async function startStockOperation(
  order: StoredOrder,
  pendingStatus: PendingStockStatus,
  operationId: string
): Promise<StoredOrder> {
  if (order.stockReservationStatus === pendingStatus && order.stockOperationId) {
    if (order.stockOperationId !== operationId) {
      throw new Error(`Order ${order.orderNumber} has a different pending stock operation.`);
    }
    return runPendingStockOperation(order);
  }
  const update = await ordersRepo.updateIfUnchanged(
    order.orderId,
    order.updatedAt,
    {
      stockReservationStatus: pendingStatus,
      stockOperationId: operationId,
    }
  );
  if (update.status === "updated") return runPendingStockOperation(update.order);
  const latest = await ordersRepo.findById(order.orderId);
  if (
    latest?.stockReservationStatus === pendingStatus &&
    latest.stockOperationId === operationId
  ) {
    return runPendingStockOperation(latest);
  }
  throw new Error(`Order ${order.orderNumber} changed before stock could be updated.`);
}

export async function reserveOrderItems(order: StoredOrder): Promise<StoredOrder> {
  if (order.stockReservationStatus === "reserved") return order;
  if (order.stockReservationStatus !== "reservation_pending") {
    throw new Error(`Order ${order.orderNumber} is not awaiting stock reservation.`);
  }
  if (!order.stockOperationId) {
    return startStockOperation(
      order,
      "reservation_pending",
      `stock:reserve:${order.orderId}`
    );
  }
  return runPendingStockOperation(order);
}

export async function resumeOrderStockOperation(
  order: StoredOrder
): Promise<StoredOrder> {
  const status = order.stockReservationStatus;
  if (
    status !== "reservation_pending" &&
    status !== "release_pending" &&
    status !== "commit_pending" &&
    status !== "restock_pending"
  ) {
    return order;
  }
  return runPendingStockOperation(order);
}

export async function expirePendingOrders(
  now = new Date()
): Promise<{ expired: number; resumed: number }> {
  const orders = await ordersRepo.listAll();
  let expired = 0;
  let resumed = 0;
  for (const order of orders) {
    let current = order;
    if (
      current.orderStatus === "cancelled" &&
      current.stockReservationStatus === "reserved"
    ) {
      await releaseOrderReservation(current);
      resumed++;
      continue;
    }
    if (
      current.stockReservationStatus === "reservation_pending" ||
      current.stockReservationStatus === "release_pending" ||
      current.stockReservationStatus === "commit_pending" ||
      current.stockReservationStatus === "restock_pending"
    ) {
      current = await resumeOrderStockOperation(current);
      resumed++;
    }
    if (
      current.orderStatus === "cancelled" &&
      current.stockReservationStatus === "reserved"
    ) {
      await releaseOrderReservation(current);
      resumed++;
      continue;
    }

    if (
      current.orderStatus !== "pending_payment" ||
      !current.expiresAt ||
      new Date(current.expiresAt).getTime() > now.getTime() ||
      current.paymentStatus === "paid"
    ) {
      continue;
    }
    const event = {
      eventId: randomUUID(),
      timestamp: now.toISOString(),
      action: "order_expired",
      fromStatus: order.orderStatus,
      toStatus: "cancelled",
      note: "Unpaid checkout expired; only an existing stock reservation will be released.",
      actor: "system" as const,
    };
    const update = await ordersRepo.updateIfUnchanged(
      current.orderId,
      current.updatedAt,
      {
        orderStatus: "cancelled",
        cancelReason: "checkout_expired",
        paymentStatus:
          current.paymentMethod === "prepaid" ? "failed" : current.paymentStatus,
        statusHistory: [...(current.statusHistory ?? []), event],
      }
    );
    if (update.status !== "updated") continue;
    await releaseOrderReservation(update.order);
    expired++;
  }
  return { expired, resumed };
}

export async function releaseOrderReservation(
  order: StoredOrder
): Promise<StoredOrder> {
  if (
    order.stockReservationStatus === "legacy_unreserved" ||
    order.stockReservationStatus === "reservation_failed"
  ) {
    return order;
  }
  if (order.stockReservationStatus === "released") return order;
  if (order.stockReservationStatus === "reservation_pending") {
    const reserved = await reserveOrderItems(order);
    return releaseOrderReservation(reserved);
  }
  if (order.stockReservationStatus !== "reserved") {
    if (order.stockReservationStatus === "release_pending") {
      return runPendingStockOperation(order);
    }
    throw new Error(`Order ${order.orderNumber} has no reservation to release.`);
  }
  return startStockOperation(
    order,
    "release_pending",
    `stock:release:${order.orderId}`
  );
}

export async function commitOrderReservation(
  order: StoredOrder
): Promise<StoredOrder> {
  if (order.stockReservationStatus === "legacy_unreserved") return order;
  if (order.stockReservationStatus === "committed") return order;
  if (order.stockReservationStatus !== "reserved") {
    if (order.stockReservationStatus === "commit_pending") {
      return runPendingStockOperation(order);
    }
    throw new Error(`Order ${order.orderNumber} has no reservation to commit.`);
  }
  return startStockOperation(
    order,
    "commit_pending",
    `stock:commit:${order.orderId}`
  );
}

export async function restockOrderItemsOnce(
  order: StoredOrder,
  reason: "cancel" | "return",
  confirmLegacyUnreserved = false
): Promise<StoredOrder> {
  if (reason === "cancel") {
    return releaseOrderReservation(order);
  }

  if (order.stockReservationStatus === "legacy_unreserved") {
    if (!confirmLegacyUnreserved) {
      throw new Error(
        "Legacy order stock was never reserved. Confirm before restocking to avoid duplicating stock."
      );
    }
    return startStockOperation(
      order,
      "restock_pending",
      `stock:return-restock:${order.orderId}`
    );
  }
  if (order.stockReservationStatus === "restocked") return order;
  if (order.stockReservationStatus !== "committed") {
    if (order.stockReservationStatus === "restock_pending") {
      return runPendingStockOperation(order);
    }
    throw new Error(`Order ${order.orderNumber} stock was not committed.`);
  }
  return startStockOperation(
    order,
    "restock_pending",
    `stock:return-restock:${order.orderId}:${randomUUID()}`
  );
}
