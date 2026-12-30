import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEMO_REVIEW_IDS = new Set(["rev-seed-1", "rev-seed-2"]);
const DEMO_REVIEW_REASON = "Non-genuine demo seed review";

export function migrateReviewStore(store, timestamp = new Date().toISOString()) {
  const originalReviews = Array.isArray(store.reviews) ? store.reviews : [];
  const reviews = originalReviews.map((raw) => {
    const review = raw && typeof raw === "object" ? raw : {};
    const reviewStatus = ["published", "rejected", "deleted"].includes(
      review.reviewStatus
    )
      ? review.reviewStatus
      : "published";
    const verifiedOrderId =
      typeof review.verifiedOrderId === "string" ? review.verifiedOrderId : null;
    let moderationHistory = Array.isArray(review.moderationHistory)
      ? [...review.moderationHistory]
      : [];
    let rejectionReason =
      typeof review.rejectionReason === "string" ? review.rejectionReason : null;
    let status = reviewStatus;
    let isVerifiedPurchase =
      review.isVerifiedPurchase === true && verifiedOrderId !== null;

    if (DEMO_REVIEW_IDS.has(review.reviewId)) {
      status = "rejected";
      rejectionReason = DEMO_REVIEW_REASON;
      isVerifiedPurchase = false;
      if (!moderationHistory.some((event) => event.actor === "system" && event.action === "rejected")) {
        moderationHistory.push({
          eventId: randomUUID(),
          action: "rejected",
          actor: "system",
          timestamp,
          reason: DEMO_REVIEW_REASON,
        });
      }
    }

    return {
      ...review,
      isVerifiedPurchase,
      verifiedOrderId,
      photoUrls: Array.isArray(review.photoUrls)
        ? review.photoUrls.filter(
            (url) => typeof url === "string" && url.trim().length > 0
          )
        : [],
      reviewStatus: status,
      rejectionReason,
      moderationHistory,
    };
  });
  const nextStore = { ...store, reviews };

  return {
    store: nextStore,
    changed: JSON.stringify(reviews) !== JSON.stringify(originalReviews),
  };
}

async function migrateFile() {
  const filePath = path.resolve(process.cwd(), "data", "users.json");
  const content = await fs.readFile(filePath, "utf8");
  const store = JSON.parse(content);
  const result = migrateReviewStore(store);
  if (!result.changed) {
    console.log("Review store already has current status/proof fields.");
    return;
  }

  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tempPath, JSON.stringify(result.store, null, 2), "utf8");
    await fs.rename(tempPath, filePath);
    const quarantinedCount = result.store.reviews.filter(
      (review) => DEMO_REVIEW_IDS.has(review.reviewId)
    ).length;
    console.log(
      `Review store migrated; ${quarantinedCount} demo seed review(s) quarantined.`
    );
  } finally {
    await fs.rm(tempPath, { force: true });
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await migrateFile();
}
