import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Locale } from "@/lib/types";
import type { CouponApplicationSnapshot } from "@/lib/checkout/coupons";

export interface ShippingAddressSnapshot {
  recipient: string;
  mobile: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface StoredOrderItem {
  orderItemId: string;
  productVariantId: string;
  skuSnapshot: string;
  productNameSnapshot: string;
  hsnCodeSnapshot: string;
  quantity: number;
  unitMrp: string;
  unitPrice: string;
  discountShare: string;
  gstRate: string;
  taxAmount: string;
  lineTotal: string;
}

export interface OrderAuditEvent {
  eventId: string;
  timestamp: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  note?: string;
  actor: "admin" | "system";
}

export interface CodVerification {
  result: "verified" | "failed";
  channel: "phone" | "message";
  verifiedAt: string;
  verifiedBy: "admin" | "system";
  note?: string;
}

export interface ReturnInspection {
  result: "restock" | "do_not_restock";
  status: "pending" | "completed";
  inspectedAt: string;
  inspectedBy: "admin";
  legacyRestockConfirmed?: boolean;
  note?: string;
}

export type ShipmentStatus =
  | "pending"
  | "packed"
  | "picked_up"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "rto_initiated"
  | "rto_delivered"
  | "cancelled";

export type ShipmentActionStatus = ShipmentStatus | "ndr";

export interface ShipmentException {
  type: "ndr";
  note: string;
  reportedAt: string;
}

export interface StoredOrder {
  orderId: string;
  orderNumber: string;
  customerId?: string;
  orderType: "standard";
  orderStatus: "pending_payment" | "confirmed" | "packed" | "shipped" | "delivered" | "cancelled" | "returned";
  paymentMethod: "prepaid" | "cod";
  paymentMethodDetail: "upi" | "credit_card" | "debit_card" | "cod" | null;
  paymentStatus: "pending" | "paid" | "failed" | "refunded" | "partially_refunded";
  gateway: "razorpay" | "cod";
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  couponCodeSnapshot: string | null;
  couponApplications?: CouponApplicationSnapshot[];
  prepaidDiscountAmount: string;
  subtotalAmount: string;
  discountAmount: string;
  shippingFee: string;
  codFeeAmount: string;
  taxAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalAmount: string;
  gstType: "intra_state" | "inter_state";
  dispatchStateSnapshot: string;
  shippingAddressSnapshot: ShippingAddressSnapshot;
  locale: Locale;
  mockCodOtp?: string;
  courierName?: string | null;
  awbNumber?: string | null;
  trackingUrl?: string | null;
  shipmentStatus?: ShipmentStatus;
  shipmentException?: ShipmentException | null;
  notifyCustomerOnShip?: boolean;
  cancelReason?: string | null;
  refundReviewRequired?: boolean;
  refundStatus?: "pending" | "processing" | "completed" | "failed";
  codVerification?: CodVerification;
  returnInspection?: ReturnInspection;
  restockStatus?: "pending" | "completed";
  restockedAt?: string;
  stockReservationStatus?:
    | "legacy_unreserved"
    | "reservation_failed"
    | "reservation_pending"
    | "reserved"
    | "release_pending"
    | "released"
    | "commit_pending"
    | "committed"
    | "restock_pending"
    | "restocked";
  stockOperationId?: string;
  staffNotes?: string;
  statusHistory?: OrderAuditEvent[];
  items: StoredOrderItem[];
  placedAt: string;
  expiresAt: string | null;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");

interface OrdersFileSchema {
  lastSequence: number;
  orders: StoredOrder[];
}

async function readStore(): Promise<OrdersFileSchema> {
  try {
    const raw = await fs.readFile(ORDERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as OrdersFileSchema;
    if (Array.isArray(parsed.orders)) {
      parsed.orders = parsed.orders.map((order) => ({
        ...order,
        stockReservationStatus:
          order.stockReservationStatus ?? "legacy_unreserved",
      }));
      return parsed;
    }
  } catch {
    // File does not exist yet
  }
  return { lastSequence: 100000, orders: [] };
}

async function writeStore(store: OrdersFileSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${ORDERS_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmpFile, ORDERS_FILE);
}

function nextUpdatedAt(current: string): string {
  const previousMs = new Date(current).getTime();
  const nextMs = Number.isFinite(previousMs) ? previousMs + 1 : 0;
  return new Date(Math.max(Date.now(), nextMs)).toISOString();
}

let writeQueue: Promise<void> = Promise.resolve();

function serializeWrite<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation, operation);
  writeQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

/**
 * Clean OrdersRepo interface.
 * Steps 2-4: local JSON file store (data/orders.json).
 * Step 5: swap implementation to PostgreSQL.
 */
export const ordersRepo = {
  async create(
    input: Omit<StoredOrder, "orderId" | "orderNumber" | "placedAt" | "updatedAt">,
    orderNumberPrefix = "AS-"
  ): Promise<StoredOrder> {
    return serializeWrite(async () => {
      const store = await readStore();
      const nextSeq = store.lastSequence + 1;
      const now = new Date().toISOString();

      const order: StoredOrder = {
        ...input,
        orderId: randomUUID(),
        orderNumber: `${orderNumberPrefix}${nextSeq}`,
        placedAt: now,
        updatedAt: now,
      };

      store.lastSequence = nextSeq;
      store.orders.unshift(order);
      await writeStore(store);
      return order;
    });
  },

  async findById(orderId: string): Promise<StoredOrder | null> {
    const store = await readStore();
    return store.orders.find((o) => o.orderId === orderId) ?? null;
  },

  async update(
    orderId: string,
    patch: Partial<StoredOrder>
  ): Promise<StoredOrder | null> {
    return serializeWrite(async () => {
      const store = await readStore();
      const idx = store.orders.findIndex((o) => o.orderId === orderId);
      if (idx === -1) return null;

      const updated: StoredOrder = {
        ...store.orders[idx],
        ...patch,
        updatedAt: nextUpdatedAt(store.orders[idx].updatedAt),
      };
      store.orders[idx] = updated;
      await writeStore(store);
      return updated;
    });
  },

  async updateIfUnchanged(
    orderId: string,
    expectedUpdatedAt: string,
    patch: Partial<StoredOrder>
  ): Promise<
    | { status: "updated"; order: StoredOrder }
    | { status: "conflict" }
    | { status: "not_found" }
  > {
    return serializeWrite(async () => {
      const store = await readStore();
      const idx = store.orders.findIndex((order) => order.orderId === orderId);
      if (idx === -1) return { status: "not_found" };
      if (store.orders[idx].updatedAt !== expectedUpdatedAt) {
        return { status: "conflict" };
      }
      const updated: StoredOrder = {
        ...store.orders[idx],
        ...patch,
        updatedAt: nextUpdatedAt(store.orders[idx].updatedAt),
      };
      store.orders[idx] = updated;
      await writeStore(store);
      return { status: "updated", order: updated };
    });
  },

  async listByCustomer(customerId: string): Promise<StoredOrder[]> {
    const store = await readStore();
    return store.orders.filter((o) => o.customerId === customerId);
  },

  async listAll(): Promise<StoredOrder[]> {
    const store = await readStore();
    return store.orders;
  },
};
