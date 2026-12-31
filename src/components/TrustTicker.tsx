import { BadgePercent, Banknote, RotateCcw, ShieldCheck } from "lucide-react";
import type { Messages } from "@/lib/i18n";

interface TrustTickerProps {
  messages: Messages;
}

export function TrustTicker({ messages }: TrustTickerProps) {
  const items = [
    { icon: Banknote, text: `${messages.trust.cod} — ${messages.trust.codSub}` },
    { icon: BadgePercent, text: `${messages.trust.prepaid} — ${messages.trust.prepaidSub}` },
    { icon: RotateCcw, text: `${messages.trust.returns} — ${messages.trust.returnsSub}` },
    { icon: ShieldCheck, text: `${messages.trust.gst} — ${messages.trust.gstSub}` },
  ];

  const renderItems = (copy: string) =>
    items.map((item, idx) => {
      const Icon = item.icon;
      return (
        <div
          key={`${copy}-${idx}`}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap px-2"
        >
          <Icon className="h-3.5 w-3.5 text-amber-400" />
          <span>{item.text}</span>
        </div>
      );
    });

  return (
    <div
      className="trust-marquee overflow-hidden border-b border-slate-800 bg-slate-950 text-slate-100"
      aria-label="Store highlights"
    >
      <div className="trust-marquee-track">
        <div className="trust-marquee-group flex min-w-[100vw] shrink-0 items-center justify-around gap-8 py-2 pr-8 text-xs font-medium">
          {renderItems("primary")}
        </div>
        <div
          className="trust-marquee-group flex min-w-[100vw] shrink-0 items-center justify-around gap-8 py-2 pr-8 text-xs font-medium"
          aria-hidden="true"
        >
          {renderItems("duplicate")}
        </div>
      </div>
    </div>
  );
}
