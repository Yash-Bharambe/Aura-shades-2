import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { getMessages, normalizeLocale, pickLocalized } from "@/lib/i18n";
import { catalogRepo } from "@/lib/repos/catalog";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const locale = normalizeLocale((await params).locale);
  const messages = getMessages(locale);

  const [banners, featuredProducts] = await Promise.all([
    catalogRepo.getBanners(),
    catalogRepo.getFeaturedProducts(),
  ]);

  const hero = banners[0];

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Full-Width Borderless Hero */}
      {hero && (
        <section className="relative left-1/2 -mt-6 w-screen -translate-x-1/2 overflow-hidden bg-slate-950 text-white sm:-mt-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-banner.jpg"
            alt={pickLocalized(locale, hero.titleEn, hero.titleHi)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-slate-950/25" />

          <div className="relative mx-auto flex min-h-[380px] max-w-6xl flex-col justify-center px-4 py-14 sm:min-h-[460px] sm:py-20">
            <span className="w-fit rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-300 backdrop-blur-sm">
              {messages.home.bannerEyebrow}
            </span>
            <h1 className="mt-4 max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">
              {pickLocalized(locale, hero.titleEn, hero.titleHi)}
            </h1>
            <p className="mt-3 max-w-xl text-sm text-slate-200 sm:text-base">
              {pickLocalized(locale, hero.subtitleEn, hero.subtitleHi)}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={`/${locale}/products`}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-amber-400 px-6 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
              >
                <span>
                  {pickLocalized(locale, hero.ctaLabelEn, hero.ctaLabelHi)}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Featured products */}
      <section id="featured" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              {messages.home.featured}
            </h2>
          </div>

          <Link
            href={`/${locale}/products`}
            className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline"
          >
            <span>{messages.home.viewAll}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.productId}
              product={product}
              locale={locale}
              messages={messages}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
