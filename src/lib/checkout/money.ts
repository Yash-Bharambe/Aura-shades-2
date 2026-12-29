import { DISPATCH_STATE, normalizeState } from "@/lib/checkout/constants";
import type { Locale } from "@/lib/types";

/**
 * Integer-paise round half up.
 * Example: 13752.5 -> 13753
 */
export function roundHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new Error("Denominator must be positive");
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToDecimalString(paise: number): string {
  return (paise / 100).toFixed(2);
}

export function formatPaiseINR(paise: number, locale: Locale = "en"): string {
  return new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export interface QuoteLineInput {
  productVariantId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPricePaise: number; // GST-inclusive
  unitMrpPaise: number; // GST-inclusive
  gstRate: number; // e.g., 18
  hsnCode: string;
}

export interface QuoteLineResult extends QuoteLineInput {
  lineGrossPaise: number; // GST-inclusive before discount
  promoSharePaise: number; // GST-inclusive
  prepaidSharePaise: number; // GST-inclusive
  discountSharePaise: number; // promo + prepaid (GST-inclusive)
  lineTotalPaise: number; // GST-inclusive after discounts
  lineTaxablePaise: number; // ex-GST
  lineTaxPaise: number; // GST
}

export interface QuoteInput {
  lines: QuoteLineInput[];
  promoDiscountPaise: number; // GST-inclusive
  prepaidDiscountPaise: number; // GST-inclusive
  shippingFeePaise: number;
  codFeePaise: number;
  shippingState: string;
  dispatchState?: string;
}

export interface QuoteResult {
  gstType: "intra_state" | "inter_state";
  dispatchState: string;
  shippingState: string;
  itemTotalInclusivePaise: number; // sum of lineGrossPaise
  promoDiscountInclusivePaise: number;
  prepaidDiscountInclusivePaise: number;
  subtotalAmountPaise: number; // ex-GST before discount
  discountAmountPaise: number; // ex-GST discount
  taxableValuePaise: number; // subtotal - discount
  taxAmountPaise: number;
  cgstAmountPaise: number;
  sgstAmountPaise: number;
  igstAmountPaise: number;
  shippingFeePaise: number;
  codFeeAmountPaise: number;
  totalAmountPaise: number;
  lines: QuoteLineResult[];
}

function allocateProportionally(
  weights: number[],
  totalToAllocate: number
): number[] {
  const sumWeights = weights.reduce((a, b) => a + b, 0);
  if (totalToAllocate <= 0 || sumWeights <= 0) {
    return weights.map(() => 0);
  }
  const capped = Math.min(totalToAllocate, sumWeights);
  const allocations = weights.map(() => 0);
  let allocated = 0;

  for (let i = 0; i < weights.length; i++) {
    if (i === weights.length - 1) {
      allocations[i] = capped - allocated;
    } else {
      const share = roundHalfUp(capped * weights[i], sumWeights);
      allocations[i] = share;
      allocated += share;
    }
  }
  return allocations;
}

/**
 * Exact SRS FR-CHECKOUT-03 GST back-calculation algorithm in integer paise.
 */
export function calculateGstQuote(input: QuoteInput): QuoteResult {
  const dispatchState = input.dispatchState ?? DISPATCH_STATE;
  const gstType: "intra_state" | "inter_state" =
    normalizeState(dispatchState) === normalizeState(input.shippingState)
      ? "intra_state"
      : "inter_state";

  const grossValues = input.lines.map((l) => l.unitPricePaise * l.quantity);
  const itemTotalInclusivePaise = grossValues.reduce((a, b) => a + b, 0);

  // Step 2a: Allocate promo discount across gross values
  const promoDiscountInclusivePaise = Math.min(
    input.promoDiscountPaise,
    itemTotalInclusivePaise
  );
  const promoShares = allocateProportionally(
    grossValues,
    promoDiscountInclusivePaise
  );

  const afterPromoValues = grossValues.map((g, i) => g - promoShares[i]);
  const afterPromoTotal = afterPromoValues.reduce((a, b) => a + b, 0);

  // Step 2b: Allocate prepaid discount across remaining values
  const prepaidDiscountInclusivePaise = Math.min(
    input.prepaidDiscountPaise,
    afterPromoTotal
  );
  const prepaidShares = allocateProportionally(
    afterPromoValues,
    prepaidDiscountInclusivePaise
  );

  // Step 3 & 4: Compute per-line net, taxable, tax
  let subtotalAmountPaise = 0;
  let totalLineTaxablePaise = 0;
  let taxAmountPaise = 0;

  const lines: QuoteLineResult[] = input.lines.map((line, i) => {
    const lineGrossPaise = grossValues[i];
    const promoSharePaise = promoShares[i];
    const prepaidSharePaise = prepaidShares[i];
    const discountSharePaise = promoSharePaise + prepaidSharePaise;
    const lineTotalPaise = lineGrossPaise - discountSharePaise;

    // Back-calculate gross taxable (before discount) and net taxable (after discount)
    const grossTaxable = roundHalfUp(
      lineGrossPaise * 100,
      100 + line.gstRate
    );
    const lineTaxablePaise = roundHalfUp(
      lineTotalPaise * 100,
      100 + line.gstRate
    );
    const lineTaxPaise = lineTotalPaise - lineTaxablePaise;

    subtotalAmountPaise += grossTaxable;
    totalLineTaxablePaise += lineTaxablePaise;
    taxAmountPaise += lineTaxPaise;

    return {
      ...line,
      lineGrossPaise,
      promoSharePaise,
      prepaidSharePaise,
      discountSharePaise,
      lineTotalPaise,
      lineTaxablePaise,
      lineTaxPaise,
    };
  });

  // Step 5: Header ex-GST subtotal & discount
  const discountAmountPaise = subtotalAmountPaise - totalLineTaxablePaise;

  // Step 6: Header total
  const totalAmountPaise =
    subtotalAmountPaise -
    discountAmountPaise +
    input.shippingFeePaise +
    input.codFeePaise +
    taxAmountPaise;

  // Step 7: Intra-state (CGST + SGST) vs Inter-state (IGST)
  let cgstAmountPaise = 0;
  let sgstAmountPaise = 0;
  let igstAmountPaise = 0;

  if (gstType === "intra_state") {
    cgstAmountPaise = roundHalfUp(taxAmountPaise, 2);
    sgstAmountPaise = taxAmountPaise - cgstAmountPaise;
  } else {
    igstAmountPaise = taxAmountPaise;
  }

  return {
    gstType,
    dispatchState,
    shippingState: input.shippingState,
    itemTotalInclusivePaise,
    promoDiscountInclusivePaise,
    prepaidDiscountInclusivePaise,
    subtotalAmountPaise,
    discountAmountPaise,
    taxableValuePaise: totalLineTaxablePaise,
    taxAmountPaise,
    cgstAmountPaise,
    sgstAmountPaise,
    igstAmountPaise,
    shippingFeePaise: input.shippingFeePaise,
    codFeeAmountPaise: input.codFeePaise,
    totalAmountPaise,
    lines,
  };
}
