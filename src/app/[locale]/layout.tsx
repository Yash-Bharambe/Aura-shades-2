import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { TrustTicker } from "@/components/TrustTicker";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { AuthProvider } from "@/lib/auth-context";
import { CartProvider } from "@/lib/cart-context";
import { WishlistProvider } from "@/lib/wishlist-context";
import { getMessages, isValidLocale } from "@/lib/i18n";
import { getPublicSettings } from "@/lib/settings/settings-service";

export const dynamic = "force-dynamic";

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
  const settings = await getPublicSettings();

  return (
    <CartProvider>
      <AuthProvider>
        <WishlistProvider>
          <div lang={locale} className="flex min-h-screen flex-col overflow-x-hidden">
            <Suspense fallback={<div className="h-[60px] border-b bg-white" />}>
              <Header
                locale={locale}
                messages={messages}
                storeDisplayName={settings.storeDisplayName}
              />
            </Suspense>
            {settings.maintenanceMode ? (
              <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-20 text-center">
                <section className="max-w-xl rounded-3xl border border-slate-200 bg-white px-8 py-12 shadow-sm">
                  <h1 className="text-3xl font-bold text-slate-900">
                    {locale === "hi" ? "हम जल्द वापस आएंगे" : "We'll be back soon"}
                  </h1>
                  <p className="mt-3 text-sm text-slate-600">
                    {locale === "hi"
                      ? "हम अपने स्टोर में कुछ सुधार कर रहे हैं। कृपया थोड़ी देर बाद आएं।"
                      : "We are making a few improvements to our store. Please check back soon."}
                  </p>
                </section>
              </main>
            ) : (
              <>
                <TrustTicker messages={messages} />
                <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
                  {children}
                </main>
              </>
            )}
            <Footer locale={locale} messages={messages} settings={settings} />
            <WhatsAppButton
              label={locale === "hi" ? "WhatsApp सहायता" : "WhatsApp support"}
              phoneNumber={settings.supportPhone}
              storeDisplayName={settings.storeDisplayName}
            />
          </div>
        </WishlistProvider>
      </AuthProvider>
    </CartProvider>
  );
}
