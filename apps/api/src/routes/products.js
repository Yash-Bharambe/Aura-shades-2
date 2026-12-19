import { Router } from 'express';
import { db } from '../data/db.js';
import { requireRole } from '../middleware/auth.js';
import { resolveImageUrl } from '../services/azure-storage.js';

const router = Router();

function formatProduct(p) {
  return {
    ...p,
    image: resolveImageUrl(p.image),
    gallery: (p.gallery || [p.image]).map(resolveImageUrl),
  };
}

// Public catalogue read
router.get('/', (_req, res) => {
  res.json({ products: db.getProducts().map(formatProduct) });
});

router.get('/:id', (req, res) => {
  const item = db.getProduct(req.params.id);
  if (!item) return res.status(404).json({ error: 'Product not found' });
  return res.json({ product: formatProduct(item) });
});

// Admin: create or update product listing / stock
router.post('/', requireRole('admin'), (req, res) => {
  const body = req.body || {};
  if (!body.nameEn || !body.price) {
    return res.status(400).json({ error: 'nameEn and price are required' });
  }
  const id = body.id || `as-${Date.now().toString().slice(-6)}`;
  const saved = db.saveProduct({
    id,
    slug: body.slug || id,
    nameEn: String(body.nameEn).trim(),
    nameHi: String(body.nameHi || body.nameEn).trim(),
    category: body.category || 'wayfarer',
    shape: body.shape || 'Wayfarer',
    price: Number(body.price),
    mrp: Number(body.mrp || body.price),
    inStock: body.inStock !== false,
    stockCount: Number(body.stockCount ?? 10),
    featured: Boolean(body.featured),
    isNew: body.isNew !== false,
    codAvailable: body.codAvailable !== false,
    upiOffer: body.upiOffer !== false,
    image: body.image || '/images/tortoise-wayfarer.png',
    gallery: body.gallery || [body.image || '/images/tortoise-wayfarer.png'],
    frameColorEn: body.frameColorEn || 'Black',
    frameColorHi: body.frameColorHi || 'ब्लैक',
    lensColorEn: body.lensColorEn || 'Smoke UV400',
    lensColorHi: body.lensColorHi || 'स्मोक UV400',
    uvRating: body.uvRating || 'UV400',
    fitEn: body.fitEn || 'Medium (Unisex)',
    fitHi: body.fitHi || 'मीडियम (यूनिसेक्स)',
    descEn: body.descEn || '',
    descHi: body.descHi || '',
    variants: body.variants || [
      { id: 'v1', labelEn: body.frameColorEn || 'Default', labelHi: body.frameColorHi || 'डिफ़ॉल्ट', hex: '#1F1B17', image: body.image || '/images/tortoise-wayfarer.png' },
    ],
    reviews: body.reviews || [],
  });
  return res.status(201).json({ product: formatProduct(saved) });
});

router.patch('/:id', requireRole('admin'), (req, res) => {
  const existing = db.getProduct(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });
  const updated = db.saveProduct({ ...existing, ...req.body, id: existing.id });
  return res.json({ product: formatProduct(updated) });
});

// Admin only: delete product
router.delete('/:id', requireRole('admin'), (req, res) => {
  db.deleteProduct(req.params.id);
  return res.json({ ok: true });
});

export default router;
