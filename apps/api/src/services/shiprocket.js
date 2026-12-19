import { config } from '../config.js';

const PINCODE_SAMPLE = {
  '226001': { city: 'Lucknow', state: 'Uttar Pradesh', days: '3–4 days', cod: true },
  '208001': { city: 'Kanpur', state: 'Uttar Pradesh', days: '3–4 days', cod: true },
  '221001': { city: 'Varanasi', state: 'Uttar Pradesh', days: '3–5 days', cod: true },
  '211001': { city: 'Prayagraj', state: 'Uttar Pradesh', days: '3–5 days', cod: true },
  '201301': { city: 'Noida', state: 'Uttar Pradesh', days: '2–3 days', cod: true },
  '800001': { city: 'Patna', state: 'Bihar', days: '4–5 days', cod: true },
  '823001': { city: 'Gaya', state: 'Bihar', days: '4–6 days', cod: true },
  '842001': { city: 'Muzaffarpur', state: 'Bihar', days: '4–6 days', cod: true },
  '110001': { city: 'New Delhi', state: 'Delhi', days: '2–3 days', cod: true },
  '400001': { city: 'Mumbai', state: 'Maharashtra', days: '3–5 days', cod: true },
};

export async function checkServiceability(pincode) {
  if (!/^\d{6}$/.test(pincode)) return { valid: false };
  if (!config.shiprocket.email || !config.shiprocket.password) {
    const hit = PINCODE_SAMPLE[pincode];
    return {
      valid: true,
      serviceable: true,
      city: hit?.city || '',
      state: hit?.state || '',
      days: hit?.days || '4–6 days',
      cod: true,
    };
  }
  // Wire live Shiprocket auth token + /v1/external/courier/serviceability/ here
  return { valid: true, serviceable: true, city: '', state: '', days: '4–6 days', cod: true };
}

export async function createShipment(order) {
  if (!config.shiprocket.email || !config.shiprocket.password) {
    return {
      ok: true,
      mode: 'mock',
      awb: `SR${Math.floor(100000000 + Math.random() * 900000000)}`,
      courier: 'Delhivery Surface',
      status: 'Shipped',
    };
  }
  // Wire live Shiprocket POST /v1/external/orders/create/adhoc here
  return {
    ok: true,
    awb: `SR${Date.now()}`,
    courier: 'Shiprocket Courier',
    status: 'Shipped',
  };
}
