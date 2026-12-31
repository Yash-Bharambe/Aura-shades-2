import 'dotenv/config';
import { randomBytes } from 'node:crypto';

const configuredAuthSecret = process.env.AUTH_SECRET?.trim();
if (process.env.NODE_ENV === 'production' && !configuredAuthSecret) {
  throw new Error('AUTH_SECRET must be configured in production.');
}

export const config = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:4321',
  authSecret: configuredAuthSecret || randomBytes(32).toString('hex'),

  admin: {
    email: process.env.ADMIN_EMAIL?.trim() || '',
    password: process.env.ADMIN_PASSWORD || '',
  },

  pricing: {
    upiDiscount: Number(process.env.UPI_DISCOUNT || 30),
    freeDeliveryAbove: Number(process.env.FREE_DELIVERY_ABOVE || 499),
    flatDeliveryCharge: Number(process.env.FLAT_DELIVERY_CHARGE || 49),
  },

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  },

  shiprocket: {
    email: process.env.SHIPROCKET_EMAIL || '',
    password: process.env.SHIPROCKET_PASSWORD || '',
  },

  messaging: {
    smsKey: process.env.SMS_PROVIDER_KEY || '',
    whatsappToken: process.env.WHATSAPP_API_TOKEN || '',
    whatsappPhoneId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  },

  azure: {
    connectionString: process.env.AZURE_STORAGE_CONNECTION_STRING || '',
    container: process.env.AZURE_STORAGE_CONTAINER || 'product-images',
    cdnBaseUrl: process.env.AZURE_CDN_BASE_URL || '',
  },
};
