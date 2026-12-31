import type { ReviewRecord } from "@/lib/repos/users";

export function getPublishedReviews(
  reviews: ReviewRecord[]
): ReviewRecord[] {
  return reviews.filter(
    (review) => review.reviewStatus === "approved" && !review.deletedAt
  );
}

export function summarizePublishedReviews(
  reviews: ReviewRecord[]
): Record<string, { reviewCount: number; avgRating: number }> {
  const summaries = new Map<string, { reviewCount: number; ratingTotal: number }>();
  for (const review of getPublishedReviews(reviews)) {
    const summary = summaries.get(review.productId) ?? {
      reviewCount: 0,
      ratingTotal: 0,
    };
    summary.reviewCount += 1;
    summary.ratingTotal += review.rating;
    summaries.set(review.productId, summary);
  }
  return Object.fromEntries(
    Array.from(summaries, ([productId, summary]) => [
      productId,
      {
        reviewCount: summary.reviewCount,
        avgRating: Number((summary.ratingTotal / summary.reviewCount).toFixed(2)),
      },
    ])
  );
}
