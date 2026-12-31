import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCouponRepo, CouponRepoError } from "./coupons";
import {
  getActiveAutoPrepaidCoupon,
  validatePromoCoupon,
  type CouponDef,
} from "@/lib/checkout/coupons";

function makeCoupon(overrides: Partial<CouponDef> = {}): CouponDef {
  return {
    couponId: "cpn-1",
    code: "TEST10",
    discountType: "percentage",
    discountValue: 10,
    maxDiscountAmount: 100,
    minOrderValue: 499,
    isAutoPrepaid: false,
    isActive: true,
    descriptionEn: "10% off above ₹499, up to ₹100",
    descriptionHi: "₹499 से अधिक पर 10% छूट",
    startsAt: null,
    expiresAt: null,
    usageLimitTotal: 1,
    usageLimitPerCustomer: 1,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("couponRepo concurrency & lifecycle", () => {
  let tmpDir: string;
  let filePath: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "aura-coupons-"));
    filePath = path.join(tmpDir, "coupons.json");
    await fs.writeFile(
      filePath,
      JSON.stringify({ coupons: [], redemptions: [] }),
      "utf8"
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("prevents simultaneous checkouts from exceeding total limit", async () => {
    const repo = createCouponRepo(filePath);
    await repo.save(makeCoupon({ couponId: "cpn-one", usageLimitTotal: 1, usageLimitPerCustomer: null }));

    const results = await Promise.allSettled([
      repo.claimForOrder("ord-1", "cust-a", ["cpn-one"]),
      repo.claimForOrder("ord-2", "cust-b", ["cpn-one"]),
      repo.claimForOrder("ord-3", "cust-c", ["cpn-one"]),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(CouponRepoError);
      expect((r.reason as CouponRepoError).code).toBe("COUPON_LIMIT_REACHED");
    }

    const counts = await repo.listRedemptionCounts();
    expect(counts["cpn-one"]).toBe(1);
  });

  it("prevents simultaneous checkouts from exceeding per-customer limit", async () => {
    const repo = createCouponRepo(filePath);
    await repo.save(makeCoupon({ couponId: "cpn-pc", usageLimitTotal: 10, usageLimitPerCustomer: 1 }));

    const results = await Promise.allSettled([
      repo.claimForOrder("ord-a1", "same-cust", ["cpn-pc"]),
      repo.claimForOrder("ord-a2", "same-cust", ["cpn-pc"]),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("releases a claimed coupon only once and allows reuse", async () => {
    const repo = createCouponRepo(filePath);
    await repo.save(makeCoupon({ couponId: "cpn-rel", usageLimitTotal: 1 }));

    await repo.claimForOrder("ord-1", "cust-1", ["cpn-rel"]);
    expect(await repo.hasBeenUsed("cpn-rel")).toBe(true);
    expect((await repo.listRedemptionCounts())["cpn-rel"]).toBe(1);

    expect(await repo.releaseForOrder("ord-1")).toBe(true);
    expect(await repo.releaseForOrder("ord-1")).toBe(false);
    expect((await repo.listRedemptionCounts())["cpn-rel"] ?? 0).toBe(0);

    // Another order can now claim it
    await expect(
      repo.claimForOrder("ord-2", "cust-2", ["cpn-rel"])
    ).resolves.toHaveLength(1);
  });

  it("allows only one active auto-prepaid coupon and rejects it if typed manually", async () => {
    const repo = createCouponRepo(filePath);
    await repo.save(
      makeCoupon({
        couponId: "cpn-auto-1",
        code: "PREPAID5",
        isAutoPrepaid: true,
        isActive: true,
        usageLimitTotal: null,
        usageLimitPerCustomer: null,
      })
    );

    await expect(
      repo.save(
        makeCoupon({
          couponId: "cpn-auto-2",
          code: "PREPAID10",
          isAutoPrepaid: true,
          isActive: true,
        })
      )
    ).rejects.toThrowError(/Only one active automatic prepaid coupon/);

    const list = await repo.list();
    expect(getActiveAutoPrepaidCoupon(list)?.code).toBe("PREPAID5");
    expect(validatePromoCoupon("PREPAID5", 1000, list).ok).toBe(false);
  });
});
