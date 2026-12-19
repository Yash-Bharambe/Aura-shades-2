import crypto from 'node:crypto';
import { config } from '../config.js';

export async function createRazorpayOrder({ amountInRupees, receipt }) {
  if (!config.razorpay.keyId || !config.razorpay.keySecret) {
    return {
      mode: 'mock',
      id: `order_mock_${Date.now().toString().slice(-6)}`,
      amount: Math.round(amountInRupees * 100),
      currency: 'INR',
      receipt,
    };
  }
  const auth = Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(amountInRupees * 100),
      currency: 'INR',
      receipt,
    }),
  });
  if (!res.ok) {
    throw new Error(`Razorpay order creation failed (${res.status})`);
  }
  return res.json();
}

export function verifyRazorpaySignature({ orderId, paymentId, signature }) {
  if (!config.razorpay.keySecret) return true;
  const expected = crypto
    .createHmac('sha256', config.razorpay.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return expected === signature;
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!config.razorpay.webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', config.razorpay.webhookSecret)
    .update(rawBody)
    .digest('hex');
  return expected === signature;
}
