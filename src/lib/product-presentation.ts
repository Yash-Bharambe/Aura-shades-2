import { pickLocalized } from "@/lib/i18n";
import type {
  Locale,
  Product,
  ProductVariant,
  ProductVariantImage,
} from "@/lib/types";

const FRAME_TYPE_NAMES: Record<Product["frameType"], string> = {
  aviator: "Aviator",
  wayfarer: "Wayfarer",
  round: "Round",
  cat_eye: "Cat Eye",
  square: "Square",
  sport: "Sport",
};

export function hasInternalProductCodeTitle(product: Product, locale: Locale) {
  const name = pickLocalized(locale, product.nameEn, product.nameHi).trim();
  return /\d/.test(name) && /[-_]/.test(name);
}

export function getProductDisplayName(
  product: Product,
  variant: ProductVariant,
  locale: Locale
) {
  if (!hasInternalProductCodeTitle(product, locale)) {
    return pickLocalized(locale, product.nameEn, product.nameHi);
  }

  const colors = [variant.frameColorEn, variant.lensColorEn]
    .map((color) => color.trim())
    .filter(Boolean)
    .join(" & ");
  const details = [colors, FRAME_TYPE_NAMES[product.frameType]]
    .filter(Boolean)
    .join(" ");

  return `${product.brand} Classic ${details}`.trim();
}

export function getProductBreadcrumbName(
  product: Product,
  variant: ProductVariant,
  locale: Locale
) {
  if (hasInternalProductCodeTitle(product, locale)) {
    return `${product.brand} Classic`;
  }
  return getProductDisplayName(product, variant, locale);
}

export function getVariantImages(
  variant: ProductVariant
): ProductVariantImage[] {
  const images = (variant.images ?? [])
    .filter((image) => image.imageUrl.trim().length > 0)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (images.length > 0) return images;
  if (!variant.imageUrl?.trim()) return [];

  return [
    {
      imageId: `legacy-${variant.productVariantId}`,
      productVariantId: variant.productVariantId,
      imageUrl: variant.imageUrl,
      altText: null,
      sortOrder: 1,
      isPrimary: true,
      mediaType: "image",
    },
  ];
}
