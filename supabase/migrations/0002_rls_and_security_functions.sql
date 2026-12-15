-- ==============================================================================
-- SOLA NATURALS — 0002: Row Level Security, Role Helpers & Atomic Functions
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Role Check Helpers (SECURITY DEFINER with safe search_path)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_admin_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT role FROM public.admins WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE user_id = auth.uid() AND role IN ('OWNER', 'ADMIN')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE user_id = auth.uid() AND role = 'OWNER'
  );
$$;

REVOKE ALL ON FUNCTION public.current_admin_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_admin_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. Auto-create customer profile on Auth signup (safe fallback if admin signup)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF COALESCE(NEW.raw_user_meta_data->>'skip_customer_profile', 'false') <> 'true' THEN
    INSERT INTO public.customer_profiles (user_id, full_name, phone)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      COALESCE(NEW.raw_user_meta_data->>'phone', '')
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 3. Payment Method Activation Lock & Audit Enforcement
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_payment_method_activation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_bank_name TEXT;
  v_holder TEXT;
  v_iban TEXT;
  v_instructions TEXT;
  v_eligible BOOLEAN;
  v_auth_done BOOLEAN;
  v_merchant_ok BOOLEAN;
  v_provider_ok BOOLEAN;
  v_test_ok BOOLEAN;
  v_provider_name TEXT;
BEGIN
  -- Prevent storing raw secret keys in database JSONB
  IF NEW.private_configuration ? 'secret_key'
     OR NEW.private_configuration ? 'api_secret'
     OR NEW.private_configuration ? 'password'
     OR NEW.private_configuration ? 'webhook_secret' THEN
    RAISE EXCEPTION 'Secret credentials must be stored only in Supabase Edge Function Secrets';
  END IF;

  IF NEW.activation_status = 'ACTIVE' THEN
    IF NEW.method_code = 'cod' THEN
      -- COD has an independent OWNER activation switch
      NEW.configuration_completed := true;
      NEW.owner_verified := true;
    ELSIF NEW.method_code = 'bank_transfer' THEN
      v_bank_name := COALESCE(trim(NEW.public_configuration->>'bank_name'), '');
      v_holder := COALESCE(trim(NEW.public_configuration->>'account_holder_name'), '');
      v_iban := COALESCE(trim(NEW.public_configuration->>'iban'), '');
      v_instructions := COALESCE(trim(NEW.public_configuration->>'transfer_instructions'), '');
      v_eligible := COALESCE((NEW.private_configuration->>'eligible_business_account_confirmed')::boolean, false);
      v_auth_done := COALESCE((NEW.private_configuration->>'commercial_authorization_confirmed')::boolean, false);

      IF v_bank_name = '' OR v_holder = '' OR v_iban = '' OR v_instructions = '' THEN
        RAISE EXCEPTION 'Bank transfer configuration is incomplete: bank_name, account_holder_name, iban, and transfer_instructions are required';
      END IF;
      IF NOT (v_eligible AND v_auth_done AND NEW.owner_verified AND NEW.configuration_completed) THEN
        RAISE EXCEPTION 'Bank transfer cannot be activated until OWNER confirms business account eligibility and commercial authorization';
      END IF;
    ELSE
      -- Card / Apple Pay / Google Pay gateways
      v_merchant_ok := COALESCE((NEW.private_configuration->>'merchant_onboarding_completed')::boolean, false);
      v_provider_ok := COALESCE((NEW.private_configuration->>'provider_verified')::boolean, false);
      v_test_ok := COALESCE((NEW.private_configuration->>'integration_test_passed')::boolean, false);
      v_provider_name := COALESCE(trim(NEW.private_configuration->>'provider_name'), '');

      IF v_provider_name = '' OR NOT (v_merchant_ok AND v_provider_ok AND v_test_ok AND NEW.owner_verified AND NEW.configuration_completed) THEN
        RAISE EXCEPTION 'Payment gateway % cannot be activated until merchant onboarding, provider verification, and live integration test are confirmed', NEW.method_code;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_payment_activation ON public.payment_method_configurations;
CREATE TRIGGER trg_enforce_payment_activation
  BEFORE INSERT OR UPDATE ON public.payment_method_configurations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_payment_method_activation();

CREATE OR REPLACE FUNCTION public.sync_public_payment_methods_and_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor UUID;
  v_active_methods TEXT[];
BEGIN
  SELECT COALESCE(array_agg(method_code ORDER BY method_code), '{}'::text[])
  INTO v_active_methods
  FROM public.payment_method_configurations
  WHERE activation_status = 'ACTIVE';

  UPDATE public.store_public_settings
  SET enabled_payment_methods = v_active_methods
  WHERE id = 'default';

  v_actor := COALESCE(NEW.updated_by, auth.uid());
  IF TG_OP = 'UPDATE' AND v_actor IS NOT NULL THEN
    IF OLD.activation_status IS DISTINCT FROM NEW.activation_status
       OR OLD.public_configuration IS DISTINCT FROM NEW.public_configuration
       OR OLD.private_configuration IS DISTINCT FROM NEW.private_configuration
       OR OLD.owner_verified IS DISTINCT FROM NEW.owner_verified THEN
      INSERT INTO public.payment_configuration_audit (
        administrator_uuid,
        payment_method,
        previous_status,
        new_status,
        change_description
      )
      VALUES (
        v_actor,
        NEW.method_code,
        OLD.activation_status,
        NEW.activation_status,
        CASE
          WHEN OLD.activation_status IS DISTINCT FROM NEW.activation_status
            THEN format('تغيير حالة وسيلة الدفع من %s إلى %s', OLD.activation_status, NEW.activation_status)
          ELSE 'تحديث إعدادات وسيلة الدفع'
        END
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_payment_audit ON public.payment_method_configurations;
CREATE TRIGGER trg_sync_payment_audit
  AFTER INSERT OR UPDATE ON public.payment_method_configurations
  FOR EACH ROW EXECUTE FUNCTION public.sync_public_payment_methods_and_audit();

-- ------------------------------------------------------------------------------
-- 4. Order Status History Trigger on Order Update
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_order_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.order_status_history (
      order_id,
      previous_status,
      new_status,
      changed_by,
      note
    )
    VALUES (
      NEW.id,
      OLD.status,
      NEW.status,
      auth.uid(),
      'تحديث حالة الطلب'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_status_history ON public.orders;
CREATE TRIGGER trg_orders_status_history
  AFTER UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_status_change();

-- ------------------------------------------------------------------------------
-- 5. Safe Public RPCs (No PII, Only Explicitly Public / Active Data)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_active_payment_methods()
RETURNS TABLE (
  method_code TEXT,
  method_name TEXT,
  public_configuration JSONB
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.method_code,
    p.method_name,
    CASE
      WHEN p.method_code = 'bank_transfer' THEN jsonb_build_object(
        'bank_name', COALESCE(p.public_configuration->>'bank_name', ''),
        'account_holder_name', COALESCE(p.public_configuration->>'account_holder_name', ''),
        'iban', COALESCE(p.public_configuration->>'iban', ''),
        'swift_bic', COALESCE(p.public_configuration->>'swift_bic', ''),
        'transfer_instructions', COALESCE(p.public_configuration->>'transfer_instructions', '')
      )
      ELSE COALESCE(p.public_configuration, '{}'::jsonb)
    END AS public_configuration
  FROM public.payment_method_configurations p
  WHERE p.activation_status = 'ACTIVE'
  ORDER BY CASE p.method_code
    WHEN 'cod' THEN 1
    WHEN 'bank_transfer' THEN 2
    WHEN 'card' THEN 3
    WHEN 'apple_pay' THEN 4
    WHEN 'google_pay' THEN 5
    ELSE 6
  END;
$$;

REVOKE ALL ON FUNCTION public.get_active_payment_methods() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_active_payment_methods() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_best_selling_products(limit_count INTEGER DEFAULT 8)
RETURNS TABLE (
  product_id UUID,
  units_sold BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    oi.product_id,
    SUM(oi.quantity)::BIGINT AS units_sold
  FROM public.order_items oi
  INNER JOIN public.orders o ON o.id = oi.order_id
  INNER JOIN public.products p ON p.id = oi.product_id
  WHERE o.status <> 'Cancelled'
    AND p.published = true
    AND oi.product_id IS NOT NULL
  GROUP BY oi.product_id
  ORDER BY units_sold DESC
  LIMIT GREATEST(1, LEAST(limit_count, 24));
$$;

REVOKE ALL ON FUNCTION public.get_best_selling_products(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_best_selling_products(INTEGER) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.resolve_uae_shipping_fee(
  p_emirate TEXT,
  p_city TEXT DEFAULT '',
  p_area TEXT DEFAULT ''
)
RETURNS TABLE (
  zone_id UUID,
  shipping_fee NUMERIC(12,2),
  estimated_days TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sz.id AS zone_id,
    sz.shipping_fee,
    sz.estimated_days
  FROM public.shipping_zones sz
  WHERE sz.enabled = true
    AND sz.emirate = p_emirate
    AND (sz.city IS NULL OR trim(sz.city) = '' OR lower(trim(sz.city)) = lower(trim(COALESCE(p_city, ''))))
    AND (sz.area IS NULL OR trim(sz.area) = '' OR lower(trim(sz.area)) = lower(trim(COALESCE(p_area, ''))))
  ORDER BY
    (CASE WHEN sz.area IS NOT NULL AND trim(sz.area) <> '' THEN 1 ELSE 0 END) DESC,
    (CASE WHEN sz.city IS NOT NULL AND trim(sz.city) <> '' THEN 1 ELSE 0 END) DESC,
    sz.created_at DESC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_uae_shipping_fee(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_uae_shipping_fee(TEXT, TEXT, TEXT) TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 6. Atomic Order Creation RPC (Restricted EXCLUSIVELY to service_role)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_idempotency_key TEXT,
  p_customer_id UUID,
  p_customer_name TEXT,
  p_customer_email TEXT,
  p_customer_phone TEXT,
  p_emirate TEXT,
  p_city TEXT,
  p_area TEXT,
  p_street TEXT,
  p_building TEXT,
  p_unit_number TEXT,
  p_delivery_instructions TEXT,
  p_payment_method TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_order RECORD;
  v_payment_row RECORD;
  v_shipping_row RECORD;
  v_item JSONB;
  v_product RECORD;
  v_product_id UUID;
  v_qty INTEGER;
  v_subtotal NUMERIC(12,2) := 0;
  v_line_total NUMERIC(12,2);
  v_shipping_fee NUMERIC(12,2);
  v_total NUMERIC(12,2);
  v_order_id UUID;
  v_order_number TEXT;
  v_initial_status TEXT;
  v_initial_payment_status TEXT;
  v_seq BIGINT;
  v_today_dubai TEXT;
BEGIN
  IF p_idempotency_key IS NULL OR char_length(trim(p_idempotency_key)) < 8 THEN
    RAISE EXCEPTION 'INVALID_IDEMPOTENCY_KEY';
  END IF;

  -- Idempotent replay protection
  SELECT id, order_number, subtotal, shipping_fee, total, currency, status, payment_method, payment_status, created_at
  INTO v_existing_order
  FROM public.orders
  WHERE idempotency_key = p_idempotency_key
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'duplicate', true,
      'order_id', v_existing_order.id,
      'order_number', v_existing_order.order_number,
      'subtotal', v_existing_order.subtotal,
      'shipping_fee', v_existing_order.shipping_fee,
      'total', v_existing_order.total,
      'currency', v_existing_order.currency,
      'status', v_existing_order.status,
      'payment_method', v_existing_order.payment_method,
      'payment_status', v_existing_order.payment_status,
      'created_at', v_existing_order.created_at
    );
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'EMPTY_CART';
  END IF;

  -- Verify payment method is explicitly ACTIVE in database
  SELECT method_code, activation_status
  INTO v_payment_row
  FROM public.payment_method_configurations
  WHERE method_code = p_payment_method
  LIMIT 1;

  IF NOT FOUND OR v_payment_row.activation_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'PAYMENT_METHOD_DISABLED';
  END IF;

  -- Resolve UAE shipping rule (never fabricate shipping fees)
  SELECT zone_id, shipping_fee, estimated_days
  INTO v_shipping_row
  FROM public.resolve_uae_shipping_fee(p_emirate, p_city, p_area);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SHIPPING_RULE_NOT_CONFIGURED';
  END IF;

  v_shipping_fee := v_shipping_row.shipping_fee;

  -- First pass: lock rows in deterministic order to avoid deadlocks and compute authoritative subtotal
  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items)
    ORDER BY (value->>'product_id') ASC
  LOOP
    v_product_id := (v_item->>'product_id')::UUID;
    v_qty := (v_item->>'quantity')::INTEGER;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY';
    END IF;

    SELECT id, name, price, currency, in_stock, stock_quantity, published
    INTO v_product
    FROM public.products
    WHERE id = v_product_id
    FOR UPDATE;

    IF NOT FOUND OR NOT v_product.published THEN
      RAISE EXCEPTION 'PRODUCT_UNAVAILABLE:%', v_product_id;
    END IF;

    IF v_product.currency <> 'AED' THEN
      RAISE EXCEPTION 'INVALID_CURRENCY';
    END IF;

    IF NOT v_product.in_stock OR v_product.stock_quantity < v_qty THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product.name;
    END IF;

    v_line_total := round(v_product.price * v_qty, 2);
    v_subtotal := v_subtotal + v_line_total;
  END LOOP;

  v_total := round(v_subtotal + v_shipping_fee, 2);
  v_seq := nextval('public.order_number_seq');
  v_today_dubai := to_char(now() AT TIME ZONE 'Asia/Dubai', 'YYYYMMDD');
  v_order_number := format('SN-%s-%s', v_today_dubai, lpad(v_seq::text, 4, '0'));

  IF p_payment_method = 'bank_transfer' THEN
    v_initial_status := 'Awaiting Payment Verification';
    v_initial_payment_status := 'AWAITING_VERIFICATION';
  ELSE
    v_initial_status := 'Pending Review';
    v_initial_payment_status := 'UNPAID';
  END IF;

  INSERT INTO public.orders (
    order_number,
    idempotency_key,
    customer_id,
    customer_name,
    customer_email,
    customer_phone,
    emirate,
    city,
    area,
    street,
    building,
    unit_number,
    delivery_instructions,
    payment_method,
    payment_status,
    subtotal,
    shipping_fee,
    total,
    currency,
    status
  )
  VALUES (
    v_order_number,
    p_idempotency_key,
    p_customer_id,
    trim(p_customer_name),
    NULLIF(trim(COALESCE(p_customer_email, '')), ''),
    trim(p_customer_phone),
    p_emirate,
    trim(p_city),
    trim(p_area),
    trim(p_street),
    trim(p_building),
    trim(p_unit_number),
    trim(COALESCE(p_delivery_instructions, '')),
    p_payment_method,
    v_initial_payment_status,
    v_subtotal,
    v_shipping_fee,
    v_total,
    'AED',
    v_initial_status
  )
  RETURNING id INTO v_order_id;

  -- Second pass: insert snapshots & decrement stock atomically
  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (v_item->>'product_id')::UUID;
    v_qty := (v_item->>'quantity')::INTEGER;

    SELECT id, name, price, stock_quantity
    INTO v_product
    FROM public.products
    WHERE id = v_product_id;

    v_line_total := round(v_product.price * v_qty, 2);

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_name_snapshot,
      unit_price,
      quantity,
      line_total
    )
    VALUES (
      v_order_id,
      v_product.id,
      v_product.name,
      v_product.price,
      v_qty,
      v_line_total
    );

    UPDATE public.products
    SET
      stock_quantity = stock_quantity - v_qty,
      in_stock = CASE WHEN (stock_quantity - v_qty) > 0 THEN true ELSE false END
    WHERE id = v_product.id;
  END LOOP;

  -- Record initial status history
  INSERT INTO public.order_status_history (
    order_id,
    previous_status,
    new_status,
    changed_by,
    note
  )
  VALUES (
    v_order_id,
    NULL,
    v_initial_status,
    p_customer_id,
    'تم إنشاء الطلب'
  );

  -- Enqueue Telegram administrator notification
  INSERT INTO public.notification_queue (
    order_id,
    event_type,
    idempotency_key,
    channel,
    status
  )
  VALUES (
    v_order_id,
    'NEW_ORDER',
    format('NEW_ORDER:%s', v_order_id),
    'TELEGRAM',
    'PENDING'
  )
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN jsonb_build_object(
    'duplicate', false,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'shipping_fee', v_shipping_fee,
    'total', v_total,
    'currency', 'AED',
    'status', v_initial_status,
    'payment_method', p_payment_method,
    'payment_status', v_initial_payment_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_atomic(TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_atomic(TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO service_role;

-- ------------------------------------------------------------------------------
-- 7. Enable Row Level Security & Policies on ALL Tables
-- ------------------------------------------------------------------------------
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_public_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_private_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_method_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_configuration_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notification_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_link_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

-- Public Catalog Tables
CREATE POLICY "Public read categories" ON public.categories
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage categories" ON public.categories
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read published products" ON public.products
  FOR SELECT TO anon, authenticated USING (published = true OR public.is_admin());
CREATE POLICY "Admins manage products" ON public.products
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read published product images" ON public.product_images
  FOR SELECT TO anon, authenticated USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id AND (p.published = true OR public.is_admin())
    )
  );
CREATE POLICY "Admins manage product images" ON public.product_images
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Customer Profiles & Addresses (Strict customer isolation + admin read)
CREATE POLICY "Customers read own profile or admin" ON public.customer_profiles
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Customers insert own profile" ON public.customer_profiles
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Customers update own profile" ON public.customer_profiles
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Customers manage own addresses" ON public.customer_addresses
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins read customer addresses" ON public.customer_addresses
  FOR SELECT TO authenticated USING (public.is_admin());

-- Admins Table (Admin can read own row; ONLY OWNER can read all or modify)
CREATE POLICY "Admin read own row or owner read all" ON public.admins
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_owner());
CREATE POLICY "Owner manage admins" ON public.admins
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Shipping Zones (Public read enabled zones; ONLY OWNER modifies)
CREATE POLICY "Public read enabled shipping zones" ON public.shipping_zones
  FOR SELECT TO anon, authenticated USING (enabled = true OR public.is_admin());
CREATE POLICY "Owner manage shipping zones" ON public.shipping_zones
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Orders & Items & History (NO anonymous select, NO direct client insert!)
CREATE POLICY "Customers read own orders or admin" ON public.orders
  FOR SELECT TO authenticated USING (customer_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admins update orders" ON public.orders
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Customers read own order items or admin" ON public.order_items
  FOR SELECT TO authenticated USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.customer_id = auth.uid()
    )
  );

CREATE POLICY "Customers read own order history or admin" ON public.order_status_history
  FOR SELECT TO authenticated USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_status_history.order_id AND o.customer_id = auth.uid()
    )
  );
CREATE POLICY "Admins insert order history" ON public.order_status_history
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

-- Store Settings
CREATE POLICY "Public read public store settings" ON public.store_public_settings
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Owner manage public store settings" ON public.store_public_settings
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

CREATE POLICY "Owner manage private store settings" ON public.store_private_settings
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Payment Configurations & Audit (ONLY OWNER manages; ADMIN can read non-secret status)
CREATE POLICY "Owner manage payment configurations" ON public.payment_method_configurations
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY "Admins read payment method status" ON public.payment_method_configurations
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY "Owner read payment audit" ON public.payment_configuration_audit
  FOR SELECT TO authenticated USING (public.is_owner());
CREATE POLICY "Owner insert payment audit" ON public.payment_configuration_audit
  FOR INSERT TO authenticated WITH CHECK (public.is_owner());

-- Telegram Notification Targets & Link Codes & Queue
CREATE POLICY "Owner manage all notification targets or admin read own" ON public.admin_notification_targets
  FOR SELECT TO authenticated USING (admin_user_id = auth.uid() OR public.is_owner());
CREATE POLICY "Owner manage notification targets" ON public.admin_notification_targets
  FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());

-- Raw link code hashes are private to service_role / OWNER
CREATE POLICY "Owner read link codes metadata" ON public.admin_link_codes
  FOR SELECT TO authenticated USING (public.is_owner());

CREATE POLICY "Admins read notification queue" ON public.notification_queue
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins update notification queue" ON public.notification_queue
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Contact Messages (Admins read/update; inserts happen via Edge Function service_role after Turnstile)
CREATE POLICY "Admins manage contact messages" ON public.contact_messages
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Rate Limit Buckets: strictly service_role only (RLS enabled with no public policies)
