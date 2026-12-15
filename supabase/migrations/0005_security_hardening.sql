-- ==============================================================================
-- SOLA NATURALS — 0005: Security Hardening (MFA AAL2, Order Immutability, RLS)
-- ==============================================================================
-- Review carefully before applying to production Supabase project.

-- ------------------------------------------------------------------------------
-- 1. Enforce MFA AAL2 when the authenticated user has verified TOTP factors
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_required_aal()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN EXISTS (
      SELECT 1 FROM auth.mfa_factors
      WHERE user_id = auth.uid() AND status = 'verified'
    ) THEN COALESCE(auth.jwt()->>'aal', 'aal1') = 'aal2'
    ELSE true
  END;
$$;

REVOKE ALL ON FUNCTION public.has_required_aal() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_required_aal() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.has_required_aal()
    AND EXISTS (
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
  SELECT public.has_required_aal()
    AND EXISTS (
      SELECT 1 FROM public.admins
      WHERE user_id = auth.uid() AND role = 'OWNER'
    );
$$;

CREATE OR REPLACE FUNCTION public.current_admin_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT CASE
    WHEN public.has_required_aal() THEN (
      SELECT role FROM public.admins WHERE user_id = auth.uid() LIMIT 1
    )
    ELSE NULL
  END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Restrict Admin Order Updates (Table/Column Privileges + Immutable Trigger)
-- ------------------------------------------------------------------------------
-- SECURITY INVOKER so current_user reflects the actual executing PostgreSQL role
-- ('authenticated', 'service_role', 'postgres') and cannot be spoofed.
CREATE OR REPLACE FUNCTION public.protect_order_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF OLD.id IS DISTINCT FROM NEW.id
     OR OLD.order_number IS DISTINCT FROM NEW.order_number
     OR OLD.idempotency_key IS DISTINCT FROM NEW.idempotency_key
     OR OLD.customer_id IS DISTINCT FROM NEW.customer_id
     OR OLD.customer_name IS DISTINCT FROM NEW.customer_name
     OR OLD.customer_email IS DISTINCT FROM NEW.customer_email
     OR OLD.customer_phone IS DISTINCT FROM NEW.customer_phone
     OR OLD.emirate IS DISTINCT FROM NEW.emirate
     OR OLD.city IS DISTINCT FROM NEW.city
     OR OLD.area IS DISTINCT FROM NEW.area
     OR OLD.street IS DISTINCT FROM NEW.street
     OR OLD.building IS DISTINCT FROM NEW.building
     OR OLD.unit_number IS DISTINCT FROM NEW.unit_number
     OR OLD.delivery_instructions IS DISTINCT FROM NEW.delivery_instructions
     OR OLD.payment_method IS DISTINCT FROM NEW.payment_method
     OR OLD.transfer_proof_path IS DISTINCT FROM NEW.transfer_proof_path
     OR OLD.subtotal IS DISTINCT FROM NEW.subtotal
     OR OLD.shipping_fee IS DISTINCT FROM NEW.shipping_fee
     OR OLD.total IS DISTINCT FROM NEW.total
     OR OLD.currency IS DISTINCT FROM NEW.currency
     OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
    RAISE EXCEPTION 'IMMUTABLE_ORDER_FIELDS: Admins may only update status, payment_status, payment_reference, and admin_notes';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_order_immutable_fields ON public.orders;
CREATE TRIGGER trg_protect_order_immutable_fields
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.protect_order_immutable_fields();

-- Remove ALL default table-level privileges on private tables from PUBLIC, anon,
-- and grant strictly minimal privileges needed alongside RLS.
REVOKE ALL ON TABLE public.orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.orders TO authenticated;
GRANT UPDATE (status, payment_status, payment_reference, admin_notes) ON TABLE public.orders TO authenticated;
GRANT ALL ON TABLE public.orders TO service_role;

REVOKE ALL ON TABLE public.order_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.order_items TO authenticated;
GRANT ALL ON TABLE public.order_items TO service_role;

REVOKE ALL ON TABLE public.order_status_history FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.order_status_history TO authenticated;
GRANT ALL ON TABLE public.order_status_history TO service_role;

REVOKE ALL ON TABLE public.rate_limit_buckets FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.rate_limit_buckets TO service_role;

REVOKE ALL ON TABLE public.admins FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.store_private_settings FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.payment_method_configurations FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.payment_configuration_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.payment_configuration_audit TO authenticated;
GRANT ALL ON TABLE public.payment_configuration_audit TO service_role;

REVOKE ALL ON TABLE public.admin_notification_targets FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.admin_link_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_link_codes TO authenticated;
GRANT ALL ON TABLE public.admin_link_codes TO service_role;

REVOKE ALL ON TABLE public.notification_queue FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.notification_queue TO authenticated;
GRANT ALL ON TABLE public.notification_queue TO service_role;

REVOKE ALL ON TABLE public.contact_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.contact_messages TO authenticated;
GRANT ALL ON TABLE public.contact_messages TO service_role;

REVOKE ALL ON TABLE public.customer_profiles FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.customer_addresses FROM PUBLIC, anon;

-- ------------------------------------------------------------------------------
-- 3. Restrict payment_method_configurations SELECT for ADMIN (OWNER-only table)
--    and pin updated_by to auth.uid() in audit trigger
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins read payment method status" ON public.payment_method_configurations;

CREATE OR REPLACE FUNCTION public.get_payment_methods_status_for_admin()
RETURNS TABLE (
  id UUID,
  method_code TEXT,
  method_name TEXT,
  requires_commercial_verification BOOLEAN,
  activation_status TEXT,
  owner_verified BOOLEAN,
  configuration_completed BOOLEAN,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.method_code,
    p.method_name,
    p.requires_commercial_verification,
    p.activation_status,
    p.owner_verified,
    p.configuration_completed,
    p.updated_at
  FROM public.payment_method_configurations p
  ORDER BY p.method_code;
END;
$$;

REVOKE ALL ON FUNCTION public.get_payment_methods_status_for_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_payment_methods_status_for_admin() TO authenticated;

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
  IF auth.uid() IS NOT NULL THEN
    NEW.updated_by := auth.uid();
  END IF;

  -- Prevent storing raw secret keys in database JSONB
  IF NEW.private_configuration ? 'secret_key'
     OR NEW.private_configuration ? 'api_secret'
     OR NEW.private_configuration ? 'password'
     OR NEW.private_configuration ? 'webhook_secret' THEN
    RAISE EXCEPTION 'Secret credentials must be stored only in Supabase Edge Function Secrets';
  END IF;

  IF NEW.activation_status = 'ACTIVE' THEN
    IF NEW.method_code = 'cod' THEN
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

-- ------------------------------------------------------------------------------
-- 4. Hide actual sales figures from public get_best_selling_products RPC
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_best_selling_products(INTEGER);

CREATE OR REPLACE FUNCTION public.get_best_selling_products(limit_count INTEGER DEFAULT 8)
RETURNS TABLE (
  product_id UUID
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT oi.product_id
  FROM public.order_items oi
  INNER JOIN public.orders o ON o.id = oi.order_id
  INNER JOIN public.products p ON p.id = oi.product_id
  WHERE o.status <> 'Cancelled'
    AND p.published = true
    AND oi.product_id IS NOT NULL
  GROUP BY oi.product_id
  ORDER BY SUM(oi.quantity) DESC
  LIMIT GREATEST(1, LEAST(limit_count, 24));
$$;

REVOKE ALL ON FUNCTION public.get_best_selling_products(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_best_selling_products(INTEGER) TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 5. Aggregate duplicate product_ids in create_order_atomic to prevent stock bypass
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
  v_item RECORD;
  v_product RECORD;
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

  -- Reject any element with invalid or non-positive quantity before aggregating
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS elem
    WHERE COALESCE((elem->>'quantity')::INTEGER, 0) <= 0
  ) THEN
    RAISE EXCEPTION 'INVALID_QUANTITY';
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

  -- First pass: aggregate quantities per product_id and lock rows in deterministic order
  FOR v_item IN
    SELECT
      (elem->>'product_id')::UUID AS product_id,
      SUM((elem->>'quantity')::INTEGER)::INTEGER AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'product_id')::UUID
    ORDER BY (elem->>'product_id')::UUID ASC
  LOOP
    SELECT id, name, price, currency, in_stock, stock_quantity, published
    INTO v_product
    FROM public.products
    WHERE id = v_item.product_id
    FOR UPDATE;

    IF NOT FOUND OR NOT v_product.published THEN
      RAISE EXCEPTION 'PRODUCT_UNAVAILABLE:%', v_item.product_id;
    END IF;

    IF v_product.currency <> 'AED' THEN
      RAISE EXCEPTION 'INVALID_CURRENCY';
    END IF;

    IF NOT v_product.in_stock OR v_product.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_product.name;
    END IF;

    v_line_total := round(v_product.price * v_item.quantity, 2);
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

  -- Second pass: insert snapshots & decrement stock atomically per aggregated product
  FOR v_item IN
    SELECT
      (elem->>'product_id')::UUID AS product_id,
      SUM((elem->>'quantity')::INTEGER)::INTEGER AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'product_id')::UUID
    ORDER BY (elem->>'product_id')::UUID ASC
  LOOP
    SELECT id, name, price, stock_quantity
    INTO v_product
    FROM public.products
    WHERE id = v_item.product_id;

    v_line_total := round(v_product.price * v_item.quantity, 2);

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
      v_item.quantity,
      v_line_total
    );

    UPDATE public.products
    SET
      stock_quantity = stock_quantity - v_item.quantity,
      in_stock = CASE WHEN (stock_quantity - v_item.quantity) > 0 THEN true ELSE false END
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
-- 6. Guard store_private_settings against accidental secret storage
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_secrets_in_private_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_combined TEXT;
BEGIN
  v_combined := lower(
    COALESCE(NEW.bank_details::text, '') || ' ' ||
    COALESCE(NEW.shipping_configuration::text, '') || ' ' ||
    COALESCE(NEW.private_contact_information::text, '') || ' ' ||
    COALESCE(NEW.administrative_preferences::text, '') || ' ' ||
    COALESCE(NEW.provider_configuration_references::text, '')
  );

  IF v_combined ~ '"(api_secret|secret_key|webhook_secret|password|private_key|bot_token|service_role_key)"\s*:' THEN
    RAISE EXCEPTION 'Secret keys, tokens, and passwords must be stored only in Supabase Edge Function Secrets';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_secrets_private_settings ON public.store_private_settings;
CREATE TRIGGER trg_prevent_secrets_private_settings
  BEFORE INSERT OR UPDATE ON public.store_private_settings
  FOR EACH ROW EXECUTE FUNCTION public.prevent_secrets_in_private_settings();
