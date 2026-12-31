import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { CouponDef } from "@/lib/checkout/coupons";
import { createCouponRepo } from "@/lib/repos/coupons";

const tempDirectories: string[] = [];

async function makeRepo(coupons: CouponDef[], redemptions: unknown[] = []) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "aura-coupons-"));
  tempDirectories.push(directory);
  const file = path.join(directory, "coupons.json");
  await fs.writeFile(file, JSON.stringify({ coupons, redemptions }), "utf8");
  return createCouponRepo(file);
}

function coupon(
  couponId: string,
  overrides: Partial<CouponDef> = {}
): CouponDef {
  return {
    couponId,
    code: couponId.toUpperCase(),
    discountType: "flat",
    discountValue: 100,
    maxDiscountAmount: null,
    minOrderValue: 0,
    isAutoPrepaid: false,
    isActive: true,
    descriptionEn: "English",
    descriptionHi: "हिंदी",
    startsAt: null,
    expiresAt: null,
    usageLimitTotal: null,
    usageLimitPerCustomer: null,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

afterEach(async () => {
  await Promise.all(
    tempDirectories.splice(0).map((directory) =>
      fs.rm(directory, { recursive: true, force: true })
    )
  );
});

describe("coupon JSON repository", () => {
  it("serializes concurrent claims so total and per-customer limits cannot be exceeded", async () => {
    const repo = await makeRepo([
      coupon("limited", {
        usageLimitTotal: 1,
        usageLimitPerCustomer: 1,
      }),
    ]);

    const results = await Promise.allSettled([
      repo.claimForOrder("order-a", "customer-a", ["limited"]),
      repo.claimForOrder("order-b", "customer-a", ["limited"]),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    await expect(repo.list()).resolves.toHaveLength(1);
  });

  it("claims multiple coupons atomically and leaves no partial claim when a later limit fails", async () => {
    const repo = await makeRepo(
      [coupon("first"), coupon("limited", { usageLimitTotal: 1 })],
      [
        {
          redemptionId: "used",
          couponId: "limited",
          orderId: "old-order",
          customerId: "customer",
          status: "consumed",
          claimedAt: new Date().toISOString(),
          releasedAt: null,
        },
      ]
    );

    await expect(
      repo.claimForOrder("new-order", "customer", ["first", "limited"])
    ).rejects.toMatchObject({ code: "COUPON_LIMIT_REACHED" });
    const file = path.join(tempDirectories[tempDirectories.length - 1], "coupons.json");
    const contents = JSON.parse(await fs.readFile(file, "utf8"));
    expect(contents.redemptions).toHaveLength(1);
  });

  it("releases claims on cancellation and consumes them idempotently at pickup", async () => {
    const repo = await makeRepo([coupon("coupon")]);
    await repo.claimForOrder("cancelled-order", "customer", ["coupon"]);
    await expect(repo.releaseForOrder("cancelled-order")).resolves.toBe(true);
    await expect(repo.releaseForOrder("cancelled-order")).resolves.toBe(false);

    await repo.claimForOrder("picked-order", "customer", ["coupon"]);
    await expect(repo.consumeForOrder("picked-order")).resolves.toBe(true);
    await expect(repo.consumeForOrder("picked-order")).resolves.toBe(false);

    const redemptions = JSON.parse(
      await fs.readFile(
        path.join(tempDirectories[tempDirectories.length - 1], "coupons.json"),
        "utf8"
      )
    ).redemptions;
    expect(redemptions.map((item: { status: string }) => item.status)).toEqual([
      "released",
      "consumed",
    ]);
  });
});
