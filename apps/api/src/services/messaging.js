import { config } from '../config.js';

export async function sendSmsOtp(mobile, code) {
  if (!config.messaging.smsKey) {
    console.log(`[MOCK SMS] OTP for +91${mobile}: ${code}`);
    return { ok: true, mode: 'mock' };
  }
  // Wire DLT-compliant SMS provider (e.g. MSG91 / Fast2SMS / Twilio) here
  return { ok: true };
}

export async function sendWhatsAppOrderUpdate(mobile, message) {
  if (!config.messaging.whatsappToken || !config.messaging.whatsappPhoneId) {
    console.log(`[MOCK WHATSAPP] To +91${mobile}: ${message}`);
    return { ok: true, mode: 'mock' };
  }
  // Wire WhatsApp Cloud API POST https://graph.facebook.com/v20.0/{phoneId}/messages here
  return { ok: true };
}
