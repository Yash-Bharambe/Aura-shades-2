import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { ProductReviews } from "@/components/ProductReviews";
import { getMessages, normalizeLocale, pickLocalized } from "@/lib/i18n";
import { getProductBreadcrumbName } from "@/lib/product-presentation";
import { catalogRepo } from "@/lib/repos/catalog";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = normalizeLocale(rawLocale);
  const messages = getMessages(locale);

  const product = await catalogRepo.getProductBySlug(slug);
  if (!product) {
    notFound();
  }

  const categories = await catalogRepo.getCategories();
  const primaryCategory = categories.find((category) =>
    product.categorySlugs.includes(category.slug)
  );
  const initialVariant =
    product.variants.find(
      (variant) => variant.isAvailable && variant.availableStock > 0
    ) ??
    product.variants[0];
  const breadcrumbName = getProductBreadcrumbName(
    product,
    initialVariant,
    locale
  );

  return (
    <div className="space-y-5 pb-28">
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs text-slate-500"
      >
        <Link href={`/${locale}`} className="shrink-0 hover:text-slate-900">
          {messages.nav.home}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <Link
          href={
            primaryCategory
              ? `/${locale}/products?category=${encodeURIComponent(primaryCategory.slug)}`
              : `/${locale}/products`
          }
          className="min-w-0 max-w-[38%] truncate hover:text-slate-900"
        >
          {primaryCategory
            ? pickLocalized(
                locale,
                primaryCategory.nameEn,
                primaryCategory.nameHi
              )
            : messages.nav.shop}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">
          {breadcrumbName}
        </span>
      </nav>

      <div className="min-w-0">
        <ProductDetailClient
          product={product}
          locale={locale}
          messages={messages}
        />
      </div>

      <ProductReviews
        productSlug={product.slug}
        locale={locale}
        messages={messages}
      />
    </div>
  );
}
