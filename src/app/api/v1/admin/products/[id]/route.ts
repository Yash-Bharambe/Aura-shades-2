import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { catalogRepo } from "@/lib/repos/catalog";
import type { ProductVariantImage } from "@/lib/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_FAILED", message: "Invalid request body." } },
      { status: 400 }
    );
  }

  const payload = body as {
    productVariantId?: unknown;
    images?: unknown;
  };
  if (
    typeof payload.productVariantId !== "string" ||
    !payload.productVariantId.trim() ||
    !Array.isArray(payload.images) ||
    payload.images.length > 32767
  ) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: "A product variant and up to 32,767 ordered images are required.",
        },
      },
      { status: 400 }
    );
  }

  const product = await catalogRepo.getProductById(id);
  if (!product) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Product not found." } },
      { status: 404 }
    );
  }

  const targetVariant = product.variants.find(
    (variant) => variant.productVariantId === payload.productVariantId
  );
  if (!targetVariant) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Product variant not found." } },
      { status: 404 }
    );
  }

  const images: ProductVariantImage[] = [];
  const existingImageIds = new Set(
    (targetVariant.images ?? []).map((image) => image.imageId)
  );
  const usedImageIds = new Set<string>();
  for (const [index, rawImage] of payload.images.entries()) {
    if (
      typeof rawImage !== "object" ||
      rawImage === null ||
      Array.isArray(rawImage) ||
      typeof rawImage.imageUrl !== "string" ||
      !rawImage.imageUrl.trim()
    ) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: `Image ${index + 1} must include a non-empty image URL.`,
          },
        },
        { status: 400 }
      );
    }

    const altText =
      typeof rawImage.altText === "string" ? rawImage.altText.trim() : "";
    if (altText.length > 255) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: `Image ${index + 1} alt text must be 255 characters or fewer.`,
          },
        },
        { status: 400 }
      );
    }

    const requestedImageId = rawImage.imageId;
    const canKeepImageId =
      typeof requestedImageId === "string" &&
      UUID_PATTERN.test(requestedImageId) &&
      existingImageIds.has(requestedImageId) &&
      !usedImageIds.has(requestedImageId);
    const imageId = canKeepImageId ? requestedImageId : randomUUID();
    usedImageIds.add(imageId);
    images.push({
      imageId,
      productVariantId: targetVariant.productVariantId,
      imageUrl: rawImage.imageUrl.trim(),
      altText: altText || null,
      sortOrder: index + 1,
      isPrimary: index === 0,
      mediaType: "image",
    });
  }

  const updatedProduct = {
    ...product,
    variants: product.variants.map((variant) =>
      variant.productVariantId === targetVariant.productVariantId
        ? {
            ...variant,
            images,
            imageUrl: images[0]?.imageUrl ?? null,
          }
        : variant
    ),
  };

  try {
    const saved = await catalogRepo.upsertProduct(updatedProduct);
    return NextResponse.json({ product: saved });
  } catch {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not save product images." } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await context.params;
  const ok = await catalogRepo.deleteProduct(id);
  if (!ok) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Product not found." } },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
