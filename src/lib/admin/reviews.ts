import type { ReviewRecord } from "@/lib/repos/users";

export type ReviewQueueTab = "all" | "published" | "rejected";
export type ReviewSort = "newest" | "oldest";

export interface AdminReview extends ReviewRecord {
  productName: string;
  productThumbnail: string | null;
}

export interface ReviewFilters {
  tab: ReviewQueueTab;
  query: string;
  rating: number | null;
  language: "en" | "hi" | null;
  verified: boolean | null;
  hasPhotos: boolean | null;
  fromDate: string;
  toDate: string;
  sort: ReviewSort;
}

export function isReviewQueueTab(value: string | null): value is ReviewQueueTab {
  return value === "all" || value === "published" || value === "rejected";
}

export function isReviewSort(value: string | null): value is ReviewSort {
  return value === "newest" || value === "oldest";
}

export function isVerifiedReview(
  review: ReviewRecord
): review is ReviewRecord & {
  isVerifiedPurchase: true;
  verifiedOrderId: string;
} {
  return (
    review.isVerifiedPurchase === true &&
    typeof review.verifiedOrderId === "string" &&
    review.verifiedOrderId.length > 0
  );
}

export function isPublishedReview(review: ReviewRecord): boolean {
  return review.reviewStatus === "approved" && !review.deletedAt;
}

export function isDeletedReview(review: ReviewRecord): boolean {
  return Boolean(review.deletedAt);
}

export function getAdminReviewStatusLabel(review: ReviewRecord): string {
  if (isDeletedReview(review)) return "deleted";
  return review.reviewStatus === "approved" ? "published" : review.reviewStatus;
}

export function getReviewISTDate(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function isSafeReviewPhotoUrl(value: string): boolean {
  const url = value.trim();
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function getISTDateKey(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function filterAdminReviews(
  reviews: AdminReview[],
  filters: ReviewFilters
): AdminReview[] {
  const query = filters.query.trim().toLocaleLowerCase();
  const filtered = reviews.filter((review) => {
    if (
      (filters.tab === "published" && !isPublishedReview(review)) ||
      (filters.tab === "rejected" &&
        (review.reviewStatus !== "rejected" || isDeletedReview(review)))
    ) {
      return false;
    }
    if (filters.rating !== null && review.rating !== filters.rating) return false;
    if (filters.language && review.locale !== filters.language) return false;
    if (
      filters.verified !== null &&
      isVerifiedReview(review) !== filters.verified
    ) {
      return false;
    }
    if (
      filters.hasPhotos !== null &&
      Boolean(review.photoUrls?.length) !== filters.hasPhotos
    ) {
      return false;
    }
    const dateKey = getISTDateKey(review.createdAt);
    if (filters.fromDate && (!dateKey || dateKey < filters.fromDate)) return false;
    if (filters.toDate && (!dateKey || dateKey > filters.toDate)) return false;
    if (query) {
      const haystack = [
        review.customerName,
        review.productName,
        review.productSlug,
        review.title,
        review.comment,
      ]
        .join(" ")
        .toLocaleLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    const byDate = a.createdAt.localeCompare(b.createdAt);
    const sortedDate = filters.sort === "oldest" ? byDate : -byDate;
    return sortedDate || a.reviewId.localeCompare(b.reviewId);
  });
}
