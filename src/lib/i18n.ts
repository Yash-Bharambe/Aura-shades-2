import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import type { Locale } from "@/lib/types";

export const LOCALES: readonly Locale[] = ["en", "hi"] as const;
export const DEFAULT_LOCALE: Locale = "en";

export type Messages = typeof en;

const dictionaries: Record<Locale, Messages> = { en, hi };

export function isValidLocale(value: string): value is Locale {
  return value === "en" || value === "hi";
}

export function normalizeLocale(value?: string): Locale {
  return value === "hi" ? "hi" : "en";
}

export function getMessages(locale: Locale): Messages {
  return dictionaries[locale] ?? dictionaries.en;
}

/**
 * Bilingual DB field helper (SRS FR-CAT-02):
 * Returns the Hindi value if non-blank, otherwise falls back to English.
 */
export function pickLocalized(
  locale: Locale,
  enValue: string,
  hiValue?: string | null
): string {
  if (locale === "hi" && hiValue && hiValue.trim().length > 0) {
    return hiValue;
  }
  return enValue;
}

export function formatINR(amount: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function discountPercent(mrp: number, price: number): number {
  if (mrp <= price || mrp <= 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function formatTemplate(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}
