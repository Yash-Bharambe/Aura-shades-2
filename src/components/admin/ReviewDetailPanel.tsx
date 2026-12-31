"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { Star, X } from "lucide-react";
import {
  getAdminReviewStatusLabel,
  getReviewISTDate,
  isDeletedReview,
  isPublishedReview,
  isSafeReviewPhotoUrl,
  isVerifiedReview,
  type AdminReview,
} from "@/lib/admin/reviews";

interface ReviewDetailPanelProps {
  review: AdminReview;
  onClose: () => void;
}

export function ReviewDetailPanel({
  review,
  onClose,
}: ReviewDetailPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const reviewPhotos = (review.photoUrls ?? []).filter(isSafeReviewPhotoUrl);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLButtonElement>("[data-review-close]")?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panel) return;

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose, review.reviewId]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        onMouseDown={onClose}
        className="absolute inset-0 cursor-default bg-slate-950/50"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-detail-heading"
        tabIndex={-1}
        className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
        lang={review.locale}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700">
              Review details
            </p>
            <h2
              id="review-detail-heading"
              className="mt-1 text-lg font-extrabold text-slate-950"
            >
              {review.customerName}
            </h2>
          </div>
          <button
            type="button"
            data-review-close
            onClick={onClose}
            aria-label="Close review details"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start gap-3">
              {review.productThumbnail &&
                isSafeReviewPhotoUrl(review.productThumbnail) && (
                  <Image
                    src={review.productThumbnail}
                    alt=""
                    width={64}
                    height={64}
                    unoptimized
                    className="h-16 w-16 rounded-xl border border-slate-200 bg-white object-cover"
                  />
                )}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Product
                </p>
                <p className="mt-1 font-bold text-slate-950">
                  {review.productName}
                </p>
                <Link
                  href={`/${review.locale}/products/${encodeURIComponent(
                    review.productSlug
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex min-h-8 items-center text-xs font-bold text-amber-800 underline decoration-amber-400 underline-offset-2 hover:text-amber-950"
                >
                  View on store
                </Link>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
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
            </div>
          </section>

          <section>
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex items-center gap-0.5 text-amber-600"
                aria-label={`${review.rating} out of 5 stars`}
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <span
                    key={index}
                    aria-hidden="true"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        index < review.rating
                          ? "fill-amber-400 text-amber-500"
                          : "text-slate-300"
                      }`}
                    />
                  </span>
                ))}
              </div>
              <span className="text-xs font-bold text-slate-600">
                {review.rating}/5
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase text-slate-600">
                {review.locale}
              </span>
              <span className="text-xs text-slate-500">
                {getReviewISTDate(review.createdAt)} IST
              </span>
            </div>
            {review.title && (
              <h3 className="mt-3 text-base font-bold text-slate-950">
                {review.title}
              </h3>
            )}
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">
              {review.comment || "No written comment."}
            </p>
          </section>

          <section className="space-y-2 rounded-2xl border border-slate-200 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Purchase proof
            </h3>
            {isVerifiedReview(review) ? (
              <p className="text-sm font-semibold text-emerald-800">
                Verified purchase ·{" "}
                <Link
                  href={`/admin/orders?tab=all&order=${encodeURIComponent(
                    review.verifiedOrderId
                  )}`}
                  className="underline underline-offset-2"
                >
                  View order {review.verifiedOrderId}
                </Link>
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                No verified purchase proof is attached.
              </p>
            )}
          </section>

          <section>
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Review photos
            </h3>
            {reviewPhotos.length ? (
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {reviewPhotos.map((src, index) => (
                  <a
                    key={`${src}-${index}`}
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="block overflow-hidden rounded-xl border border-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    aria-label={`Open review photo ${index + 1}`}
                  >
                    <Image
                      src={src}
                      alt={`Review photo ${index + 1}`}
                      width={160}
                      height={160}
                      unoptimized
                      className="aspect-square w-full object-cover"
                    />
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No photos attached.</p>
            )}
          </section>

          <section className="pb-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Moderation history
            </h3>
            {review.moderationHistory.length ? (
              <ol className="mt-3 space-y-3 border-l-2 border-amber-200 pl-4">
                {[...review.moderationHistory]
                  .reverse()
                  .map((event) => (
                    <li key={event.eventId}>
                      <p className="text-sm font-bold capitalize text-slate-800">
                        {event.action}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {event.actor} · {getReviewISTDate(event.timestamp)} IST
                      </p>
                      {event.reason && (
                        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                          {event.reason}
                        </p>
                      )}
                    </li>
                  ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                No moderation actions recorded.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
