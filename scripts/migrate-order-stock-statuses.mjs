import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data");
const apply = process.argv.includes("--apply");
const now = new Date();

async function readJson(filename) {
  const file = path.join(dataDir, filename);
  return JSON.parse(await fs.readFile(file, "utf8"));
}

async function writeJsonAtomically(filename, value) {
  const file = path.join(dataDir, filename);
  const temporary = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fs.rename(temporary, file);
}

function pushMigrationEvent(order, event) {
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  if (!history.some((entry) => entry.eventId === event.eventId)) {
    history.push(event);
  }
  order.statusHistory = history;
}

function migrateOrders(file) {
  const counts = {
    orders: file.orders.length,
    legacyUnreserved: 0,
    bookedToPacked: 0,
    unverifiedShippedToPacked: 0,
    ndrExceptions: 0,
    expiredPendingCancelled: 0,
    capturedCancelledFlaggedRefund: 0,
  };
  file.orders = file.orders.map((source) => {
    const order = { ...source };
    if (!order.stockReservationStatus) {
      order.stockReservationStatus = "legacy_unreserved";
      counts.legacyUnreserved++;
    }

    if (order.shipmentStatus === "booked") {
      order.shipmentStatus = "packed";
      if (order.orderStatus === "shipped") order.orderStatus = "packed";
      counts.bookedToPacked++;
    } else if (
      order.orderStatus === "shipped" &&
      !order.shipmentStatus
    ) {
      order.orderStatus = "packed";
      order.shipmentStatus = "packed";
      counts.unverifiedShippedToPacked++;
    } else if (order.shipmentStatus === "ndr") {
      order.shipmentStatus = "in_transit";
      order.shipmentException ??= {
        type: "ndr",
        note: "Migrated legacy NDR; original exception note was not stored.",
        reportedAt: order.updatedAt ?? order.placedAt ?? now.toISOString(),
      };
      counts.ndrExceptions++;
    }
    if (
      order.shipmentStatus &&
      ![
        "pending",
        "packed",
        "picked_up",
        "in_transit",
        "out_for_delivery",
        "delivered",
        "rto_initiated",
        "rto_delivered",
        "cancelled",
      ].includes(order.shipmentStatus)
    ) {
      throw new Error(
        `Unknown shipment status ${order.shipmentStatus} on order ${order.orderNumber}.`
      );
    }

    if (
      order.orderStatus === "pending_payment" &&
      order.expiresAt &&
      new Date(order.expiresAt).getTime() <= now.getTime() &&
      order.paymentStatus !== "paid"
    ) {
      order.orderStatus = "cancelled";
      order.cancelReason = "checkout_expired";
      if (order.paymentMethod === "prepaid") order.paymentStatus = "failed";
      pushMigrationEvent(order, {
        eventId: `migration-expiry:${order.orderId}`,
        timestamp: now.toISOString(),
        action: "order_expired",
        fromStatus: "pending_payment",
        toStatus: "cancelled",
        note: "Expired unpaid legacy order; no stock was released because it had no reservation.",
        actor: "system",
      });
      counts.expiredPendingCancelled++;
    }
    if (
      ["cancelled", "returned"].includes(order.orderStatus) &&
      order.paymentMethod === "prepaid" &&
      ["paid", "partially_refunded"].includes(order.paymentStatus) &&
      order.refundStatus !== "completed" &&
      order.paymentStatus !== "refunded"
    ) {
      const eventId = `migration-refund-review:${order.orderId}`;
      const hasAuditEvent = (order.statusHistory ?? []).some(
        (event) => event.eventId === eventId
      );
      if (
        order.refundReviewRequired !== true ||
        !order.refundStatus ||
        !hasAuditEvent
      ) {
        order.refundReviewRequired = true;
        order.refundStatus ??= "pending";
        pushMigrationEvent(order, {
          eventId,
          timestamp: now.toISOString(),
          action: "refund_review_opened",
          toStatus: order.orderStatus,
          note: "Captured prepaid payment on a cancelled/returned legacy order; admin must review the full refund.",
          actor: "system",
        });
        counts.capturedCancelledFlaggedRefund++;
      }
    }
    return order;
  });
  return counts;
}

function migrateReviews(file) {
  const counts = { reviews: file.reviews.length, publishedToApproved: 0, deletedTombstones: 0 };
  file.reviews = file.reviews.map((source) => {
    const review = { ...source };
    if (review.reviewStatus === "published") {
      review.reviewStatus = "approved";
      counts.publishedToApproved++;
    } else if (review.reviewStatus === "deleted") {
      const deleted = [...(review.moderationHistory ?? [])]
        .reverse()
        .find((event) => event.action === "deleted");
      review.reviewStatus = "rejected";
      review.deletedAt ??= deleted?.timestamp ?? review.createdAt ?? now.toISOString();
      review.deletedBy ??= deleted?.actor ?? "unknown";
      counts.deletedTombstones++;
    }
    if (!["pending", "approved", "rejected"].includes(review.reviewStatus)) {
      throw new Error(`Unknown review status on review ${review.reviewId}.`);
    }
    return review;
  });
  return counts;
}

function migrateCatalog(file) {
  const inventory = Array.isArray(file.inventory) ? file.inventory : [];
  const byVariant = new Map(
    inventory.map((record) => [record.productVariantId, { ...record }])
  );
  let createdInventoryRecords = 0;
  let variantStockSynced = 0;
  for (const product of file.products ?? []) {
    for (const variant of product.variants ?? []) {
      let record = byVariant.get(variant.productVariantId);
      if (!record) {
        record = {
          warehouseId: "local-default",
          productVariantId: variant.productVariantId,
          quantityOnHand: variant.availableStock,
          quantityReserved: 0,
          reorderLevel: 5,
          updatedAt: now.toISOString(),
        };
        byVariant.set(variant.productVariantId, record);
        createdInventoryRecords++;
      }
      if (
        !Number.isInteger(record.quantityOnHand) ||
        !Number.isInteger(record.quantityReserved) ||
        record.quantityReserved < 0 ||
        record.quantityOnHand < record.quantityReserved
      ) {
        throw new Error(`Invalid inventory quantities for ${variant.productVariantId}.`);
      }
      const availableStock = record.quantityOnHand - record.quantityReserved;
      if (variant.availableStock !== availableStock) variantStockSynced++;
      variant.availableStock = availableStock;
    }
  }
  file.inventory = [...byVariant.values()];
  file.stockAdjustments ??= [];
  file.stockOperations ??= [];
  file.stockMovements ??= [];
  return {
    products: file.products?.length ?? 0,
    variants: (file.products ?? []).reduce(
      (total, product) => total + (product.variants?.length ?? 0),
      0
    ),
    inventoryRecords: file.inventory.length,
    createdInventoryRecords,
    variantStockSynced,
  };
}

const [catalog, orders, users] = await Promise.all([
  readJson("catalog.json"),
  readJson("orders.json"),
  readJson("users.json"),
]);

const before = {
  shipmentStatuses: orders.orders.reduce((counts, order) => {
    const status = order.shipmentStatus ?? "(missing)";
    counts[status] = (counts[status] ?? 0) + 1;
    return counts;
  }, {}),
  reviewStatuses: users.reviews.reduce((counts, review) => {
    counts[review.reviewStatus ?? "(missing)"] =
      (counts[review.reviewStatus ?? "(missing)"] ?? 0) + 1;
    return counts;
  }, {}),
};

const orderCounts = migrateOrders(orders);
const reviewCounts = migrateReviews(users);
const catalogCounts = migrateCatalog(catalog);

const report = {
  mode: apply ? "APPLY" : "DRY RUN (no files written)",
  dataDirectory: dataDir,
  before,
  planned: {
    catalog: catalogCounts,
    orders: orderCounts,
    reviews: reviewCounts,
    afterShipmentStatuses: orders.orders.reduce((counts, order) => {
      const status = order.shipmentStatus ?? "(missing)";
      counts[status] = (counts[status] ?? 0) + 1;
      return counts;
    }, {}),
    afterReviewStatuses: users.reviews.reduce((counts, review) => {
      const status = review.deletedAt ? `${review.reviewStatus} (deleted tombstone)` : review.reviewStatus;
      counts[status] = (counts[status] ?? 0) + 1;
      return counts;
    }, {}),
    stockSafety: "All orders without a reservation marker become legacy_unreserved; their stock is not adjusted.",
  },
};

console.log(JSON.stringify(report, null, 2));
if (apply) {
  await writeJsonAtomically("catalog.json", catalog);
  await writeJsonAtomically("orders.json", orders);
  await writeJsonAtomically("users.json", users);
  console.log("Applied JSON status and inventory migration.");
}
