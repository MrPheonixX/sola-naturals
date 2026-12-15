-- ==============================================================================
-- SOLA NATURALS — 0001: Initial PostgreSQL Schema (UAE / AED / Asia/Dubai)
-- ==============================================================================
-- Review carefully before applying to production Supabase project.
-- Never run destructive resets against production data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- Utility: automatic updated_at timestamp
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. Categories
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_categories_sort ON public.categories (sort ASC, created_at DESC);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. Products
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  short_description TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  currency TEXT NOT NULL DEFAULT 'AED' CHECK (currency = 'AED'),
  in_stock BOOLEAN NOT NULL DEFAULT true,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  published BOOLEAN NOT NULL DEFAULT false,
  featured BOOLEAN NOT NULL DEFAULT false,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_category_published ON public.products (category_id, published, sort ASC);
CREATE INDEX IF NOT EXISTS idx_products_published_created ON public.products (published, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products (published, featured, sort ASC);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. Product Images
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL CHECK (char_length(trim(storage_path)) > 0),
  sort INTEGER NOT NULL DEFAULT 0,
  is_cover BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product_sort ON public.product_images (product_id, sort ASC);

-- ------------------------------------------------------------------------------
-- 4. Customer Profiles
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_customer_profiles_updated_at
  BEFORE UPDATE ON public.customer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 5. Customer Addresses (UAE Only: 7 Emirates)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  address_label TEXT NOT NULL DEFAULT 'المنزل',
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone TEXT NOT NULL CHECK (phone ~ '^\+971(50|52|54|55|56|58|2|3|4|6|7|9)\d{7}$'),
  emirate TEXT NOT NULL CHECK (
    emirate IN (
      'Abu Dhabi',
      'Dubai',
      'Sharjah',
      'Ajman',
      'Umm Al Quwain',
      'Ras Al Khaimah',
      'Fujairah'
    )
  ),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 1),
  area TEXT NOT NULL CHECK (char_length(trim(area)) >= 1),
  street TEXT NOT NULL CHECK (char_length(trim(street)) >= 1),
  building TEXT NOT NULL CHECK (char_length(trim(building)) >= 1),
  unit_number TEXT NOT NULL CHECK (char_length(trim(unit_number)) >= 1),
  delivery_instructions TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_user ON public.customer_addresses (user_id, is_default DESC, created_at DESC);

CREATE TRIGGER trg_customer_addresses_updated_at
  BEFORE UPDATE ON public.customer_addresses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 6. Admins (UUID + Role ONLY — no email addresses stored)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('OWNER', 'ADMIN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_admins_updated_at
  BEFORE UPDATE ON public.admins
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 7. Shipping Zones (UAE Only, AED Only)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shipping_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  emirate TEXT NOT NULL CHECK (
    emirate IN (
      'Abu Dhabi',
      'Dubai',
      'Sharjah',
      'Ajman',
      'Umm Al Quwain',
      'Ras Al Khaimah',
      'Fujairah'
    )
  ),
  city TEXT NULL,
  area TEXT NULL,
  shipping_fee NUMERIC(12,2) NOT NULL CHECK (shipping_fee >= 0),
  currency TEXT NOT NULL DEFAULT 'AED' CHECK (currency = 'AED'),
  estimated_days TEXT NOT NULL DEFAULT '1-3 أيام عمل',
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_shipping_zones_unique_rule
  ON public.shipping_zones (
    emirate,
    COALESCE(lower(trim(city)), ''),
    COALESCE(lower(trim(area)), '')
  );

CREATE TRIGGER trg_shipping_zones_updated_at
  BEFORE UPDATE ON public.shipping_zones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 8. Orders & Order Items (UAE / AED Only, Historical Snapshots Preserved)
-- ------------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START 1001;

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  customer_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL CHECK (char_length(trim(customer_name)) >= 2),
  customer_email TEXT NULL,
  customer_phone TEXT NOT NULL CHECK (customer_phone ~ '^\+971(50|52|54|55|56|58|2|3|4|6|7|9)\d{7}$'),
  emirate TEXT NOT NULL CHECK (
    emirate IN (
      'Abu Dhabi',
      'Dubai',
      'Sharjah',
      'Ajman',
      'Umm Al Quwain',
      'Ras Al Khaimah',
      'Fujairah'
    )
  ),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 1),
  area TEXT NOT NULL CHECK (char_length(trim(area)) >= 1),
  street TEXT NOT NULL CHECK (char_length(trim(street)) >= 1),
  building TEXT NOT NULL CHECK (char_length(trim(building)) >= 1),
  unit_number TEXT NOT NULL CHECK (char_length(trim(unit_number)) >= 1),
  delivery_instructions TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (
    payment_status IN ('UNPAID', 'AWAITING_VERIFICATION', 'VERIFIED', 'REJECTED', 'PAID', 'REFUNDED')
  ),
  payment_reference TEXT NULL,
  transfer_proof_path TEXT NULL,
  subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  shipping_fee NUMERIC(12,2) NOT NULL CHECK (shipping_fee >= 0),
  total NUMERIC(12,2) NOT NULL CHECK (total >= 0 AND total = subtotal + shipping_fee),
  currency TEXT NOT NULL DEFAULT 'AED' CHECK (currency = 'AED'),
  status TEXT NOT NULL DEFAULT 'Pending Review' CHECK (
    status IN (
      'Pending Review',
      'Awaiting Payment Verification',
      'Confirmed',
      'Preparing',
      'Shipped',
      'Delivered',
      'Cancelled'
    )
  ),
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON public.orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON public.orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NULL REFERENCES public.products(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0 AND line_total = unit_price * quantity)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items (product_id);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  previous_status TEXT NULL,
  new_status TEXT NOT NULL,
  changed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history (order_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 9. Store Public & Private Settings
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_public_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  store_name TEXT NOT NULL DEFAULT 'Sola Naturals',
  logo_url TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  public_contact_information JSONB NOT NULL DEFAULT '{}'::jsonb,
  currency TEXT NOT NULL DEFAULT 'AED' CHECK (currency = 'AED'),
  enabled_payment_methods TEXT[] NOT NULL DEFAULT '{}'::text[],
  public_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_store_public_settings_updated_at
  BEFORE UPDATE ON public.store_public_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.store_private_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  bank_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  shipping_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  private_contact_information JSONB NOT NULL DEFAULT '{}'::jsonb,
  administrative_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  provider_configuration_references JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_store_private_settings_updated_at
  BEFORE UPDATE ON public.store_private_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 10. Payment Method Configurations & Audit (UAE Payment Activation Lock)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_method_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  method_code TEXT NOT NULL UNIQUE CHECK (
    method_code IN ('cod', 'bank_transfer', 'card', 'apple_pay', 'google_pay')
  ),
  method_name TEXT NOT NULL,
  requires_commercial_verification BOOLEAN NOT NULL DEFAULT true,
  activation_status TEXT NOT NULL DEFAULT 'DISABLED' CHECK (
    activation_status IN (
      'DISABLED',
      'CONFIGURATION_REQUIRED',
      'READY_FOR_ACTIVATION',
      'ACTIVE',
      'SUSPENDED'
    )
  ),
  public_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  private_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  owner_verified BOOLEAN NOT NULL DEFAULT false,
  configuration_completed BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_payment_method_configurations_updated_at
  BEFORE UPDATE ON public.payment_method_configurations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.payment_configuration_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  administrator_uuid UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  payment_method TEXT NOT NULL,
  previous_status TEXT NULL,
  new_status TEXT NOT NULL,
  change_description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_audit_created ON public.payment_configuration_audit (created_at DESC);

-- ------------------------------------------------------------------------------
-- 11. Telegram Administrator Notifications & Queue
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_notification_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES public.admins(user_id) ON DELETE CASCADE,
  telegram_chat_id TEXT NOT NULL,
  telegram_username TEXT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (admin_user_id, telegram_chat_id)
);

CREATE TRIGGER trg_admin_notification_targets_updated_at
  BEFORE UPDATE ON public.admin_notification_targets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.admin_link_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES public.admins(user_id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_link_codes_admin ON public.admin_link_codes (admin_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL DEFAULT 'NEW_ORDER' CHECK (
    event_type IN ('NEW_ORDER', 'ORDER_CANCELLED', 'ORDER_STATUS_UPDATED')
  ),
  idempotency_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL DEFAULT 'TELEGRAM' CHECK (channel IN ('TELEGRAM')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'SENT', 'FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts >= 1),
  last_error TEXT NULL,
  sent_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_queue_status ON public.notification_queue (status, created_at ASC);

CREATE TRIGGER trg_notification_queue_updated_at
  BEFORE UPDATE ON public.notification_queue
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 12. Contact Submissions & Server Rate Limiting
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  email TEXT NOT NULL CHECK (position('@' in email) > 1),
  phone TEXT NULL,
  subject TEXT NOT NULL CHECK (char_length(trim(subject)) >= 2),
  message TEXT NOT NULL CHECK (char_length(trim(message)) >= 5),
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'READ', 'REPLIED', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
