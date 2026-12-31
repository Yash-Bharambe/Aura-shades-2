import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { CouponDef } from "@/lib/checkout/coupons";
import { isCouponCurrentlyActive } from "@/lib/checkout/coupons";

export type CouponRedemptionStatus = "reserved" | "consumed" | "released";

export interface CouponRedemption {
  redemptionId: string;
  couponId: string;
  orderId: string;
  customerId: string;
  status: CouponRedemptionStatus;
  claimedAt: string;
  releasedAt: string | null;
}

interface CouponStore {
  coupons: CouponDef[];
  redemptions: CouponRedemption[];
}

export class CouponRepoError extends Error {
  constructor(
    readonly code:
      | "DUPLICATE_CODE"
      | "AUTO_PREPAID_EXISTS"
      | "COUPON_LIMIT_REACHED"
      | "COUPON_INACTIVE"
      | "COUPON_ALREADY_RELEASED",
    message: string
  ) {
    super(message);
    this.name = "CouponRepoError";
  }
}

const DEFAULT_FILE = path.join(process.cwd(), "data", "coupons.json");

function isCouponStore(value: unknown): value is CouponStore {
  if (!value || typeof value !== "object") return false;
  const store = value as Partial<CouponStore>;
  return Array.isArray(store.coupons) && Array.isArray(store.redemptions);
}

export function createCouponRepo(file = DEFAULT_FILE) {
  let queue: Promise<void> = Promise.resolve();

  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation, operation);
    queue = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  async function readStore(): Promise<CouponStore> {
    const raw = await fs.readFile(file, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!isCouponStore(parsed)) {
      throw new Error("Coupon data must contain coupons and redemptions arrays.");
    }
    return parsed;
  }

  async function writeStore(store: CouponStore): Promise<void> {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temp = `${file}.${randomUUID()}.tmp`;
    await fs.writeFile(temp, JSON.stringify(store, null, 2), "utf8");
    await fs.rename(temp, file);
  }

  return {
    async list(): Promise<CouponDef[]> {
      return (await readStore()).coupons;
    },

    async listRedemptionCounts(): Promise<Record<string, number>> {
      const store = await readStore();
      const counts: Record<string, number> = {};
      for (const redemption of store.redemptions) {
        if (redemption.status !== "released") {
          counts[redemption.couponId] = (counts[redemption.couponId] ?? 0) + 1;
        }
      }
      return counts;
    },

    async countCustomerRedemptions(
      couponId: string,
      customerId: string
    ): Promise<number> {
      const store = await readStore();
      return store.redemptions.filter(
        (redemption) =>
          redemption.couponId === couponId &&
          redemption.customerId === customerId &&
          redemption.status !== "released"
      ).length;
    },

    async hasBeenUsed(couponId: string): Promise<boolean> {
      const store = await readStore();
      return store.redemptions.some((r) => r.couponId === couponId);
    },

    async getByCode(code: string): Promise<CouponDef | null> {
      const normalized = code.trim().toUpperCase();
      return (
        (await readStore()).coupons.find(
          (coupon) => coupon.code === normalized
        ) ?? null
      );
    },

    async save(coupon: CouponDef): Promise<CouponDef> {
      return serial(async () => {
        const store = await readStore();
        const normalized = {
          ...coupon,
          code: coupon.code.trim().toUpperCase(),
          updatedAt: new Date().toISOString(),
        };
        const duplicate = store.coupons.find(
          (candidate) =>
            candidate.couponId !== coupon.couponId &&
            candidate.code === normalized.code
        );
        if (duplicate) {
          throw new CouponRepoError(
            "DUPLICATE_CODE",
            "A coupon with this code already exists."
          );
        }
        if (
          normalized.isAutoPrepaid &&
          normalized.isActive &&
          store.coupons.some(
            (candidate) =>
              candidate.couponId !== coupon.couponId &&
              candidate.isAutoPrepaid &&
              candidate.isActive
          )
        ) {
          throw new CouponRepoError(
            "AUTO_PREPAID_EXISTS",
            "Only one active automatic prepaid coupon is allowed."
          );
        }
        const index = store.coupons.findIndex(
          (candidate) => candidate.couponId === coupon.couponId
        );
        if (index < 0) store.coupons.push(normalized);
        else store.coupons[index] = normalized;
        await writeStore(store);
        return normalized;
      });
    },

    async claimForOrder(
      orderId: string,
      customerId: string,
      couponIds: string[],
      now = new Date()
    ): Promise<CouponRedemption[]> {
      return serial(async () => {
        const store = await readStore();
        const uniqueIds = [...new Set(couponIds)];
        const existing = store.redemptions.filter(
          (redemption) =>
            redemption.orderId === orderId &&
            uniqueIds.includes(redemption.couponId)
        );
        if (existing.length === uniqueIds.length) {
          if (existing.some((redemption) => redemption.status === "released")) {
            throw new CouponRepoError(
              "COUPON_ALREADY_RELEASED",
              "Released coupon applications cannot be claimed again."
            );
          }
          return existing;
        }

        const pending: CouponRedemption[] = [];
        for (const couponId of uniqueIds) {
          if (
            existing.some(
              (redemption) => redemption.couponId === couponId
            )
          ) {
            continue;
          }
          const coupon = store.coupons.find(
            (candidate) => candidate.couponId === couponId
          );
          if (!coupon || !isCouponCurrentlyActive(coupon, now)) {
            throw new CouponRepoError(
              "COUPON_INACTIVE",
              "Coupon is no longer active."
            );
          }
          const active = store.redemptions.filter(
            (redemption) =>
              redemption.couponId === couponId &&
              redemption.status !== "released"
          );
          const customerUses = active.filter(
            (redemption) => redemption.customerId === customerId
          ).length;
          if (
            (coupon.usageLimitTotal !== null &&
              active.length >= coupon.usageLimitTotal) ||
            (coupon.usageLimitPerCustomer !== null &&
              customerUses >= coupon.usageLimitPerCustomer)
          ) {
            throw new CouponRepoError(
              "COUPON_LIMIT_REACHED",
              "Coupon usage limit reached."
            );
          }
          pending.push({
            redemptionId: randomUUID(),
            couponId,
            orderId,
            customerId,
            status: "reserved",
            claimedAt: now.toISOString(),
            releasedAt: null,
          });
        }
        store.redemptions.push(...pending);
        if (pending.length > 0) await writeStore(store);
        return [...existing, ...pending];
      });
    },

    async releaseForOrder(orderId: string): Promise<boolean> {
      return serial(async () => {
        const store = await readStore();
        const now = new Date().toISOString();
        let changed = false;
        for (const redemption of store.redemptions) {
          if (
            redemption.orderId === orderId &&
            redemption.status === "reserved"
          ) {
            redemption.status = "released";
            redemption.releasedAt = now;
            changed = true;
          }
        }
        if (changed) await writeStore(store);
        return changed;
      });
    },

    async consumeForOrder(orderId: string): Promise<boolean> {
      return serial(async () => {
        const store = await readStore();
        let changed = false;
        for (const redemption of store.redemptions) {
          if (
            redemption.orderId === orderId &&
            redemption.status === "reserved"
          ) {
            redemption.status = "consumed";
            changed = true;
          }
        }
        if (changed) await writeStore(store);
        return changed;
      });
    },

    async releaseForOrders(orderIds: Set<string>): Promise<number> {
      return serial(async () => {
        if (orderIds.size === 0) return 0;
        const store = await readStore();
        const now = new Date().toISOString();
        let released = 0;
        for (const redemption of store.redemptions) {
          if (
            redemption.status === "reserved" &&
            orderIds.has(redemption.orderId)
          ) {
            redemption.status = "released";
            redemption.releasedAt = now;
            released++;
          }
        }
        if (released > 0) await writeStore(store);
        return released;
      });
    },
  };
}

export const couponRepo = createCouponRepo();
