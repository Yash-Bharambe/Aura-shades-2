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
  emailVerifiedAt: string | null;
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
  target?: string;
  channel?: "mobile" | "email";
  mobile: string;
  code: string;
  purpose:
    | "signup"
    | "login"
    | "signup_mobile"
    | "signup_email"
    | "profile_mobile"
    | "profile_email"
    | "password_reset";
  expiresAt: string;
  consumedAt: string | null;
  verifiedAt?: string;
  createdAt?: string;
  attempts?: number;
  deliverable?: boolean;
  requesterHash?: string;
  resetTokenHash?: string;
  resetTokenExpiresAt?: string;
  resetTokenConsumedAt?: string;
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
      isVerifiedPurchase: false,
      reviewStatus: "rejected",
      deletedAt: null,
      deletedBy: null,
      rejectionReason: "Non-genuine demo seed review",
      moderationHistory: [],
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
      isVerifiedPurchase: false,
      reviewStatus: "rejected",
      deletedAt: null,
      deletedBy: null,
      rejectionReason: "Non-genuine demo seed review",
      moderationHistory: [],
      createdAt: "2026-12-24T11:30:00Z",
    },
  ],
  carts: {},
};

const DEMO_REVIEW_IDS = new Set(["rev-seed-1", "rev-seed-2"]);
const DEMO_REVIEW_REASON = "Non-genuine demo seed review";

type OtpChannel = "mobile" | "email";
type SignupOtpResult =
  | { ok: true }
  | { ok: false; code: "OTP_INVALID" };

type CompleteSignupResult =
  | { ok: true; customer: CustomerRecord }
  | {
      ok: false;
      code: "OTP_NOT_VERIFIED" | "ALREADY_EXISTS" | "SIGNUP_PENDING";
    };

function normalizeOtpTarget(target: string, channel: OtpChannel): string {
  return channel === "email" ? target.trim().toLowerCase() : target.trim();
}

let passwordResetMutationQueue: Promise<void> = Promise.resolve();

async function serializePasswordResetMutation<T>(
  operation: () => Promise<T>
): Promise<T> {
  const previous = passwordResetMutationQueue;
  let release!: () => void;
  passwordResetMutationQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

function otpTarget(otp: OtpRecord): string {
  return otp.target ?? otp.mobile;
}

function otpChannel(otp: OtpRecord): OtpChannel {
  return otp.channel ?? "mobile";
}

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
  try {
    const raw = await fs.readFile(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<UsersFileSchema>;
    return {
      customers: Array.isArray(parsed.customers)
        ? parsed.customers.map((customer) => ({
            ...customer,
            emailVerifiedAt: customer.emailVerifiedAt ?? null,
          }))
        : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      otps: Array.isArray(parsed.otps) ? parsed.otps : [],
      addresses: Array.isArray(parsed.addresses) ? parsed.addresses : [],
      wishlists: Array.isArray(parsed.wishlists) ? parsed.wishlists : [],
      reviews: Array.isArray(parsed.reviews)
        ? parsed.reviews.map((review) => normalizeReviewRecord(review))
        : EMPTY_STORE.reviews,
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
      emailVerifiedAt: null,
      whatsappOptIn: input.whatsappOptIn,
      createdAt: new Date().toISOString(),
    };
    store.customers.push(customer);
    await writeStore(store);
    return customer;
  },

  // ---- OTPs ----
  async createOtp(
    target: string,
    code: string,
    purpose: OtpRecord["purpose"],
    channel: OtpChannel = "mobile"
  ): Promise<OtpRecord> {
    const store = await readStore();
    const normalizedTarget = normalizeOtpTarget(target, channel);
    const otp: OtpRecord = {
      otpId: randomUUID(),
      target: normalizedTarget,
      channel,
      mobile: channel === "mobile" ? normalizedTarget : "",
      code,
      purpose,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      consumedAt: null,
    };
    // A replacement code also invalidates a prior verification for this target.
    store.otps = store.otps.map((o) =>
      otpTarget(o) === normalizedTarget &&
      otpChannel(o) === channel &&
      o.purpose === purpose &&
      (!o.consumedAt || o.verifiedAt)
        ? { ...o, consumedAt: new Date().toISOString(), verifiedAt: undefined }
        : o
    );
    store.otps.push(otp);
    await writeStore(store);
    return otp;
  },

  async requestPasswordResetOtp(
    target: string,
    code: string,
    channel: OtpChannel,
    requesterHash: string
  ): Promise<{ shouldSend: boolean }> {
    return serializePasswordResetMutation(async () => {
      const store = await readStore();
      const normalizedTarget = normalizeOtpTarget(target, channel);
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      store.otps = store.otps.filter(
        (otp) =>
          otp.purpose !== "password_reset" ||
          !otp.createdAt ||
          now - new Date(otp.createdAt).getTime() < 24 * 60 * 60_000
      );
      const priorRequests = store.otps.filter((otp) => {
        if (
          otp.purpose !== "password_reset" ||
          otpTarget(otp) !== normalizedTarget ||
          otpChannel(otp) !== channel ||
          !otp.createdAt
        ) {
          return false;
        }
        const createdAt = new Date(otp.createdAt).getTime();
        return createdAt <= now && now - createdAt < 60 * 60_000;
      });
      const priorIpRequests = store.otps.filter((otp) => {
        if (
          otp.purpose !== "password_reset" ||
          otp.requesterHash !== requesterHash ||
          !otp.createdAt
        ) {
          return false;
        }
        const createdAt = new Date(otp.createdAt).getTime();
        return createdAt <= now && now - createdAt < 60 * 60_000;
      });
      const latestRequest = priorRequests.reduce<OtpRecord | null>(
        (latest, otp) =>
          !latest ||
          new Date(otp.createdAt ?? 0).getTime() >
            new Date(latest.createdAt ?? 0).getTime()
            ? otp
            : latest,
        null
      );
      const cooldownRemaining = latestRequest?.createdAt
        ? new Date(latestRequest.createdAt).getTime() + 30_000 - now
        : 0;
      if (
        cooldownRemaining > 0 ||
        priorRequests.length >= 3 ||
        priorIpRequests.length >= 10
      ) {
        return { shouldSend: false };
      }

      const customer = store.customers.find(
        (entry) =>
          entry.isActive &&
          (channel === "email"
            ? entry.email.toLowerCase() === normalizedTarget
            : entry.mobile === normalizedTarget)
      );
      const otp: OtpRecord = {
        otpId: randomUUID(),
        target: normalizedTarget,
        channel,
        mobile: channel === "mobile" ? normalizedTarget : "",
        code: hashToken(code),
        purpose: "password_reset",
        createdAt: nowIso,
        expiresAt: new Date(now + 5 * 60_000).toISOString(),
        consumedAt: null,
        attempts: 0,
        deliverable: Boolean(customer),
        requesterHash,
      };
      store.otps = store.otps.map((record) =>
        record.purpose === "password_reset" &&
        otpTarget(record) === normalizedTarget &&
        otpChannel(record) === channel &&
        !record.consumedAt
          ? { ...record, consumedAt: nowIso }
          : record
      );
      store.otps.push(otp);
      await writeStore(store);
      return { shouldSend: Boolean(customer) };
    });
  },

  async verifyPasswordResetOtp(
    target: string,
    code: string,
    channel: OtpChannel
  ): Promise<{ ok: true; resetToken: string } | { ok: false }> {
    return serializePasswordResetMutation(async () => {
      const normalizedTarget = normalizeOtpTarget(target, channel);
      const normalizedCode = code.trim();
      if (!/^[0-9]{6}$/.test(normalizedCode)) return { ok: false };

      const store = await readStore();
      const latestOtp = store.otps
        .filter(
          (otp) =>
            otp.purpose === "password_reset" &&
            otpTarget(otp) === normalizedTarget &&
            otpChannel(otp) === channel
        )
        .sort(
          (left, right) =>
            new Date(right.createdAt ?? 0).getTime() -
            new Date(left.createdAt ?? 0).getTime()
        )[0];
      if (
        !latestOtp ||
        latestOtp.consumedAt ||
        !latestOtp.deliverable ||
        new Date(latestOtp.expiresAt).getTime() <= Date.now() ||
        (latestOtp.attempts ?? 0) >= 5
      ) {
        return { ok: false };
      }

      if (hashToken(normalizedCode) !== latestOtp.code) {
        latestOtp.attempts = (latestOtp.attempts ?? 0) + 1;
        if (latestOtp.attempts >= 5) {
          latestOtp.consumedAt = new Date().toISOString();
        }
        await writeStore(store);
        return { ok: false };
      }

      const customer = store.customers.find(
        (entry) =>
          entry.isActive &&
          (channel === "email"
            ? entry.email.toLowerCase() === normalizedTarget
            : entry.mobile === normalizedTarget)
      );
      if (!customer) {
        latestOtp.consumedAt = new Date().toISOString();
        await writeStore(store);
        return { ok: false };
      }

      const now = Date.now();
      const resetToken = randomBytes(32).toString("hex");
      latestOtp.consumedAt = new Date(now).toISOString();
      latestOtp.verifiedAt = latestOtp.consumedAt;
      latestOtp.resetTokenHash = hashToken(resetToken);
      latestOtp.resetTokenExpiresAt = new Date(now + 10 * 60_000).toISOString();
      await writeStore(store);
      return { ok: true, resetToken };
    });
  },

  async completePasswordReset(
    resetToken: string,
    password: string
  ): Promise<boolean> {
    if (!resetToken) return false;
    return serializePasswordResetMutation(async () => {
      const store = await readStore();
      const now = new Date().toISOString();
      const tokenHash = hashToken(resetToken);
      const grant = store.otps.find(
        (otp) =>
          otp.purpose === "password_reset" &&
          otp.resetTokenHash === tokenHash &&
          !otp.resetTokenConsumedAt &&
          Boolean(otp.resetTokenExpiresAt) &&
          new Date(otp.resetTokenExpiresAt ?? 0).getTime() > Date.now()
      );
      if (!grant) return false;

      const target = otpTarget(grant);
      const channel = otpChannel(grant);
      const customerIndex = store.customers.findIndex(
        (customer) =>
          customer.isActive &&
          (channel === "email"
            ? customer.email.toLowerCase() === target
            : customer.mobile === target)
      );
      if (customerIndex === -1) return false;

      const customer = store.customers[customerIndex];
      store.customers[customerIndex] = {
        ...customer,
        passwordHash: hashPassword(password),
      };
      store.sessions = store.sessions.filter(
        (session) => session.customerId !== customer.customerId
      );
      store.otps = store.otps.map((otp) =>
        otp.purpose === "password_reset" &&
        ((otpChannel(otp) === "email" &&
          otpTarget(otp) === customer.email.toLowerCase()) ||
          (otpChannel(otp) === "mobile" && otpTarget(otp) === customer.mobile))
          ? {
              ...otp,
              consumedAt: otp.consumedAt ?? now,
              resetTokenConsumedAt: now,
            }
          : otp
      );
      await writeStore(store);
      return true;
    });
  },

  async verifyProfileOtp(
    target: string,
    code: string,
    channel: "email" | "mobile"
  ): Promise<boolean> {
    const store = await readStore();
    const normalizedTarget = normalizeOtpTarget(target, channel);
    const purpose = channel === "email" ? "profile_email" : "profile_mobile";
    return store.otps.some(
      (otp) =>
        otpTarget(otp) === normalizedTarget &&
        otpChannel(otp) === channel &&
        otp.purpose === purpose &&
        !otp.consumedAt &&
        new Date(otp.expiresAt).getTime() > Date.now() &&
        otp.code === code.trim()
    );
  },

  async verifySignupOtp(
    target: string,
    code: string,
    channel: OtpChannel
  ): Promise<SignupOtpResult> {
    const store = await readStore();
    const normalizedTarget = normalizeOtpTarget(target, channel);
    const purpose = channel === "mobile" ? "signup_mobile" : "signup_email";
    const otpIndex = store.otps.findIndex(
      (otp) =>
        otpTarget(otp) === normalizedTarget &&
        otpChannel(otp) === channel &&
        otp.purpose === purpose &&
        !otp.consumedAt &&
        new Date(otp.expiresAt).getTime() > Date.now() &&
        otp.code === code.trim()
    );
    if (otpIndex === -1) return { ok: false, code: "OTP_INVALID" };

    const now = new Date().toISOString();
    store.otps[otpIndex].consumedAt = now;
    store.otps[otpIndex].verifiedAt = now;

    const customerIndex = store.customers.findIndex(
      (customer) =>
        !customer.isActive &&
        (channel === "mobile"
          ? customer.mobile === normalizedTarget
          : customer.email.toLowerCase() === normalizedTarget)
    );
    if (customerIndex !== -1) {
      const customer = store.customers[customerIndex];
      store.customers[customerIndex] = {
        ...customer,
        mobileVerifiedAt:
          channel === "mobile" ? now : customer.mobileVerifiedAt,
        emailVerifiedAt: channel === "email" ? now : customer.emailVerifiedAt,
      };
    }
    await writeStore(store);

    return { ok: true };
  },

  async completeSignup(input: {
    name: string;
    mobile: string;
    email: string;
    password: string;
    whatsappOptIn: boolean;
  }): Promise<CompleteSignupResult> {
    const store = await readStore();
    const mobile = input.mobile.trim();
    const email = input.email.trim().toLowerCase();
    const existingEmail = store.customers.find(
      (customer) => customer.email.toLowerCase() === email
    );
    const existingMobile = store.customers.find(
      (customer) => customer.mobile === mobile
    );
    if (existingEmail?.isActive || existingMobile?.isActive) {
      return { ok: false, code: "ALREADY_EXISTS" };
    }

    const pendingCustomer = existingEmail ?? existingMobile;
    if (
      pendingCustomer &&
      (existingEmail?.customerId !== pendingCustomer.customerId ||
        existingMobile?.customerId !== pendingCustomer.customerId ||
        pendingCustomer.email.toLowerCase() !== email ||
        pendingCustomer.mobile !== mobile)
    ) {
      return { ok: false, code: "SIGNUP_PENDING" };
    }

    const mobileVerifiedAt =
      store.otps.find(
        (otp) =>
          otpTarget(otp) === mobile &&
          otpChannel(otp) === "mobile" &&
          otp.purpose === "signup_mobile" &&
          Boolean(otp.verifiedAt)
      )?.verifiedAt ?? pendingCustomer?.mobileVerifiedAt ?? undefined;
    const emailVerifiedAt =
      store.otps.find(
        (otp) =>
          otpTarget(otp) === email &&
          otpChannel(otp) === "email" &&
          otp.purpose === "signup_email" &&
          Boolean(otp.verifiedAt)
      )?.verifiedAt ?? pendingCustomer?.emailVerifiedAt ?? undefined;
    if (!mobileVerifiedAt || !emailVerifiedAt) {
      return { ok: false, code: "OTP_NOT_VERIFIED" };
    }

    const completedCustomer: CustomerRecord = pendingCustomer
      ? {
          ...pendingCustomer,
          name: input.name.trim(),
          email,
          mobile,
          passwordHash: hashPassword(input.password),
          isActive: true,
          mobileVerifiedAt,
          emailVerifiedAt,
          whatsappOptIn: input.whatsappOptIn,
        }
      : {
          customerId: randomUUID(),
          name: input.name.trim(),
          mobile,
          email,
          passwordHash: hashPassword(input.password),
          isActive: true,
          mobileVerifiedAt,
          emailVerifiedAt,
          whatsappOptIn: input.whatsappOptIn,
          createdAt: new Date().toISOString(),
        };
    if (pendingCustomer) {
      const customerIndex = store.customers.findIndex(
        (customer) => customer.customerId === pendingCustomer.customerId
      );
      store.customers[customerIndex] = completedCustomer;
    } else {
      store.customers.push(completedCustomer);
    }

    const mobileOtp = store.otps.find(
      (otp) =>
        otpTarget(otp) === mobile &&
        otpChannel(otp) === "mobile" &&
        otp.purpose === "signup_mobile" &&
        otp.verifiedAt === mobileVerifiedAt
    );
    const emailOtp = store.otps.find(
      (otp) =>
        otpTarget(otp) === email &&
        otpChannel(otp) === "email" &&
        otp.purpose === "signup_email" &&
        otp.verifiedAt === emailVerifiedAt
    );
    if (mobileOtp) mobileOtp.expiresAt = new Date().toISOString();
    if (emailOtp) emailOtp.expiresAt = new Date().toISOString();
    await writeStore(store);
    return { ok: true, customer: completedCustomer };
  },

  async updateCustomerProfile(
    customerId: string,
    input: {
      name: string;
      email: string;
      mobile: string;
      emailCode?: string;
      mobileCode?: string;
    }
  ):
    Promise<
      | { ok: true; customer: CustomerRecord }
      | { ok: false; code: "NOT_FOUND" | "EMAIL_TAKEN" | "MOBILE_TAKEN" | "OTP_INVALID" }
    > {
    const store = await readStore();
    const customerIndex = store.customers.findIndex(
      (customer) => customer.customerId === customerId
    );
    if (customerIndex === -1) return { ok: false, code: "NOT_FOUND" };

    const current = store.customers[customerIndex];
    const email = input.email.trim().toLowerCase();
    const mobile = input.mobile.trim();
    const emailChanged = email !== current.email.toLowerCase();
    const mobileChanged = mobile !== current.mobile;

    if (
      emailChanged &&
      store.customers.some(
        (customer) =>
          customer.customerId !== customerId &&
          customer.email.toLowerCase() === email
      )
    ) {
      return { ok: false, code: "EMAIL_TAKEN" };
    }
    if (
      mobileChanged &&
      store.customers.some(
        (customer) =>
          customer.customerId !== customerId && customer.mobile === mobile
      )
    ) {
      return { ok: false, code: "MOBILE_TAKEN" };
    }

    const findValidOtp = (
      target: string,
      code: string | undefined,
      channel: OtpChannel,
      purpose: "profile_email" | "profile_mobile"
    ) =>
      code
        ? store.otps.findIndex(
            (otp) =>
              otpTarget(otp) === target &&
              otpChannel(otp) === channel &&
              otp.purpose === purpose &&
              !otp.consumedAt &&
              new Date(otp.expiresAt).getTime() > Date.now() &&
              otp.code === code.trim()
          )
        : -1;

    const emailOtpIndex = emailChanged
      ? findValidOtp(email, input.emailCode, "email", "profile_email")
      : -1;
    if (emailChanged && emailOtpIndex === -1) {
      return { ok: false, code: "OTP_INVALID" };
    }
    const mobileOtpIndex = mobileChanged
      ? findValidOtp(mobile, input.mobileCode, "mobile", "profile_mobile")
      : -1;
    if (mobileChanged && mobileOtpIndex === -1) {
      return { ok: false, code: "OTP_INVALID" };
    }

    const now = new Date().toISOString();
    if (emailOtpIndex !== -1) store.otps[emailOtpIndex].consumedAt = now;
    if (mobileOtpIndex !== -1) store.otps[mobileOtpIndex].consumedAt = now;
    const updatedCustomer: CustomerRecord = {
      ...current,
      name: input.name.trim(),
      email,
      mobile,
      emailVerifiedAt: emailChanged ? now : current.emailVerifiedAt,
      mobileVerifiedAt: mobileChanged ? now : current.mobileVerifiedAt,
    };
    store.customers[customerIndex] = updatedCustomer;
    await writeStore(store);
    return { ok: true, customer: updatedCustomer };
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
    const makeDefault = input.isDefault;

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
      | "deletedAt"
      | "deletedBy"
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

  async adminDeleteReview(reviewId: string, actor = "admin"): Promise<boolean> {
    const store = await readStore();
    const index = store.reviews.findIndex((review) => review.reviewId === reviewId);
    if (index === -1 || store.reviews[index].deletedAt) return false;
    const timestamp = new Date().toISOString();
    const review = store.reviews[index];
    store.reviews[index] = {
      ...review,
      deletedAt: timestamp,
      deletedBy: actor,
      moderationHistory: [
        ...review.moderationHistory,
        { eventId: randomUUID(), action: "deleted", actor, timestamp },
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
