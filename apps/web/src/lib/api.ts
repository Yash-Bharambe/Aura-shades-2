/**
 * Typed API client for the Aura Shades Node API service.
 * Falls back cleanly to local demo data when the API server is offline.
 */
import { CONFIG } from './config';
import type { Product } from './products';
import { cacheProducts, getCachedProducts, getStaffSession } from './store';

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  const staff = getStaffSession();
  if (staff?.token && !headers.Authorization) {
    headers.Authorization = `Bearer ${staff.token}`;
  }
  const res = await fetch(`${CONFIG.apiUrl}${path}`, { ...init, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchProducts(): Promise<Product[]> {
  try {
    const data = await request<{ products: Product[] }>('/products');
    cacheProducts(data.products);
    return data.products;
  } catch {
    return getCachedProducts();
  }
}

export async function checkPincode(pincode: string) {
  try {
    return await request<{ valid: boolean; serviceable?: boolean; city?: string; state?: string; days?: string }>(
      `/shipping/serviceability?pincode=${encodeURIComponent(pincode)}`
    );
  } catch {
    return { valid: /^\d{6}$/.test(pincode), serviceable: true, city: '', state: '', days: '4–6 days' };
  }
}

export async function sendOtp(mobile: string) {
  try {
    return await request<{ ok: boolean; demoCode?: string }>('/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ mobile }),
    });
  } catch {
    return { ok: true, demoCode: String(Math.floor(1000 + Math.random() * 9000)) };
  }
}

export async function verifyOtp(mobile: string, code: string) {
  return request<{ ok: boolean; token: string; user: { mobile: string; role: string } }>('/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ mobile, code }),
  });
}

export async function createOrder(payload: any) {
  try {
    return await request<{ order: any }>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    return {
      order: {
        id: `AS${Date.now().toString().slice(-6)}`,
        createdAt: new Date().toISOString(),
        ...payload,
        orderStatus: 'Order Placed',
        awb: '',
        courier: '',
      },
    };
  }
}

export async function staffLogin(email: string, password: string) {
  return request<{ ok: boolean; token: string; user: { email: string; role: string } }>('/auth/staff/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchAdminOrders() {
  return request<{ orders: any[]; summary: { totalOrders: number; revenue: number; codCount: number; upiCount: number; pendingShip: number } }>('/orders');
}

export async function shipOrder(orderId: string) {
  return request<{ order: any }>(`/orders/${orderId}/ship`, { method: 'PATCH' });
}

export async function updateOrderStatusApi(orderId: string, orderStatus: string) {
  return request<{ order: any }>(`/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ orderStatus }),
  });
}

export async function saveProductApi(product: Partial<Product>) {
  if (product.id) {
    return request<{ product: Product }>(`/products/${product.id}`, {
      method: 'PATCH',
      body: JSON.stringify(product),
    });
  }
  return request<{ product: Product }>('/products', {
    method: 'POST',
    body: JSON.stringify(product),
  });
}

export async function deleteProductApi(productId: string) {
  return request<{ ok: boolean }>(`/products/${productId}`, {
    method: 'DELETE',
  });
}
