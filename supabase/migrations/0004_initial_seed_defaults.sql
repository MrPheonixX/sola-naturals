-- ==============================================================================
-- SOLA NATURALS — 0004: Safe Initial Defaults (NO Fake Data, NO Active Gateways)
-- ==============================================================================

-- 1. Public store settings (UAE / AED / Arabic)
INSERT INTO public.store_public_settings (
  id,
  store_name,
  logo_url,
  description,
  public_contact_information,
  currency,
  enabled_payment_methods,
  public_content
)
VALUES (
  'default',
  'Sola Naturals',
  '',
  'علامة إماراتية تُعنى بالمنتجات الطبيعية ومنتجات أسلوب الحياة الهادئ المصممة بعناية لعملائنا في دولة الإمارات العربية المتحدة.',
  jsonb_build_object(
    'country', 'الإمارات العربية المتحدة',
    'timezone', 'Asia/Dubai',
    'whatsapp_number', '',
    'support_email', '',
    'working_hours', 'الإثنين - السبت | 9:00 صباحاً - 6:00 مساءً بتوقيت الإمارات'
  ),
  'AED',
  '{}'::text[],
  jsonb_build_object(
    'hero_title', 'نقاء الطبيعة في تفاصيل يومك',
    'hero_subtitle', 'منتجات طبيعية مختارة بعناية لتعزيز جودة الحياة والسكينة، مع التوصيل لجميع إمارات الدولة.',
    'about_body', 'تأسست Sola Naturals لتقديم تجربة متوازنة تجمع بين بساطة المكونات الطبيعية وجودة الاختيار، لعملائنا في دولة الإمارات العربية المتحدة فقط.',
    'shopping_guide', 'اختر المنتجات المناسبة، أضفها إلى سلة التسوق، ثم أدخل عنوانك داخل دولة الإمارات العربية المتحدة واختر وسيلة الدفع المتاحة لإتمام الطلب.',
    'shipping_policy', 'يتم احتساب رسوم التوصيل بالدرهم الإماراتي وفق قواعد التوصيل المعتمدة لكل إمارة ومنطقة داخل دولة الإمارات العربية المتحدة.',
    'return_policy', 'يمكن طلب الاستبدال أو الاسترجاع للمنتجات غير المفتوحة وبحالتها الأصلية خلال 7 أيام من تاريخ الاستلام في دولة الإمارات العربية المتحدة.',
    'privacy_policy', 'نلتزم بحماية بيانات عملائنا في دولة الإمارات وعدم مشاركتها مع أي أطراف غير مخولة، وتُستخدم البيانات فقط لمعالجة الطلبات والتوصيل.',
    'terms_conditions', 'تخضع جميع الطلبات والمعاملات المالية للأنظمة المعمول بها في دولة الإمارات العربية المتحدة وتُحتسب جميع الأسعار بالدرهم الإماراتي (AED).'
  )
)
ON CONFLICT (id) DO NOTHING;

-- 2. Private store settings (empty until OWNER configures)
INSERT INTO public.store_private_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 3. Payment Method Configurations — ALL DISABLED BY DEFAULT
INSERT INTO public.payment_method_configurations (
  method_code,
  method_name,
  requires_commercial_verification,
  activation_status,
  public_configuration,
  private_configuration,
  owner_verified,
  configuration_completed
)
VALUES
  (
    'cod',
    'الدفع عند الاستلام',
    false,
    'DISABLED',
    jsonb_build_object('instructions', 'الدفع نقداً عند استلام الطلب داخل دولة الإمارات العربية المتحدة.'),
    '{}'::jsonb,
    false,
    false
  ),
  (
    'bank_transfer',
    'التحويل البنكي الإماراتي',
    true,
    'DISABLED',
    jsonb_build_object(
      'bank_name', '',
      'account_holder_name', '',
      'iban', '',
      'swift_bic', '',
      'transfer_instructions', ''
    ),
    jsonb_build_object(
      'eligible_business_account_confirmed', false,
      'commercial_authorization_confirmed', false
    ),
    false,
    false
  ),
  (
    'card',
    'البطاقة الائتمانية / بطاقة الخصم',
    true,
    'DISABLED',
    '{}'::jsonb,
    jsonb_build_object(
      'provider_name', '',
      'merchant_onboarding_completed', false,
      'provider_verified', false,
      'integration_test_passed', false
    ),
    false,
    false
  ),
  (
    'apple_pay',
    'Apple Pay',
    true,
    'DISABLED',
    '{}'::jsonb,
    jsonb_build_object(
      'provider_name', '',
      'merchant_onboarding_completed', false,
      'provider_verified', false,
      'integration_test_passed', false
    ),
    false,
    false
  ),
  (
    'google_pay',
    'Google Pay',
    true,
    'DISABLED',
    '{}'::jsonb,
    jsonb_build_object(
      'provider_name', '',
      'merchant_onboarding_completed', false,
      'provider_verified', false,
      'integration_test_passed', false
    ),
    false,
    false
  )
ON CONFLICT (method_code) DO NOTHING;

-- NOTE ON SHIPPING ZONES:
-- Shipping zones are intentionally NOT pre-populated with fabricated prices.
-- The OWNER must configure official AED shipping fees per Emirate / zone
-- in Admin Dashboard -> Shipping before orders can be placed.
