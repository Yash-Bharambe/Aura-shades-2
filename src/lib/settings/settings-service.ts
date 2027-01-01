import { getRefundMode } from "@/lib/repos/refunds";
import { settingsRepo } from "@/lib/repos/settings";
import {
  DEFAULT_SETTINGS,
  toPublicStoreSettings,
  type AppSettings,
  type AppSettingsPatch,
  type PublicStoreSettings,
} from "@/lib/settings/schema";
import { fillMissingHindi } from "@/lib/admin/server-translation";

export interface IntegrationStatus {
  payments: "MOCK" | "LIVE";
  shipping: "MOCK" | "LIVE";
}

export class SettingsValidationError extends Error {
  constructor(
    public readonly fieldErrors: Record<string, string>,
    message = "Settings are invalid."
  ) {
    super(message);
    this.name = "SettingsValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function getIntegrationStatus(): IntegrationStatus {
  const shippingIsLive =
    process.env.SHIPROCKET_MODE?.toLowerCase() === "live" &&
    Boolean(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD);
  return {
    payments: getRefundMode() === "live" ? "LIVE" : "MOCK",
    shipping: shippingIsLive ? "LIVE" : "MOCK",
  };
}

function validateSettings(settings: AppSettings): void {
  const errors: Record<string, string> = {};
  const stringFields: Array<keyof AppSettings> = [
    "storeDisplayName",
    "supportPhone",
    "supportEmail",
    "businessHours",
    "instagramUrl",
    "facebookUrl",
    "youtubeUrl",
    "legalBusinessName",
    "gstin",
    "dispatchState",
    "businessAddress",
    "defaultHsnCode",
    "invoicePrefix",
    "pickupPincode",
    "courierPartner",
    "estimatedDeliveryDaysTextEn",
    "estimatedDeliveryDaysTextHi",
    "orderNumberPrefix",
    "updatedAt",
    "updatedBy",
  ];
  const booleanFields: Array<keyof AppSettings> = [
    "maintenanceMode",
    "codEnabled",
    "autoApproveRefundsAfter24h",
    "autoApproveRefunds",
    "refundShippingFeeByDefault",
    "autoPrepaidDiscountEnabled",
    "allowBackorders",
  ];
  for (const field of stringFields) {
    if (typeof settings[field] !== "string") {
      errors[field] = "Must be text.";
    }
  }
  for (const field of booleanFields) {
    if (typeof settings[field] !== "boolean") {
      errors[field] = "Must be true or false.";
    }
  }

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
      errors[field] = "Must be a number greater than or equal to 0.";
    }
  }

  if (
    !Number.isInteger(settings.orderExpiryMinutes) ||
    settings.orderExpiryMinutes < 5 ||
    settings.orderExpiryMinutes > 60
  ) {
    errors.orderExpiryMinutes = "Must be an integer between 5 and 60.";
  }
  if (!Number.isInteger(settings.returnWindowDays)) {
    errors.returnWindowDays = "Must be a whole number.";
  }
  if (!Number.isInteger(settings.lowStockAlertThreshold)) {
    errors.lowStockAlertThreshold = "Must be a whole number.";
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
    if (
      value !== null &&
      (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
    ) {
      errors[field] = "Must be greater than 0 when provided.";
    }
  }

  if (
    typeof settings.gstin === "string" &&
    settings.gstin &&
    !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(settings.gstin)
  ) {
    errors.gstin = "Enter a valid 15-character GSTIN.";
  }
  if (
    typeof settings.supportEmail === "string" &&
    settings.supportEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.supportEmail)
  ) {
    errors.supportEmail = "Enter a valid email address.";
  }
  if (
    typeof settings.supportPhone === "string" &&
    settings.supportPhone &&
    !/^\+?[0-9 ()-]{8,20}$/.test(settings.supportPhone)
  ) {
    errors.supportPhone = "Enter a valid phone number.";
  }
  if (
    typeof settings.pickupPincode === "string" &&
    settings.pickupPincode &&
    !/^[0-9]{6}$/.test(settings.pickupPincode)
  ) {
    errors.pickupPincode = "Enter a 6-digit Indian pincode.";
  }
  for (const field of ["instagramUrl", "facebookUrl", "youtubeUrl"] as const) {
    const value = settings[field];
    if (typeof value === "string" && value && !isValidUrl(value)) {
      errors[field] = "Enter a valid http or https URL.";
    }
  }
  for (const field of [
    "storeDisplayName",
    "legalBusinessName",
    "defaultHsnCode",
    "invoicePrefix",
    "orderNumberPrefix",
  ] as const) {
    if (typeof settings[field] === "string" && !settings[field].trim()) {
      errors[field] = "This field is required.";
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new SettingsValidationError(errors);
  }
}

export async function getAdminSettings(): Promise<{
  settings: AppSettings;
  integrations: IntegrationStatus;
}> {
  return {
    settings: await settingsRepo.get(),
    integrations: getIntegrationStatus(),
  };
}

export async function getPublicSettings(): Promise<PublicStoreSettings> {
  return toPublicStoreSettings(await settingsRepo.get());
}

export async function updateAdminSettings(
  input: unknown,
  actor: string
): Promise<{ settings: AppSettings; integrations: IntegrationStatus }> {
  if (!isRecord(input)) {
    throw new SettingsValidationError({ _form: "Expected a settings object." });
  }

  const knownFields = new Set(Object.keys(DEFAULT_SETTINGS));
  const unknownFields = Object.keys(input).filter((key) => !knownFields.has(key));
  if (unknownFields.length > 0) {
    throw new SettingsValidationError({
      _form: `Unknown settings: ${unknownFields.join(", ")}.`,
    });
  }

  const current = await settingsRepo.get();
  const patch = { ...input } as Record<string, unknown>;
  delete patch.updatedAt;
  delete patch.updatedBy;

  if (
    typeof patch.autoApproveRefundsAfter24h !== "boolean" &&
    typeof patch.autoApproveRefunds === "boolean"
  ) {
    patch.autoApproveRefundsAfter24h = patch.autoApproveRefunds;
  }
  if (typeof patch.autoApproveRefundsAfter24h === "boolean") {
    patch.autoApproveRefunds = patch.autoApproveRefundsAfter24h;
  }

  const englishDeliveryText =
    typeof patch.estimatedDeliveryDaysTextEn === "string"
      ? patch.estimatedDeliveryDaysTextEn
      : current.estimatedDeliveryDaysTextEn;
  const hindiDeliveryText =
    typeof patch.estimatedDeliveryDaysTextHi === "string"
      ? patch.estimatedDeliveryDaysTextHi
      : current.estimatedDeliveryDaysTextHi;
  if (englishDeliveryText && !hindiDeliveryText.trim()) {
    patch.estimatedDeliveryDaysTextHi = await fillMissingHindi(
      englishDeliveryText,
      hindiDeliveryText
    );
  }

  const candidate = { ...current, ...patch } as AppSettings;
  validateSettings(candidate);
  const saved = await settingsRepo.update(patch as AppSettingsPatch, actor);
  return { settings: saved, integrations: getIntegrationStatus() };
}
