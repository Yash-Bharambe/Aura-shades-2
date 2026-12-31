import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { ProductReviews } from "@/components/ProductReviews";
import { getMessages, normalizeLocale, pickLocalized } from "@/lib/i18n";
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

  return (
    <div className="space-y-5 pb-28">
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs text-slate-500"
      >
        <Link href={`/${locale}`} className="shrink-0 hover:text-slate-900">
          {messages.nav.home}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <Link
          href={`/${locale}/products`}
          className="shrink-0 hover:text-slate-900"
        >
          {messages.nav.shop}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate font-semibold text-slate-900">
          {pickLocalized(locale, product.nameEn, product.nameHi)}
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
