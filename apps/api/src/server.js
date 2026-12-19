import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import productsRouter from './routes/products.js';
import ordersRouter from './routes/orders.js';
import paymentsRouter, { razorpayWebhookHandler } from './routes/payments.js';
import shippingRouter from './routes/shipping.js';
import authRouter from './routes/auth.js';

const app = express();

app.use(
  cors({
    origin: config.corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  })
);

// Razorpay webhook MUST receive raw body before express.json()
app.post(
  '/v1/payments/razorpay/webhook',
  express.raw({ type: 'application/json' }),
  razorpayWebhookHandler
);

app.use(express.json({ limit: '1mb' }));

// Health check for hosting platforms (Render / Railway / Azure App Service)
app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'aura-shades-api', time: new Date().toISOString() });
});

app.use('/v1/products', productsRouter);
app.use('/v1/orders', ordersRouter);
app.use('/v1/payments', paymentsRouter);
app.use('/v1/shipping', shippingRouter);
app.use('/v1/auth', authRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.listen(config.port, () => {
  console.log(`Aura Shades API running on http://localhost:${config.port}`);
});
