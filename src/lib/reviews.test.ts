import { describe, expect, it } from "vitest";
import type { ReviewRecord } from "@/lib/repos/users";
import {
  filterAdminReviews,
  isSafeReviewPhotoUrl,
  isVerifiedReview,
  type AdminReview,
} from "@/lib/admin/reviews";
import { getPublishedReviews, summarizePublishedReviews } from "@/lib/reviews";

function makeReview(
  overrides: Partial<AdminReview> = {}
): AdminReview {
  return {
    reviewId: "review-1",
    productId: "product-1",
    productSlug: "classic-aviator",
    productName: "Classic Aviator",
    productThumbnail: null,
    customerId: "customer-1",
    customerName: "Asha Rao",
    rating: 5,
    title: "Comfortable",
    comment: "Great fit for daily wear.",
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

describe("published review visibility and ratings", () => {
  it("excludes rejected and deleted reviews from storefront summaries", () => {
    const reviews: ReviewRecord[] = [
      makeReview({ rating: 5 }),
      makeReview({ reviewId: "review-2", rating: 3 }),
      makeReview({
        reviewId: "review-3",
        rating: 1,
        reviewStatus: "rejected",
      }),
      makeReview({
        reviewId: "review-4",
        rating: 1,
        reviewStatus: "approved",
        deletedAt: "2026-12-29T12:00:00.000Z",
      }),
    ];

    expect(getPublishedReviews(reviews)).toHaveLength(2);
    expect(summarizePublishedReviews(reviews)).toEqual({
      "product-1": { reviewCount: 2, avgRating: 4 },
    });
  });

  it("uses filters and deterministic date sorting for the admin queue", () => {
    const reviews = [
      makeReview({
        reviewId: "review-new",
        customerName: "Ravi",
        rating: 4,
        locale: "hi",
        isVerifiedPurchase: true,
        verifiedOrderId: "order-9",
        photoUrls: ["/uploads/review.jpg"],
        createdAt: "2026-12-30T10:00:00.000Z",
      }),
      makeReview({
        reviewId: "review-old",
        customerName: "Asha",
        rating: 4,
        locale: "hi",
        isVerifiedPurchase: true,
        verifiedOrderId: "order-8",
        photoUrls: ["/uploads/older.jpg"],
        createdAt: "2026-12-29T10:00:00.000Z",
      }),
    ];
    const filtered = filterAdminReviews(reviews, {
      tab: "published",
      query: "classic aviator",
      rating: 4,
      language: "hi",
      verified: true,
      hasPhotos: true,
      fromDate: "2026-12-29",
      toDate: "2026-12-30",
      sort: "oldest",
    });

    expect(filtered.map((review) => review.reviewId)).toEqual([
      "review-old",
      "review-new",
    ]);
  });

  it("requires an order reference for verified badges and safe photo URLs", () => {
    expect(isVerifiedReview(makeReview({ isVerifiedPurchase: true }))).toBe(
      false
    );
    expect(
      isVerifiedReview(
        makeReview({
          isVerifiedPurchase: true,
          verifiedOrderId: "order-1",
        })
      )
    ).toBe(true);
    expect(isSafeReviewPhotoUrl("/uploads/photo.jpg")).toBe(true);
    expect(isSafeReviewPhotoUrl("https://images.example/photo.jpg")).toBe(true);
    expect(isSafeReviewPhotoUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeReviewPhotoUrl("//example.test/photo.jpg")).toBe(false);
  });
});
