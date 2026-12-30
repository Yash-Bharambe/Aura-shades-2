import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { AdminReview } from "@/lib/admin/reviews";
import { ReviewDetailPanel } from "./ReviewDetailPanel";

const review: AdminReview = {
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
  locale: "hi",
  isVerifiedPurchase: false,
  verifiedOrderId: null,
  photoUrls: [],
  reviewStatus: "published",
  rejectionReason: null,
  moderationHistory: [],
  createdAt: "2026-12-29T10:00:00.000Z",
};

describe("ReviewDetailPanel", () => {
  it("traps keyboard focus, exposes review details, and restores focus on close", () => {
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();
    const onClose = vi.fn();
    const { unmount } = render(
      <ReviewDetailPanel review={review} onClose={onClose} />
    );

    const dialog = screen.getByRole("dialog", {
      name: "Asha Rao",
    });
    const closeButton = screen.getByRole("button", {
      name: "Close review details",
    });
    expect(dialog).toHaveAttribute("lang", "hi");
    expect(screen.getByText("Great fit.")).toBeInTheDocument();
    expect(screen.getByText("No photos attached.")).toBeInTheDocument();
    expect(screen.getByText("No moderation actions recorded.")).toBeInTheDocument();
    expect(closeButton).toHaveFocus();

    screen.getByRole("link", { name: "View on store" }).focus();
    fireEvent.keyDown(screen.getByRole("link", { name: "View on store" }), {
      key: "Tab",
    });
    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});
