import { APP_SETTINGS, DISPATCH_STATE } from "@/lib/checkout/constants";

export interface AppSettings {
  storeDisplayName: string;
  supportPhone: string;
  supportEmail: string;
  businessHours: string;
  instagramUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  maintenanceMode: boolean;
  legalBusinessName: string;
  gstin: string;
  dispatchState: string;
  businessAddress: string;
  defaultHsnCode: string;
  defaultGstRate: number;
  invoicePrefix: string;
  codMaxOrderValue: number;
  codHandlingFee: number;
  fallbackShippingFee: number;
  freeShippingThreshold: number;
  codEnabled: boolean;
  pickupPincode: string;
  courierPartner: string;
  defaultPackageWeightKg: number | null;
  defaultPackageLengthCm: number | null;
  defaultPackageWidthCm: number | null;
  defaultPackageHeightCm: number | null;
  estimatedDeliveryDaysTextEn: string;
  estimatedDeliveryDaysTextHi: string;
  orderExpiryMinutes: number;
  returnWindowDays: number;
  autoApproveRefundsAfter24h: boolean;
  autoApproveRefunds: boolean;
  orderNumberPrefix: string;
  refundShippingFeeByDefault: boolean;
  autoPrepaidDiscountEnabled: boolean;
  lowStockAlertThreshold: number;
  allowBackorders: boolean;
  updatedAt: string;
  updatedBy: string;
}

export type AppSettingsPatch = Partial<
  Omit<AppSettings, "updatedAt" | "updatedBy">
>;

export interface PublicStoreSettings {
  storeDisplayName: string;
  supportPhone: string;
  supportEmail: string;
  businessHours: string;
  instagramUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  maintenanceMode: boolean;
  fallbackShippingFee: number;
  freeShippingThreshold: number;
  codEnabled: boolean;
  estimatedDeliveryDaysTextEn: string;
  estimatedDeliveryDaysTextHi: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  storeDisplayName: "AuraShades",
  supportPhone: "+919876543210",
  supportEmail: "support@aurashades.in",
  businessHours: "Mon-Sat, 10:00-18:00 IST",
  instagramUrl: "https://instagram.com",
  facebookUrl: "https://facebook.com",
  youtubeUrl: "https://youtube.com",
  maintenanceMode: false,
  legalBusinessName: "Aura Shades",
  gstin: "",
  dispatchState: DISPATCH_STATE,
  businessAddress: "",
  defaultHsnCode: "9004",
  defaultGstRate: 18,
  invoicePrefix: "AS-INV-",
  codMaxOrderValue: APP_SETTINGS.codMaxOrderValue,
  codHandlingFee: APP_SETTINGS.codHandlingFee,
  fallbackShippingFee: APP_SETTINGS.fallbackShippingFee,
  freeShippingThreshold: 0,
  codEnabled: true,
  pickupPincode: "",
  courierPartner: "Shiprocket",
  defaultPackageWeightKg: 0.5,
  defaultPackageLengthCm: 20,
  defaultPackageWidthCm: 15,
  defaultPackageHeightCm: 5,
  estimatedDeliveryDaysTextEn: "4-6 days",
  estimatedDeliveryDaysTextHi: "4-6 दिन",
  orderExpiryMinutes: APP_SETTINGS.orderExpiryMinutes,
  returnWindowDays: APP_SETTINGS.returnWindowDays,
  autoApproveRefundsAfter24h: false,
  autoApproveRefunds: false,
  orderNumberPrefix: "AS-",
  refundShippingFeeByDefault: false,
  autoPrepaidDiscountEnabled: true,
  lowStockAlertThreshold: 5,
  allowBackorders: false,
  updatedAt: "",
  updatedBy: "system",
};

export function toPublicStoreSettings(
  settings: AppSettings
): PublicStoreSettings {
  return {
    storeDisplayName: settings.storeDisplayName,
    supportPhone: settings.supportPhone,
    supportEmail: settings.supportEmail,
    businessHours: settings.businessHours,
    instagramUrl: settings.instagramUrl,
    facebookUrl: settings.facebookUrl,
    youtubeUrl: settings.youtubeUrl,
    maintenanceMode: settings.maintenanceMode,
    fallbackShippingFee: settings.fallbackShippingFee,
    freeShippingThreshold: settings.freeShippingThreshold,
    codEnabled: settings.codEnabled,
    estimatedDeliveryDaysTextEn: settings.estimatedDeliveryDaysTextEn,
    estimatedDeliveryDaysTextHi: settings.estimatedDeliveryDaysTextHi,
  };
}
