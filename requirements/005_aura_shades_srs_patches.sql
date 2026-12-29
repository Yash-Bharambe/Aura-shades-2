-- Aura Shades migration 005: SRS schema patches.
-- Run once, after aura_shades_postgresql_consolidated_v3.sql, on a NEW database.
-- Tested on PostgreSQL 16 together with the v3 file.
BEGIN;
-- PATCH-01 providers
ALTER TABLE payments DROP CONSTRAINT chk_payment_gateway,
  ADD CONSTRAINT chk_payment_gateway CHECK (gateway IN ('razorpay','cod'));
ALTER TABLE refunds DROP CONSTRAINT chk_refund_gateway,
  ADD CONSTRAINT chk_refund_gateway CHECK (gateway IN ('razorpay','cod'));
ALTER TABLE webhook_events DROP CONSTRAINT chk_webhook_source,
  ADD CONSTRAINT chk_webhook_source CHECK (source IN ('razorpay','shiprocket'));

-- PATCH-02 identity, OTP, sessions
ALTER TABLE customers ADD COLUMN password_hash TEXT NOT NULL,
  ADD COLUMN mobile_verified_at TIMESTAMPTZ, ADD COLUMN email_verified_at TIMESTAMPTZ,
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE, ADD COLUMN anonymized_at TIMESTAMPTZ;
ALTER TABLE customers ALTER COLUMN mobile DROP NOT NULL,
  ADD CONSTRAINT chk_customer_mobile_presence CHECK (mobile IS NOT NULL OR anonymized_at IS NOT NULL);
UPDATE admin_users SET role = 'admin';
ALTER TABLE admin_users DROP CONSTRAINT chk_admin_role,
  ADD CONSTRAINT chk_admin_role CHECK (role = 'admin');
DELETE FROM otp_challenges;
ALTER TABLE otp_challenges DROP CONSTRAINT chk_otp_attempts, DROP COLUMN mobile,
  ADD COLUMN target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('mobile','email')),
  ADD COLUMN target_value VARCHAR(254) NOT NULL,
  ADD COLUMN purpose VARCHAR(20) NOT NULL CHECK (purpose IN
    ('signup_mobile','signup_email','login','cod_verify','password_reset')),
  ADD COLUMN reference_id UUID, ADD COLUMN invalidated_at TIMESTAMPTZ,
  ADD CONSTRAINT chk_otp_attempts CHECK (attempt_count >= 0);
CREATE UNIQUE INDEX uq_otp_live ON otp_challenges (target_type, target_value, purpose)
  WHERE consumed_at IS NULL AND invalidated_at IS NULL;
CREATE TABLE sessions (
  session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  principal_type VARCHAR(10) NOT NULL CHECK (principal_type IN ('customer','admin')),
  principal_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ);
CREATE INDEX idx_sessions_principal ON sessions (principal_type, principal_id) WHERE revoked_at IS NULL;
CREATE TABLE rate_limits (
  bucket_key TEXT NOT NULL, window_start TIMESTAMPTZ NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (bucket_key, window_start));
CREATE TABLE idempotency_keys (
  scope VARCHAR(80) NOT NULL, idempotency_key UUID NOT NULL,
  request_hash TEXT NOT NULL, response_status SMALLINT, response_body JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (scope, idempotency_key));

-- PATCH-03 catalog
CREATE TABLE categories (
  category_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(180) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en VARCHAR(100) NOT NULL, name_hi VARCHAR(100),
  sort_order SMALLINT NOT NULL DEFAULT 1, is_active BOOLEAN NOT NULL DEFAULT TRUE);
CREATE TABLE product_categories (
  product_id UUID NOT NULL REFERENCES products ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES categories ON DELETE CASCADE,
  PRIMARY KEY (product_id, category_id));
CREATE TABLE banners (
  banner_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en VARCHAR(150) NOT NULL, title_hi VARCHAR(150),
  image_url TEXT NOT NULL, image_url_hi TEXT, link_url TEXT,
  sort_order SMALLINT NOT NULL DEFAULT 1, is_active BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ);
ALTER TABLE product_variant_images
  ADD COLUMN media_type VARCHAR(10) NOT NULL DEFAULT 'image' CHECK (media_type IN ('image','video')),
  ADD COLUMN thumbnail_url TEXT, ADD COLUMN duration_seconds INTEGER CHECK (duration_seconds > 0),
  ADD CONSTRAINT chk_primary_is_image CHECK (NOT is_primary OR media_type = 'image');

-- PATCH-04 reviews and audit
ALTER TABLE product_reviews DROP CONSTRAINT chk_review_helpful_count, DROP COLUMN helpful_count,
  ALTER COLUMN moderation_status SET DEFAULT 'approved',
  ALTER COLUMN moderated_at SET DEFAULT NOW();
ALTER TABLE audit_logs DROP CONSTRAINT chk_audit_action,
  ADD CONSTRAINT chk_audit_action CHECK (action IN
    ('create','update','approve','reject','refund','restock','delete'));

-- PATCH-05 pricing and order snapshots
ALTER TABLE coupons ADD COLUMN is_auto_prepaid BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX uq_one_active_prepaid_coupon ON coupons (is_auto_prepaid)
  WHERE is_auto_prepaid AND is_active;
ALTER TABLE orders
  ADD COLUMN prepaid_coupon_id UUID REFERENCES coupons ON DELETE RESTRICT,
  ADD COLUMN prepaid_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (prepaid_discount_amount >= 0),
  ADD COLUMN cod_fee_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (cod_fee_amount >= 0),
  ADD COLUMN locale VARCHAR(10) NOT NULL DEFAULT 'en' CHECK (locale IN ('en','hi')),
  DROP CONSTRAINT chk_order_total,
  ADD CONSTRAINT chk_order_total CHECK (ABS(total_amount -
    (subtotal_amount - discount_amount + shipping_fee + cod_fee_amount + tax_amount)) <= 0.05);
ALTER TABLE order_items ADD COLUMN hsn_code_snapshot VARCHAR(8) NOT NULL DEFAULT '9004';
CREATE SEQUENCE order_number_seq;

-- PATCH-06 zero-rupee exchange orders
ALTER TABLE orders
  ADD COLUMN order_type VARCHAR(20) NOT NULL DEFAULT 'standard' CHECK (order_type IN ('standard','exchange')),
  ADD COLUMN parent_return_id UUID REFERENCES return_requests ON DELETE RESTRICT,
  DROP CONSTRAINT chk_order_payment_status,
  ADD CONSTRAINT chk_order_payment_status CHECK (payment_status IN
    ('pending','paid','failed','refunded','partially_refunded','not_required')),
  ADD CONSTRAINT chk_order_exchange CHECK (
    (order_type = 'standard' AND parent_return_id IS NULL AND payment_status <> 'not_required')
    OR (order_type = 'exchange' AND parent_return_id IS NOT NULL
        AND total_amount = 0 AND payment_status = 'not_required'));
CREATE UNIQUE INDEX uq_exchange_per_return ON orders (parent_return_id) WHERE parent_return_id IS NOT NULL;

-- PATCH-07 shipments
ALTER TABLE shipments ADD COLUMN provider_order_id VARCHAR(100),
  ADD COLUMN provider_shipment_id VARCHAR(100),
  DROP CONSTRAINT chk_shipment_status,
  ADD CONSTRAINT chk_shipment_status CHECK (shipment_status IN
    ('pending','packed','picked_up','in_transit','out_for_delivery','delivered',
     'rto_initiated','rto_delivered','cancelled'));
CREATE UNIQUE INDEX uq_live_shipment_per_order ON shipments (order_id) WHERE shipment_status <> 'cancelled';

-- PATCH-08 refund approval and payout
ALTER TABLE refunds ADD COLUMN approved_at TIMESTAMPTZ,
  ADD COLUMN payout_details JSONB,
  ADD COLUMN payout_status VARCHAR(20) NOT NULL DEFAULT 'not_required'
    CHECK (payout_status IN ('not_required','awaiting_details','ready','paid'));
CREATE UNIQUE INDEX uq_live_refund_per_return ON refunds (return_id)
  WHERE return_id IS NOT NULL AND status <> 'failed';

-- PATCH-09 settings
CREATE TABLE app_settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  setting_value JSONB NOT NULL,
  updated_by_admin_id UUID REFERENCES admin_users ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
INSERT INTO app_settings (setting_key, setting_value) VALUES
  ('auto_approve_refunds','false'), ('refund_auto_approve_hours','24'),
  ('cod_max_order_value','5000'), ('cod_handling_fee','0'),
  ('order_expiry_minutes','15'), ('return_window_days','7'), ('fallback_shipping_fee','0');

-- PATCH-10 notification log (append-only)
CREATE TABLE notification_logs (
  notification_log_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL,
  channel VARCHAR(10) NOT NULL CHECK (channel IN ('whatsapp','sms','email')),
  template_name VARCHAR(80) NOT NULL,
  locale VARCHAR(10) NOT NULL CHECK (locale IN ('en','hi')),
  recipient_hash_or_mobile VARCHAR(128) NOT NULL,
  provider VARCHAR(40) NOT NULL, provider_message_id VARCHAR(200),
  status VARCHAR(20) NOT NULL CHECK (status IN ('queued','sent','delivered','read','failed')),
  attempt_count SMALLINT NOT NULL DEFAULT 0, error_message TEXT,
  reference_type VARCHAR(30), reference_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE UNIQUE INDEX uq_notification_once ON notification_logs
  (channel, template_name, reference_type, reference_id) WHERE status = 'queued';
CREATE INDEX idx_notification_provider ON notification_logs (provider, provider_message_id);

-- PATCH-11 GST documents
CREATE TABLE invoice_counters (series VARCHAR(12) PRIMARY KEY, last_number INTEGER NOT NULL);
CREATE TABLE invoices (
  invoice_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders ON DELETE RESTRICT,
  refund_id UUID REFERENCES refunds ON DELETE RESTRICT,
  document_type VARCHAR(12) NOT NULL CHECK (document_type IN ('invoice','credit_note')),
  invoice_number VARCHAR(16) NOT NULL UNIQUE,
  blob_path TEXT, issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE UNIQUE INDEX uq_one_invoice_per_order ON invoices (order_id) WHERE document_type = 'invoice';

-- PATCH-12 a released or committed reservation can never be silently "re-reserved"
ALTER FUNCTION reserve_stock_for_order(UUID,UUID,UUID,INTEGER) RENAME TO reserve_stock_for_order_v3;
CREATE FUNCTION reserve_stock_for_order(p_order_id UUID, p_warehouse_id UUID,
  p_product_variant_id UUID, p_quantity INTEGER) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM orders WHERE order_id = p_order_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM stock_movements WHERE reference_type = 'order'
      AND reference_id = p_order_id AND warehouse_id = p_warehouse_id
      AND product_variant_id = p_product_variant_id
      AND movement_type IN ('order_release','order_commit')) THEN
    RAISE EXCEPTION 'reservation for order % is already closed', p_order_id;
  END IF;
  RETURN reserve_stock_for_order_v3(p_order_id, p_warehouse_id, p_product_variant_id, p_quantity);
END $$;
-- PATCH-13 method is unknown until Razorpay reports it
ALTER TABLE payments ALTER COLUMN payment_method_detail DROP NOT NULL,
  ADD CONSTRAINT chk_payment_detail_known CHECK (status NOT IN ('authorized','captured') OR payment_method_detail IS NOT NULL);
-- PATCH-14 one restock per source, variant and warehouse
CREATE UNIQUE INDEX uq_stock_restock_once ON stock_movements
  (movement_type, reference_type, reference_id, warehouse_id, product_variant_id)
  WHERE movement_type IN ('rto_restock','return_restock') AND reference_id IS NOT NULL;
COMMIT;
