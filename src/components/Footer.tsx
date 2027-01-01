"use client";

import { useState } from "react";
import Link from "next/link";
import { Instagram, Facebook, Youtube, Mail, Minus, Phone, Plus } from "lucide-react";
import type { Messages } from "@/lib/i18n";
import type { PublicStoreSettings } from "@/lib/settings/schema";
import type { Locale } from "@/lib/types";

interface FooterProps {
  locale: Locale;
  messages: Messages;
  settings: PublicStoreSettings;
}

export function Footer({ locale, messages, settings }: FooterProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const whatsappNumber = settings.supportPhone.replace(/\D/g, "");

  const infoLinks = [
    { label: messages.footer.aboutUs, href: `/${locale}#about` },
    { label: messages.footer.privacyPolicy, href: `/${locale}#privacy` },
    { label: messages.footer.termsConditions, href: `/${locale}#terms` },
    { label: messages.footer.shippingPolicy, href: `/${locale}#shipping` },
  ];

  return (
    <footer className="mt-12 border-t border-slate-200 bg-slate-950 text-slate-300">
      <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        {/* Brand */}
        <div>
          <Link href={`/${locale}`} className="inline-block rounded-lg bg-white p-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logoAS_horizontal.png"
              alt={settings.storeDisplayName || messages.brand.name}
              className="h-7 w-auto object-contain"
            />
          </Link>
          <p className="mt-3 text-sm text-slate-400">{messages.footer.about}</p>
        </div>

        {/* Connect With Us */}
        <div>
          <h4 className="text-sm font-semibold uppercase leading-5 tracking-wider text-white">
            {messages.footer.connectWithUs}
          </h4>
          <ul className="mt-3 space-y-2.5 text-sm">
            {settings.supportPhone && (
              <li>
                <a
                  href={`tel:${settings.supportPhone.replace(/[^\d+]/g, "")}`}
                  className="inline-flex min-h-[36px] items-center gap-2 hover:text-white"
                >
                  <Phone className="h-4 w-4 text-amber-400" />
                  <span>{settings.supportPhone}</span>
                </a>
              </li>
            )}
            {settings.supportEmail && (
              <li>
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="inline-flex min-h-[36px] items-center gap-2 hover:text-white"
                >
                  <Mail className="h-4 w-4 text-amber-400" />
                  <span>{settings.supportEmail}</span>
                </a>
              </li>
            )}
            {whatsappNumber && (
              <li>
                <a
                  href={`https://wa.me/${whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-2 hover:text-white"
                >
                  <Phone className="h-4 w-4 text-amber-400" />
                  <span>WhatsApp</span>
                </a>
              </li>
            )}
            {settings.businessHours && (
              <li className="text-xs text-slate-400">{settings.businessHours}</li>
            )}
          </ul>
        </div>

        {/* Stay Connected */}
        <div>
          <h4 className="text-sm font-semibold uppercase leading-5 tracking-wider text-white">
            {messages.footer.stayConnected}
          </h4>
          <div className="mt-3 flex items-center gap-2.5">
            {settings.instagramUrl && (
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-amber-400 hover:text-amber-400"
              >
                <Instagram className="h-5 w-5" />
              </a>
            )}
            {settings.facebookUrl && (
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-amber-400 hover:text-amber-400"
              >
                <Facebook className="h-5 w-5" />
              </a>
            )}
            {settings.youtubeUrl && (
              <a
                href={settings.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-amber-400 hover:text-amber-400"
              >
                <Youtube className="h-5 w-5" />
              </a>
            )}
          </div>
        </div>

        {/* Information Collapsible Accordion (+ / -) */}
        <div>
          <button
            type="button"
            onClick={() => setInfoOpen((prev) => !prev)}
            aria-expanded={infoOpen}
            className="flex min-h-[44px] w-full items-start justify-between p-0 text-sm font-semibold uppercase leading-5 tracking-wider text-white lg:min-h-0"
          >
            <span>{messages.footer.information}</span>
            {infoOpen ? (
              <Minus className="h-4 w-4 text-amber-400" />
            ) : (
              <Plus className="h-4 w-4 text-amber-400" />
            )}
          </button>

          {infoOpen && (
            <ul className="mt-3 space-y-2 text-sm">
              {infoLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[36px] items-center hover:text-white"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="border-t border-slate-800 px-4 py-4 text-center text-xs text-slate-500">
        {messages.footer.rights}
      </div>
    </footer>
  );
}
