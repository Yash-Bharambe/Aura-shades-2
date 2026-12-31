import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminReview } from "@/lib/admin/reviews";
import AdminReviewsPage from "./page";

const mocks = vi.hoisted(() => {
  const replace = vi.fn();
  const push = vi.fn();
  return {
    replace,
    push,
    search: "",
    router: { replace, push },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => "/admin/reviews",
  useSearchParams: () => new URLSearchParams(mocks.search),
}));

function makeReview(
  overrides: Partial<AdminReview> = {}
): AdminReview {
  return {
    reviewId: "review-1",
    productId: "product-1",
    productSlug: "classic-aviator",
    productName: "Classic Aviator",
    productThumbnail: null,
    customerId: "customer-1",
    customerName: "Asha Rao",
    rating: 5,
    title: "Comfortable",
    comment: "Great fit.",
    locale: "en",
    isVerifiedPurchase: false,
    verifiedOrderId: null,
    photoUrls: [],
    reviewStatus: "approved",
    rejectionReason: null,
    moderationHistory: [],
    createdAt: "2026-12-29T10:00:00.000Z",
    ...overrides,
  };
}

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function listResponse(reviews: AdminReview[]) {
  return {
    reviews,
    counts: {
      all: reviews.length,
      published: reviews.filter((review) => review.reviewStatus === "approved" && !review.deletedAt)
        .length,
      rejected: reviews.filter((review) => review.reviewStatus === "rejected")
        .length,
    },
    averageRating:
      reviews.filter((review) => review.reviewStatus === "approved" && !review.deletedAt).length > 0
        ? reviews
            .filter((review) => review.reviewStatus === "approved" && !review.deletedAt)
            .reduce((sum, review) => sum + review.rating, 0) /
          reviews.filter((review) => review.reviewStatus === "approved" && !review.deletedAt).length
        : 0,
  };
}

const fetchMock = vi.fn();

beforeEach(() => {
  mocks.search = "";
  mocks.replace.mockReset();
  mocks.push.mockReset();
  mocks.router.replace.mockReset();
  mocks.router.push.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("admin Reviews page", () => {
  it("loads review counts and syncs filters and tabs to the URL", async () => {
    fetchMock.mockResolvedValue(response(listResponse([makeReview()])));
    render(<AdminReviewsPage />);

    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("Reviews publish immediately")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("tab", { name: /All/ }), {
      key: "ArrowRight",
    });

    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/admin/reviews?tab=published",
      { scroll: false }
    );
    expect(screen.getByRole("tab", { name: /Published/ })).toHaveFocus();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search reviews" }), {
      target: { value: "Asha" },
    });
    expect(mocks.replace).toHaveBeenLastCalledWith(
      "/admin/reviews?q=Asha",
      { scroll: false }
    );
  });

  it("rejects only with a reason and preserves the typed reason on API validation errors", async () => {
    fetchMock
      .mockResolvedValueOnce(response(listResponse([makeReview()])))
      .mockResolvedValueOnce(
        response(
          { error: { message: "A rejection reason is required." } },
          400
        )
      );
    render(<AdminReviewsPage />);

    await screen.findByText("Asha Rao");
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    const reason = screen.getByLabelText(/Rejection reason/);
    fireEvent.change(reason, { target: { value: "  " } });
    fireEvent.submit(screen.getByRole("dialog"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a rejection reason"
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.change(reason, { target: { value: "Spam content" } });
    fireEvent.submit(screen.getByRole("dialog"));
    await screen.findByText("A rejection reason is required.");

    expect(reason).toHaveValue("Spam content");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("submits restore and delete actions with a named confirmation", async () => {
    const rejected = makeReview({
      reviewId: "review-rejected",
      reviewStatus: "rejected",
      rejectionReason: "Spam",
    });
    fetchMock
      .mockResolvedValueOnce(response(listResponse([rejected])))
      .mockResolvedValueOnce(response({ review: makeReview() }))
      .mockResolvedValueOnce(response(listResponse([makeReview()])));
    render(<AdminReviewsPage />);
    await screen.findByText("Asha Rao");
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/admin/reviews/review-rejected",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ action: "restore" }),
        })
      )
    );
    expect(await screen.findByText("Review restored.")).toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(response({ ok: true }));
    fetchMock.mockResolvedValueOnce(
      response(
        listResponse([
          makeReview({
            reviewStatus: "approved",
            deletedAt: "2026-12-30T12:00:00.000Z",
          }),
        ])
      )
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "More actions for Asha Rao's review",
      })
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete review" }));
    expect(
      screen.getByRole("alertdialog")
    ).toHaveTextContent("Asha Rao's review of Classic Aviator");
    fireEvent.click(
      screen.getByRole("button", { name: "Delete review" })
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/admin/reviews/review-1",
        { method: "DELETE" }
      )
    );
    expect(await screen.findByText("Review deleted and audit history recorded."))
      .toBeInTheDocument();
  });
});
