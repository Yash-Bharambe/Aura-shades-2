/**
 * Clean external adapter interfaces so Steps 1-4 use simple local mocks
 * and Step 5 plugs in real Razorpay, Shiprocket, WhatsApp, SMS/Email & Azure Blob.
 */

export interface PaymentCreateInput {
  orderId: string;
  amountPaise: number;
  currency: "INR";
}

export interface PaymentProvider {
  createOrder(input: PaymentCreateInput): Promise<{ providerOrderId: string }>;
  verifyCallback(payload: Record<string, string>): Promise<boolean>;
}

export interface ShippingQuote {
  serviceable: boolean;
  fee: number;
  etaDays: string;
}

export interface ShippingProvider {
  quoteByPincode(pincode: string): Promise<ShippingQuote>;
  createShipment(orderId: string): Promise<{ awb: string; courierName: string }>;
}

export interface OtpProvider {
  sendOtp(
    target: string,
    code: string,
    locale: "en" | "hi",
    channel?: "mobile" | "email"
  ): Promise<void>;
}

export interface UploadProvider {
  saveFile(filename: string, bytes: Uint8Array): Promise<{ url: string }>;
}
