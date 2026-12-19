import type { Product } from './products';
import { FALLBACK_PRODUCTS } from './products';
import { CONFIG } from './config';

export interface CartItem {
  productId: string;
  variantId: string;
  qty: number;
}

const KEYS = {
  lang: 'as_lang',
  cart: 'as_cart',
  wishlist: 'as_wishlist',
  orders: 'as_orders',
  user: 'as_user',
  staffToken: 'as_staff_token',
  staffRole: 'as_staff_role',
  products: 'as_products_cache',
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota error
  }
}

export function getLang(): 'en' | 'hi' {
  return localStorage.getItem(KEYS.lang) === 'hi' ? 'hi' : 'en';
}

export function setLang(lang: 'en' | 'hi'): void {
  const next = lang === 'hi' ? 'hi' : 'en';
  localStorage.setItem(KEYS.lang, next);
  document.documentElement.lang = next;
  window.dispatchEvent(new CustomEvent('as:lang', { detail: next }));
}

export function getCart(): CartItem[] {
  return readJSON<CartItem[]>(KEYS.cart, []);
}

export function saveCart(cart: CartItem[]): void {
  writeJSON(KEYS.cart, cart);
  window.dispatchEvent(new CustomEvent('as:cart'));
}

export function addToCart(productId: string, variantId = 'v1', qty = 1): void {
  const cart = getCart();
  const idx = cart.findIndex((c) => c.productId === productId && c.variantId === variantId);
  if (idx >= 0) {
    cart[idx].qty = Math.min(10, cart[idx].qty + qty);
  } else {
    cart.push({ productId, variantId, qty: Math.min(10, qty) });
  }
  saveCart(cart);
}

export function getWishlist(): string[] {
  return readJSON<string[]>(KEYS.wishlist, []);
}

export function toggleWishlist(productId: string): boolean {
  const list = getWishlist();
  const exists = list.includes(productId);
  const next = exists ? list.filter((id) => id !== productId) : [...list, productId];
  writeJSON(KEYS.wishlist, next);
  window.dispatchEvent(new CustomEvent('as:wishlist'));
  return !exists;
}

export function getCachedProducts(): Product[] {
  const cached = readJSON<Product[] | null>(KEYS.products, null);
  return Array.isArray(cached) && cached.length > 0 ? cached : FALLBACK_PRODUCTS;
}

export function cacheProducts(products: Product[]): void {
  writeJSON(KEYS.products, products);
}

export function getLocalOrders(): any[] {
  return readJSON<any[]>(KEYS.orders, []);
}

export function saveLocalOrder(order: any): void {
  writeJSON(KEYS.orders, [order, ...getLocalOrders()]);
}

export function getUser(): any | null {
  return readJSON(KEYS.user, null);
}

export function setUser(user: any | null): void {
  if (!user) localStorage.removeItem(KEYS.user);
  else writeJSON(KEYS.user, user);
}

export function getStaffSession(): { token: string; role: string } | null {
  const token = localStorage.getItem(KEYS.staffToken);
  const role = localStorage.getItem(KEYS.staffRole);
  return token && role ? { token, role } : null;
}

export function setStaffSession(token: string, role: string): void {
  localStorage.setItem(KEYS.staffToken, token);
  localStorage.setItem(KEYS.staffRole, role);
}

export function clearStaffSession(): void {
  localStorage.removeItem(KEYS.staffToken);
  localStorage.removeItem(KEYS.staffRole);
}

export function calcTotals(cart: CartItem[], products: Product[], paymentMethod: 'upi' | 'cod') {
  const lines = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return null;
      const variant = product.variants.find((v) => v.id === item.variantId) || product.variants[0];
      return { ...item, product, variant, lineTotal: product.price * item.qty };
    })
    .filter(Boolean) as Array<{
      productId: string;
      variantId: string;
      qty: number;
      product: Product;
      variant: Product['variants'][0];
      lineTotal: number;
    }>;

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const delivery =
    subtotal === 0 ? 0 : subtotal >= CONFIG.freeDeliveryAbove ? 0 : CONFIG.flatDeliveryCharge;
  const upiDiscount = subtotal > 0 && paymentMethod === 'upi' ? CONFIG.upiDiscount : 0;
  const total = Math.max(0, subtotal + delivery - upiDiscount);
  return { lines, subtotal, delivery, upiDiscount, total };
}
