/**
 * Minimal File-Backed Repository Layer
 * Keeps zero DB dependencies for local dev and prototyping.
 * To move to PostgreSQL (Neon / Supabase / Azure Postgres), replace these
 * functions with Drizzle/Prisma queries — no route changes needed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_PRODUCTS } from './seed-products.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = path.join(__dirname, 'store.json');

function load() {
  if (!fs.existsSync(DB_FILE)) {
    const initial = {
      products: SEED_PRODUCTS,
      orders: [],
      otps: {},
    };
    save(initial);
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function save(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

export const db = {
  getProducts() {
    return load().products;
  },
  getProduct(id) {
    return load().products.find((p) => p.id === id) || null;
  },
  saveProduct(product) {
    const data = load();
    const idx = data.products.findIndex((p) => p.id === product.id);
    if (idx >= 0) {
      data.products[idx] = { ...data.products[idx], ...product };
    } else {
      data.products.unshift(product);
    }
    save(data);
    return idx >= 0 ? data.products[idx] : product;
  },
  deleteProduct(id) {
    const data = load();
    data.products = data.products.filter((p) => p.id !== id);
    save(data);
  },

  getOrders() {
    return load().orders;
  },
  getOrder(id) {
    return load().orders.find((o) => o.id === id) || null;
  },
  createOrder(order) {
    const data = load();
    data.orders.unshift(order);
    save(data);
    return order;
  },
  updateOrder(id, patch) {
    const data = load();
    const idx = data.orders.findIndex((o) => o.id === id);
    if (idx < 0) return null;
    data.orders[idx] = { ...data.orders[idx], ...patch };
    save(data);
    return data.orders[idx];
  },

  setOtp(mobile, code, expiresAt) {
    const data = load();
    data.otps[mobile] = { code, expiresAt };
    save(data);
  },
  getOtp(mobile) {
    return load().otps[mobile] || null;
  },
  clearOtp(mobile) {
    const data = load();
    delete data.otps[mobile];
    save(data);
  },
};
