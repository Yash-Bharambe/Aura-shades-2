import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listCategories: vi.fn(),
  getCategoryProductCounts: vi.fn(),
  saveCategory: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/repos/catalog", () => ({
  catalogRepo: {
    listCategories: mocks.listCategories,
    getCategoryProductCounts: mocks.getCategoryProductCounts,
    saveCategory: mocks.saveCategory,
  },
}));

import { GET, POST } from "./route";

describe("admin category API", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockReset().mockResolvedValue(null);
    mocks.listCategories.mockReset().mockResolvedValue([]);
    mocks.getCategoryProductCounts.mockReset().mockResolvedValue({});
    mocks.saveCategory.mockReset().mockImplementation(async (category) => category);
  });

  it("requires admin access for category reads", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 })
    );

    expect((await GET()).status).toBe(401);
    expect(mocks.listCategories).not.toHaveBeenCalled();
  });

  it("creates an active bilingual category with a normalized slug", async () => {
    const request = new NextRequest("http://localhost/api/v1/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: {
          slug: "retro-frames",
          nameEn: "Retro frames",
          nameHi: "रेट्रो फ्रेम",
          sortOrder: 2,
          isActive: true,
        },
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(201);
    expect(mocks.saveCategory).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "retro-frames",
        nameEn: "Retro frames",
        nameHi: "रेट्रो फ्रेम",
      })
    );
  });
});
