import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  translateEnglishToHindi: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/admin/server-translation", () => ({
  translateEnglishToHindi: mocks.translateEnglishToHindi,
}));

import { POST } from "./route";

function request(body: unknown) {
  return new NextRequest("http://localhost/api/v1/admin/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("admin translation endpoint", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset().mockResolvedValue(null);
    mocks.translateEnglishToHindi.mockReset().mockResolvedValue("नमस्ते");
  });

  it("requires admin access and validates input", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 })
    );
    const denied = await POST(request({ text: "Hello" }));
    expect(denied.status).toBe(401);

    mocks.requireAdmin.mockResolvedValue(null);
    const invalid = await POST(request({ text: "" }));
    expect(invalid.status).toBe(400);
    expect(mocks.translateEnglishToHindi).not.toHaveBeenCalled();
  });

  it("returns a translation and treats provider failure as an empty result", async () => {
    const response = await POST(request({ text: "Hello" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ translatedText: "नमस्ते" });

    mocks.translateEnglishToHindi.mockResolvedValueOnce(null);
    const unavailable = await POST(request({ text: "Hello" }));
    expect(unavailable.status).toBe(200);
    expect(await unavailable.json()).toEqual({ translatedText: null });
  });
});
