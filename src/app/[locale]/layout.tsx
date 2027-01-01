import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { TrustTicker } from "@/components/TrustTicker";
import { AuthProvider } from "@/lib/auth-context";
import { CartProvider } from "@/lib/cart-context";
import { WishlistProvider } from "@/lib/wishlist-context";
import { getMessages, isValidLocale } from "@/lib/i18n";

export function generateStaticParams() {
  return [{ locale: "en" }, { locale: "hi" }];
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isValidLocale(locale)) {
    notFound();
  }
  const messages = getMessages(locale);

  return (
    <CartProvider>
      <AuthProvider>
        <WishlistProvider>
          <div lang={locale} className="flex min-h-screen flex-col overflow-x-hidden">
            <Suspense fallback={<div className="h-[60px] border-b bg-white" />}>
              <Header locale={locale} messages={messages} />
            </Suspense>
            <TrustTicker messages={messages} />
            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
              {children}
            </main>
            <Footer locale={locale} messages={messages} />
          </div>
        </WishlistProvider>
      </AuthProvider>
    </CartProvider>
  );
}
