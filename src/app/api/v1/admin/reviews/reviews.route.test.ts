import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import type { ReviewRecord } from "@/lib/repos/users";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminActor: vi.fn(),
  listAllReviews: vi.fn(),
  listAllProducts: vi.fn(),
  moderateReview: vi.fn(),
  adminDeleteReview: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdmin: mocks.requireAdmin,
  getAdminActor: mocks.getAdminActor,
}));

vi.mock("@/lib/repos/users", () => ({
  usersRepo: {
    listAllReviews: mocks.listAllReviews,
    moderateReview: mocks.moderateReview,
    adminDeleteReview: mocks.adminDeleteReview,
  },
}));

vi.mock("@/lib/repos/catalog", () => ({
  catalogRepo: {
    listAllProducts: mocks.listAllProducts,
  },
}));

import { GET } from "./route";
import { DELETE, PATCH } from "./[id]/route";

function makeReview(
  overrides: Partial<ReviewRecord> = {}
): ReviewRecord {
  return {
    reviewId: "review-1",
    productId: "product-1",
    productSlug: "classic-aviator",
    customerId: "customer-1",
    customerName: "Asha Rao",
    rating: 5,
    title: "Comfortable",
    comment: "Great fit.",
    locale: "en",
    isVerifiedPurchase: false,
    verifiedOrderId: null,
    photoUrls: [],
    reviewStatus: "published",
    rejectionReason: null,
    moderationHistory: [],
    createdAt: "2026-12-29T10:00:00.000Z",
    ...overrides,
  };
}

function patchRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/v1/admin/reviews/review-1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("admin reviews API", () => {
  beforeEach(() => {
    mocks.requireAdmin.mockResolvedValue(null);
    mocks.getAdminActor.mockReturnValue("admin@aurashades.in");
    mocks.listAllReviews.mockResolvedValue([
      makeReview(),
      makeReview({
        reviewId: "review-2",
        rating: 1,
        reviewStatus: "rejected",
        rejectionReason: "Not relevant",
      }),
    ]);
    mocks.listAllProducts.mockResolvedValue([]);
    mocks.moderateReview.mockResolvedValue({
      ok: true,
      review: makeReview({
        reviewStatus: "rejected",
        rejectionReason: "Not relevant",
      }),
    });
    mocks.adminDeleteReview.mockResolvedValue(true);
  });

  it("returns status counts and an average over published reviews only", async () => {
    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.counts).toEqual({ all: 2, published: 1, rejected: 1 });
    expect(data.averageRating).toBe(5);
  });

  it("rejects a blank reason without calling the repository", async () => {
    const response = await PATCH(patchRequest({ action: "reject", rejectionReason: "  " }), {
      params: Promise.resolve({ id: "review-1" }),
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe(
      "REJECTION_REASON_REQUIRED"
    );
    expect(mocks.moderateReview).not.toHaveBeenCalled();
  });

  it("records an authorized reject action and its actor", async () => {
    const response = await PATCH(
      patchRequest({ action: "reject", rejectionReason: "Not relevant" }),
      { params: Promise.resolve({ id: "review-1" }) }
    );

    expect(response.status).toBe(200);
    expect(mocks.moderateReview).toHaveBeenCalledWith(
      "review-1",
      "reject",
      "admin@aurashades.in",
      "Not relevant"
    );
  });

  it("records a restore action through the authorized repository", async () => {
    const response = await PATCH(
      patchRequest({ action: "restore" }),
      { params: Promise.resolve({ id: "review-1" }) }
    );

    expect(response.status).toBe(200);
    expect(mocks.moderateReview).toHaveBeenCalledWith(
      "review-1",
      "restore",
      "admin@aurashades.in",
      ""
    );
  });

  it("blocks non-admin access before reading or mutating reviews", async () => {
    mocks.requireAdmin.mockResolvedValue(
      NextResponse.json(
        { error: { code: "UNAUTHENTICATED" } },
        { status: 401 }
      )
    );

    const listResponse = await GET();
    const updateResponse = await PATCH(
      patchRequest({ action: "restore" }),
      { params: Promise.resolve({ id: "review-1" }) }
    );
    const deleteResponse = await DELETE(
      new NextRequest("http://localhost/api/v1/admin/reviews/review-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "review-1" }) }
    );

    expect(listResponse.status).toBe(401);
    expect(updateResponse.status).toBe(401);
    expect(deleteResponse.status).toBe(401);
    expect(mocks.listAllReviews).not.toHaveBeenCalled();
    expect(mocks.moderateReview).not.toHaveBeenCalled();
    expect(mocks.adminDeleteReview).not.toHaveBeenCalled();
  });

  it("records deletion through the repository audit path", async () => {
    const response = await DELETE(
      new NextRequest("http://localhost/api/v1/admin/reviews/review-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "review-1" }) }
    );

    expect(response.status).toBe(200);
    expect(mocks.adminDeleteReview).toHaveBeenCalledWith(
      "review-1",
      "admin@aurashades.in"
    );
  });
});
