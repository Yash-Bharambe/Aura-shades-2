import { Router } from 'express';
import { config } from '../config.js';
import { db } from '../data/db.js';
import { requireRole } from '../middleware/auth.js';
import { createShipment } from '../services/shiprocket.js';
import { sendWhatsAppOrderUpdate } from '../services/messaging.js';

const router = Router();

function computeTotals(items, paymentMethod) {
  const products = db.getProducts();
  const lines = [];
  let subtotal = 0;

  for (const item of items || []) {
    const product = products.find((p) => p.id === item.productId);
    if (!product || !product.inStock) {
      throw new Error(`Product unavailable: ${item.productId}`);
    }
    const qty = Math.max(1, Math.min(10, Number(item.qty || 1)));
    const lineTotal = product.price * qty;
    subtotal += lineTotal;
    lines.push({
      productId: product.id,
      nameEn: product.nameEn,
      nameHi: product.nameHi,
      variantLabel: item.variantLabel || product.variants[0]?.labelEn || 'Standard',
      qty,
      price: product.price,
      image: product.image,
    });
  }

  const delivery = subtotal >= config.pricing.freeDeliveryAbove ? 0 : config.pricing.flatDeliveryCharge;
  const upiDiscount = paymentMethod === 'upi' ? config.pricing.upiDiscount : 0;
  const total = Math.max(0, subtotal + delivery - upiDiscount);

  return { lines, subtotal, delivery, upiDiscount, total };
}

// Public order creation (server recalculates prices so totals cannot be tampered with)
router.post('/', async (req, res) => {
  try {
    const { customer, address, items, paymentMethod = 'cod', paymentStatus, paymentId } = req.body || {};
    if (!customer?.name || !customer?.mobile || !address?.pincode || !items?.length) {
      return res.status(400).json({ error: 'Missing required order fields' });
    }
    const method = paymentMethod === 'upi' ? 'upi' : 'cod';
    const totals = computeTotals(items, method);
    const id = `AS${Date.now().toString().slice(-6)}`;

    const order = db.createOrder({
      id,
      createdAt: new Date().toISOString(),
      customer: { name: String(customer.name).trim(), mobile: String(customer.mobile).trim() },
      address,
      items: totals.lines,
      paymentMethod: method,
      paymentStatus: paymentStatus || (method === 'cod' ? 'COD Verified (Pending Collection)' : 'Payment Pending'),
      paymentId: paymentId || '',
      orderStatus: 'Order Placed',
      subtotal: totals.subtotal,
      delivery: totals.delivery,
      upiDiscount: totals.upiDiscount,
      total: totals.total,
      awb: '',
      courier: '',
    });

    await sendWhatsAppOrderUpdate(
      order.customer.mobile,
      `Aura Shades: Order ${order.id} confirmed for ₹${order.total} (${order.paymentMethod.toUpperCase()}).`
    );

    return res.status(201).json({ order });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// Admin only: list all orders + KPI summary
router.get('/', requireRole('admin'), (_req, res) => {
  const orders = db.getOrders();
  const revenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
  const codCount = orders.filter((o) => o.paymentMethod === 'cod').length;
  const upiCount = orders.filter((o) => o.paymentMethod === 'upi').length;
  const pendingShip = orders.filter((o) => !o.awb).length;
  res.json({
    orders,
    summary: { totalOrders: orders.length, revenue, codCount, upiCount, pendingShip },
  });
});

// Track a specific order (for customer order history)
router.get('/:id', (req, res) => {
  const order = db.getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  return res.json({ order });
});

// Admin only: update order status
const ALLOWED_STATUSES = [
  'Order Placed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

router.patch('/:id/status', requireRole('admin'), (req, res) => {
  const order = db.getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const nextStatus = String(req.body?.orderStatus || '');
  if (!ALLOWED_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid order status' });
  }
  const updated = db.updateOrder(order.id, { orderStatus: nextStatus });
  return res.json({ order: updated });
});

// Admin only: create Shiprocket shipment
router.patch('/:id/ship', requireRole('admin'), async (req, res) => {
  const order = db.getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const ship = await createShipment(order);
  const updated = db.updateOrder(order.id, {
    awb: ship.awb,
    courier: ship.courier,
    orderStatus: ship.status,
  });
  await sendWhatsAppOrderUpdate(
    order.customer.mobile,
    `Aura Shades: Order ${order.id} shipped via ${ship.courier}. AWB: ${ship.awb}`
  );
  return res.json({ order: updated });
});

export default router;
