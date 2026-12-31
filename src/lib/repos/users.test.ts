import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewRecord } from "@/lib/repos/users";

const storage = vi.hoisted(() => ({
  contents: "",
  pending: "",
}));

vi.mock("node:fs/promises", () => ({
  default: {
    readFile: vi.fn(async () => storage.contents),
    mkdir: vi.fn(async () => undefined),
    writeFile: vi.fn(async (_path: string, data: string) => {
      storage.pending = data;
    }),
    rename: vi.fn(async () => {
      storage.contents = storage.pending;
    }),
  },
}));

import { usersRepo } from "@/lib/repos/users";

function makeReview(
  overrides: Partial<ReviewRecord> = {}
): ReviewRecord {
  return {
    reviewId: "review-1",
    productId: "product-1",
    productSlug: "classic-aviator",
    customerId: "customer-1",
    customerName: "Asha Rao",
    rating: 5,
    title: "Comfortable",
    comment: "Great fit.",
    locale: "en",
    isVerifiedPurchase: false,
    verifiedOrderId: null,
    photoUrls: [],
    reviewStatus: "approved",
    rejectionReason: null,
    moderationHistory: [],
    createdAt: "2026-12-29T10:00:00.000Z",
    ...overrides,
  };
}

function setStore(reviews: ReviewRecord[]) {
  storage.contents = JSON.stringify({
    customers: [],
    sessions: [],
    otps: [],
    addresses: [],
    wishlists: [],
    reviews,
    carts: {},
  });
  storage.pending = "";
}

describe("usersRepo review moderation", () => {
  beforeEach(() => {
    setStore([makeReview()]);
  });

  it("rejects a review with a required reason and records actor/time", async () => {
    const result = await usersRepo.moderateReview(
      "review-1",
      "reject",
      "moderator@example.test",
      "Spam"
    );

    expect(result.ok).toBe(true);
    const saved = JSON.parse(storage.contents).reviews[0] as ReviewRecord;
    expect(saved.reviewStatus).toBe("rejected");
    expect(saved.rejectionReason).toBe("Spam");
    expect(saved.moderationHistory).toMatchObject([
      {
        action: "rejected",
        actor: "moderator@example.test",
        reason: "Spam",
      },
    ]);
    expect(Number.isNaN(Date.parse(saved.moderationHistory[0].timestamp))).toBe(
      false
    );
  });

  it("restores rejected reviews and publishes them to list and rating queries", async () => {
    setStore([
      makeReview({
        reviewStatus: "rejected",
        rejectionReason: "Spam",
        moderationHistory: [
          {
            eventId: "reject-1",
            action: "rejected",
            actor: "moderator@example.test",
            timestamp: "2026-12-29T11:00:00.000Z",
            reason: "Spam",
          },
        ],
      }),
    ]);

    const result = await usersRepo.moderateReview(
      "review-1",
      "restore",
      "moderator@example.test"
    );

    expect(result.ok).toBe(true);
    expect(await usersRepo.listReviewsBySlug("classic-aviator")).toHaveLength(1);
    expect(await usersRepo.getPublishedRatingSummaries()).toEqual({
      "product-1": { reviewCount: 1, avgRating: 5 },
    });
    const saved = JSON.parse(storage.contents).reviews[0] as ReviewRecord;
    expect(saved.reviewStatus).toBe("approved");
    expect(saved.rejectionReason).toBeNull();
    expect(saved.moderationHistory.at(-1)).toMatchObject({
      action: "restored",
      actor: "moderator@example.test",
      reason: "Spam",
    });
  });

  it("soft-deletes reviews while retaining their audit history", async () => {
    expect(
      await usersRepo.adminDeleteReview("review-1", "moderator@example.test")
    ).toBe(true);
    expect(await usersRepo.listReviewsBySlug("classic-aviator")).toHaveLength(0);
    expect(await usersRepo.getPublishedRatingSummaries()).toEqual({});
    const saved = JSON.parse(storage.contents).reviews[0] as ReviewRecord;
    expect(saved.reviewStatus).toBe("approved");
    expect(saved.deletedAt).toBeTruthy();
    expect(saved.moderationHistory.at(-1)).toMatchObject({
      action: "deleted",
      actor: "moderator@example.test",
    });
  });

  it("does not permit restoring quarantined demo review seeds", async () => {
    setStore([
      makeReview({
        reviewId: "rev-seed-1",
        reviewStatus: "rejected",
        rejectionReason: "Non-genuine demo seed review",
        moderationHistory: [
          {
            eventId: "system-reject",
            action: "rejected",
            actor: "system",
            timestamp: "2026-12-29T11:00:00.000Z",
            reason: "Non-genuine demo seed review",
          },
        ],
      }),
    ]);

    const result = await usersRepo.moderateReview(
      "rev-seed-1",
      "restore",
      "moderator@example.test"
    );

    expect(result).toEqual({ ok: false, code: "INVALID_TRANSITION" });
    expect(await usersRepo.listReviewsBySlug("classic-aviator")).toHaveLength(0);
  });

  it("adapts legacy published/deleted records to schema statuses and tombstones", async () => {
    const legacy = { ...makeReview(), reviewStatus: "published" };
    const deleted = {
      ...makeReview({ reviewId: "review-deleted" }),
      reviewStatus: "deleted",
      moderationHistory: [
        {
          eventId: "delete-event",
          action: "deleted" as const,
          actor: "admin@example.test",
          timestamp: "2026-12-29T11:00:00.000Z",
        },
      ],
    };
    storage.contents = JSON.stringify({
      customers: [],
      sessions: [],
      otps: [],
      addresses: [],
      wishlists: [],
      reviews: [legacy, deleted],
      carts: {},
    });

    const reviews = await usersRepo.listAllReviews();
    expect(reviews[0]).toMatchObject({ reviewStatus: "approved" });
    expect(reviews[1]).toMatchObject({
      reviewStatus: "rejected",
      deletedAt: "2026-12-29T11:00:00.000Z",
      deletedBy: "admin@example.test",
    });
    expect(await usersRepo.listReviewsBySlug("classic-aviator")).toHaveLength(1);
  });
});
