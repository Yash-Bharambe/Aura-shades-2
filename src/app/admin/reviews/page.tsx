"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Star, Trash2 } from "lucide-react";
import type { ReviewRecord } from "@/lib/repos/users";

export default function AdminReviewsPage() {
  const router = useRouter();
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);

  const load = async () => {
    const res = await fetch("/api/v1/admin/reviews", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setReviews(data.reviews ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (reviewId: string) => {
    await fetch(`/api/v1/admin/reviews/${reviewId}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reviews Moderation</h1>
        <p className="text-sm text-slate-500">
          Reviews auto-publish on submission. Remove spam or inappropriate entries here.
        </p>
      </div>

      <div className="space-y-3">
        {reviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No reviews found.
          </div>
        ) : (
          reviews.map((r) => (
            <div
              key={r.reviewId}
              className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {r.rating}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {r.customerName}
                  </span>
                  <span>•</span>
                  <span>{r.productSlug}</span>
                  <span className="uppercase">({r.locale})</span>
                </div>
                {r.title && (
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {r.title}
                  </p>
                )}
                <p className="mt-0.5 text-sm text-slate-600">{r.comment}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(r.reviewId)}
                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label="Delete review"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
