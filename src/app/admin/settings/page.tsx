"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import type { AppSettings } from "@/lib/repos/settings";

export default function AdminSettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/v1/admin/settings", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/admin/login");
          return;
        }
        if (res.ok) {
          const data = await res.json();
          setSettings(data.settings);
        }
      })
      .catch(() => {});
  }, [router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaved(false);
    const res = await fetch("/api/v1/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSaved(true);
    }
  };

  if (!settings) {
    return <p className="text-sm text-slate-500">Loading settings...</p>;
  }

  return (
    <form
      onSubmit={handleSave}
      className="mx-auto max-w-xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
    >
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Store Settings</h1>
        <p className="text-sm text-slate-500">
          Saved locally in <code>data/settings.json</code> (moves to PostgreSQL{" "}
          <code>app_settings</code> in Step 5).
        </p>
      </div>

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>Settings saved!</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            COD Max Order Value (₹)
          </span>
          <input
            type="number"
            value={settings.codMaxOrderValue}
            onChange={(e) =>
              setSettings({
                ...settings,
                codMaxOrderValue: Number(e.target.value),
              })
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            COD Handling Fee (₹)
          </span>
          <input
            type="number"
            value={settings.codHandlingFee}
            onChange={(e) =>
              setSettings({
                ...settings,
                codHandlingFee: Number(e.target.value),
              })
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            Fallback Shipping Fee (₹)
          </span>
          <input
            type="number"
            value={settings.fallbackShippingFee}
            onChange={(e) =>
              setSettings({
                ...settings,
                fallbackShippingFee: Number(e.target.value),
              })
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            Order Expiry Minutes
          </span>
          <input
            type="number"
            value={settings.orderExpiryMinutes}
            onChange={(e) =>
              setSettings({
                ...settings,
                orderExpiryMinutes: Number(e.target.value),
              })
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-semibold text-slate-700">
            Return Window (days)
          </span>
          <input
            type="number"
            value={settings.returnWindowDays}
            onChange={(e) =>
              setSettings({
                ...settings,
                returnWindowDays: Number(e.target.value),
              })
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={settings.autoApproveRefunds}
          onChange={(e) =>
            setSettings({
              ...settings,
              autoApproveRefunds: e.target.checked,
            })
          }
          className="h-4 w-4 accent-slate-900"
        />
        <span>Auto-approve refunds after 24 hours</span>
      </label>

      <button
        type="submit"
        className="min-h-[46px] rounded-xl bg-slate-900 px-6 text-sm font-bold text-white hover:bg-slate-800"
      >
        Save Settings
      </button>
    </form>
  );
}
