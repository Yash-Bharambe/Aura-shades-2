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

  const [banners, categories, featuredProducts] = await Promise.all([
    catalogRepo.getBanners(),
    catalogRepo.getCategories(),
    catalogRepo.getFeaturedProducts(),
  ]);

  const hero = banners[0];
  const heroTitle = hero ? pickLocalized(locale, hero.titleEn, hero.titleHi) : "";
  const heroImage =
    hero && (locale === "hi" ? hero.imageUrlHi || hero.imageUrl : hero.imageUrl);
  const heroLink =
    hero?.linkUrl && hero.linkUrl.startsWith("/") && !hero.linkUrl.startsWith("//")
      ? `/${locale}${hero.linkUrl}`
      : `/${locale}/products`;

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Live Banner Hero (omitted with no blank space when none are live) */}
      {hero && heroImage && (
        <section className="relative left-1/2 -mt-6 w-screen -translate-x-1/2 overflow-hidden bg-slate-950 text-white sm:-mt-8">
          <Link href={heroLink} className="group block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImage}
              alt={heroTitle}
              className="absolute inset-0 h-full w-full object-cover object-center opacity-70 transition duration-300 group-hover:scale-[1.01]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/45 to-slate-950/15" />

            <div className="relative mx-auto flex min-h-[280px] max-w-6xl flex-col justify-center px-4 py-12 sm:min-h-[420px] sm:py-16">
              <h1 className="max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">
                {heroTitle}
              </h1>
            </div>
          </Link>
        </section>
      )}

      {categories.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {locale === "hi" ? "श्रेणी के अनुसार खरीदें" : "Shop by category"}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {categories.map((category) => (
              <Link
                key={category.categoryId}
                href={`/${locale}/products?category=${encodeURIComponent(category.slug)}`}
                className="flex min-h-20 items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-sm font-bold text-slate-800 shadow-sm transition hover:border-amber-400 hover:shadow-md"
              >
                <span>{pickLocalized(locale, category.nameEn, category.nameHi)}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-amber-600" />
              </Link>
            ))}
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
