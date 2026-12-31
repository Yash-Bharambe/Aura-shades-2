import { Router } from 'express';
import { config } from '../config.js';
import { db } from '../data/db.js';
import { signToken } from '../middleware/auth.js';
import { sendSmsOtp } from '../services/messaging.js';

const router = Router();

// Customer mobile OTP send
router.post('/otp/send', async (req, res) => {
  const mobile = String(req.body?.mobile || '').trim();
  if (mobile !== '0000000000' && !/^[6-9]\d{9}$/.test(mobile)) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number' });
  }
  const code = String(Math.floor(1000 + Math.random() * 9000));
  db.setOtp(mobile, code, Date.now() + 5 * 60 * 1000);
  const sent = await sendSmsOtp(mobile, code);
  return res.json({
    ok: true,
    ...(sent.mode === 'mock' ? { demoCode: code } : {}),
  });
});

// Customer mobile OTP verify
router.post('/otp/verify', (req, res) => {
  const mobile = String(req.body?.mobile || '').trim();
  const code = String(req.body?.code || '').trim();
  const record = db.getOtp(mobile);
  if (!record || record.code !== code || record.expiresAt < Date.now()) {
    return res.status(400).json({ ok: false, error: 'Invalid or expired OTP' });
  }
  db.clearOtp(mobile);
  const token = signToken({ sub: mobile, mobile, role: 'customer' });
  return res.json({ ok: true, token, user: { mobile, role: 'customer' } });
});

// Admin login
router.post('/staff/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!config.admin.email || !config.admin.password) {
    return res.status(503).json({ ok: false, error: 'Admin authentication is not configured' });
  }
  if (email !== config.admin.email.toLowerCase() || password !== config.admin.password) {
    return res.status(401).json({ ok: false, error: 'Invalid credentials' });
  }

  const token = signToken({ sub: email, email, role: 'admin' });
  return res.json({ ok: true, token, user: { email, role: 'admin' } });
});

export default router;
