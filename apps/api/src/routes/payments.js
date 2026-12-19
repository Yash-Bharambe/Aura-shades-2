import { Router } from 'express';
import { db } from '../data/db.js';
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  verifyWebhookSignature,
} from '../services/razorpay.js';

const router = Router();

router.post('/razorpay/order', async (req, res) => {
  try {
    const { amount, receipt } = req.body || {};
    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid amount is required' });
    }
    const order = await createRazorpayOrder({
      amountInRupees: Number(amount),
      receipt: receipt || `rcpt_${Date.now()}`,
    });
    return res.json({ ok: true, order });
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
});

router.post('/razorpay/verify', (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, localOrderId } = req.body || {};
  const valid = verifyRazorpaySignature({
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    signature: razorpay_signature,
  });
  if (!valid) {
    return res.status(400).json({ ok: false, error: 'Invalid payment signature' });
  }
  if (localOrderId) {
    db.updateOrder(localOrderId, {
      paymentStatus: 'Payment Successful',
      paymentId: razorpay_payment_id || `pay_mock_${Date.now().toString().slice(-6)}`,
    });
  }
  return res.json({ ok: true, status: 'Payment Successful', paymentId: razorpay_payment_id });
});

/**
 * Raw-body webhook handler (mounted with express.raw in server.js)
 */
export function razorpayWebhookHandler(req, res) {
  const sig = req.headers['x-razorpay-signature'];
  if (!verifyWebhookSignature(req.body, sig)) {
    return res.status(400).json({ error: 'Invalid webhook signature' });
  }
  const event = JSON.parse(req.body.toString('utf-8'));
  if (event.event === 'payment.captured') {
    const payment = event.payload?.payment?.entity;
    const localId = payment?.notes?.localOrderId;
    if (localId) {
      db.updateOrder(localId, {
        paymentStatus: 'Payment Successful',
        paymentId: payment.id,
      });
    }
  }
  return res.json({ received: true });
}

export default router;
