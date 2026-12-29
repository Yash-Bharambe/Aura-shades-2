import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Locale } from "@/lib/types";

export interface CustomerRecord {
  customerId: string;
  name: string;
  mobile: string;
  email: string;
  passwordHash: string;
  isActive: boolean;
  mobileVerifiedAt: string | null;
  whatsappOptIn: boolean;
  createdAt: string;
}

export interface SessionRecord {
  tokenHash: string;
  customerId: string;
  createdAt: string;
  expiresAt: string;
}

export interface OtpRecord {
  otpId: string;
  mobile: string;
  code: string;
  purpose: "signup" | "login";
  expiresAt: string;
  consumedAt: string | null;
}

export interface SavedAddressRecord {
  addressId: string;
  customerId: string;
  label: string;
  recipient: string;
  mobile: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
  createdAt: string;
}

export interface WishlistRecord {
  customerId: string;
  productVariantId: string;
  createdAt: string;
}

export interface ReviewRecord {
  reviewId: string;
  productId: string;
  productSlug: string;
  customerId: string;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  locale: Locale;
  isVerifiedPurchase: boolean;
  createdAt: string;
}

export interface SavedCartItem {
  productVariantId: string;
  quantity: number;
}

interface UsersFileSchema {
  customers: CustomerRecord[];
  sessions: SessionRecord[];
  otps: OtpRecord[];
  addresses: SavedAddressRecord[];
  wishlists: WishlistRecord[];
  reviews: ReviewRecord[];
  carts: Record<string, SavedCartItem[]>; // customerId -> items
}

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");

const EMPTY_STORE: UsersFileSchema = {
  customers: [],
  sessions: [],
  otps: [],
  addresses: [],
  wishlists: [],
  reviews: [
    {
      reviewId: "rev-seed-1",
      productId: "prod-1",
      productSlug: "classic-gold-aviator",
      customerId: "seed-user-1",
      customerName: "Rahul Verma",
      rating: 5,
      title: "Great for bike riding!",
      comment: "Lightweight frame and cuts harsh sunlight easily. Worth the price.",
      locale: "en",
      isVerifiedPurchase: true,
      createdAt: "2026-12-22T09:00:00Z",
    },
    {
      reviewId: "rev-seed-2",
      productId: "prod-2",
      productSlug: "urban-matte-wayfarer",
      customerId: "seed-user-2",
      customerName: "Ananya Singh",
      rating: 5,
      title: "बहुत बढ़िया क्वालिटी",
      comment: "पोलराइज़्ड लेंस सच में काम करते हैं और लुक बहुत क्लासी है।",
      locale: "hi",
      isVerifiedPurchase: true,
      createdAt: "2026-12-24T11:30:00Z",
    },
  ],
  carts: {},
};

async function readStore(): Promise<UsersFileSchema> {
  try {
    const raw = await fs.readFile(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<UsersFileSchema>;
    return {
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      otps: Array.isArray(parsed.otps) ? parsed.otps : [],
      addresses: Array.isArray(parsed.addresses) ? parsed.addresses : [],
      wishlists: Array.isArray(parsed.wishlists) ? parsed.wishlists : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : EMPTY_STORE.reviews,
      carts: parsed.carts && typeof parsed.carts === "object" ? parsed.carts : {},
    };
  } catch {
    return structuredClone(EMPTY_STORE);
  }
}

async function writeStore(store: UsersFileSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${USERS_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmp, USERS_FILE);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const usersRepo = {
  // ---- Customers ----
  async findByEmailOrMobile(identifier: string): Promise<CustomerRecord | null> {
    const store = await readStore();
    const id = identifier.trim().toLowerCase();
    return (
      store.customers.find(
        (c) => c.email.toLowerCase() === id || c.mobile === id
      ) ?? null
    );
  },

  async findById(customerId: string): Promise<CustomerRecord | null> {
    const store = await readStore();
    return store.customers.find((c) => c.customerId === customerId) ?? null;
  },

  async createCustomer(input: {
    name: string;
    mobile: string;
    email: string;
    password: string;
    whatsappOptIn: boolean;
  }): Promise<CustomerRecord> {
    const store = await readStore();
    const customer: CustomerRecord = {
      customerId: randomUUID(),
      name: input.name.trim(),
      mobile: input.mobile.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash: hashPassword(input.password),
      isActive: false,
      mobileVerifiedAt: null,
      whatsappOptIn: input.whatsappOptIn,
      createdAt: new Date().toISOString(),
    };
    store.customers.push(customer);
    await writeStore(store);
    return customer;
  },

  async activateCustomer(customerId: string): Promise<CustomerRecord | null> {
    const store = await readStore();
    const idx = store.customers.findIndex((c) => c.customerId === customerId);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    store.customers[idx] = {
      ...store.customers[idx],
      isActive: true,
      mobileVerifiedAt: now,
    };
    await writeStore(store);
    return store.customers[idx];
  },

  // ---- OTPs ----
  async createOtp(mobile: string, code: string, purpose: "signup" | "login"): Promise<OtpRecord> {
    const store = await readStore();
    const otp: OtpRecord = {
      otpId: randomUUID(),
      mobile: mobile.trim(),
      code,
      purpose,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      consumedAt: null,
    };
    // Invalidate older unconsumed OTPs for same mobile+purpose
    store.otps = store.otps.map((o) =>
      o.mobile === otp.mobile && o.purpose === purpose && !o.consumedAt
        ? { ...o, consumedAt: new Date().toISOString() }
        : o
    );
    store.otps.push(otp);
    await writeStore(store);
    return otp;
  },

  async verifyOtp(mobile: string, code: string, purpose: "signup" | "login"): Promise<boolean> {
    const store = await readStore();
    const now = Date.now();
    const idx = store.otps.findIndex(
      (o) =>
        o.mobile === mobile.trim() &&
        o.purpose === purpose &&
        !o.consumedAt &&
        new Date(o.expiresAt).getTime() > now &&
        o.code === code.trim()
    );
    if (idx === -1) return false;
    store.otps[idx].consumedAt = new Date().toISOString();
    await writeStore(store);
    return true;
  },

  // ---- Sessions ----
  async createSession(customerId: string): Promise<string> {
    const store = await readStore();
    const rawToken = randomBytes(32).toString("hex");
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 24 * 60 * 60_000);
    store.sessions.push({
      tokenHash: hashToken(rawToken),
      customerId,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    });
    await writeStore(store);
    return rawToken;
  },

  async getSessionCustomer(rawToken: string): Promise<CustomerRecord | null> {
    const store = await readStore();
    const th = hashToken(rawToken);
    const session = store.sessions.find(
      (s) => s.tokenHash === th && new Date(s.expiresAt).getTime() > Date.now()
    );
    if (!session) return null;
    const customer = store.customers.find(
      (c) => c.customerId === session.customerId && c.isActive
    );
    return customer ?? null;
  },

  async revokeSession(rawToken: string): Promise<void> {
    const store = await readStore();
    const th = hashToken(rawToken);
    store.sessions = store.sessions.filter((s) => s.tokenHash !== th);
    await writeStore(store);
  },

  // ---- Cart Merge ----
  async mergeCart(customerId: string, incoming: SavedCartItem[]): Promise<SavedCartItem[]> {
    const store = await readStore();
    const existing = store.carts[customerId] ?? [];
    const map = new Map<string, number>();
    for (const item of existing) {
      map.set(item.productVariantId, item.quantity);
    }
    for (const item of incoming) {
      if (!item.productVariantId || item.quantity < 1) continue;
      map.set(
        item.productVariantId,
        Math.min(100, (map.get(item.productVariantId) ?? 0) + item.quantity)
      );
    }
    const merged = Array.from(map.entries()).map(([productVariantId, quantity]) => ({
      productVariantId,
      quantity,
    }));
    store.carts[customerId] = merged;
    await writeStore(store);
    return merged;
  },

  // ---- Addresses ----
  async listAddresses(customerId: string): Promise<SavedAddressRecord[]> {
    const store = await readStore();
    return store.addresses.filter((a) => a.customerId === customerId);
  },

  async saveAddress(
    customerId: string,
    input: Omit<SavedAddressRecord, "addressId" | "customerId" | "createdAt">
  ): Promise<SavedAddressRecord> {
    const store = await readStore();
    const isFirst = !store.addresses.some((a) => a.customerId === customerId);
    const makeDefault = input.isDefault || isFirst;

    if (makeDefault) {
      store.addresses = store.addresses.map((a) =>
        a.customerId === customerId ? { ...a, isDefault: false } : a
      );
    }

    const record: SavedAddressRecord = {
      ...input,
      addressId: randomUUID(),
      customerId,
      isDefault: makeDefault,
      createdAt: new Date().toISOString(),
    };
    store.addresses.push(record);
    await writeStore(store);
    return record;
  },

  async setDefaultAddress(customerId: string, addressId: string): Promise<boolean> {
    const store = await readStore();
    const exists = store.addresses.some(
      (a) => a.customerId === customerId && a.addressId === addressId
    );
    if (!exists) return false;
    store.addresses = store.addresses.map((a) =>
      a.customerId === customerId
        ? { ...a, isDefault: a.addressId === addressId }
        : a
    );
    await writeStore(store);
    return true;
  },

  async deleteAddress(customerId: string, addressId: string): Promise<boolean> {
    const store = await readStore();
    const before = store.addresses.length;
    store.addresses = store.addresses.filter(
      (a) => !(a.customerId === customerId && a.addressId === addressId)
    );
    if (store.addresses.length === before) return false;
    await writeStore(store);
    return true;
  },

  // ---- Wishlist ----
  async listWishlist(customerId: string): Promise<string[]> {
    const store = await readStore();
    return store.wishlists
      .filter((w) => w.customerId === customerId)
      .map((w) => w.productVariantId);
  },

  async addWishlist(customerId: string, productVariantId: string): Promise<void> {
    const store = await readStore();
    const exists = store.wishlists.some(
      (w) => w.customerId === customerId && w.productVariantId === productVariantId
    );
    if (!exists) {
      store.wishlists.push({
        customerId,
        productVariantId,
        createdAt: new Date().toISOString(),
      });
      await writeStore(store);
    }
  },

  async removeWishlist(customerId: string, productVariantId: string): Promise<void> {
    const store = await readStore();
    store.wishlists = store.wishlists.filter(
      (w) => !(w.customerId === customerId && w.productVariantId === productVariantId)
    );
    await writeStore(store);
  },

  // ---- Reviews ----
  async listReviewsBySlug(slug: string): Promise<ReviewRecord[]> {
    const store = await readStore();
    return store.reviews
      .filter((r) => r.productSlug === slug)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async addReview(
    input: Omit<ReviewRecord, "reviewId" | "createdAt">
  ): Promise<{ ok: true; review: ReviewRecord } | { ok: false; code: "REVIEW_EXISTS" }> {
    const store = await readStore();
    const exists = store.reviews.some(
      (r) => r.customerId === input.customerId && r.productId === input.productId
    );
    if (exists) {
      return { ok: false, code: "REVIEW_EXISTS" };
    }
    const review: ReviewRecord = {
      ...input,
      reviewId: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    store.reviews.unshift(review);
    await writeStore(store);
    return { ok: true, review };
  },

  async listAllReviews(): Promise<ReviewRecord[]> {
    const store = await readStore();
    return [...store.reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async adminDeleteReview(reviewId: string): Promise<boolean> {
    const store = await readStore();
    const before = store.reviews.length;
    store.reviews = store.reviews.filter((r) => r.reviewId !== reviewId);
    if (store.reviews.length === before) return false;
    await writeStore(store);
    return true;
  },

  async deleteReview(customerId: string, reviewId: string): Promise<boolean> {
    const store = await readStore();
    const before = store.reviews.length;
    store.reviews = store.reviews.filter(
      (r) => !(r.reviewId === reviewId && r.customerId === customerId)
    );
    if (store.reviews.length === before) return false;
    await writeStore(store);
    return true;
  },
};
