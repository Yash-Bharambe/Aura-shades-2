"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@aurashades.in");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Invalid credentials.");
        return;
      }
      router.push("/admin");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="flex flex-col items-start gap-2 font-bold text-slate-900">
        <Image
          src="/logo/aurashades-logo.svg"
          alt="Aura Shades"
          width={200}
          height={48}
          priority
          className="h-10 w-auto"
        />
        <div>
          <h1 className="text-lg leading-tight">Admin Portal</h1>
          <p className="text-xs font-normal text-slate-500">
            Single-admin portal
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <strong>Local Dev Credentials:</strong>
        <br />
        Email: <code>admin@aurashades.in</code>
        <br />
        Password: <code>Admin@1234</code>
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">Password</span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Admin@1234"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          className="min-h-[46px] w-full rounded-xl bg-slate-900 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>
    </div>
  );
}
