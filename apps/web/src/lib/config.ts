export const CONFIG = {
  brandName: 'Aura Shades',
  apiUrl: import.meta.env.PUBLIC_API_URL || 'http://localhost:4000/v1',
  whatsappNumber: import.meta.env.PUBLIC_WHATSAPP_NUMBER || '919876543210',
  supportPhone: import.meta.env.PUBLIC_SUPPORT_PHONE || '+91 98765 43210',
  supportEmail: import.meta.env.PUBLIC_SUPPORT_EMAIL || 'support@aurashades.in',
  upiDiscount: Number(import.meta.env.PUBLIC_UPI_DISCOUNT || 30),
  freeDeliveryAbove: Number(import.meta.env.PUBLIC_FREE_DELIVERY_ABOVE || 499),
  flatDeliveryCharge: Number(import.meta.env.PUBLIC_FLAT_DELIVERY_CHARGE || 49),
  replacementDays: 7,
  adminPhones: ['0000000000'],
};

export function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function buildWhatsAppUrl(message = ''): string {
  const text = encodeURIComponent(
    message || 'Hi Aura Shades, I have a question about sunglasses.'
  );
  return `https://wa.me/${CONFIG.whatsappNumber}?text=${text}`;
}
