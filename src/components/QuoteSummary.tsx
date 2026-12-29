import type { Messages } from "@/lib/i18n";
import { formatPaiseINR, type QuoteResult } from "@/lib/checkout/money";
import type { Locale } from "@/lib/types";

interface QuoteSummaryProps {
  quote: QuoteResult;
  locale: Locale;
  messages: Messages;
  title?: string;
}

export function QuoteSummary({ quote, locale, messages, title }: QuoteSummaryProps) {
  return (
    <div className="space-y-2.5 text-sm">
      {title && <h3 className="font-bold text-slate-900">{title}</h3>}

      <div className="flex justify-between text-slate-600">
        <span>{messages.cart.taxableSubtotal}</span>
        <span>{formatPaiseINR(quote.subtotalAmountPaise, locale)}</span>
      </div>

      {quote.promoDiscountInclusivePaise > 0 && (
        <div className="flex justify-between text-emerald-700">
          <span>{messages.cart.promoDiscount} (incl. GST)</span>
          <span>-{formatPaiseINR(quote.promoDiscountInclusivePaise, locale)}</span>
        </div>
      )}

      {quote.prepaidDiscountInclusivePaise > 0 && (
        <div className="flex justify-between text-emerald-700">
          <span>{messages.cart.prepaidDiscount}</span>
          <span>-{formatPaiseINR(quote.prepaidDiscountInclusivePaise, locale)}</span>
        </div>
      )}

      <div className="flex justify-between text-slate-600">
        <span>{messages.cart.taxableAfterDiscount}</span>
        <span>{formatPaiseINR(quote.taxableValuePaise, locale)}</span>
      </div>

      {quote.gstType === "intra_state" ? (
        <>
          <div className="flex justify-between text-xs text-slate-500">
            <span>{messages.cart.cgst}</span>
            <span>{formatPaiseINR(quote.cgstAmountPaise, locale)}</span>
          </div>
          <div className="flex justify-between text-xs text-slate-500">
            <span>{messages.cart.sgst}</span>
            <span>{formatPaiseINR(quote.sgstAmountPaise, locale)}</span>
          </div>
        </>
      ) : (
        <div className="flex justify-between text-xs text-slate-500">
          <span>{messages.cart.igst}</span>
          <span>{formatPaiseINR(quote.igstAmountPaise, locale)}</span>
        </div>
      )}

      <div className="flex justify-between text-slate-600">
        <span>{messages.cart.shipping}</span>
        <span>
          {quote.shippingFeePaise === 0
            ? "FREE"
            : formatPaiseINR(quote.shippingFeePaise, locale)}
        </span>
      </div>

      {quote.codFeeAmountPaise > 0 && (
        <div className="flex justify-between text-slate-600">
          <span>{messages.cart.codFee}</span>
          <span>{formatPaiseINR(quote.codFeeAmountPaise, locale)}</span>
        </div>
      )}

      <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-extrabold text-slate-900">
        <span>{messages.cart.total}</span>
        <span>{formatPaiseINR(quote.totalAmountPaise, locale)}</span>
      </div>
    </div>
  );
}
