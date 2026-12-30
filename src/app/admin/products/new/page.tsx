"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ProductEditor } from "@/components/admin/ProductEditor";

export default function NewAdminProductPage() {
  const router = useRouter();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    fetch("/api/v1/admin/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!data.authenticated) {
          router.push("/admin/login");
          return;
        }
        setChecked(true);
      })
      .catch(() => router.push("/admin/login"));
  }, [router]);

  if (!checked) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading editor...
      </div>
    );
  }

  return <ProductEditor mode="create" />;
}
