"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, RotateCcw, Save } from "lucide-react";
import { HindiTranslationField } from "@/components/admin/HindiTranslationField";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
} from "@/lib/settings/schema";

type SettingsTab =
  | "general"
  | "gst"
  | "shipping"
  | "orders"
  | "system";

interface IntegrationStatus {
  payments: "MOCK" | "LIVE";
  shipping: "MOCK" | "LIVE";
}

const TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: "general", label: "General & Support" },
  { id: "gst", label: "GST & Invoices" },
  { id: "shipping", label: "Shipping & COD" },
  { id: "orders", label: "Orders & Refunds" },
  { id: "system", label: "System / Integrations" },
];

const inputClass =
  "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-100";

function TextField({
  label,
  value,
  onChange,
  error,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: "text" | "email" | "tel" | "url";
  placeholder?: string;
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={inputClass}
        aria-invalid={Boolean(error)}
      />
      {error && <span className="mt-1 block text-xs text-rose-700">{error}</span>}
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  error,
  min,
  step = "any",
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  error?: string;
  min?: number;
  step?: number | "any";
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      <input
        type="number"
        min={min}
        step={step}
        value={value === null || Number.isNaN(value) ? "" : value}
        onChange={(event) =>
          onChange(event.target.value === "" ? null : Number(event.target.value))
        }
        className={inputClass}
        aria-invalid={Boolean(error)}
      />
      {error && <span className="mt-1 block text-xs text-rose-700">{error}</span>}
    </label>
  );
}

function ToggleField({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 accent-slate-900"
      />
      <span>
        <span className="block text-sm font-semibold text-slate-800">{label}</span>
        {description && (
          <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
        )}
      </span>
    </label>
  );
}

function getClientErrors(settings: AppSettings): Record<string, string> {
  const errors: Record<string, string> = {};
  const nonNegativeFields: Array<keyof AppSettings> = [
    "codMaxOrderValue",
    "codHandlingFee",
    "fallbackShippingFee",
    "freeShippingThreshold",
    "returnWindowDays",
    "lowStockAlertThreshold",
  ];
  for (const field of nonNegativeFields) {
    const value = settings[field];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      errors[field] = "Must be 0 or greater.";
    }
  }
  if (
    !Number.isInteger(settings.orderExpiryMinutes) ||
    settings.orderExpiryMinutes < 5 ||
    settings.orderExpiryMinutes > 60
  ) {
    errors.orderExpiryMinutes = "Use a whole number from 5 to 60.";
  }
  if (!Number.isInteger(settings.returnWindowDays)) {
    errors.returnWindowDays = "Use a whole number.";
  }
  if (!Number.isInteger(settings.lowStockAlertThreshold)) {
    errors.lowStockAlertThreshold = "Use a whole number.";
  }
  if (
    !Number.isFinite(settings.defaultGstRate) ||
    settings.defaultGstRate < 0 ||
    settings.defaultGstRate > 100
  ) {
    errors.defaultGstRate = "Must be between 0 and 100.";
  }
  for (const field of [
    "defaultPackageWeightKg",
    "defaultPackageLengthCm",
    "defaultPackageWidthCm",
    "defaultPackageHeightCm",
  ] as const) {
    const value = settings[field];
    if (value !== null && (!Number.isFinite(value) || value <= 0)) {
      errors[field] = "Must be greater than 0 when provided.";
    }
  }
  if (
    settings.gstin &&
    !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(settings.gstin)
  ) {
    errors.gstin = "Enter a valid GSTIN.";
  }
  if (
    settings.supportEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.supportEmail)
  ) {
    errors.supportEmail = "Enter a valid email address.";
  }
  if (
    settings.supportPhone &&
    !/^\+?[0-9 ()-]{8,20}$/.test(settings.supportPhone)
  ) {
    errors.supportPhone = "Enter a valid phone number.";
  }
  if (settings.pickupPincode && !/^[0-9]{6}$/.test(settings.pickupPincode)) {
    errors.pickupPincode = "Enter a 6-digit Indian pincode.";
  }
  for (const field of ["instagramUrl", "facebookUrl", "youtubeUrl"] as const) {
    if (!settings[field]) continue;
    try {
      const url = new URL(settings[field]);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        errors[field] = "Use an http or https URL.";
      }
    } catch {
      errors[field] = "Enter a valid URL.";
    }
  }
  for (const field of [
    "storeDisplayName",
    "legalBusinessName",
    "defaultHsnCode",
    "invoicePrefix",
    "orderNumberPrefix",
  ] as const) {
    if (!settings[field].trim()) errors[field] = "This field is required.";
  }
  return errors;
}

function formatAuditTime(value: string): string {
  if (!value) return "Not saved yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export default function AdminSettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [tab, setTab] = useState<SettingsTab>("general");
  const [initialSnapshot, setInitialSnapshot] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetch("/api/v1/admin/settings", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          router.push("/admin/login");
          return;
        }
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error?.message ?? "Settings could not be loaded.");
        }
        if (!active) return;
        const loaded = data.settings as AppSettings;
        setSettings(loaded);
        setIntegrations(data.integrations as IntegrationStatus);
        setInitialSnapshot(JSON.stringify(loaded));
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Settings could not be loaded.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const validationErrors = useMemo(
    () => (settings ? { ...getClientErrors(settings), ...serverErrors } : {}),
    [settings, serverErrors]
  );
  const dirty = Boolean(settings && JSON.stringify(settings) !== initialSnapshot);

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((current) => (current ? { ...current, [key]: value } : current));
    setSaved(false);
    setServerErrors({});
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!settings || Object.keys(validationErrors).length > 0) return;
    setSaving(true);
    setSaved(false);
    setError("");
    setServerErrors({});
    try {
      const response = await fetch("/api/v1/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await response.json();
      if (!response.ok) {
        setServerErrors(data?.error?.fieldErrors ?? {});
        throw new Error(data?.error?.message ?? "Settings could not be saved.");
      }
      const updated = data.settings as AppSettings;
      setSettings(updated);
      setIntegrations(data.integrations as IntegrationStatus);
      setInitialSnapshot(JSON.stringify(updated));
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function resetToDefaults() {
    if (!window.confirm("Reset all settings to their defaults? Changes are not saved until you select Save Settings.")) {
      return;
    }
    setSettings({ ...DEFAULT_SETTINGS });
    setSaved(false);
    setError("");
    setServerErrors({});
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading settings...</p>;
  }
  if (!settings) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        {error || "Settings could not be loaded."}
      </div>
    );
  }

  const errorFor = (field: keyof AppSettings) => validationErrors[field];
  const auditTime = formatAuditTime(settings.updatedAt);

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-5xl space-y-5 pb-24">
      <header>
        <h1 className="text-2xl font-bold text-slate-950">Store Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Local settings are stored in <code>data/settings.json</code> and remain ready for Step 5{" "}
          <code>app_settings</code> persistence.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Last updated: {auditTime} · By {settings.updatedBy || "system"}
        </p>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {saved && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          Settings saved.
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 p-2" role="tablist" aria-label="Settings sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-10 shrink-0 rounded-lg px-3 text-xs font-semibold transition sm:px-4 sm:text-sm ${
                tab === item.id
                  ? "bg-slate-950 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="space-y-5 p-4 sm:p-6" role="tabpanel">
          {tab === "general" && (
            <>
              <div>
                <h2 className="text-lg font-bold text-slate-900">General & Support</h2>
                <p className="mt-1 text-xs text-slate-500">Public store identity and customer contact information.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Store Display Name" value={settings.storeDisplayName} onChange={(value) => update("storeDisplayName", value)} error={errorFor("storeDisplayName")} />
                <TextField label="Support Phone / WhatsApp Number" type="tel" value={settings.supportPhone} onChange={(value) => update("supportPhone", value)} error={errorFor("supportPhone")} />
                <TextField label="Support Email" type="email" value={settings.supportEmail} onChange={(value) => update("supportEmail", value)} error={errorFor("supportEmail")} />
                <TextField label="Business Hours" value={settings.businessHours} onChange={(value) => update("businessHours", value)} />
                <TextField label="Instagram URL" type="url" value={settings.instagramUrl} onChange={(value) => update("instagramUrl", value)} error={errorFor("instagramUrl")} />
                <TextField label="Facebook URL" type="url" value={settings.facebookUrl} onChange={(value) => update("facebookUrl", value)} error={errorFor("facebookUrl")} />
                <TextField label="YouTube URL" type="url" value={settings.youtubeUrl} onChange={(value) => update("youtubeUrl", value)} error={errorFor("youtubeUrl")} />
              </div>
              <ToggleField
                label="Maintenance Mode"
                description="Show a bilingual “We'll be back soon” storefront page. Admin remains accessible."
                checked={settings.maintenanceMode}
                onChange={(value) => update("maintenanceMode", value)}
              />
            </>
          )}

          {tab === "gst" && (
            <>
              <div>
                <h2 className="text-lg font-bold text-slate-900">GST & Invoices</h2>
                <p className="mt-1 text-xs text-slate-500">Business defaults for invoice and packing-slip integrations.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Legal Business Name" value={settings.legalBusinessName} onChange={(value) => update("legalBusinessName", value)} error={errorFor("legalBusinessName")} />
                <TextField label="GSTIN" value={settings.gstin} onChange={(value) => update("gstin", value.toUpperCase())} error={errorFor("gstin")} placeholder="15-character GSTIN" />
                <TextField label="Dispatch / Origin State" value={settings.dispatchState} onChange={(value) => update("dispatchState", value)} />
                <NumberField label="Default GST Rate (%)" value={settings.defaultGstRate} onChange={(value) => update("defaultGstRate", value ?? Number.NaN)} min={0} />
                <TextField label="Default HSN Code" value={settings.defaultHsnCode} onChange={(value) => update("defaultHsnCode", value)} error={errorFor("defaultHsnCode")} />
                <TextField label="Invoice Prefix" value={settings.invoicePrefix} onChange={(value) => update("invoicePrefix", value)} error={errorFor("invoicePrefix")} />
                <label className="block text-xs sm:col-span-2">
                  <span className="mb-1 block font-semibold text-slate-700">Registered Business Address</span>
                  <textarea value={settings.businessAddress} onChange={(event) => update("businessAddress", event.target.value)} rows={3} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-100" />
                </label>
              </div>
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                GST-compliant invoice generation is not enabled yet; these values are stored for the planned invoice workflow.
              </p>
            </>
          )}

          {tab === "shipping" && (
            <>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Shipping & COD</h2>
                <p className="mt-1 text-xs text-slate-500">Checkout fees, COD policy, delivery estimates, and parcel defaults.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <NumberField label="COD Max Order Value (₹)" value={settings.codMaxOrderValue} onChange={(value) => update("codMaxOrderValue", value ?? Number.NaN)} min={0} error={errorFor("codMaxOrderValue")} />
                <NumberField label="COD Handling Fee (₹)" value={settings.codHandlingFee} onChange={(value) => update("codHandlingFee", value ?? Number.NaN)} min={0} error={errorFor("codHandlingFee")} />
                <NumberField label="Fallback Shipping Fee (₹)" value={settings.fallbackShippingFee} onChange={(value) => update("fallbackShippingFee", value ?? Number.NaN)} min={0} error={errorFor("fallbackShippingFee")} />
                <NumberField label="Free Shipping Threshold (₹)" value={settings.freeShippingThreshold} onChange={(value) => update("freeShippingThreshold", value ?? Number.NaN)} min={0} error={errorFor("freeShippingThreshold")} />
                <TextField label="Pickup Pincode" value={settings.pickupPincode} onChange={(value) => update("pickupPincode", value)} error={errorFor("pickupPincode")} />
                <TextField label="Courier Partner" value={settings.courierPartner} onChange={(value) => update("courierPartner", value)} />
                <NumberField label="Default Package Weight (kg)" value={settings.defaultPackageWeightKg} onChange={(value) => update("defaultPackageWeightKg", value)} min={0} error={errorFor("defaultPackageWeightKg")} />
                <NumberField label="Length (cm)" value={settings.defaultPackageLengthCm} onChange={(value) => update("defaultPackageLengthCm", value)} min={0} error={errorFor("defaultPackageLengthCm")} />
                <NumberField label="Width (cm)" value={settings.defaultPackageWidthCm} onChange={(value) => update("defaultPackageWidthCm", value)} min={0} error={errorFor("defaultPackageWidthCm")} />
                <NumberField label="Height (cm)" value={settings.defaultPackageHeightCm} onChange={(value) => update("defaultPackageHeightCm", value)} min={0} error={errorFor("defaultPackageHeightCm")} />
              </div>
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                Package defaults are stored for Shiprocket booking. Current shipment booking remains on the mock workflow.
              </p>
              <ToggleField
                label="COD Enabled"
                description="Allow Cash on Delivery at checkout, subject to the COD order limit."
                checked={settings.codEnabled}
                onChange={(value) => update("codEnabled", value)}
              />
              <HindiTranslationField
                label="Estimated Delivery Days (Hindi)"
                englishText={settings.estimatedDeliveryDaysTextEn}
                value={settings.estimatedDeliveryDaysTextHi}
                onChange={(value) => update("estimatedDeliveryDaysTextHi", value)}
                placeholder="उदाहरण: 4-6 दिन"
              />
              <TextField
                label="Estimated Delivery Days (English)"
                value={settings.estimatedDeliveryDaysTextEn}
                onChange={(value) => update("estimatedDeliveryDaysTextEn", value)}
              />
            </>
          )}

          {tab === "orders" && (
            <>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Orders & Refunds</h2>
                <p className="mt-1 text-xs text-slate-500">Order lifecycle, return, refund and stock-alert defaults.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <NumberField label="Order Expiry (minutes)" value={settings.orderExpiryMinutes} onChange={(value) => update("orderExpiryMinutes", value ?? Number.NaN)} min={5} step={1} error={errorFor("orderExpiryMinutes")} />
                <NumberField label="Return Window (days)" value={settings.returnWindowDays} onChange={(value) => update("returnWindowDays", value ?? Number.NaN)} min={0} step={1} error={errorFor("returnWindowDays")} />
                <TextField label="Order Number Prefix" value={settings.orderNumberPrefix} onChange={(value) => update("orderNumberPrefix", value)} error={errorFor("orderNumberPrefix")} />
                <NumberField label="Low Stock Alert Threshold" value={settings.lowStockAlertThreshold} onChange={(value) => update("lowStockAlertThreshold", value ?? Number.NaN)} min={0} step={1} error={errorFor("lowStockAlertThreshold")} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <ToggleField
                  label="Auto-approve refunds after 24 hours"
                  description="Saved as policy; automatic processing requires a background scheduler."
                  checked={settings.autoApproveRefundsAfter24h}
                  onChange={(value) => {
                    update("autoApproveRefundsAfter24h", value);
                    update("autoApproveRefunds", value);
                  }}
                />
                <ToggleField
                  label="Refund shipping fee by default"
                  description="FR-REF-01 default for refund handling."
                  checked={settings.refundShippingFeeByDefault}
                  onChange={(value) => update("refundShippingFeeByDefault", value)}
                />
                <ToggleField
                  label="Auto-prepaid discount"
                  checked={settings.autoPrepaidDiscountEnabled}
                  onChange={(value) => update("autoPrepaidDiscountEnabled", value)}
                />
                <ToggleField
                  label="Allow backorders / pre-orders"
                  description="Stored as an operational setting; overselling remains disabled until inventory supports backorder reservations."
                  checked={settings.allowBackorders}
                  onChange={(value) => update("allowBackorders", value)}
                />
              </div>
              <Link
                href="/admin/merchandising"
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Manage Coupons →
              </Link>
            </>
          )}

          {tab === "system" && (
            <>
              <div>
                <h2 className="text-lg font-bold text-slate-900">System / Integrations</h2>
                <p className="mt-1 text-xs text-slate-500">Read-only runtime mode. Secrets are never shown or saved here.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {([
                  ["Payments", integrations?.payments],
                  ["Shipping", integrations?.shipping],
                ] as const).map(([label, mode]) => (
                  <article key={label} className="rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                    <span className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-bold ${mode === "LIVE" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                      {label === "Payments" ? "Razorpay" : "Shiprocket"} · {mode ?? "Checking"}
                    </span>
                  </article>
                ))}
              </div>
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                Integration mode is derived server-side from environment/configuration. Do not paste API keys into Store Settings.
              </p>
            </>
          )}
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            {dirty ? (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                Unsaved changes
              </span>
            ) : (
              <span className="text-xs text-slate-500">All changes saved</span>
            )}
            {Object.keys(validationErrors).length > 0 && (
              <span className="text-xs text-rose-700">
                {Object.keys(validationErrors).length} invalid field(s)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetToDefaults}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-4 sm:text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              Reset to Defaults
            </button>
            <button
              type="submit"
              disabled={saving || Object.keys(validationErrors).length > 0 || !dirty}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-xs font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 sm:px-5 sm:text-sm"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
