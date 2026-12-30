"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Star, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import type { Messages } from "@/lib/i18n";
import type { ReviewRecord } from "@/lib/repos/users";
import type { Locale } from "@/lib/types";

interface Props {
  productSlug: string;
  locale: Locale;
  messages: Messages;
}

export function ProductReviews({ productSlug, locale, messages }: Props) {
  const { customer } = useAuth();
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [avgRating, setAvgRating] = useState(0);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = async () => {
    const res = await fetch(`/api/v1/catalog/products/${productSlug}/reviews`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setReviews(data.reviews ?? []);
      setAvgRating(data.summary?.avgRating ?? 0);
    }
  };

  useEffect(() => {
    loadReviews();
  }, [productSlug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/account/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productSlug, rating, title, comment, locale }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Could not submit review.");
        return;
      }
      setTitle("");
      setComment("");
      setRating(5);
      await loadReviews();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    const res = await fetch(`/api/v1/account/reviews/${reviewId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadReviews();
    }
  };

  return (
    <section className="mt-10 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <h2 className="text-xl font-bold text-slate-900">
          {messages.reviews.title}
        </h2>
        {reviews.length > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-800">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            {avgRating.toFixed(1)} ({reviews.length})
          </span>
        )}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-3">
        {/* Review List */}
        <div className="space-y-4 lg:col-span-2">
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500">{messages.reviews.empty}</p>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.reviewId}
                lang={rev.locale}
                className={`rounded-2xl border border-slate-100 bg-slate-50 p-4 ${
                  rev.locale === "hi" ? "leading-7" : ""
                }`}
                style={
                  rev.locale === "hi"
                    ? {
                        fontFamily:
                          '"Noto Sans Devanagari", "Nirmala UI", sans-serif',
                      }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i < rev.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-slate-300"
                          }`}
                        />
                      ))}
                    </div>
                    {rev.title && (
                      <p className="mt-1 text-sm font-bold text-slate-900">
                        {rev.title}
                      </p>
                    )}
                  </div>

                  {customer && customer.customerId === rev.customerId && (
                    <button
                      type="button"
                      onClick={() => handleDelete(rev.reviewId)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={messages.account.delete}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {rev.comment && (
                  <p className="mt-1.5 text-sm text-slate-700">{rev.comment}</p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">
                    {rev.customerName}
                  </span>
                  {rev.isVerifiedPurchase &&
                    typeof rev.verifiedOrderId === "string" &&
                    rev.verifiedOrderId.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {messages.reviews.verified}
                    </span>
                    )}
                  <span>•</span>
                  <span>
                    {new Intl.DateTimeFormat("en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    }).format(new Date(rev.createdAt))}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Review Form */}
        <div className="h-fit rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-900">
            {messages.reviews.writeReview}
          </h3>

          {!customer ? (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-slate-600">
                {messages.reviews.loginToReview}
              </p>
              <Link
                href={`/${locale}/login`}
                className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white"
              >
                {messages.auth.loginButton}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-3 space-y-3">
              {error && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </p>
              )}

              <div>
                <span className="mb-1 block text-xs font-semibold text-slate-600">
                  {messages.reviews.rating}
                </span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          star <= rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={messages.reviews.reviewTitle}
                className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 text-sm"
              />

              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={messages.reviews.comment}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-xl bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {messages.reviews.submit}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
