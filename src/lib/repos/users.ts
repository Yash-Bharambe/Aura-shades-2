import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Locale } from "@/lib/types";
import { getPublishedReviews, summarizePublishedReviews } from "@/lib/reviews";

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

export type ReviewStatus = "pending" | "approved" | "rejected";

export interface ReviewModerationEvent {
  eventId: string;
  action: "rejected" | "restored" | "deleted";
  actor: string;
  timestamp: string;
  reason?: string;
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
  verifiedOrderId?: string | null;
  photoUrls?: string[];
  reviewStatus: ReviewStatus;
  deletedAt?: string | null;
  deletedBy?: string | null;
  rejectionReason?: string | null;
  moderationHistory: ReviewModerationEvent[];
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
  reviews: [],
  carts: {},
};

const DEMO_REVIEW_IDS = new Set(["rev-seed-1", "rev-seed-2"]);
const DEMO_REVIEW_REASON = "Non-genuine demo seed review";

function normalizeReviewRecord(raw: ReviewRecord): ReviewRecord {
  const history = Array.isArray(raw.moderationHistory)
    ? [...raw.moderationHistory]
    : [];
  const legacyStatus = raw.reviewStatus as string | undefined;
  let reviewStatus: ReviewStatus =
    legacyStatus === "published" ? "approved" :
    legacyStatus === "deleted" ? "rejected" :
    legacyStatus === "pending" || legacyStatus === "rejected" ? legacyStatus :
    "approved";
  let deletedAt = raw.deletedAt ?? null;
  let deletedBy = raw.deletedBy ?? null;
  if (legacyStatus === "deleted") {
    const deletedEvent = [...history]
      .reverse()
      .find((event) => event.action === "deleted");
    deletedAt = deletedEvent?.timestamp ?? raw.createdAt;
    deletedBy = deletedEvent?.actor ?? "unknown";
  }
  let rejectionReason = raw.rejectionReason ?? null;
  let isVerifiedPurchase = raw.isVerifiedPurchase === true;
  let verifiedOrderId = raw.verifiedOrderId ?? null;
  const photoUrls = Array.isArray(raw.photoUrls)
    ? raw.photoUrls.filter(
        (url): url is string => typeof url === "string" && url.trim().length > 0
      )
    : [];

  if (DEMO_REVIEW_IDS.has(raw.reviewId)) {
    reviewStatus = "rejected";
    rejectionReason = DEMO_REVIEW_REASON;
    isVerifiedPurchase = false;
    verifiedOrderId = null;
    if (
      !history.some(
        (event) => event.action === "rejected" && event.actor === "system"
      )
    ) {
      history.push({
        eventId: randomUUID(),
        action: "rejected",
        actor: "system",
        timestamp: new Date().toISOString(),
        reason: DEMO_REVIEW_REASON,
      });
    }
  } else if (isVerifiedPurchase && !verifiedOrderId) {
    isVerifiedPurchase = false;
  }

  return {
    ...raw,
    reviewStatus,
    deletedAt,
    deletedBy,
    rejectionReason,
    isVerifiedPurchase,
    verifiedOrderId,
    photoUrls,
    moderationHistory: history,
  };
}

async function readStore(): Promise<UsersFileSchema> {
  let raw: string;
  try {
    raw = await fs.readFile(USERS_FILE, "utf8");
  } catch {
    return structuredClone(EMPTY_STORE);
  }
  let parsed: Partial<UsersFileSchema>;
  try {
    parsed = JSON.parse(raw) as Partial<UsersFileSchema>;
  } catch {
    return structuredClone(EMPTY_STORE);
  }

  const rawReviews = Array.isArray(parsed.reviews) ? parsed.reviews : [];
  return {
    customers: Array.isArray(parsed.customers) ? parsed.customers : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    otps: Array.isArray(parsed.otps) ? parsed.otps : [],
    addresses: Array.isArray(parsed.addresses) ? parsed.addresses : [],
    wishlists: Array.isArray(parsed.wishlists) ? parsed.wishlists : [],
    reviews: rawReviews.map(normalizeReviewRecord),
    carts: parsed.carts && typeof parsed.carts === "object" ? parsed.carts : {},
  };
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
    return getPublishedReviews(store.reviews)
      .filter((r) => r.productSlug === slug)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async addReview(
    input: Omit<
      ReviewRecord,
      | "reviewId"
      | "createdAt"
      | "reviewStatus"
      | "rejectionReason"
      | "moderationHistory"
    >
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
      reviewStatus: "approved",
      deletedAt: null,
      deletedBy: null,
      rejectionReason: null,
      moderationHistory: [],
    };
    store.reviews.unshift(review);
    await writeStore(store);
    return { ok: true, review };
  },

  async listAllReviews(): Promise<ReviewRecord[]> {
    const store = await readStore();
    return [...store.reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getPublishedRatingSummaries(): Promise<
    Record<string, { reviewCount: number; avgRating: number }>
  > {
    const store = await readStore();
    return summarizePublishedReviews(store.reviews);
  },

  async moderateReview(
    reviewId: string,
    action: "reject" | "restore",
    actor: string,
    rejectionReason?: string
  ): Promise<
    | { ok: true; review: ReviewRecord }
    | {
        ok: false;
        code: "NOT_FOUND" | "INVALID_TRANSITION" | "REJECTION_REASON_REQUIRED";
      }
  > {
    const store = await readStore();
    const index = store.reviews.findIndex((review) => review.reviewId === reviewId);
    if (index === -1) return { ok: false, code: "NOT_FOUND" };

    const review = store.reviews[index];
    const reason = rejectionReason?.trim() ?? "";
    if (action === "reject" && !reason) {
      return { ok: false, code: "REJECTION_REASON_REQUIRED" };
    }
    if (
      (action === "reject" &&
        (review.reviewStatus !== "approved" || Boolean(review.deletedAt))) ||
      (action === "restore" &&
        (review.reviewStatus !== "rejected" ||
          Boolean(review.deletedAt) ||
          DEMO_REVIEW_IDS.has(review.reviewId)))
    ) {
      return { ok: false, code: "INVALID_TRANSITION" };
    }

    const timestamp = new Date().toISOString();
    const event: ReviewModerationEvent = {
      eventId: randomUUID(),
      action: action === "reject" ? "rejected" : "restored",
      actor,
      timestamp,
      ...(action === "reject"
        ? { reason }
        : review.rejectionReason
        ? { reason: review.rejectionReason }
        : {}),
    };
    const updated: ReviewRecord = {
      ...review,
      reviewStatus: action === "reject" ? "rejected" : "approved",
      rejectionReason: action === "reject" ? reason : null,
      moderationHistory: [...review.moderationHistory, event],
    };
    store.reviews[index] = updated;
    await writeStore(store);
    return { ok: true, review: updated };
  },

  async adminDeleteReview(reviewId: string, actor: string): Promise<boolean> {
    const store = await readStore();
    const index = store.reviews.findIndex((review) => review.reviewId === reviewId);
    if (index === -1 || store.reviews[index].deletedAt) {
      return false;
    }
    const timestamp = new Date().toISOString();
    const review = store.reviews[index];
    store.reviews[index] = {
      ...review,
      deletedAt: timestamp,
      deletedBy: actor,
      moderationHistory: [
        ...review.moderationHistory,
        {
          eventId: randomUUID(),
          action: "deleted",
          actor,
          timestamp,
        },
      ],
    };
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
