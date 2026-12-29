import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { APP_SETTINGS } from "@/lib/checkout/constants";

export interface AppSettings {
  codMaxOrderValue: number;
  codHandlingFee: number;
  fallbackShippingFee: number;
  orderExpiryMinutes: number;
  returnWindowDays: number;
  autoApproveRefunds: boolean;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

const DEFAULTS: AppSettings = {
  codMaxOrderValue: APP_SETTINGS.codMaxOrderValue,
  codHandlingFee: APP_SETTINGS.codHandlingFee,
  fallbackShippingFee: APP_SETTINGS.fallbackShippingFee,
  orderExpiryMinutes: APP_SETTINGS.orderExpiryMinutes,
  returnWindowDays: APP_SETTINGS.returnWindowDays,
  autoApproveRefunds: false,
  updatedAt: new Date().toISOString(),
};

export const settingsRepo = {
  async get(): Promise<AppSettings> {
    try {
      const raw = await fs.readFile(SETTINGS_FILE, "utf8");
      return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<AppSettings>) };
    } catch {
      return DEFAULTS;
    }
  },

  async update(patch: Partial<Omit<AppSettings, "updatedAt">>): Promise<AppSettings> {
    const current = await this.get();
    const next: AppSettings = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${SETTINGS_FILE}.${randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
    await fs.rename(tmp, SETTINGS_FILE);
    return next;
  },
};
