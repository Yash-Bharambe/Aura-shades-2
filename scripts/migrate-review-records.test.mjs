import { describe, expect, it } from "vitest";
import { migrateReviewStore } from "./migrate-review-records.mjs";

describe("review JSON migration", () => {
  it("quarantines demo rows, normalizes legacy proof, and is idempotent", () => {
    const original = {
      customers: [],
      reviews: [
        {
          reviewId: "rev-seed-1",
          isVerifiedPurchase: true,
          productId: "product-1",
        },
        {
          reviewId: "genuine-1",
          isVerifiedPurchase: true,
          productId: "product-1",
        },
      ],
    };

    const migrated = migrateReviewStore(original, "2026-12-30T10:00:00.000Z");

    expect(migrated.changed).toBe(true);
    expect(migrated.store.reviews[0]).toMatchObject({
      reviewStatus: "rejected",
      rejectionReason: "Non-genuine demo seed review",
      isVerifiedPurchase: false,
      moderationHistory: [
        {
          action: "rejected",
          actor: "system",
          timestamp: "2026-12-30T10:00:00.000Z",
        },
      ],
    });
    expect(migrated.store.reviews[1]).toMatchObject({
      reviewStatus: "published",
      isVerifiedPurchase: false,
      verifiedOrderId: null,
      photoUrls: [],
      moderationHistory: [],
    });
    expect(migrateReviewStore(migrated.store).changed).toBe(false);
  });
});
