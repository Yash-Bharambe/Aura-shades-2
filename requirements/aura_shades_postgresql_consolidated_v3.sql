-- AURA SHADES — CONSOLIDATED POSTGRESQL INSTALLATION
-- Based on the supplied as db.docx.
-- Target: PostgreSQL 15+
--
-- IMPORTANT:
-- 1) Run on a NEW/EMPTY database. This is a consolidated installation, not
--    a safe in-place upgrade for an existing production database.
-- 2) The original document placed the reviews migration BEFORE the base
--    schema. This file corrects that order.
-- 3) Review and review-photo tables are included below.
-- 4) Payment gateways are intentionally Razorpay/Cashfree/COD for the India launch;
--    add Stripe only if the application actually integrates it.
-- 4) This script does not replace application-level authorization, payment
--    gateway signature verification, or concurrency/integration testing.
--


-- AURA SHADES E-COMMERCE DATABASE
-- PostgreSQL 15+
-- Total tables: 22
-- ============================================================
begin;
create extension IF not exists pgcrypto;
-- ============================================================
-- COMMON FUNCTION: AUTOMATIC UPDATED_AT
-- ============================================================
create or replace function set_updated_at () RETURNS TRIGGER as $$
BEGIN
NEW.updated_at = NOW();
RETURN NEW;
END;
$$ LANGUAGE plpgsql;
-- ============================================================
-- 1. CUSTOMERS
-- ============================================================
create table customers (
customer_id UUID primary key default gen_random_uuid (),
mobile VARCHAR(10) not null unique,
email VARCHAR(254),
name VARCHAR(100) not null,
referral_source VARCHAR(50),
whatsapp_opt_in_at TIMESTAMPTZ,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint chk_customer_mobile check (mobile ~ '^[6-9][0-9]{9}$'),
constraint chk_customer_email check (
email is null
or BTRIM(email) <> ''
),
constraint chk_customer_name check (BTRIM(name) <> '')
);
create unique INDEX uq_customers_email_lower on customers (LOWER(email))
where
email is not null;
-- ============================================================
-- 2. OTP_CHALLENGES
-- ============================================================
create table otp_challenges (
otp_id UUID primary key default gen_random_uuid (),
mobile VARCHAR(10) not null,
code_hash TEXT not null,
expires_at TIMESTAMPTZ not null,
consumed_at TIMESTAMPTZ,
attempt_count SMALLINT not null default 0,
created_at TIMESTAMPTZ not null default NOW(),
constraint chk_otp_mobile check (mobile ~ '^[6-9][0-9]{9}$'),
constraint chk_otp_attempts check (attempt_count between 0 and 5),
constraint chk_otp_hash check (BTRIM(code_hash) <> '')
);
create index idx_otp_mobile_created on otp_challenges (mobile, created_at desc);
-- ============================================================
-- 3. CUSTOMER_ADDRESSES
-- ============================================================
create table customer_addresses (
customer_address_id UUID primary key default gen_random_uuid (),
customer_id UUID not null,
label VARCHAR(30),
recipient VARCHAR(100) not null,
mobile VARCHAR(10) not null,
line_1 VARCHAR(255) not null,
line_2 VARCHAR(255),
landmark VARCHAR(150),
city VARCHAR(100) not null,
state VARCHAR(100) not null,
pincode VARCHAR(6) not null,
is_default BOOLEAN not null default false,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint fk_address_customer foreign KEY (customer_id) references customers (customer_id) on delete CASCADE,
constraint chk_address_mobile check (mobile ~ '^[6-9][0-9]{9}$'),
constraint chk_address_pincode check (pincode ~ '^[1-9][0-9]{5}$'),
constraint chk_address_recipient check (BTRIM(recipient) <> ''),
constraint chk_address_line1 check (BTRIM(line_1) <> '')
);
create index idx_addresses_customer on customer_addresses (customer_id);
create unique INDEX uq_customer_default_address on customer_addresses (customer_id)
where
is_default = true;
-- ============================================================
-- 4. ADMIN_USERS
-- ============================================================
create table admin_users (
admin_id UUID primary key default gen_random_uuid (),
email VARCHAR(254) not null,
password_hash TEXT not null,
display_name VARCHAR(100),
role VARCHAR(20) not null,
is_active BOOLEAN not null default true,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint chk_admin_role check (role in ('owner', 'ops', 'support')),
constraint chk_admin_email check (BTRIM(email) <> ''),
constraint chk_admin_password check (BTRIM(password_hash) <> '')
);
create unique INDEX uq_admin_email_lower on admin_users (LOWER(email));
-- ============================================================
-- 5. PRODUCTS
-- ============================================================
create table products (
product_id UUID primary key default gen_random_uuid (),
slug VARCHAR(180) not null unique,
status VARCHAR(20) not null default 'draft',
name_en VARCHAR(150) not null,
name_hi VARCHAR(150),
description_en TEXT,
description_hi TEXT,
gender VARCHAR(30),
frame_type VARCHAR(50),
size VARCHAR(30),
material VARCHAR(80),
lens_style VARCHAR(50),
rim_type VARCHAR(50),
polarized BOOLEAN not null default false,
brand VARCHAR(100),
hsn_code VARCHAR(8) not null default '9004',
gst_rate NUMERIC(5, 2) not null default 18.00,
price NUMERIC(12, 2) not null,
mrp NUMERIC(12, 2) not null,
is_featured BOOLEAN not null default false,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint chk_product_status check (status in ('draft', 'active', 'archived')),
constraint chk_product_price check (price > 0),
constraint chk_product_mrp check (mrp >= price),
constraint chk_product_gst check (gst_rate between 0 and 100),
constraint chk_product_name check (BTRIM(name_en) <> ''),
constraint chk_product_slug check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
constraint chk_product_hsn check (hsn_code ~ '^[0-9]{4,8}$')
);
create index idx_products_status on products (status);
create index idx_products_featured on products (is_featured)
where
is_featured = true;
-- ============================================================
-- 6. PRODUCT_VARIANTS
-- ============================================================
create table product_variants (
product_variant_id UUID primary key default gen_random_uuid (),
product_id UUID not null,
sku VARCHAR(80) not null unique,
model_num VARCHAR(80),
variant_label VARCHAR(120) not null,
frame_color_en VARCHAR(60),
frame_color_hi VARCHAR(60),
lens_color_en VARCHAR(60),
lens_color_hi VARCHAR(60),
price_override NUMERIC(12, 2),
mrp_override NUMERIC(12, 2),
is_available BOOLEAN not null default true,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint fk_variant_product foreign KEY (product_id) references products (product_id) on delete CASCADE,
constraint chk_variant_price check (
price_override is null
or price_override > 0
),
constraint chk_variant_mrp check (
mrp_override is null
or mrp_override > 0
),
constraint chk_variant_override_pair check (
(
price_override is null
and mrp_override is null
)
or (
price_override is not null
and mrp_override is not null
)
),
constraint chk_variant_override_mrp check (
price_override is null
or mrp_override >= price_override
),
constraint chk_variant_label check (BTRIM(variant_label) <> '')
);
create index idx_variants_product on product_variants (product_id);
create index idx_variants_available on product_variants (product_id, is_available);
-- ============================================================
-- 7. PRODUCT_VARIANT_IMAGES
-- ============================================================
create table product_variant_images (
image_id UUID primary key default gen_random_uuid (),
product_variant_id UUID not null,
image_url TEXT not null,
alt_text VARCHAR(255),
sort_order SMALLINT not null default 1,
is_primary BOOLEAN not null default false,
created_at TIMESTAMPTZ not null default NOW(),
constraint fk_image_variant foreign KEY (product_variant_id) references product_variants (product_variant_id) on delete CASCADE,
constraint chk_image_sort check (sort_order > 0),
constraint chk_image_url check (BTRIM(image_url) <> '')
);
create unique INDEX uq_variant_image_sort on product_variant_images (product_variant_id, sort_order);
create unique INDEX uq_variant_primary_image on product_variant_images (product_variant_id)
where
is_primary = true;
create index idx_variant_images on product_variant_images (product_variant_id);
-- ============================================================
-- 8. WISHLIST_ENTRIES
-- ============================================================
create table wishlist_entries (
customer_id UUID not null,
product_variant_id UUID not null,
created_at TIMESTAMPTZ not null default NOW(),
primary key (customer_id, product_variant_id),
constraint fk_wishlist_customer foreign KEY (customer_id) references customers (customer_id) on delete CASCADE,
constraint fk_wishlist_variant foreign KEY (product_variant_id) references product_variants (product_variant_id) on delete CASCADE
);
create index idx_wishlist_variant on wishlist_entries (product_variant_id);
-- ============================================================
-- 9. WAREHOUSES
-- ============================================================
create table warehouses (
warehouse_id UUID primary key default gen_random_uuid (),
warehouse_code VARCHAR(30) not null unique,
warehouse_name VARCHAR(120) not null,
address VARCHAR(255) not null,
city VARCHAR(100) not null,
state VARCHAR(100) not null,
pincode VARCHAR(6) not null,
is_active BOOLEAN not null default true,
created_at TIMESTAMPTZ not null default NOW(),
constraint chk_warehouse_pincode check (pincode ~ '^[1-9][0-9]{5}$'),
constraint chk_warehouse_name check (BTRIM(warehouse_name) <> '')
);
-- ============================================================
-- 10. STOCK_INVENTORY
-- ============================================================
create table stock_inventory (
warehouse_id UUID not null,
product_variant_id UUID not null,
quantity_on_hand INTEGER not null default 0,
quantity_reserved INTEGER not null default 0,
reorder_level INTEGER not null default 5,
updated_at TIMESTAMPTZ not null default NOW(),
primary key (warehouse_id, product_variant_id),
constraint fk_stock_warehouse foreign KEY (warehouse_id) references warehouses (warehouse_id) on delete RESTRICT,
constraint fk_stock_variant foreign KEY (product_variant_id) references product_variants (product_variant_id) on delete RESTRICT,
constraint chk_stock_on_hand check (quantity_on_hand >= 0),
constraint chk_stock_reserved check (
quantity_reserved >= 0
and quantity_reserved <= quantity_on_hand
),
constraint chk_stock_reorder check (reorder_level >= 0)
);
create index idx_stock_variant on stock_inventory (product_variant_id);
create index idx_stock_low on stock_inventory (warehouse_id)
where
quantity_on_hand - quantity_reserved <= reorder_level;
-- ============================================================
-- 13. COUPONS
-- Created before carts because carts references coupons.
-- ============================================================
create table coupons (
coupon_id UUID primary key default gen_random_uuid (),
code VARCHAR(50) not null unique,
discount_type VARCHAR(20) not null,
discount_value NUMERIC(12, 2) not null,
max_discount_amount NUMERIC(12, 2),
min_order_value NUMERIC(12, 2) not null default 0,
usage_limit_total INTEGER,
usage_limit_per_customer INTEGER,
starts_at TIMESTAMPTZ not null default NOW(),
expires_at TIMESTAMPTZ,
is_active BOOLEAN not null default true,
created_at TIMESTAMPTZ not null default NOW(),
constraint chk_coupon_code check (code ~ '^[A-Z0-9_-]+$'),
constraint chk_coupon_type check (discount_type in ('percentage', 'flat')),
constraint chk_coupon_value check (
discount_value > 0
and (
(
discount_type = 'percentage'
and discount_value <= 100
)
or discount_type = 'flat'
)
),
constraint chk_coupon_max_discount check (
max_discount_amount is null
or max_discount_amount > 0
),
constraint chk_coupon_min_order check (min_order_value >= 0),
constraint chk_coupon_usage_total check (
usage_limit_total is null
or usage_limit_total > 0
),
constraint chk_coupon_usage_customer check (
usage_limit_per_customer is null
or usage_limit_per_customer > 0
),
constraint chk_coupon_dates check (
expires_at is null
or expires_at > starts_at
),
constraint chk_coupon_flat_cap check (
discount_type = 'percentage'
or max_discount_amount is null
)
);
create index idx_coupons_active on coupons (is_active, starts_at, expires_at);
-- ============================================================
-- 11. CARTS
-- ============================================================
create table carts (
cart_id UUID primary key default gen_random_uuid (),
customer_id UUID not null unique,
coupon_id UUID,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint fk_cart_customer foreign KEY (customer_id) references customers (customer_id) on delete CASCADE,
constraint fk_cart_coupon foreign KEY (coupon_id) references coupons (coupon_id) on delete set null
);
-- ============================================================
-- 12. CART_ITEMS
-- ============================================================
create table cart_items (
cart_id UUID not null,
product_variant_id UUID not null,
quantity INTEGER not null,
added_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
primary key (cart_id, product_variant_id),
constraint fk_cart_item_cart foreign KEY (cart_id) references carts (cart_id) on delete CASCADE,
constraint fk_cart_item_variant foreign KEY (product_variant_id) references product_variants (product_variant_id) on delete RESTRICT,
constraint chk_cart_quantity check (
quantity > 0
and quantity <= 100
)
);
create index idx_cart_items_variant on cart_items (product_variant_id);
-- ============================================================
-- 15. ORDERS
-- ============================================================
create table orders (
order_id UUID primary key default gen_random_uuid (),
order_number VARCHAR(40) not null unique,
customer_id UUID not null,
order_status VARCHAR(30) not null default 'pending_payment',
payment_method VARCHAR(20) not null,
payment_status VARCHAR(30) not null default 'pending',
subtotal_amount NUMERIC(12, 2) not null,
discount_amount NUMERIC(12, 2) not null default 0,
shipping_fee NUMERIC(12, 2) not null default 0,
tax_amount NUMERIC(12, 2) not null default 0,
cgst_amount NUMERIC(12, 2) not null default 0,
sgst_amount NUMERIC(12, 2) not null default 0,
igst_amount NUMERIC(12, 2) not null default 0,
total_amount NUMERIC(12, 2) not null,
shipping_address_snapshot JSONB not null,
dispatch_state_snapshot VARCHAR(100),
gst_type VARCHAR(20) not null,
placed_at TIMESTAMPTZ not null default NOW(),
-- Set by checkout when inventory is reserved; worker releases expired pending orders.
expires_at TIMESTAMPTZ,
updated_at TIMESTAMPTZ not null default NOW(),
constraint fk_order_customer foreign KEY (customer_id) references customers (customer_id) on delete RESTRICT,
constraint chk_order_status check (
order_status in (
'pending_payment',
'confirmed',
'packed',
'shipped',
'delivered',
'cancelled',
'returned'
)
),
constraint chk_order_payment_method check (payment_method in ('prepaid', 'cod')),
constraint chk_order_payment_status check (
payment_status in (
'pending',
'paid',
'failed',
'refunded',
'partially_refunded'
)
),
constraint chk_order_gst_type check (gst_type in ('intra_state', 'inter_state')),
constraint chk_order_amounts check (
subtotal_amount >= 0
and discount_amount >= 0
and shipping_fee >= 0
and tax_amount >= 0
and cgst_amount >= 0
and sgst_amount >= 0
and igst_amount >= 0
and total_amount >= 0
),
constraint chk_order_discount check (discount_amount <= subtotal_amount),
constraint chk_order_gst_split check (
(
gst_type = 'intra_state'
and cgst_amount + sgst_amount = tax_amount
and igst_amount = 0
)
or (
gst_type = 'inter_state'
and igst_amount = tax_amount
and cgst_amount = 0
and sgst_amount = 0
)
),
constraint chk_order_total check (
total_amount = subtotal_amount - discount_amount + shipping_fee + tax_amount
),
constraint chk_order_address_snapshot check (
jsonb_typeof(shipping_address_snapshot) = 'object'
)
);
create index idx_orders_customer on orders (customer_id, placed_at desc);
create index idx_orders_status on orders (order_status);
create index idx_orders_payment_status on orders (payment_status);
create index idx_orders_placed_at on orders (placed_at desc);
create index idx_orders_pending_expiry on orders (expires_at)
where order_status = 'pending_payment' and expires_at is not null;
-- ============================================================
-- 14. COUPON_REDEMPTIONS
-- ============================================================
create table coupon_redemptions (
redemption_id UUID primary key default gen_random_uuid (),
coupon_id UUID not null,
customer_id UUID not null,
order_id UUID not null unique,
discount_applied NUMERIC(12, 2) not null,
redeemed_at TIMESTAMPTZ not null default NOW(),
constraint fk_redemption_coupon foreign KEY (coupon_id) references coupons (coupon_id) on delete RESTRICT,
constraint fk_redemption_customer foreign KEY (customer_id) references customers (customer_id) on delete RESTRICT,
constraint fk_redemption_order foreign KEY (order_id) references orders (order_id) on delete RESTRICT,
constraint chk_redemption_discount check (discount_applied > 0)
);
create index idx_redemptions_coupon on coupon_redemptions (coupon_id);
create index idx_redemptions_customer_coupon on coupon_redemptions (customer_id, coupon_id);

-- Serialize coupon redemption checks on the coupon row so concurrent checkouts
-- cannot exceed total or per-customer limits. A redemption row represents a
-- consumed coupon; create it only when the order has successfully claimed it.
CREATE OR REPLACE FUNCTION enforce_coupon_redemption_limits()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_total_limit INTEGER;
    v_customer_limit INTEGER;
    v_is_active BOOLEAN;
    v_starts_at TIMESTAMPTZ;
    v_expires_at TIMESTAMPTZ;
    v_total_used BIGINT;
    v_customer_used BIGINT;
    v_order_customer UUID;
    v_order_coupon UUID;
BEGIN
    SELECT o.customer_id, o.coupon_id
      INTO v_order_customer, v_order_coupon
      FROM orders o
     WHERE o.order_id = NEW.order_id
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'order % does not exist for coupon redemption', NEW.order_id;
    END IF;
    IF v_order_customer <> NEW.customer_id OR v_order_coupon IS DISTINCT FROM NEW.coupon_id THEN
        RAISE EXCEPTION 'coupon redemption customer/coupon does not match its order';
    END IF;

    SELECT c.usage_limit_total, c.usage_limit_per_customer,
           c.is_active, c.starts_at, c.expires_at
      INTO v_total_limit, v_customer_limit, v_is_active, v_starts_at, v_expires_at
      FROM coupons c
     WHERE c.coupon_id = NEW.coupon_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'coupon % does not exist', NEW.coupon_id;
    END IF;

    IF NOT v_is_active OR v_starts_at > NOW()
       OR (v_expires_at IS NOT NULL AND v_expires_at <= NOW()) THEN
        RAISE EXCEPTION 'coupon is not currently active';
    END IF;

    SELECT COUNT(*)
      INTO v_total_used
      FROM coupon_redemptions cr
     WHERE cr.coupon_id = NEW.coupon_id
       AND cr.redemption_id IS DISTINCT FROM NEW.redemption_id;

    IF v_total_limit IS NOT NULL AND v_total_used >= v_total_limit THEN
        RAISE EXCEPTION 'coupon total usage limit reached';
    END IF;

    SELECT COUNT(*)
      INTO v_customer_used
      FROM coupon_redemptions cr
     WHERE cr.coupon_id = NEW.coupon_id
       AND cr.customer_id = NEW.customer_id
       AND cr.redemption_id IS DISTINCT FROM NEW.redemption_id;

    IF v_customer_limit IS NOT NULL AND v_customer_used >= v_customer_limit THEN
        RAISE EXCEPTION 'coupon per-customer usage limit reached';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_coupon_redemption_limits ON coupon_redemptions;
CREATE TRIGGER trg_coupon_redemption_limits
BEFORE INSERT OR UPDATE OF coupon_id, customer_id
ON coupon_redemptions
FOR EACH ROW
EXECUTE FUNCTION enforce_coupon_redemption_limits();
-- ============================================================
-- 16. ORDER_ITEMS
-- ============================================================
create table order_items (
order_item_id UUID primary key default gen_random_uuid (),
order_id UUID not null,
product_variant_id UUID,
sku_snapshot VARCHAR(80) not null,
product_name_snapshot VARCHAR(255) not null,
quantity INTEGER not null,
unit_mrp NUMERIC(12, 2) not null,
unit_price NUMERIC(12, 2) not null,
discount_share NUMERIC(12, 2) not null default 0,
gst_rate NUMERIC(5, 2) not null,
tax_amount NUMERIC(12, 2) not null,
line_total NUMERIC(12, 2) not null,
constraint fk_order_item_order foreign KEY (order_id) references orders (order_id) on delete RESTRICT,
constraint fk_order_item_variant foreign KEY (product_variant_id) references product_variants (product_variant_id) on delete set null,
constraint chk_order_item_quantity check (quantity > 0),
constraint chk_order_item_prices check (
unit_mrp > 0
and unit_price > 0
and unit_mrp >= unit_price
),
constraint chk_order_item_discount check (
discount_share >= 0
and discount_share <= unit_price * quantity
),
constraint chk_order_item_gst check (gst_rate between 0 and 100),
constraint chk_order_item_tax check (tax_amount >= 0),
constraint chk_order_item_total check (line_total >= 0),
constraint chk_order_item_name check (BTRIM(product_name_snapshot) <> '')
);
create index idx_order_items_order on order_items (order_id);
create index idx_order_items_variant on order_items (product_variant_id);
-- ============================================================
-- 17. PAYMENTS
-- ============================================================
create table payments (
payment_id UUID primary key default gen_random_uuid (),
order_id UUID not null,
gateway VARCHAR(30) not null,
gateway_order_id VARCHAR(150),
gateway_payment_id VARCHAR(150),
payment_method_detail VARCHAR(30) not null,
amount NUMERIC(12, 2) not null,
status VARCHAR(20) not null default 'initiated',
failure_reason TEXT,
paid_at TIMESTAMPTZ,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint fk_payment_order foreign KEY (order_id) references orders (order_id) on delete RESTRICT,
constraint chk_payment_gateway check (gateway in ('razorpay', 'cashfree', 'cod')),
constraint chk_payment_method_detail check (
payment_method_detail in ('upi', 'credit_card', 'debit_card', 'cod')
),
constraint chk_payment_status check (
status in (
'initiated',
'authorized',
'captured',
'failed',
'refunded'
)
),
constraint chk_payment_amount check (amount > 0),
constraint chk_payment_cod check (
(
gateway = 'cod'
and payment_method_detail = 'cod'
)
or (
gateway <> 'cod'
and payment_method_detail <> 'cod'
)
)
);
create unique INDEX uq_payment_gateway_order on payments (gateway, gateway_order_id)
where
gateway_order_id is not null;
create unique INDEX uq_payment_gateway_payment on payments (gateway, gateway_payment_id)
where
gateway_payment_id is not null;
create index idx_payments_order on payments (order_id);
create index idx_payments_status on payments (status);
-- ============================================================
-- 18. SHIPMENTS
-- ============================================================
create table shipments (
shipment_id UUID primary key default gen_random_uuid (),
order_id UUID not null,
warehouse_id UUID not null,
courier_name VARCHAR(80) not null,
awb_number VARCHAR(100),
tracking_url TEXT,
shipment_status VARCHAR(30) not null default 'pending',
shipped_at TIMESTAMPTZ,
delivered_at TIMESTAMPTZ,
created_at TIMESTAMPTZ not null default NOW(),
updated_at TIMESTAMPTZ not null default NOW(),
constraint fk_shipment_order foreign KEY (order_id) references orders (order_id) on delete RESTRICT,
constraint fk_shipment_warehouse foreign KEY (warehouse_id) references warehouses (warehouse_id) on delete RESTRICT,
constraint chk_shipment_status check (
shipment_status in (
'pending',
'packed',
'picked_up',
'in_transit',
'out_for_delivery',
'delivered',
'rto_initiated',
'rto_delivered'
)
),
constraint chk_shipment_dates check (
delivered_at is null
or shipped_at is null
or delivered_at >= shipped_at
)
);
create unique INDEX uq_shipment_awb on shipments (courier_name, awb_number)
where
awb_number is not null;
create index idx_shipments_order on shipments (order_id);
create index idx_shipments_status on shipments (shipment_status);
-- ============================================================
-- 19. RETURN_REQUESTS
-- ============================================================
create table return_requests (
return_id UUID primary key default gen_random_uuid (),
order_id UUID not null,
shipment_id UUID,
customer_id UUID not null,
return_type VARCHAR(20) not null,
status VARCHAR(30) not null default 'requested',
reason_code VARCHAR(50) not null,
customer_note TEXT,
refund_amount NUMERIC(12, 2) not null default 0,
pickup_awb_number VARCHAR(100),
reviewed_by_admin_id UUID,
requested_at TIMESTAMPTZ not null default NOW(),
resolved_at TIMESTAMPTZ,
updated_at TIMESTAMPTZ not null default NOW(),
constraint fk_return_order foreign KEY (order_id) references orders (order_id) on delete RESTRICT,
constraint fk_return_shipment foreign KEY (shipment_id) references shipments (shipment_id) on delete RESTRICT,
constraint fk_return_customer foreign KEY (customer_id) references customers (customer_id) on delete RESTRICT,
constraint fk_return_admin foreign KEY (reviewed_by_admin_id) references admin_users (admin_id) on delete set null,
constraint chk_return_type check (return_type in ('refund', 'exchange')),
constraint chk_return_status check (
status in (
'requested',
'approved',
'pickup_scheduled',
'picked_up',
'qc_passed',
'qc_failed',
'refund_initiated',
'refunded',
'rejected'
)
),
constraint chk_return_refund check (refund_amount >= 0)
);
create index idx_returns_order on return_requests (order_id);
create index idx_returns_customer on return_requests (customer_id);
create index idx_returns_status on return_requests (status);
-- ============================================================
-- 20. RETURN_ITEMS
-- ============================================================
create table return_items (
return_item_id UUID primary key default gen_random_uuid (),
return_id UUID not null,
order_item_id UUID not null,
product_variant_id UUID not null,
replacement_variant_id UUID,
quantity INTEGER not null,
qc_status VARCHAR(20) not null default 'pending',
restocked_at TIMESTAMPTZ,
notes TEXT,
constraint fk_return_item_request foreign KEY (return_id) references return_requests (return_id) on delete CASCADE,
constraint fk_return_item_order_item foreign KEY (order_item_id) references order_items (order_item_id) on delete RESTRICT,
constraint fk_return_item_variant foreign KEY (product_variant_id) references product_variants (product_variant_id) on delete RESTRICT,
constraint fk_replacement_variant foreign KEY (replacement_variant_id) references product_variants (product_variant_id) on delete RESTRICT,
constraint chk_return_item_quantity check (quantity > 0),
constraint chk_return_item_qc check (qc_status in ('pending', 'passed', 'failed')),
constraint chk_return_item_restock check (
restocked_at is null
or qc_status = 'passed'
)
);
create index idx_return_items_request on return_items (return_id);
create index idx_return_items_order_item on return_items (order_item_id);
-- ============================================================
-- 21. WEBHOOK_EVENTS
-- ============================================================
create table webhook_events (
webhook_event_id UUID primary key default gen_random_uuid (),
source VARCHAR(30) not null,
external_event_id VARCHAR(200) not null,
event_type VARCHAR(150) not null,
payload JSONB not null,
processing_status VARCHAR(20) not null default 'received',
error_message TEXT,
received_at TIMESTAMPTZ not null default NOW(),
processed_at TIMESTAMPTZ,
constraint uq_webhook_external_event unique (source, external_event_id),
constraint chk_webhook_source check (
source in ('razorpay', 'cashfree', 'shiprocket', 'delhivery')
),
constraint chk_webhook_status check (
processing_status in ('received', 'processed', 'ignored', 'failed')
),
constraint chk_webhook_payload check (jsonb_typeof(payload) = 'object')
);
create index idx_webhook_status on webhook_events (processing_status, received_at);
-- ============================================================
-- 22. AUDIT_LOGS
-- ============================================================
create table audit_logs (
audit_log_id UUID primary key default gen_random_uuid (),
actor_type VARCHAR(20) not null,
actor_id UUID,
entity_type VARCHAR(80) not null,
entity_id UUID not null,
action VARCHAR(30) not null,
before_state JSONB,
after_state JSONB,
created_at TIMESTAMPTZ not null default NOW(),
constraint chk_audit_actor check (actor_type in ('admin', 'system', 'webhook')),
constraint chk_audit_action check (
action in (
'create',
'update',
'approve',
'reject',
'refund',
'restock'
)
),
constraint chk_audit_entity check (BTRIM(entity_type) <> '')
);
create index idx_audit_entity on audit_logs (entity_type, entity_id, created_at desc);
create index idx_audit_actor on audit_logs (actor_type, actor_id, created_at desc);
-- AUTOMATIC UPDATED_AT TRIGGERS
do $$
DECLARE
v_table_name TEXT;
BEGIN
FOREACH v_table_name IN ARRAY ARRAY[
'customers',
'customer_addresses',
'admin_users',
'products',
'product_variants',
'carts',
'cart_items',
'stock_inventory',
'orders',
'shipments',
'return_requests'
]
LOOP
EXECUTE FORMAT(
'DROP TRIGGER IF EXISTS %I ON %I',
'trg_' || v_table_name || '_updated_at',
v_table_name
);
EXECUTE FORMAT(
'CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
'trg_' || v_table_name || '_updated_at',
v_table_name
);
END LOOP;
END;
$$;
commit;
-- ============================================================
-- END OF AURA SHADES DATABASE SCHEMA
-- ============================================================

-- ============================================================
-- AURA SHADES MIGRATION: ORDERS COUPON SNAPSHOT + CUSTOMER REVIEWS
-- PostgreSQL 15+
-- ============================================================
BEGIN;
-- ============================================================
-- 1. ORDERS: COUPON CODE SNAPSHOT (AND OPTIONAL COUPON_ID)
-- ============================================================
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS coupon_id UUID,
ADD COLUMN IF NOT EXISTS coupon_code_snapshot VARCHAR(50);
DO $$
BEGIN
IF NOT EXISTS (
SELECT 1
FROM pg_constraint
WHERE conname = 'fk_order_coupon'
) THEN
ALTER TABLE orders
ADD CONSTRAINT fk_order_coupon
FOREIGN KEY (coupon_id)
REFERENCES coupons(coupon_id)
ON DELETE SET NULL;
END IF;
IF NOT EXISTS (
SELECT 1
FROM pg_constraint
WHERE conname = 'chk_order_coupon_snapshot'
) THEN
ALTER TABLE orders
ADD CONSTRAINT chk_order_coupon_snapshot
CHECK (
coupon_code_snapshot IS NULL
OR BTRIM(coupon_code_snapshot) <> ''
);
END IF;
END;
$$;
CREATE INDEX IF NOT EXISTS idx_orders_coupon_id
ON orders (coupon_id)
WHERE coupon_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_coupon_code_snapshot
ON orders (coupon_code_snapshot)
WHERE coupon_code_snapshot IS NOT NULL;
-- Backfill coupon_code_snapshot from existing redemptions if any exist
UPDATE orders o
SET
coupon_id = COALESCE(o.coupon_id, cr.coupon_id),
coupon_code_snapshot = COALESCE(o.coupon_code_snapshot, c.code)
FROM coupon_redemptions cr
JOIN coupons c ON c.coupon_id = cr.coupon_id
WHERE cr.order_id = o.order_id
AND (o.coupon_code_snapshot IS NULL OR o.coupon_id IS NULL);
-- ============================================================
-- 2. PRODUCT_REVIEWS
-- ============================================================
CREATE TABLE IF NOT EXISTS product_reviews (
review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
product_id UUID NOT NULL,
product_variant_id UUID,
customer_id UUID NOT NULL,
-- Optional linkage for verified-buyer badges
order_id UUID,
order_item_id UUID,
rating SMALLINT NOT NULL,
title VARCHAR(140),
comment TEXT,
locale VARCHAR(10) NOT NULL DEFAULT 'en',
is_verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
moderation_status VARCHAR(20) NOT NULL DEFAULT 'pending',
moderated_by_admin_id UUID,
moderated_at TIMESTAMPTZ,
rejection_reason TEXT,
helpful_count INTEGER NOT NULL DEFAULT 0,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
CONSTRAINT fk_review_product
FOREIGN KEY (product_id)
REFERENCES products(product_id)
ON DELETE CASCADE,
CONSTRAINT fk_review_variant
FOREIGN KEY (product_variant_id)
REFERENCES product_variants(product_variant_id)
ON DELETE SET NULL,
CONSTRAINT fk_review_customer
FOREIGN KEY (customer_id)
REFERENCES customers(customer_id)
ON DELETE CASCADE,
CONSTRAINT fk_review_order
FOREIGN KEY (order_id)
REFERENCES orders(order_id)
ON DELETE SET NULL,
CONSTRAINT fk_review_order_item
FOREIGN KEY (order_item_id)
REFERENCES order_items(order_item_id)
ON DELETE SET NULL,
CONSTRAINT fk_review_moderator
FOREIGN KEY (moderated_by_admin_id)
REFERENCES admin_users(admin_id)
ON DELETE SET NULL,
CONSTRAINT chk_review_rating
CHECK (rating BETWEEN 1 AND 5),
CONSTRAINT chk_review_locale
CHECK (locale IN ('en', 'hi')),
CONSTRAINT chk_review_moderation_status
CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
CONSTRAINT chk_review_helpful_count
CHECK (helpful_count >= 0),
CONSTRAINT chk_review_content_present
CHECK (
title IS NOT NULL AND BTRIM(title) <> ''
OR comment IS NOT NULL AND BTRIM(comment) <> ''
),
CONSTRAINT chk_review_moderation_audit
CHECK (
moderation_status = 'pending'
OR moderated_at IS NOT NULL
)
);
-- One review per customer per product (adjust if you allow re-reviewing on repeat orders)
CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_customer_product
ON product_reviews (customer_id, product_id);
-- Fast storefront queries: approved reviews for a product
CREATE INDEX IF NOT EXISTS idx_reviews_product_approved
ON product_reviews (product_id, created_at DESC)
WHERE moderation_status = 'approved';
-- Fast admin moderation queue
CREATE INDEX IF NOT EXISTS idx_reviews_moderation_queue
ON product_reviews (moderation_status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_reviews_customer
ON product_reviews (customer_id, created_at DESC);

-- Keep verified-purchase flags and optional order linkage consistent.
-- If order linkage is supplied, both order_id and order_item_id are required,
-- and the order/item/customer/product must all match. The unique customer+
-- product index above intentionally permits one lifetime review per product.
CREATE OR REPLACE FUNCTION validate_product_review_linkage()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_order_customer UUID;
    v_item_product UUID;
    v_item_variant UUID;
BEGIN
    IF NEW.order_id IS NULL AND NEW.order_item_id IS NULL THEN
        NEW.is_verified_purchase := FALSE;
        RETURN NEW;
    END IF;

    IF NEW.order_id IS NULL OR NEW.order_item_id IS NULL THEN
        RAISE EXCEPTION 'review order_id and order_item_id must be supplied together';
    END IF;

    SELECT o.customer_id
      INTO v_order_customer
      FROM orders o
     WHERE o.order_id = NEW.order_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'review order % does not exist', NEW.order_id;
    END IF;

    IF v_order_customer <> NEW.customer_id THEN
        RAISE EXCEPTION 'review customer does not own order %', NEW.order_id;
    END IF;

    SELECT pv.product_id, oi.product_variant_id
      INTO v_item_product, v_item_variant
      FROM order_items oi
      JOIN product_variants pv
        ON pv.product_variant_id = oi.product_variant_id
       AND pv.product_id = NEW.product_id
     WHERE oi.order_item_id = NEW.order_item_id
       AND oi.order_id = NEW.order_id;

    -- If the historical variant was deleted and order_items.product_variant_id
    -- was SET NULL, the database can no longer prove which product was bought.
    IF NOT FOUND OR v_item_product <> NEW.product_id THEN
        RAISE EXCEPTION 'review order item does not match order/product';
    END IF;

    IF NEW.product_variant_id IS NOT NULL
       AND v_item_variant IS NOT NULL
       AND NEW.product_variant_id <> v_item_variant THEN
        RAISE EXCEPTION 'review variant does not match purchased order item';
    END IF;

    NEW.is_verified_purchase := TRUE;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_product_review_linkage ON product_reviews;
CREATE TRIGGER trg_product_review_linkage
BEFORE INSERT OR UPDATE
ON product_reviews
FOR EACH ROW
EXECUTE FUNCTION validate_product_review_linkage();
-- ============================================================
-- 3. PRODUCT_REVIEW_IMAGES (OPTIONAL PHOTO REVIEWS)
-- ============================================================
CREATE TABLE IF NOT EXISTS product_review_images (
review_image_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
review_id UUID NOT NULL,
image_url TEXT NOT NULL,
alt_text VARCHAR(255),
sort_order SMALLINT NOT NULL DEFAULT 1,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
CONSTRAINT fk_review_image_review
FOREIGN KEY (review_id)
REFERENCES product_reviews(review_id)
ON DELETE CASCADE,
CONSTRAINT chk_review_image_sort
CHECK (sort_order > 0),
CONSTRAINT chk_review_image_url
CHECK (BTRIM(image_url) <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_review_image_sort
ON product_review_images (review_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_review_images_review
ON product_review_images (review_id);
-- ============================================================
-- 4. AUTOMATIC UPDATED_AT TRIGGERS
-- ============================================================
DROP TRIGGER IF EXISTS trg_product_reviews_updated_at ON product_reviews;
CREATE TRIGGER trg_product_reviews_updated_at
BEFORE UPDATE ON product_reviews
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
-- ============================================================
-- 5. HELPER VIEW: APPROVED RATING SUMMARY PER PRODUCT
-- ============================================================
CREATE OR REPLACE VIEW product_rating_summaries AS
SELECT
p.product_id,
COUNT(r.review_id)::INTEGER AS review_count,
COALESCE(ROUND(AVG(r.rating)::NUMERIC, 2), 0.00) AS avg_rating,
COUNT(r.review_id) FILTER (WHERE r.rating = 5)::INTEGER AS star_5_count,
COUNT(r.review_id) FILTER (WHERE r.rating = 4)::INTEGER AS star_4_count,
COUNT(r.review_id) FILTER (WHERE r.rating = 3)::INTEGER AS star_3_count,
COUNT(r.review_id) FILTER (WHERE r.rating = 2)::INTEGER AS star_2_count,
COUNT(r.review_id) FILTER (WHERE r.rating = 1)::INTEGER AS star_1_count
FROM products p
LEFT JOIN product_reviews r
ON r.product_id = p.product_id
AND r.moderation_status = 'approved'
GROUP BY p.product_id;
COMMIT;
-- ============================================================

-- ============================================================
-- AURA SHADES PRODUCTION HARDENING PATCH (RUN AFTER BASE + MIGRATION)
-- PostgreSQL 15+
-- ============================================================
BEGIN;
-- ------------------------------------------------------------
-- 1. ORDERS: ROUNDING-TOLERANT GST & TOTAL CHECKS (₹0.05 EPS)
-- ------------------------------------------------------------
ALTER TABLE orders
DROP CONSTRAINT IF EXISTS chk_order_gst_split,
DROP CONSTRAINT IF EXISTS chk_order_total;
ALTER TABLE orders
ADD CONSTRAINT chk_order_gst_split CHECK (
(
gst_type = 'intra_state'
AND ABS((cgst_amount + sgst_amount) - tax_amount) <= 0.05
AND igst_amount = 0
)
OR (
gst_type = 'inter_state'
AND ABS(igst_amount - tax_amount) <= 0.05
AND cgst_amount = 0
AND sgst_amount = 0
)
),
ADD CONSTRAINT chk_order_total CHECK (
ABS(total_amount - (subtotal_amount - discount_amount + shipping_fee + tax_amount)) <= 0.05
);
-- ------------------------------------------------------------
-- 2. REFUNDS LEDGER (SUPPORTS PARTIAL & GATEWAY-RECONCILED REFUNDS)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refunds (
refund_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
order_id UUID NOT NULL,
payment_id UUID,
return_id UUID,
gateway VARCHAR(30) NOT NULL,
gateway_refund_id VARCHAR(150),
amount NUMERIC(12, 2) NOT NULL,
status VARCHAR(20) NOT NULL DEFAULT 'initiated',
reason TEXT,
initiated_by_admin_id UUID,
processed_at TIMESTAMPTZ,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
CONSTRAINT fk_refund_order
FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE RESTRICT,
CONSTRAINT fk_refund_payment
FOREIGN KEY (payment_id) REFERENCES payments(payment_id) ON DELETE RESTRICT,
CONSTRAINT fk_refund_return
FOREIGN KEY (return_id) REFERENCES return_requests(return_id) ON DELETE SET NULL,
CONSTRAINT fk_refund_admin
FOREIGN KEY (initiated_by_admin_id) REFERENCES admin_users(admin_id) ON DELETE SET NULL,
CONSTRAINT chk_refund_gateway
CHECK (gateway IN ('razorpay', 'cashfree', 'cod')),
CONSTRAINT chk_refund_amount
CHECK (amount > 0),
CONSTRAINT chk_refund_status
CHECK (status IN ('initiated', 'processing', 'processed', 'failed'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_refund_gateway_id
ON refunds (gateway, gateway_refund_id)
WHERE gateway_refund_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_refunds_order
ON refunds (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refunds_status
ON refunds (status, created_at DESC);
DROP TRIGGER IF EXISTS trg_refunds_updated_at ON refunds;
CREATE TRIGGER trg_refunds_updated_at
BEFORE UPDATE ON refunds
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();
-- ------------------------------------------------------------
-- 3. STOCK_MOVEMENTS (APPEND-ONLY INVENTORY AUDIT LEDGER)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_movements (
movement_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
warehouse_id UUID NOT NULL,
product_variant_id UUID NOT NULL,
movement_type VARCHAR(30) NOT NULL,
delta_on_hand INTEGER NOT NULL DEFAULT 0,
delta_reserved INTEGER NOT NULL DEFAULT 0,
reference_type VARCHAR(30),
reference_id UUID,
notes TEXT,
created_by_admin_id UUID,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
CONSTRAINT fk_movement_warehouse
FOREIGN KEY (warehouse_id) REFERENCES warehouses(warehouse_id) ON DELETE RESTRICT,
CONSTRAINT fk_movement_variant
FOREIGN KEY (product_variant_id) REFERENCES product_variants(product_variant_id) ON DELETE RESTRICT,
CONSTRAINT fk_movement_admin
FOREIGN KEY (created_by_admin_id) REFERENCES admin_users(admin_id) ON DELETE SET NULL,
CONSTRAINT chk_movement_type
CHECK (movement_type IN (
'opening_stock',
'purchase_receipt',
'order_reserve',
'order_release',
'order_commit',
'rto_restock',
'return_restock',
'damage_writeoff',
'manual_adjust'
)),
CONSTRAINT chk_movement_nonzero
CHECK (delta_on_hand <> 0 OR delta_reserved <> 0)
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_variant_time
ON stock_movements (product_variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_ref
ON stock_movements (reference_type, reference_id)
WHERE reference_id IS NOT NULL;
-- ------------------------------------------------------------
-- 4. PRODUCT_REVIEWS: TIGHTER MODERATION & REJECTION AUDIT
-- ------------------------------------------------------------
ALTER TABLE product_reviews
DROP CONSTRAINT IF EXISTS chk_review_moderation_audit;
ALTER TABLE product_reviews
ADD CONSTRAINT chk_review_moderation_audit CHECK (
(moderation_status = 'pending' AND moderated_at IS NULL)
OR (moderation_status = 'approved' AND moderated_at IS NOT NULL)
OR (
moderation_status = 'rejected'
AND moderated_at IS NOT NULL
AND rejection_reason IS NOT NULL
AND BTRIM(rejection_reason) <> ''
)
);
-- ------------------------------------------------------------
-- 5. OPERATIONAL INDEXES (WEBHOOK INCIDENTS & OTP CLEANUP)
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_webhook_source_received
ON webhook_events (source, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_cleanup
ON otp_challenges (expires_at)
WHERE consumed_at IS NULL;
COMMIT;



-- ============================================================
-- FINAL OPERATIONAL GUARDRAILS — POSTGRESQL 15+
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. PAYMENT STATE CHANGE TIMESTAMPS
-- ------------------------------------------------------------
ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments;
CREATE TRIGGER trg_payments_updated_at
BEFORE UPDATE ON payments
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- Prevent impossible/backward payment transitions. Retries should create a
-- new payment attempt rather than reviving a failed/refunded attempt.
CREATE OR REPLACE FUNCTION guard_payment_status_transition()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;

    IF NOT (
        (OLD.status = 'initiated' AND NEW.status IN ('authorized', 'captured', 'failed'))
        OR (OLD.status = 'authorized' AND NEW.status IN ('captured', 'failed'))
        OR (OLD.status = 'failed' AND NEW.status = 'captured')
        OR (OLD.status = 'captured' AND NEW.status = 'refunded')
    ) THEN
        RAISE EXCEPTION 'invalid payment status transition: % -> %', OLD.status, NEW.status;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_payment_status_transition ON payments;
CREATE TRIGGER trg_guard_payment_status_transition
BEFORE UPDATE OF status ON payments
FOR EACH ROW
EXECUTE FUNCTION guard_payment_status_transition();

-- A paid order must have at least one captured payment. Refund states must
-- agree with successfully processed refund ledger rows, not merely initiated
-- gateway requests.
CREATE OR REPLACE FUNCTION guard_order_payment_status()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_captured_exists BOOLEAN;
    v_processed_refunds NUMERIC(12,2);
BEGIN
    IF NEW.payment_status = OLD.payment_status THEN
        RETURN NEW;
    END IF;

    IF NOT (
        (OLD.payment_status = 'pending' AND NEW.payment_status IN ('paid', 'failed'))
        OR (OLD.payment_status = 'failed' AND NEW.payment_status IN ('pending', 'paid'))
        OR (OLD.payment_status = 'paid' AND NEW.payment_status IN ('partially_refunded', 'refunded'))
        OR (OLD.payment_status = 'partially_refunded' AND NEW.payment_status = 'refunded')
    ) THEN
        RAISE EXCEPTION 'invalid order payment status transition: % -> %',
          OLD.payment_status, NEW.payment_status;
    END IF;

    IF NEW.payment_status = 'paid' THEN
        SELECT EXISTS (
            SELECT 1 FROM payments p
             WHERE p.order_id = NEW.order_id AND p.status = 'captured'
        ) INTO v_captured_exists;
        IF NOT v_captured_exists THEN
            RAISE EXCEPTION 'order cannot be marked paid without a captured payment';
        END IF;
    ELSIF NEW.payment_status IN ('partially_refunded', 'refunded') THEN
        SELECT COALESCE(SUM(r.amount), 0)
          INTO v_processed_refunds
          FROM refunds r
         WHERE r.order_id = NEW.order_id AND r.status = 'processed';

        IF NEW.payment_status = 'partially_refunded'
           AND (v_processed_refunds <= 0 OR v_processed_refunds >= NEW.total_amount) THEN
            RAISE EXCEPTION 'partially_refunded requires processed refunds between zero and order total';
        END IF;
        IF NEW.payment_status = 'refunded'
           AND v_processed_refunds < NEW.total_amount THEN
            RAISE EXCEPTION 'refunded requires processed refunds to cover the order total';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_payment_status ON orders;
CREATE TRIGGER trg_guard_order_payment_status
BEFORE UPDATE OF payment_status ON orders
FOR EACH ROW
EXECUTE FUNCTION guard_order_payment_status();

-- Order status progression is monotonic; cancellation is allowed before
-- shipment, and returns are allowed after shipment/delivery. Re-opened orders
-- should be represented by a new order, not by moving a terminal order back.
CREATE OR REPLACE FUNCTION guard_order_status_transition()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.order_status = OLD.order_status THEN
        RETURN NEW;
    END IF;

    IF NOT (
        (OLD.order_status = 'pending_payment' AND NEW.order_status IN ('confirmed', 'cancelled'))
        OR (OLD.order_status = 'confirmed' AND NEW.order_status IN ('packed', 'cancelled'))
        OR (OLD.order_status = 'packed' AND NEW.order_status IN ('shipped', 'cancelled'))
        OR (OLD.order_status = 'shipped' AND NEW.order_status IN ('delivered', 'returned'))
        OR (OLD.order_status = 'delivered' AND NEW.order_status = 'returned')
    ) THEN
        RAISE EXCEPTION 'invalid order status transition: % -> %', OLD.order_status, NEW.order_status;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_status_transition ON orders;
CREATE TRIGGER trg_guard_order_status_transition
BEFORE UPDATE OF order_status ON orders
FOR EACH ROW
EXECUTE FUNCTION guard_order_status_transition();

-- ------------------------------------------------------------
-- 2. REFUND TOTAL GUARD
-- Serializes refund claims per order by locking the parent order row.
-- Amounts in initiated/processing/processed reserve against the order total.
-- Failed refunds do not reserve value. A failed refund can be retried as a
-- new refund row. The check is intentionally cumulative across all payments.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION enforce_refund_order_cap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_order_total NUMERIC(12,2);
    v_existing NUMERIC(12,2);
BEGIN
    SELECT total_amount
      INTO v_order_total
      FROM orders
     WHERE order_id = NEW.order_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'refund order % does not exist', NEW.order_id;
    END IF;

    SELECT COALESCE(SUM(r.amount), 0)
      INTO v_existing
      FROM refunds r
     WHERE r.order_id = NEW.order_id
       AND r.status IN ('initiated', 'processing', 'processed')
       AND r.refund_id IS DISTINCT FROM NEW.refund_id;

    IF NEW.status IN ('initiated', 'processing', 'processed')
       AND v_existing + NEW.amount > v_order_total THEN
        RAISE EXCEPTION
          'refund total (%) would exceed order total (%) for order %',
          v_existing + NEW.amount, v_order_total, NEW.order_id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_refunds_order_cap ON refunds;
CREATE TRIGGER trg_refunds_order_cap
BEFORE INSERT OR UPDATE OF order_id, amount, status
ON refunds
FOR EACH ROW
EXECUTE FUNCTION enforce_refund_order_cap();

-- ------------------------------------------------------------
-- 3. RETURN QUANTITY GUARD
-- Prevents active return requests from claiming more units than were
-- purchased on an order item. The parent order row is locked to serialize
-- concurrent return-item inserts/updates, including different return rows.
-- Rejected return requests do not reserve quantity.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION enforce_return_item_quantity_cap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_order_id UUID;
    v_order_item_id UUID;
    v_purchased_qty INTEGER;
    v_existing_qty BIGINT;
    v_return_status VARCHAR(30);
BEGIN
    IF TG_OP = 'DELETE' THEN
        SELECT rr.order_id
          INTO v_order_id
          FROM return_requests rr
         WHERE rr.return_id = OLD.return_id;

        IF v_order_id IS NOT NULL THEN
            PERFORM 1 FROM orders WHERE order_id = v_order_id FOR UPDATE;
        END IF;
        RETURN OLD;
    END IF;

    SELECT rr.order_id, rr.status
      INTO v_order_id, v_return_status
      FROM return_requests rr
     WHERE rr.return_id = NEW.return_id
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'return request % does not exist', NEW.return_id;
    END IF;

    PERFORM 1 FROM orders WHERE order_id = v_order_id FOR UPDATE;

    SELECT oi.quantity
      INTO v_purchased_qty
      FROM order_items oi
     WHERE oi.order_item_id = NEW.order_item_id
       AND oi.order_id = v_order_id
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
          'order item % does not belong to return order %',
          NEW.order_item_id, v_order_id;
    END IF;

    IF v_return_status <> 'rejected' THEN
        SELECT COALESCE(SUM(ri.quantity), 0)
          INTO v_existing_qty
          FROM return_items ri
          JOIN return_requests rr ON rr.return_id = ri.return_id
         WHERE ri.order_item_id = NEW.order_item_id
           AND rr.order_id = v_order_id
           AND rr.status <> 'rejected'
           AND ri.return_item_id IS DISTINCT FROM NEW.return_item_id;

        IF v_existing_qty + NEW.quantity > v_purchased_qty THEN
            RAISE EXCEPTION
              'return quantity (%) exceeds purchased quantity (%) for order item %',
              v_existing_qty + NEW.quantity, v_purchased_qty, NEW.order_item_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_return_item_quantity_cap ON return_items;
CREATE TRIGGER trg_return_item_quantity_cap
BEFORE INSERT OR UPDATE OF return_id, order_item_id, quantity
ON return_items
FOR EACH ROW
EXECUTE FUNCTION enforce_return_item_quantity_cap();

DROP TRIGGER IF EXISTS trg_return_item_delete_lock ON return_items;
CREATE TRIGGER trg_return_item_delete_lock
BEFORE DELETE ON return_items
FOR EACH ROW
EXECUTE FUNCTION enforce_return_item_quantity_cap();

-- When a return request is changed from rejected to an active state, recheck
-- every item under the same parent-order lock. This closes the status-change
-- bypass around the return_items trigger.
CREATE OR REPLACE FUNCTION enforce_return_request_reactivation_cap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_bad_item UUID;
    v_claimed BIGINT;
    v_purchased INTEGER;
BEGIN
    IF OLD.status = 'rejected' AND NEW.status <> 'rejected' THEN
        PERFORM 1 FROM orders WHERE order_id = NEW.order_id FOR UPDATE;

        SELECT ri.order_item_id,
               SUM(ri.quantity),
               oi.quantity
          INTO v_bad_item, v_claimed, v_purchased
          FROM return_items ri
          JOIN order_items oi ON oi.order_item_id = ri.order_item_id
          JOIN return_requests rr ON rr.return_id = ri.return_id
         WHERE rr.order_id = NEW.order_id
           AND rr.return_id = NEW.return_id
         GROUP BY ri.order_item_id, oi.quantity
        HAVING SUM(ri.quantity) +
               COALESCE((
                   SELECT SUM(ri2.quantity)
                     FROM return_items ri2
                     JOIN return_requests rr2 ON rr2.return_id = ri2.return_id
                    WHERE rr2.order_id = NEW.order_id
                      AND rr2.return_id <> NEW.return_id
                      AND rr2.status <> 'rejected'
                      AND ri2.order_item_id = ri.order_item_id
               ), 0) > oi.quantity
         LIMIT 1;

        IF v_bad_item IS NOT NULL THEN
            RAISE EXCEPTION
              'reactivating return would over-claim order item %: total %, purchased %',
              v_bad_item, v_claimed, v_purchased;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_return_request_reactivation_cap ON return_requests;
CREATE TRIGGER trg_return_request_reactivation_cap
BEFORE UPDATE OF status ON return_requests
FOR EACH ROW
EXECUTE FUNCTION enforce_return_request_reactivation_cap();

-- ------------------------------------------------------------
-- 4. ATOMIC INVENTORY RESERVATION FOR CHECKOUT
-- Locks inventory, validates active product + available variant, updates
-- reserved quantity and writes the stock ledger in the same transaction.
-- Idempotency key: one order_reserve movement per order/warehouse/variant.
-- Aggregate duplicate order lines for the same variant/warehouse before calling.
-- Call inside the same transaction that creates/updates the order.
-- ------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_movement_order_event
ON stock_movements (movement_type, reference_type, reference_id,
                    warehouse_id, product_variant_id)
WHERE reference_type = 'order'
  AND reference_id IS NOT NULL
  AND movement_type IN ('order_reserve', 'order_release', 'order_commit');

CREATE OR REPLACE FUNCTION reserve_stock_for_order(
    p_order_id UUID,
    p_warehouse_id UUID,
    p_product_variant_id UUID,
    p_quantity INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
    v_on_hand INTEGER;
    v_reserved INTEGER;
    v_product_status VARCHAR(20);
    v_variant_available BOOLEAN;
    v_existing_delta INTEGER;
BEGIN
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'reservation quantity must be positive';
    END IF;

    -- Lock product/variant rows to prevent availability/status changes during
    -- the reservation decision.
    SELECT p.status, pv.is_available
      INTO v_product_status, v_variant_available
      FROM product_variants pv
      JOIN products p ON p.product_id = pv.product_id
     WHERE pv.product_variant_id = p_product_variant_id
     FOR SHARE OF p, pv;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'product variant % does not exist', p_product_variant_id;
    END IF;

    IF v_product_status <> 'active' OR NOT v_variant_available THEN
        RAISE EXCEPTION 'product or variant is not available for checkout';
    END IF;

    SELECT quantity_on_hand, quantity_reserved
      INTO v_on_hand, v_reserved
      FROM stock_inventory
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'stock row does not exist for warehouse %, variant %',
          p_warehouse_id, p_product_variant_id;
    END IF;

    SELECT delta_reserved
      INTO v_existing_delta
      FROM stock_movements
     WHERE movement_type = 'order_reserve'
       AND reference_type = 'order'
       AND reference_id = p_order_id
       AND warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id;

    IF FOUND THEN
        IF v_existing_delta <> p_quantity THEN
            RAISE EXCEPTION 'order reservation already exists with a different quantity';
        END IF;
        RETURN FALSE; -- same reservation already applied; idempotent retry
    END IF;

    IF v_on_hand - v_reserved < p_quantity THEN
        RAISE EXCEPTION 'insufficient available stock: requested %, available %',
          p_quantity, v_on_hand - v_reserved;
    END IF;

    UPDATE stock_inventory
       SET quantity_reserved = quantity_reserved + p_quantity
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id;

    INSERT INTO stock_movements (
        warehouse_id, product_variant_id, movement_type,
        delta_on_hand, delta_reserved, reference_type, reference_id, notes
    ) VALUES (
        p_warehouse_id, p_product_variant_id, 'order_reserve',
        0, p_quantity, 'order', p_order_id, 'Checkout stock reservation'
    );

    RETURN TRUE;
END;
$$;

-- Only one terminal outcome (release OR commit) may consume a reservation.
CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_movement_order_terminal
ON stock_movements (reference_type, reference_id, warehouse_id, product_variant_id)
WHERE reference_type = 'order'
  AND reference_id IS NOT NULL
  AND movement_type IN ('order_release', 'order_commit');

-- Release a full reservation after payment failure, expiry, or cancellation.
-- Returns FALSE for an idempotent retry of an already-released reservation.
CREATE OR REPLACE FUNCTION release_stock_for_order(
    p_order_id UUID,
    p_warehouse_id UUID,
    p_product_variant_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
    v_reserved_qty INTEGER;
    v_current_reserved INTEGER;
    v_release_exists BOOLEAN;
    v_commit_exists BOOLEAN;
BEGIN
    PERFORM 1 FROM stock_inventory
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'stock row does not exist for release';
    END IF;

    SELECT sm.delta_reserved
      INTO v_reserved_qty
      FROM stock_movements sm
     WHERE sm.movement_type = 'order_reserve'
       AND sm.reference_type = 'order'
       AND sm.reference_id = p_order_id
       AND sm.warehouse_id = p_warehouse_id
       AND sm.product_variant_id = p_product_variant_id;
    IF NOT FOUND OR v_reserved_qty <= 0 THEN
        RAISE EXCEPTION 'no positive reservation exists for order %', p_order_id;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM stock_movements
         WHERE movement_type = 'order_release' AND reference_type = 'order'
           AND reference_id = p_order_id AND warehouse_id = p_warehouse_id
           AND product_variant_id = p_product_variant_id
    ), EXISTS (
        SELECT 1 FROM stock_movements
         WHERE movement_type = 'order_commit' AND reference_type = 'order'
           AND reference_id = p_order_id AND warehouse_id = p_warehouse_id
           AND product_variant_id = p_product_variant_id
    ) INTO v_release_exists, v_commit_exists;

    IF v_release_exists THEN RETURN FALSE; END IF;
    IF v_commit_exists THEN
        RAISE EXCEPTION 'reservation for order % was already committed', p_order_id;
    END IF;

    SELECT quantity_reserved INTO v_current_reserved
      FROM stock_inventory
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id;
    IF v_current_reserved < v_reserved_qty THEN
        RAISE EXCEPTION 'reserved stock ledger is inconsistent for order %', p_order_id;
    END IF;

    UPDATE stock_inventory
       SET quantity_reserved = quantity_reserved - v_reserved_qty
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id;

    INSERT INTO stock_movements (
        warehouse_id, product_variant_id, movement_type,
        delta_on_hand, delta_reserved, reference_type, reference_id, notes
    ) VALUES (
        p_warehouse_id, p_product_variant_id, 'order_release',
        0, -v_reserved_qty, 'order', p_order_id, 'Order reservation released'
    );
    RETURN TRUE;
END;
$$;

-- Commit a reservation when fulfillment is confirmed: on-hand and reserved
-- both decrease. Returns FALSE for an idempotent retry of an already-committed reservation.
CREATE OR REPLACE FUNCTION commit_stock_for_order(
    p_order_id UUID,
    p_warehouse_id UUID,
    p_product_variant_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
    v_reserved_qty INTEGER;
    v_current_reserved INTEGER;
    v_current_on_hand INTEGER;
    v_release_exists BOOLEAN;
    v_commit_exists BOOLEAN;
BEGIN
    PERFORM 1 FROM stock_inventory
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'stock row does not exist for commit';
    END IF;

    SELECT sm.delta_reserved
      INTO v_reserved_qty
      FROM stock_movements sm
     WHERE sm.movement_type = 'order_reserve'
       AND sm.reference_type = 'order'
       AND sm.reference_id = p_order_id
       AND sm.warehouse_id = p_warehouse_id
       AND sm.product_variant_id = p_product_variant_id;
    IF NOT FOUND OR v_reserved_qty <= 0 THEN
        RAISE EXCEPTION 'no positive reservation exists for order %', p_order_id;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM stock_movements
         WHERE movement_type = 'order_release' AND reference_type = 'order'
           AND reference_id = p_order_id AND warehouse_id = p_warehouse_id
           AND product_variant_id = p_product_variant_id
    ), EXISTS (
        SELECT 1 FROM stock_movements
         WHERE movement_type = 'order_commit' AND reference_type = 'order'
           AND reference_id = p_order_id AND warehouse_id = p_warehouse_id
           AND product_variant_id = p_product_variant_id
    ) INTO v_release_exists, v_commit_exists;

    IF v_commit_exists THEN RETURN FALSE; END IF;
    IF v_release_exists THEN
        RAISE EXCEPTION 'reservation for order % was already released', p_order_id;
    END IF;

    SELECT quantity_reserved, quantity_on_hand
      INTO v_current_reserved, v_current_on_hand
      FROM stock_inventory
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id;
    IF v_current_reserved < v_reserved_qty OR v_current_on_hand < v_reserved_qty THEN
        RAISE EXCEPTION 'reserved/on-hand stock is inconsistent for order %', p_order_id;
    END IF;

    UPDATE stock_inventory
       SET quantity_on_hand = quantity_on_hand - v_reserved_qty,
           quantity_reserved = quantity_reserved - v_reserved_qty
     WHERE warehouse_id = p_warehouse_id
       AND product_variant_id = p_product_variant_id;

    INSERT INTO stock_movements (
        warehouse_id, product_variant_id, movement_type,
        delta_on_hand, delta_reserved, reference_type, reference_id, notes
    ) VALUES (
        p_warehouse_id, p_product_variant_id, 'order_commit',
        -v_reserved_qty, -v_reserved_qty, 'order', p_order_id, 'Reserved stock committed to fulfillment'
    );
    RETURN TRUE;
END;
$$;

-- ------------------------------------------------------------
-- 5. FUTURE-READY DESIGN NOTES
-- ------------------------------------------------------------
-- Expiry worker: periodically select pending_payment orders where expires_at <= NOW()
-- FOR UPDATE SKIP LOCKED; cancel/expire the order and call release_stock_for_order
-- for every reserved warehouse/variant in the same transaction. Set expires_at
-- explicitly at checkout; this schema does not run background jobs itself.
--
-- Deployment/security: create separate migration, app-read, app-write and
-- reporting roles; grant only required table/function privileges. Keep database
-- credentials private and do not expose direct client access without a reviewed RLS design.
-- Plan webhook_events/audit_logs retention and archival before their growth becomes material.
-- Add pg_trgm/search indexes only after choosing actual search expressions and
-- measuring query plans; bilingual search needs an explicit normalization strategy.
--
-- Partial/multi-warehouse fulfillment:
-- Add shipment_items(shipment_id, order_item_id, quantity) when the business
-- begins splitting order lines across shipments. Do not add it prematurely
-- without defining allocation and uniqueness rules.
--
-- India-only validation: mobile/pincode regexes below are domestic-format
-- constraints; revisit them if the catalog expands internationally.
--
-- Prescription eyewear:
-- If prescription lenses are introduced, add prescriptions linked to the
-- customer/order item (and optionally cart item), with controlled access to
-- uploaded prescription files. Do not store SPH/CYL/AXIS/PD in product
-- variants. No prescription table is added for a non-prescription catalog.

COMMIT;
