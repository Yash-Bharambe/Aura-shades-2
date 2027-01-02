"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Glasses } from "lucide-react";
import PasswordInput from "@/components/PasswordInput";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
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
    } catch {
      setError(
        "Could not reach the admin login service. Check that the app is running and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="flex items-center gap-2 font-bold text-slate-900">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
          <Glasses className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-lg leading-tight">Aura Shades Admin</h1>
          <p className="text-xs font-normal text-slate-500">Single-admin portal</p>
        </div>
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

        <div className="block text-xs">
          <label
            htmlFor="admin-password"
            className="mb-1 block font-semibold text-slate-700"
          >
            Password
          </label>
          <PasswordInput
            id="admin-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            showLabel="Show password"
            hideLabel="Hide password"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </div>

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
