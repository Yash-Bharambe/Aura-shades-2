import { mockShippingProvider } from "@/lib/adapters/mock";
import {
  computeCouponDiscountPaise,
  getActiveAutoPrepaidCoupon,
  validatePromoCoupon,
  type CouponDef,
} from "@/lib/checkout/coupons";
import {
  calculateGstQuote,
  toPaise,
  type QuoteLineInput,
  type QuoteResult,
} from "@/lib/checkout/money";
import { catalogRepo } from "@/lib/repos/catalog";
import { couponRepo } from "@/lib/repos/coupons";
import { settingsRepo } from "@/lib/repos/settings";

export interface CartItemInput {
  productVariantId: string;
  quantity: number;
}

export interface BuildQuoteParams {
  items: CartItemInput[];
  paymentMethod: "prepaid" | "cod";
  couponCode?: string | null;
  customerId?: string | null;
  shippingState?: string;
  pincode?: string;
  locale?: "en" | "hi";
}

export type BuildQuoteOutcome =
  | {
      ok: true;
      quote: QuoteResult;
      promoCoupon: CouponDef | null;
      prepaidCoupon: CouponDef | null;
      etaDays: string;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
    };

export async function buildServerQuote(
  params: BuildQuoteParams
): Promise<BuildQuoteOutcome> {
  const settings = await settingsRepo.get();
  if (!params.items || params.items.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_FAILED",
      message: "Cart is empty.",
    };
  }

  if (params.paymentMethod === "cod" && !settings.codEnabled) {
    return {
      ok: false,
      status: 422,
      code: "COD_DISABLED",
      message: "Cash on Delivery is currently unavailable. Please choose an online payment method.",
    };
  }

  // Merge duplicate variant IDs and reload authoritative prices from catalog
  const qtyByVariant = new Map<string, number>();
  for (const raw of params.items) {
    if (!raw.productVariantId || !Number.isInteger(raw.quantity) || raw.quantity < 1) {
      return {
        ok: false,
        status: 400,
        code: "VALIDATION_FAILED",
        message: "Invalid cart item quantity.",
      };
    }
    qtyByVariant.set(
      raw.productVariantId,
      Math.min(100, (qtyByVariant.get(raw.productVariantId) ?? 0) + raw.quantity)
    );
  }

  const products = await catalogRepo.listAllProducts();
  const lines: QuoteLineInput[] = [];
  for (const [variantId, qty] of qtyByVariant.entries()) {
    let found = false;
    for (const product of products) {
      if (product.status !== "active") continue;
      const variant = product.variants.find((v) => v.productVariantId === variantId);
      if (!variant) continue;
      found = true;

      if (!variant.isAvailable || variant.availableStock < qty) {
        return {
          ok: false,
          status: 409,
          code: "INSUFFICIENT_STOCK",
          message: `${product.nameEn} (${variant.variantLabel}) has only ${variant.availableStock} left.`,
        };
      }

      const unitPrice = variant.priceOverride ?? product.price;
      const unitMrp = variant.mrpOverride ?? product.mrp;

      lines.push({
        productVariantId: variant.productVariantId,
        sku: variant.sku,
        productName: `${product.nameEn} (${variant.variantLabel})`,
        quantity: qty,
        unitPricePaise: toPaise(unitPrice),
        unitMrpPaise: toPaise(unitMrp),
        gstRate: product.gstRate,
        hsnCode: product.hsnCode,
      });
      break;
    }

    if (!found) {
      return {
        ok: false,
        status: 409,
        code: "ITEM_UNAVAILABLE",
        message: `Variant ${variantId} is no longer available.`,
      };
    }
  }

  // Shipping quote
  let shippingFeeINR: number = settings.fallbackShippingFee;
  let etaDays =
    params.locale === "hi"
      ? settings.estimatedDeliveryDaysTextHi
      : settings.estimatedDeliveryDaysTextEn;
  if (params.pincode) {
    const shipQuote = await mockShippingProvider.quoteByPincode(params.pincode);
    if (!shipQuote.serviceable) {
      return {
        ok: false,
        status: 422,
        code: "PINCODE_NOT_SERVICEABLE",
        message: "Delivery is not available for this pincode (try a valid 6-digit pincode not starting with 999).",
      };
    }
    shippingFeeINR = settings.fallbackShippingFee;
  }

  const itemTotalInclusivePaise = lines.reduce(
    (sum, l) => sum + l.unitPricePaise * l.quantity,
    0
  );
  if (
    settings.freeShippingThreshold > 0 &&
    itemTotalInclusivePaise >= toPaise(settings.freeShippingThreshold)
  ) {
    shippingFeeINR = 0;
  }
  const coupons = await couponRepo.list();
  const redemptionCounts = await couponRepo.listRedemptionCounts();
  const now = new Date();

  // Promo coupon
  let promoCoupon: CouponDef | null = null;
  let promoDiscountPaise = 0;
  if (params.couponCode && params.couponCode.trim()) {
    const validated = validatePromoCoupon(
      params.couponCode,
      itemTotalInclusivePaise / 100,
      coupons,
      now
    );
    if (!validated.ok) {
      return {
        ok: false,
        status: 422,
        code: "COUPON_INVALID",
        message: validated.message,
      };
    }
    const candidate = validated.coupon;
    const totalUsed = redemptionCounts[candidate.couponId] ?? 0;
    if (
      candidate.usageLimitTotal !== null &&
      totalUsed >= candidate.usageLimitTotal
    ) {
      return {
        ok: false,
        status: 422,
        code: "COUPON_LIMIT_REACHED",
        message: "This coupon has reached its total usage limit.",
      };
    }
    if (candidate.usageLimitPerCustomer !== null && params.customerId) {
      const customerUsed = await couponRepo.countCustomerRedemptions(
        candidate.couponId,
        params.customerId
      );
      if (customerUsed >= candidate.usageLimitPerCustomer) {
        return {
          ok: false,
          status: 422,
          code: "COUPON_LIMIT_REACHED",
          message: "You have already reached the usage limit for this coupon.",
        };
      }
    }
    promoCoupon = candidate;
    promoDiscountPaise = computeCouponDiscountPaise(
      promoCoupon,
      itemTotalInclusivePaise
    );
  }

  // Automatic prepaid coupon (SRS FR-CPN-02)
  let prepaidCoupon: CouponDef | null = null;
  let prepaidDiscountPaise = 0;
  if (params.paymentMethod === "prepaid" && settings.autoPrepaidDiscountEnabled) {
    const candidate = getActiveAutoPrepaidCoupon(coupons, now);
    if (candidate) {
      const totalUsed = redemptionCounts[candidate.couponId] ?? 0;
      const withinTotal =
        candidate.usageLimitTotal === null ||
        totalUsed < candidate.usageLimitTotal;
      let withinCustomer = true;
      if (
        withinTotal &&
        candidate.usageLimitPerCustomer !== null &&
        params.customerId
      ) {
        const customerUsed = await couponRepo.countCustomerRedemptions(
          candidate.couponId,
          params.customerId
        );
        withinCustomer = customerUsed < candidate.usageLimitPerCustomer;
      }
      if (withinTotal && withinCustomer) {
        prepaidCoupon = candidate;
        const remainingPaise = Math.max(
          0,
          itemTotalInclusivePaise - promoDiscountPaise
        );
        prepaidDiscountPaise = computeCouponDiscountPaise(
          prepaidCoupon,
          remainingPaise
        );
      }
    }
  }

  const codFeePaise =
    params.paymentMethod === "cod" ? toPaise(settings.codHandlingFee) : 0;

  const quote = calculateGstQuote({
    lines,
    promoDiscountPaise,
    prepaidDiscountPaise,
    shippingFeePaise: toPaise(shippingFeeINR),
    codFeePaise,
    shippingState: params.shippingState?.trim() || settings.dispatchState,
    dispatchState: settings.dispatchState,
  });

  // COD order limit check (SRS FR-CHECKOUT-07)
  if (
    params.paymentMethod === "cod" &&
    quote.totalAmountPaise > toPaise(settings.codMaxOrderValue)
  ) {
    return {
      ok: false,
      status: 422,
      code: "COD_LIMIT_EXCEEDED",
      message: `COD is available only up to ₹${settings.codMaxOrderValue}. Please choose UPI / Card.`,
    };
  }

  return { ok: true, quote, promoCoupon, prepaidCoupon, etaDays };
}
