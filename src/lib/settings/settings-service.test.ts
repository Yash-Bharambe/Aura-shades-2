import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

const mocks = vi.hoisted(() => ({
  settings: null as Record<string, unknown> | null,
  update: vi.fn(),
  refundMode: vi.fn(),
}));

vi.mock("@/lib/repos/settings", () => ({
  settingsRepo: {
    get: vi.fn(() => Promise.resolve({ ...mocks.settings })),
    update: mocks.update,
  },
}));

vi.mock("@/lib/repos/refunds", () => ({
  getRefundMode: mocks.refundMode,
}));

vi.mock("@/lib/admin/server-translation", () => ({
  fillMissingHindi: vi.fn(async (_english: string, existing?: string) => existing ?? ""),
}));

import {
  getAdminSettings,
  getPublicSettings,
  SettingsValidationError,
  updateAdminSettings,
} from "./settings-service";

describe("settings service", () => {
  beforeEach(() => {
    mocks.settings = { ...DEFAULT_SETTINGS };
    mocks.update.mockReset().mockImplementation(async (patch, actor) => {
      mocks.settings = {
        ...mocks.settings,
        ...patch,
        updatedAt: new Date().toISOString(),
        updatedBy: actor,
      };
      return { ...mocks.settings };
    });
    mocks.refundMode.mockReset().mockReturnValue("mock");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects invalid values instead of clamping them", async () => {
    await expect(
      updateAdminSettings(
        { orderExpiryMinutes: 61, supportEmail: "bad-email" },
        "operator"
      )
    ).rejects.toMatchObject({
      fieldErrors: {
        orderExpiryMinutes: expect.any(String),
        supportEmail: expect.any(String),
      },
    } satisfies Partial<SettingsValidationError>);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("sets server audit actor and synchronizes the legacy refund field", async () => {
    const result = await updateAdminSettings(
      {
        autoApproveRefundsAfter24h: true,
        updatedAt: "client-controlled",
        updatedBy: "client-controlled",
      },
      "admin@example.com"
    );

    expect(result.settings).toMatchObject({
      autoApproveRefundsAfter24h: true,
      autoApproveRefunds: true,
      updatedBy: "admin@example.com",
    });
    expect(result.settings.updatedAt).not.toBe("client-controlled");
    expect(Number.isNaN(Date.parse(result.settings.updatedAt))).toBe(false);
  });

  it("derives integration badges and returns only safe public settings", async () => {
    vi.stubEnv("SHIPROCKET_MODE", "live");
    vi.stubEnv("SHIPROCKET_EMAIL", "configured");
    vi.stubEnv("SHIPROCKET_PASSWORD", "configured");
    mocks.refundMode.mockReturnValue("live");

    const admin = await getAdminSettings();
    expect(admin.integrations).toEqual({ payments: "LIVE", shipping: "LIVE" });

    const publicSettings = await getPublicSettings();
    expect(publicSettings).toMatchObject({
      storeDisplayName: DEFAULT_SETTINGS.storeDisplayName,
      supportEmail: DEFAULT_SETTINGS.supportEmail,
    });
    expect(publicSettings).not.toHaveProperty("gstin");
    expect(publicSettings).not.toHaveProperty("updatedBy");
    expect(publicSettings).not.toHaveProperty("updatedAt");
    expect(publicSettings).not.toHaveProperty("allowBackorders");
  });
});
