import type { CouponDef } from "@/lib/checkout/coupons";
import type { Banner, Category } from "@/lib/types";

export type MerchandisingValidation<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function nullableText(value: unknown): string | null {
  const result = text(value);
  return result || null;
}

function validDate(value: unknown): string | null | undefined {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    return undefined;
  }
  return new Date(value).toISOString();
}

export function validateCategory(
  input: Record<string, unknown>,
  categoryId: string
): MerchandisingValidation<Category> {
  const slug = text(input.slug).toLowerCase();
  const nameEn = text(input.nameEn);
  const sortOrder = Number(input.sortOrder);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { ok: false, message: "Use a lowercase kebab-case category slug." };
  }
  if (!nameEn || nameEn.length > 100) {
    return { ok: false, message: "English category name is required (100 characters max)." };
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 1 || sortOrder > 999) {
    return { ok: false, message: "Sort order must be a whole number from 1 to 999." };
  }
  return {
    ok: true,
    value: {
      categoryId,
      slug,
      nameEn,
      nameHi: nullableText(input.nameHi),
      sortOrder,
      isActive: input.isActive === true,
    },
  };
}

export function validateBanner(
  input: Record<string, unknown>,
  bannerId: string
): MerchandisingValidation<Banner> {
  const titleEn = text(input.titleEn);
  const linkUrl = text(input.linkUrl);
  const sortOrder = Number(input.sortOrder);
  const startsAt = validDate(input.startsAt);
  const endsAt = validDate(input.endsAt);
  const imageUrls = [input.imageUrl, input.imageUrlHi].map(nullableText);

  if (!titleEn || titleEn.length > 150) {
    return { ok: false, message: "English title is required (150 characters max)." };
  }
  if (
    linkUrl &&
    (!linkUrl.startsWith("/") ||
      linkUrl.startsWith("//") ||
      /[\r\n]/.test(linkUrl))
  ) {
    return { ok: false, message: "Banner link must be a local store path (e.g. /products)." };
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 1 || sortOrder > 999) {
    return { ok: false, message: "Sort order must be a whole number from 1 to 999." };
  }
  if (
    !imageUrls[0] ||
    imageUrls.some(
      (url) =>
        url !== null &&
        (!/^\/(?:images|uploads)\//.test(url) && !/^https?:\/\//.test(url) || url.includes(".."))
    )
  ) {
    return { ok: false, message: "Banner image is required (local /images, /uploads, or https URL)." };
  }
  if (startsAt === undefined || endsAt === undefined) {
    return { ok: false, message: "Enter valid banner schedule dates." };
  }
  if (startsAt && endsAt && Date.parse(startsAt) >= Date.parse(endsAt)) {
    return { ok: false, message: "Banner end date must be after its start date." };
  }

  return {
    ok: true,
    value: {
      bannerId,
      titleEn,
      titleHi: nullableText(input.titleHi),
      subtitleEn: text(input.subtitleEn),
      subtitleHi: nullableText(input.subtitleHi),
      ctaLabelEn: text(input.ctaLabelEn),
      ctaLabelHi: nullableText(input.ctaLabelHi),
      linkUrl: linkUrl || "/products",
      imageUrl: imageUrls[0],
      imageUrlHi: imageUrls[1],
      accentHex: /^#[0-9a-f]{6}$/i.test(text(input.accentHex)) ? text(input.accentHex) : "#0f172a",
      frameHex: /^#[0-9a-f]{6}$/i.test(text(input.frameHex)) ? text(input.frameHex) : "#d97706",
      lensHex: /^#[0-9a-f]{6}$/i.test(text(input.lensHex)) ? text(input.lensHex) : "#1e293b",
      sortOrder,
      isActive: input.isActive === true,
      startsAt,
      endsAt,
    },
  };
}

export function validateCoupon(
  input: Record<string, unknown>,
  couponId: string
): MerchandisingValidation<CouponDef> {
  const code = text(input.code).toUpperCase();
  const discountType = input.discountType;
  const discountValue = Number(input.discountValue);
  const minOrderValue = Number(input.minOrderValue);
  const maxDiscountAmount =
    input.maxDiscountAmount === null || input.maxDiscountAmount === ""
      ? null
      : Number(input.maxDiscountAmount);
  const usageLimitTotal =
    input.usageLimitTotal === null || input.usageLimitTotal === ""
      ? null
      : Number(input.usageLimitTotal);
  const usageLimitPerCustomer =
    input.usageLimitPerCustomer === null || input.usageLimitPerCustomer === ""
      ? null
      : Number(input.usageLimitPerCustomer);
  const startsAt = validDate(input.startsAt);
  const expiresAt = validDate(input.expiresAt);
  const descriptionEn = text(input.descriptionEn);
  const descriptionHi = text(input.descriptionHi);

  if (!/^[A-Z0-9_-]+$/.test(code)) {
    return { ok: false, message: "Coupon code may contain only A-Z, 0-9, _ and -." };
  }
  if (discountType !== "flat" && discountType !== "percentage") {
    return { ok: false, message: "Choose a valid discount type." };
  }
  if (
    !Number.isFinite(discountValue) ||
    discountValue <= 0 ||
    (discountType === "percentage" && discountValue > 100)
  ) {
    return { ok: false, message: "Discount must be positive; percentage cannot exceed 100." };
  }
  if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
    return { ok: false, message: "Minimum order value cannot be negative." };
  }
  if (
    maxDiscountAmount !== null &&
    (!Number.isFinite(maxDiscountAmount) || maxDiscountAmount < 0)
  ) {
    return { ok: false, message: "Maximum discount must be a nonnegative amount." };
  }
  if (
    discountType === "flat" &&
    maxDiscountAmount !== null
  ) {
    return { ok: false, message: "Only percentage coupons can have a maximum discount." };
  }
  if (
    [usageLimitTotal, usageLimitPerCustomer].some(
      (limit) => limit !== null && (!Number.isInteger(limit) || limit < 1)
    )
  ) {
    return { ok: false, message: "Usage limits must be positive whole numbers." };
  }
  if (!descriptionEn || !descriptionHi) {
    return { ok: false, message: "Coupon descriptions are required in English and Hindi." };
  }
  if (startsAt === undefined || expiresAt === undefined) {
    return { ok: false, message: "Enter valid coupon schedule dates." };
  }
  if (startsAt && expiresAt && Date.parse(startsAt) >= Date.parse(expiresAt)) {
    return { ok: false, message: "Coupon expiry must be after its start date." };
  }

  return {
    ok: true,
    value: {
      couponId,
      code,
      discountType,
      discountValue,
      maxDiscountAmount,
      minOrderValue,
      isAutoPrepaid: input.isAutoPrepaid === true,
      isActive: input.isActive === true,
      descriptionEn,
      descriptionHi,
      startsAt,
      expiresAt,
      usageLimitTotal,
      usageLimitPerCustomer,
      updatedAt: new Date().toISOString(),
    },
  };
}
