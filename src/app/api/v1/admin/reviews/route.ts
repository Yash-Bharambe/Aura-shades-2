import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  getProductDisplayName,
  getVariantImages,
} from "@/lib/product-presentation";
import { catalogRepo } from "@/lib/repos/catalog";
import { usersRepo } from "@/lib/repos/users";
import { isPublishedReview, isDeletedReview } from "@/lib/admin/reviews";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const [reviews, products] = await Promise.all([
    usersRepo.listAllReviews(),
    catalogRepo.listAllProducts(),
  ]);
  const productsById = new Map(products.map((product) => [product.productId, product]));
  const adminReviews = reviews.map((review) => {
    const product = productsById.get(review.productId);
    const variant = product?.variants[0];
    const thumbnail = product?.variants
      .flatMap((variant) => getVariantImages(variant))
      .find((image) => image.imageUrl)?.imageUrl;
    return {
      ...review,
      productName:
        (product && variant
          ? getProductDisplayName(product, variant, review.locale)
          : review.locale === "hi"
          ? product?.nameHi
          : product?.nameEn) ||
        product?.nameEn ||
        review.productSlug,
      productThumbnail: thumbnail ?? null,
    };
  });
  const published = reviews.filter(isPublishedReview);

  return NextResponse.json({
    reviews: adminReviews,
    counts: {
      all: reviews.length,
      published: published.length,
      rejected: reviews.filter((review) => review.reviewStatus === "rejected")
        .filter((review) => !isDeletedReview(review)).length,
    },
    averageRating:
      published.length > 0
        ? Number(
            (
              published.reduce((sum, review) => sum + review.rating, 0) /
              published.length
            ).toFixed(2)
          )
        : 0,
  });
}
