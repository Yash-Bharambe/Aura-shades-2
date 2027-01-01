import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

const mocks = vi.hoisted(() => ({
  denied: null as Response | null,
  actor: "admin@example.com",
  settings: null as Record<string, unknown> | null,
  update: vi.fn(),
  refundMode: vi.fn(),
  requireAdmin: vi.fn(),
  getAdminActor: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
  getAdminActor: mocks.getAdminActor,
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

import { GET, PUT } from "./route";

function request(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/v1/admin/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("admin settings API", () => {
  beforeEach(() => {
    mocks.denied = null;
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
    mocks.refundMode.mockReturnValue("mock");
    mocks.requireAdmin.mockImplementation(async () => mocks.denied);
    mocks.getAdminActor.mockReturnValue(mocks.actor);
  });

  it("requires authentication on settings reads and writes", async () => {
    mocks.denied = Response.json({ error: "Unauthorized" }, { status: 401 });
    expect((await GET()).status).toBe(401);
    expect((await PUT(request(DEFAULT_SETTINGS))).status).toBe(401);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("validates PUT and records server-side audit metadata", async () => {
    const invalid = await PUT(request({ ...DEFAULT_SETTINGS, freeShippingThreshold: -1 }));
    expect(invalid.status).toBe(400);

    const response = await PUT(
      request({
        ...DEFAULT_SETTINGS,
        storeDisplayName: "Aura Shades Online",
        updatedAt: "client-time",
        updatedBy: "client-actor",
      })
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.settings.storeDisplayName).toBe("Aura Shades Online");
    expect(data.settings.updatedBy).toBe(mocks.actor);
    expect(data.settings.updatedAt).not.toBe("client-time");
    expect(data.integrations).toEqual({ payments: "MOCK", shipping: "MOCK" });
  });
});
