"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  LoaderCircle,
  MoreHorizontal,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { ReviewDetailPanel } from "@/components/admin/ReviewDetailPanel";
import {
  filterAdminReviews,
  getAdminReviewStatusLabel,
  getReviewISTDate,
  isReviewQueueTab,
  isReviewSort,
  isDeletedReview,
  isPublishedReview,
  isSafeReviewPhotoUrl,
  isVerifiedReview,
  type AdminReview,
  type ReviewQueueTab,
  type ReviewSort,
} from "@/lib/admin/reviews";

const PAGE_SIZE = 20;
const REVIEW_TAB_ORDER: ReviewQueueTab[] = ["all", "published", "rejected"];

interface ReviewCounts {
  all: number;
  published: number;
  rejected: number;
}

interface ReviewListResponse {
  reviews: AdminReview[];
  counts: ReviewCounts;
  averageRating: number;
}

interface ApiError {
  error?: {
    message?: string;
  };
}

const EMPTY_COUNTS: ReviewCounts = {
  all: 0,
  published: 0,
  rejected: 0,
};

function getPageNumber(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function AdminReviewsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();
  const params = useMemo(() => new URLSearchParams(searchString), [searchString]);
  const tabValue = params.get("tab");
  const tab: ReviewQueueTab = isReviewQueueTab(tabValue) ? tabValue : "all";
  const sortValue = params.get("sort");
  const sort: ReviewSort = isReviewSort(sortValue) ? sortValue : "newest";
  const ratingValue = params.get("rating");
  const rating =
    ratingValue && /^[1-5]$/.test(ratingValue) ? Number(ratingValue) : null;
  const languageValue = params.get("language");
  const language =
    languageValue === "en" || languageValue === "hi" ? languageValue : "";
  const verifiedValue = params.get("verified");
  const verified =
    verifiedValue === "yes" ? true : verifiedValue === "no" ? false : null;
  const photosValue = params.get("photos");
  const hasPhotos =
    photosValue === "yes" ? true : photosValue === "no" ? false : null;
  const query = params.get("q") ?? "";
  const fromDate = params.get("from") ?? "";
  const toDate = params.get("to") ?? "";
  const page = getPageNumber(params.get("page"));
  const selectedReviewId = params.get("review");

  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [counts, setCounts] = useState<ReviewCounts>(EMPTY_COUNTS);
  const [averageRating, setAverageRating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [rejectingReview, setRejectingReview] = useState<AdminReview | null>(
    null
  );
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState(false);
  const [deletingReview, setDeletingReview] = useState<AdminReview | null>(
    null
  );
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const updateUrl = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchString);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      const queryString = next.toString();
      router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchString]
  );

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/v1/admin/reviews", {
        cache: "no-store",
      });
      if (response.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (!response.ok) {
        throw new Error(`Review request failed (${response.status}).`);
      }
      const data = (await response.json()) as Partial<ReviewListResponse>;
      if (
        !Array.isArray(data.reviews) ||
        !data.counts ||
        typeof data.averageRating !== "number"
      ) {
        throw new Error("Review response was incomplete.");
      }
      setReviews(data.reviews);
      setCounts(data.counts);
      setAverageRating(data.averageRating);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Reviews could not be loaded. Try again."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const visibleReviews = useMemo(
    () =>
      filterAdminReviews(reviews, {
        tab,
        query,
        rating,
        language: language || null,
        verified,
        hasPhotos,
        fromDate,
        toDate,
        sort,
      }),
    [
      fromDate,
      hasPhotos,
      language,
      query,
      rating,
      reviews,
      sort,
      tab,
      toDate,
      verified,
    ]
  );
  const pageCount = Math.max(1, Math.ceil(visibleReviews.length / PAGE_SIZE));
  const pageReviews = visibleReviews.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );
  const selectedReview =
    reviews.find((review) => review.reviewId === selectedReviewId) ?? null;
  const hasFilters = Boolean(
    query ||
      rating ||
      language ||
      verifiedValue ||
      photosValue ||
      fromDate ||
      toDate ||
      sort !== "newest"
  );

  useEffect(() => {
    if (page > pageCount) {
      updateUrl({ page: pageCount > 1 ? String(pageCount) : null });
    }
  }, [page, pageCount, updateUrl]);

  const openReview = (reviewId: string) => updateUrl({ review: reviewId });
  const closeReview = useCallback(() => updateUrl({ review: null }), [updateUrl]);

  const clearFilters = () => {
    updateUrl({
      q: null,
      rating: null,
      language: null,
      verified: null,
      photos: null,
      from: null,
      to: null,
      sort: null,
      page: null,
    });
  };

  const getApiError = async (
    response: Response,
    fallback: string
  ): Promise<string> => {
    try {
      const data = (await response.json()) as ApiError;
      return data.error?.message ?? fallback;
    } catch {
      return fallback;
    }
  };

  const handleModeration = async (
    review: AdminReview,
    action: "reject" | "restore",
    reason?: string
  ): Promise<boolean> => {
    setActionError(null);
    setSavingAction(true);
    try {
      const response = await fetch(
        `/api/v1/admin/reviews/${encodeURIComponent(review.reviewId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            ...(action === "reject" ? { rejectionReason: reason } : {}),
          }),
        }
      );
      if (!response.ok) {
        setActionError(
          await getApiError(response, "The review could not be updated.")
        );
        return false;
      }
      await loadReviews();
      setToast(action === "reject" ? "Review rejected." : "Review restored.");
      return true;
    } catch {
      setActionError("Network error. The review was not updated.");
      return false;
    } finally {
      setSavingAction(false);
    }
  };

  const handleReject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejectingReview) return;
    const reason = rejectionReason.trim();
    if (!reason) {
      setActionError("Enter a rejection reason to continue.");
      return;
    }
    if (await handleModeration(rejectingReview, "reject", reason)) {
      setRejectingReview(null);
      setRejectionReason("");
      setActionError(null);
    }
  };

  const handleDelete = async () => {
    if (!deletingReview) return;
    setActionError(null);
    setSavingAction(true);
    try {
      const response = await fetch(
        `/api/v1/admin/reviews/${encodeURIComponent(
          deletingReview.reviewId
        )}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        setActionError(
          await getApiError(response, "The review could not be deleted.")
        );
        return;
      }
      await loadReviews();
      setToast("Review deleted and audit history recorded.");
      setDeletingReview(null);
    } catch {
      setActionError("Network error. The review was not deleted.");
    } finally {
      setSavingAction(false);
    }
  };

  const updateFilter = (key: string, value: string) => {
    updateUrl({ [key]: value || null, page: null });
  };

  const renderPhotoThumbs = (review: AdminReview) => {
    const photos = (review.photoUrls ?? []).filter(isSafeReviewPhotoUrl);
    if (!photos.length) return null;
    return (
      <div className="mt-3 flex items-center gap-2" aria-label="Review photos">
        {photos.slice(0, 4).map((src, index) => (
          <Image
            key={`${src}-${index}`}
            src={src}
            alt={`Review photo ${index + 1}`}
            width={52}
            height={52}
            unoptimized
            className="h-12 w-12 rounded-lg border border-slate-200 object-cover"
          />
        ))}
        {photos.length > 4 && (
          <span className="text-xs font-bold text-slate-500">
            +{photos.length - 4}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-950">Reviews</h1>
          <p className="mt-1 text-sm text-slate-500">
            Reviews publish immediately
          </p>
        </div>
        {toast && (
          <p
            role="status"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"
          >
            <Check className="h-4 w-4" />
            {toast}
          </p>
        )}
      </header>

      <section
        aria-label="Review summary"
        className="grid gap-3 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Published
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-950">
            {counts.published}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Average rating · published only
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-slate-950">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            {averageRating.toFixed(1)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Rejected
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-950">
            {counts.rejected}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div
          role="tablist"
          aria-label="Review status"
          className="flex gap-2 overflow-x-auto"
        >
          {(
            [
              ["all", "All", counts.all],
              ["published", "Published", counts.published],
              ["rejected", "Rejected", counts.rejected],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              id={`review-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={tab === key}
              aria-controls="review-list-panel"
              tabIndex={tab === key ? 0 : -1}
              onClick={() => updateUrl({ tab: key, page: null })}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
                  return;
                }
                event.preventDefault();
                const currentIndex = REVIEW_TAB_ORDER.indexOf(key);
                const offset = event.key === "ArrowRight" ? 1 : -1;
                const nextIndex =
                  (currentIndex + offset + REVIEW_TAB_ORDER.length) %
                  REVIEW_TAB_ORDER.length;
                const nextTab = REVIEW_TAB_ORDER[nextIndex];
                updateUrl({ tab: nextTab, page: null });
                document
                  .getElementById(`review-tab-${nextTab}`)
                  ?.focus();
              }}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
                tab === key
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
              <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px]">
                {count}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section
        aria-label="Review filters"
        className="flex flex-wrap items-center gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-3"
      >
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            aria-label="Search reviews"
            type="search"
            value={query}
            onChange={(event) => updateFilter("q", event.target.value)}
            placeholder="Customer, product, review text"
            className="min-h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-slate-950 focus:bg-white focus:ring-2 focus:ring-amber-400"
          />
        </label>
        <select
          aria-label="Filter by rating"
          value={rating?.toString() ?? ""}
          onChange={(event) => updateFilter("rating", event.target.value)}
          className="min-h-10 min-w-32 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
        >
          <option value="">Any rating</option>
          {[5, 4, 3, 2, 1].map((value) => (
            <option key={value} value={value}>
              {value} stars
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by language"
          value={language}
          onChange={(event) => updateFilter("language", event.target.value)}
          className="min-h-10 min-w-28 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
        >
          <option value="">Any language</option>
          <option value="en">EN</option>
          <option value="hi">HI</option>
        </select>
        <select
          aria-label="Filter by verified purchase"
          value={verifiedValue ?? ""}
          onChange={(event) => updateFilter("verified", event.target.value)}
          className="min-h-10 min-w-36 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
        >
          <option value="">Any purchase status</option>
          <option value="yes">Verified purchase</option>
          <option value="no">Not verified</option>
        </select>
        <select
          aria-label="Filter by photos"
          value={photosValue ?? ""}
          onChange={(event) => updateFilter("photos", event.target.value)}
          className="min-h-10 min-w-32 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
        >
          <option value="">Any photos</option>
          <option value="yes">With photos</option>
          <option value="no">Without photos</option>
        </select>
        <label className="flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-slate-600">
          <span>From</span>
          <input
            aria-label="From date"
            type="date"
            value={fromDate}
            onChange={(event) => updateFilter("from", event.target.value)}
            className="min-h-10 min-w-32 rounded-lg border border-slate-300 px-2 text-xs"
          />
        </label>
        <label className="flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-slate-600">
          <span>To</span>
          <input
            aria-label="To date"
            type="date"
            value={toDate}
            onChange={(event) => updateFilter("to", event.target.value)}
            className="min-h-10 min-w-32 rounded-lg border border-slate-300 px-2 text-xs"
          />
        </label>
        <select
          aria-label="Sort reviews"
          value={sort}
          onChange={(event) => updateFilter("sort", event.target.value)}
          className="min-h-10 min-w-32 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-xs font-bold text-amber-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear filters
          </button>
        )}
      </section>

      <section
        id="review-list-panel"
        role="tabpanel"
        aria-labelledby={`review-tab-${tab}`}
        aria-live="polite"
        className="space-y-3"
      >
        {loading ? (
          <div
            role="status"
            aria-label="Loading reviews"
            className="space-y-3"
          >
            {[1, 2, 3].map((index) => (
              <div
                key={index}
                className="h-32 animate-pulse rounded-2xl bg-slate-200"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4"
          >
            <div className="flex items-start gap-2 text-sm text-rose-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">Reviews could not be synced</p>
                <p className="mt-1">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadReviews()}
              className="min-h-10 rounded-lg border border-rose-300 px-3 text-xs font-bold text-rose-900 hover:bg-rose-100"
            >
              Retry
            </button>
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="font-bold text-slate-900">No reviews yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Customer reviews will appear here after submission.
            </p>
          </div>
        ) : pageReviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="font-bold text-slate-900">No reviews match these filters</p>
            <p className="mt-1 text-sm text-slate-500">
              Try a different search or clear the filters.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-3 min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {pageReviews.map((review) => {
                const photos = (review.photoUrls ?? []).filter(
                  isSafeReviewPhotoUrl
                );
                return (
                  <article
                    key={review.reviewId}
                    lang={review.locale}
                    style={
                      review.locale === "hi"
                        ? { fontFamily: '"Noto Sans Devanagari", "Nirmala UI", sans-serif' }
                        : undefined
                    }
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <div className="flex min-w-0 flex-1 gap-3">
                        {review.productThumbnail &&
                        isSafeReviewPhotoUrl(review.productThumbnail) ? (
                          <Image
                            src={review.productThumbnail}
                            alt=""
                            width={64}
                            height={64}
                            unoptimized
                            className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-slate-50 object-cover"
                          />
                        ) : (
                          <div
                            aria-hidden="true"
                            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400"
                          >
                            <ImageIcon className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className="inline-flex items-center gap-0.5 text-amber-700"
                              aria-label={`${review.rating} out of 5 stars`}
                            >
                              {Array.from({ length: 5 }, (_, index) => (
                                <Star
                                  key={index}
                                  aria-hidden="true"
                                  className={`h-3.5 w-3.5 ${
                                    index < review.rating
                                      ? "fill-amber-400 text-amber-500"
                                      : "text-slate-300"
                                  }`}
                                />
                              ))}
                            </span>
                            <span className="text-xs font-bold text-slate-600">
                              {review.customerName}
                            </span>
                            {isVerifiedReview(review) && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                Verified purchase
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-sm font-bold text-slate-950">
                            {review.productName}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {review.locale.toUpperCase()} ·{" "}
                            {getReviewISTDate(review.createdAt)} IST
                          </p>
                          {review.title && (
                            <h2 className="mt-3 break-words text-sm font-bold text-slate-900">
                              {review.title}
                            </h2>
                          )}
                          <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                            {review.comment || "No written comment."}
                          </p>
                          {photos.length > 0 && renderPhotoThumbs(review)}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-2 sm:flex-col sm:items-end">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                            isPublishedReview(review)
                              ? "bg-emerald-100 text-emerald-800"
                              : review.reviewStatus === "rejected" &&
                                  !isDeletedReview(review)
                              ? "bg-rose-100 text-rose-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {getAdminReviewStatusLabel(review)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openReview(review.reviewId)}
                            className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                          >
                            View
                          </button>
                          {isPublishedReview(review) && (
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingReview(review);
                                setRejectionReason("");
                                setActionError(null);
                              }}
                              className="min-h-9 rounded-lg bg-slate-950 px-3 text-xs font-bold text-amber-300 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                            >
                              Reject
                            </button>
                          )}
                          {review.reviewStatus === "rejected" &&
                            !isDeletedReview(review) &&
                            !review.reviewId.startsWith("rev-seed-") && (
                              <button
                                type="button"
                                disabled={savingAction}
                                onClick={() =>
                                  void handleModeration(review, "restore")
                                }
                                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-slate-950 px-3 text-xs font-bold text-amber-300 hover:bg-slate-800 disabled:opacity-50"
                              >
                                {savingAction && (
                                  <LoaderCircle className="h-3 w-3 animate-spin" />
                                )}
                                Restore
                              </button>
                            )}
                          {!isDeletedReview(review) && (
                            <div className="relative">
                            <button
                              type="button"
                              aria-label={`More actions for ${review.customerName}'s review`}
                              aria-haspopup="menu"
                              aria-expanded={openMenuId === review.reviewId}
                              onClick={() =>
                                setOpenMenuId((current) =>
                                  current === review.reviewId
                                    ? null
                                    : review.reviewId
                                )
                              }
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                            {openMenuId === review.reviewId && (
                              <div
                                role="menu"
                                className="absolute right-0 z-20 mt-1 min-w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setDeletingReview(review);
                                    setActionError(null);
                                    setOpenMenuId(null);
                                  }}
                                  className="flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete review
                                </button>
                              </div>
                            )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs text-slate-600">
                Showing {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, visibleReviews.length)} of{" "}
                {visibleReviews.length}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() =>
                    updateUrl({ page: page > 2 ? String(page - 1) : null })
                  }
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <span className="text-xs font-semibold text-slate-600">
                  Page {page} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={page >= pageCount}
                  onClick={() => updateUrl({ page: String(page + 1) })}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {selectedReview && (
        <ReviewDetailPanel review={selectedReview} onClose={closeReview} />
      )}

      {rejectingReview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-review-heading"
            onSubmit={handleReject}
            className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h2
              id="reject-review-heading"
              className="text-lg font-extrabold text-slate-950"
            >
              Reject review
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Rejecting {rejectingReview.customerName}&apos;s review of{" "}
              <strong>{rejectingReview.productName}</strong> hides it from the
              storefront and rating.
            </p>
            <label
              htmlFor="rejection-reason"
              className="mt-4 block text-xs font-bold text-slate-700"
            >
              Rejection reason <span className="text-rose-700">*</span>
            </label>
            <textarea
              id="rejection-reason"
              autoFocus
              required
              minLength={1}
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              className="mt-1 min-h-28 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            {actionError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
                {actionError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectingReview(null);
                  setActionError(null);
                }}
                className="min-h-10 rounded-lg border border-slate-300 px-4 text-xs font-bold text-slate-700"
              >
                Keep published
              </button>
              <button
                type="submit"
                disabled={savingAction}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-950 px-4 text-xs font-bold text-amber-300 disabled:opacity-50"
              >
                {savingAction && (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                )}
                Reject review
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingReview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-review-heading"
            className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl"
          >
            <h2
              id="delete-review-heading"
              className="text-lg font-extrabold text-slate-950"
            >
              Delete review?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Delete {deletingReview.customerName}&apos;s review of{" "}
              <strong>{deletingReview.productName}</strong>? It will be removed
              from public ratings. An audit record will be retained.
            </p>
            {actionError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
                {actionError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeletingReview(null);
                  setActionError(null);
                }}
                className="min-h-10 rounded-lg border border-slate-300 px-4 text-xs font-bold text-slate-700"
              >
                Keep review
              </button>
              <button
                type="button"
                disabled={savingAction}
                onClick={() => void handleDelete()}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-rose-700 px-4 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                {savingAction && (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                )}
                Delete review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminReviewsPage() {
  return (
    <Suspense
      fallback={
        <div role="status" className="rounded-2xl bg-white p-8 text-sm text-slate-500">
          Loading reviews...
        </div>
      }
    >
      <AdminReviewsContent />
    </Suspense>
  );
}
