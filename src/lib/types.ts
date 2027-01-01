export type Locale = "en" | "hi";

export interface Category {
  categoryId: string;
  slug: string;
  nameEn: string;
  nameHi: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface Banner {
  bannerId: string;
  titleEn: string;
  titleHi: string | null;
  subtitleEn: string;
  subtitleHi: string | null;
  ctaLabelEn: string;
  ctaLabelHi: string | null;
  linkUrl: string;
  imageUrl?: string | null;
  imageUrlHi?: string | null;
  accentHex: string;
  frameHex: string;
  lensHex: string;
  sortOrder: number;
  isActive: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
}

export interface ProductVariant {
  productVariantId: string;
  productId: string;
  sku: string;
  size?: "small" | "medium" | "large" | "free";
  variantLabel: string;
  frameColorEn: string;
  frameColorHi: string | null;
  lensColorEn: string;
  lensColorHi: string | null;
  frameHex: string;
  lensHex: string;
  priceOverride: number | null;
  mrpOverride: number | null;
  imageUrl?: string | null;
  images?: ProductVariantImage[];
  modelNum?: string | null;
  isAvailable: boolean;
  availableStock: number;
}

export interface ProductVariantImage {
  imageId: string;
  productVariantId: string;
  imageUrl: string;
  blobPath?: string | null;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
  mediaType: "image";
}

export interface RatingSummary {
  reviewCount: number;
  avgRating: number;
}

export interface Product {
  productId: string;
  slug: string;
  status: "draft" | "active" | "archived";
  nameEn: string;
  nameHi: string | null;
  descriptionEn: string;
  descriptionHi: string | null;
  categorySlugs: string[];
  gender: "men" | "women" | "unisex";
  frameType: "aviator" | "wayfarer" | "round" | "cat_eye" | "square" | "sport";
  size: "small" | "medium" | "large" | "free";
  material: string;
  lensStyle: string;
  rimType: string;
  polarized: boolean;
  brand: string;
  hsnCode: string;
  gstRate: number;
  price: number; // GST-inclusive INR
  mrp: number; // GST-inclusive INR
  isFeatured: boolean;
  ratingSummary: RatingSummary;
  variants: ProductVariant[];
  createdAt: string;
}

export interface CartItem {
  productVariantId: string;
  productId: string;
  slug: string;
  sku: string;
  nameEn: string;
  nameHi: string | null;
  variantLabel: string;
  frameColorEn: string;
  frameColorHi: string | null;
  lensColorEn: string;
  lensColorHi: string | null;
  frameHex: string;
  lensHex: string;
  frameType: Product["frameType"];
  unitPrice: number;
  unitMrp: number;
  maxStock: number;
  quantity: number;
}

export interface CatalogQuery {
  q?: string;
  category?: string;
  gender?: string;
  polarized?: boolean;
  minPrice?: number;
  maxPrice?: number;
  brand?: string;
  shape?: Product["frameType"];
  color?: string;
  size?: Product["size"];
  sort?: "newest" | "price_asc" | "price_desc" | "rating";
}
