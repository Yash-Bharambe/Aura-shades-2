import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Locale } from "@/lib/types";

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

/**
 * Clean OrdersRepo interface.
 * Steps 2-4: local JSON file store (data/orders.json).
 * Step 5: swap implementation to PostgreSQL.
 */
export const ordersRepo = {
  async create(
    input: Omit<StoredOrder, "orderId" | "orderNumber" | "placedAt" | "updatedAt">
  ): Promise<StoredOrder> {
    const store = await readStore();
    const nextSeq = store.lastSequence + 1;
    const now = new Date().toISOString();

    const order: StoredOrder = {
      ...input,
      orderId: randomUUID(),
      orderNumber: `AS-${nextSeq}`,
      placedAt: now,
      updatedAt: now,
    };

    store.lastSequence = nextSeq;
    store.orders.unshift(order);
    await writeStore(store);
    return order;
  },

  async findById(orderId: string): Promise<StoredOrder | null> {
    const store = await readStore();
    return store.orders.find((o) => o.orderId === orderId) ?? null;
  },

  async update(
    orderId: string,
    patch: Partial<StoredOrder>
  ): Promise<StoredOrder | null> {
    const store = await readStore();
    const idx = store.orders.findIndex((o) => o.orderId === orderId);
    if (idx === -1) return null;

    const updated: StoredOrder = {
      ...store.orders[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    store.orders[idx] = updated;
    await writeStore(store);
    return updated;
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
