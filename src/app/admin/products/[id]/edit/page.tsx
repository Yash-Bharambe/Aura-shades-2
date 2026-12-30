"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ProductEditor } from "@/components/admin/ProductEditor";
import type { Product } from "@/lib/types";

export default function EditAdminProductPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!params?.id) return;
    fetch(`/api/v1/admin/products/${params.id}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/admin/login");
          return;
        }
        if (res.status === 404) {
          setNotFound(true);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          setProduct(data.product ?? null);
        }
      })
      .finally(() => setLoading(false));
  }, [params?.id, router]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading product...
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-base font-bold text-slate-900">Product not found.</p>
        <Link
          href="/admin/products"
          className="mt-4 inline-flex min-h-[42px] items-center rounded-xl bg-slate-950 px-5 text-xs font-bold text-amber-400"
        >
          Back to products
        </Link>
      </div>
    );
  }

  return <ProductEditor mode="edit" initialProduct={product} />;
}
