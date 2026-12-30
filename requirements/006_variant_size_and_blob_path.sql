-- Aura Shades migration 006: per-variant size, Azure blob path & admin list indexes.
-- Safe additive migration: preserves all existing products, variants, images, and orders.
BEGIN;

-- 1. Add per-variant size and backfill from parent product size
ALTER TABLE product_variants
  ADD COLUMN IF NOT EXISTS size VARCHAR(30);

UPDATE product_variants pv
SET size = COALESCE(NULLIF(BTRIM(p.size), ''), 'medium')
FROM products p
WHERE p.product_id = pv.product_id
  AND pv.size IS NULL;

-- 2. Track the storage-relative path per image for cleanup or future storage migration
ALTER TABLE product_variant_images
  ADD COLUMN IF NOT EXISTS blob_path TEXT;

-- 3. Indexes for admin products list search & filtering
CREATE INDEX IF NOT EXISTS idx_products_brand_lower
  ON products (LOWER(brand));
CREATE INDEX IF NOT EXISTS idx_products_frame_type
  ON products (frame_type);
CREATE INDEX IF NOT EXISTS idx_variants_sku_lower
  ON product_variants (LOWER(sku));

COMMIT;
