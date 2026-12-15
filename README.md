# Sola Naturals — منصة التجارة الإلكترونية لدولة الإمارات العربية المتحدة

منصة تجارة إلكترونية متكاملة وموجهة للإنتاج التجاري لعلامة **Sola Naturals**، مخصصة حصرياً لعملاء **دولة الإمارات العربية المتحدة** باللغة العربية (`RTL`)، والعملة الإماراتية (**AED**)، وتوقيت **Asia/Dubai**.

---

## 1. الحالة الحالية للمشروع (ما تم تنفيذه وما يتطلب إعداداً خارجياً)

### ما تم تنفيذه في الكود
- **الواجهة الأمامية (React + Vite + TypeScript + Tailwind CSS + React Router)**:
  - تصميم عربي RTL بهوية طبيعية هادئة (Warm Ivory, Sage Green, Muted Olive, Natural Beige).
  - الصفحة الرئيسية، كتالوج المنتجات مع البحث والفلترة والترتيب والترقيم، صفحة تفاصيل المنتج ومعرض الصور، السلة، الدفع، وتأكيد الطلب.
  - جميع الصفحات التعريفية والسياسات (`من نحن`، `دليل التسوق`، `وسائل الدفع`، `سياسة الشحن`، `سياسة الاستبدال والاسترجاع`، `سياسة الخصوصية`، `الشروط والأحكام`، `تواصل معنا`، `404`).
  - حسابات العملاء (`/account`) مع نظرة عامة، الملف الشخصي، الطلبات، العناوين الإماراتية المحفوظة، تغيير كلمة المرور، والمصادقة الثنائية الاختيارية (MFA).
  - لوحة الإدارة متعددة الصلاحيات (`/admin`) بصلاحيتي `OWNER` و`ADMIN`، شاملة الإحصائيات الفعلية، المنتجات، الصور، الأقسام، الطلبات، العملاء، المدفوعات، قفل تفعيل وسائل الدفع، الشحن الإماراتي، إشعارات تيليغرام، إدارة المدراء، وإعدادات المتجر.
- **قاعدة البيانات والأمان (`supabase/migrations/`)**:
  - 5 ملفات SQL كاملة تغطي 19 جدولاً، سياسات Row Level Security (RLS) مع فرض `aal2` للمدراء عند تفعيل MFA، تقييد تحديثات الطلبات المالية، الدالة الذرية لإنشاء الطلبات `create_order_atomic`، مشغّل قفل تفعيل وسائل الدفع `enforce_payment_method_activation`، وسجل التدقيق.
  - حاويات التخزين (`product-images` عامة للقراءة، `order-proofs` خاصة بالكامل).
- **العمليات الخادمية (`supabase/functions/`)**:
  - 9 دوال Edge Functions: `create-order`، `upload-payment-proof`، `get-payment-proof-url`، `process-notifications`، `telegram-webhook`، `admin-link-code`، `admin-manage-admins`، `contact-submit`، و`register-customer`.
- **النشر والاختبارات**:
  - إعدادات Cloudflare Pages (`public/_redirects`، `public/_headers`، `public/robots.txt`، `public/sitemap.xml`، `vite.config.ts`).
  - اختبارات آلية عبر `Vitest` و`Testing Library`.

### ما يتطلب استكمال المالك للإعداد الخارجي (External Configuration)
- تطبيق ملفات الترحيل `supabase/migrations/*.sql` على مشروع Supabase بعد مراجعتها.
- نشر دوال Edge Functions وضبط أسرارها (`TELEGRAM_BOT_TOKEN`، `TELEGRAM_WEBHOOK_SECRET`، `TURNSTILE_SECRET_KEY`، `APP_BASE_URL`).
- إعداد مزود بريد مخصص (Custom SMTP) في Supabase Auth للإطلاق التجاري.
- إنشاء حساب المالك الأول في Supabase Auth وإدراج `UUID` الخاص به في جدول `admins` بدور `OWNER`.
- إعداد مفاتيح Cloudflare Turnstile (`VITE_TURNSTILE_SITE_KEY` و`TURNSTILE_SECRET_KEY`).
- ضبط تسعيرات الشحن الإماراتية (AED) في لوحة الإدارة ← الشحن.
- تفعيل وسائل الدفع المطلوبة (الدفع عند الاستلام، التحويل البنكي التجاري بعد تأكيد الآيبان والتراخيص، أو بوابات الدفع بعد إتمام التعاقد التجاري والاختبار الفعلي).

---

## 2. متطلبات التشغيل والتثبيت المحلي

- **Node.js** 20+ و **npm** 10+
- **Supabase CLI** (لنشر الترحيلات وEdge Functions عند الجاهزية)

```bash
npm install
```

انسخ ملف البيئة النموذجي:

```bash
cp .env.example .env.local
```

متغيرات الواجهة الأمامية المسموح بها في `.env.local` (وفي Cloudflare Pages):

| المتغير | الوصف |
|---|---|
| `VITE_SUPABASE_URL` | رابط مشروع Supabase (`https://qegevcrkmzmxisifybxe.supabase.co`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | المفتاح العام Publishable Key لمشروع Supabase |
| `VITE_TURNSTILE_SITE_KEY` | مفتاح الموقع العام من Cloudflare Turnstile |
| `VITE_APP_URL` | رابط الموقع المنشور (`https://sola-naturals.pages.dev`) |

> [!CAUTION]
> **تحذير أمني:** لا تضع أبداً `service_role` أو `TELEGRAM_BOT_TOKEN` أو `TURNSTILE_SECRET_KEY` أو كلمات مرور SMTP في متغيرات `VITE_*` أو في GitHub.

---

## 3. تهيئة قاعدة البيانات (Supabase PostgreSQL)

1. راجع الملفات الخمسة داخل [`supabase/migrations/`](supabase/migrations/):
   - `0001_initial_schema.sql`: الجداول والقيود والفهارس.
   - `0002_rls_and_security_functions.sql`: RLS، صلاحيات `OWNER`/`ADMIN`، الدوال الآمنة، وقفل الدفع.
   - `0003_storage_buckets_and_policies.sql`: حاويات `product-images` و`order-proofs`.
   - `0004_initial_seed_defaults.sql`: الإعدادات العامة الافتراضية وحالات الدفع المعطلة (`DISABLED`).
   - `0005_security_hardening.sql`: فرض `MFA AAL2` في RLS للمدراء، حماية الحقول المالية في `orders`، وتقييد القراءة المباشرة لـ `payment_method_configurations` بـ `OWNER`.
2. راجع أيضاً [`supabase/README_MIGRATIONS.md`](supabase/README_MIGRATIONS.md).
3. طبّق الترحيلات بالترتيب من **Supabase Dashboard → SQL Editor** أو عبر Supabase CLI:
   ```bash
   supabase link --project-ref qegevcrkmzmxisifybxe
   supabase db push
   ```

---

## 4. إعداد المصادقة والبريد الإلكتروني (Custom SMTP)

1. في **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL**: `https://sola-naturals.pages.dev`
   - **Redirect URLs**: أضف `https://sola-naturals.pages.dev/**` و`http://localhost:5173/**`.
2. في **Authentication → Providers → Email**:
   - فعّل **Confirm email** (تأكيد البريد إلزامي).
3. في **Project Settings → Auth → SMTP Settings**:
   - لا تعتمد على خدمة البريد التجريبية الافتراضية في Supabase للإطلاق التجاري.
   - اربط خادم SMTP رسمي (مثل Resend أو Postmark أو Amazon SES أو SendGrid) واضبط المرسل الرسمي لنطاق المتجر، ثم اختبر رسائل التأكيد واستعادة كلمة المرور فعلياً.

---

## 5. إنشاء المالك الأول (OWNER) وإضافة المدراء (ADMIN)

### تهيئة المالك الأول (Bootstrap)
1. أنشئ حساب المستخدم للمالك في **Supabase Dashboard → Authentication → Users → Add user** (أو عبر التسجيل وتأكيد البريد).
2. انسخ **`User UID`** الخاص به من لوحة Supabase Auth.
3. نفّذ الأمر التالي في **Supabase SQL Editor**:
   ```sql
   INSERT INTO public.admins (user_id, role)
   VALUES ('<OWNER_AUTH_USER_UUID>', 'OWNER');
   ```

### إضافة مدراء إضافيين
- بعد تسجيل دخول المالك إلى `/admin`، انتقل إلى تبويب **المدراء** وأدخل البريد الإلكتروني أو `UUID` واختر الدور (`ADMIN` أو `OWNER`).
- يمكن أيضاً للمالك تفعيل المصادقة الثنائية (MFA) من صفحة `/account` ← أمان الحساب.

---

## 6. نشر Edge Functions وضبط الأسرار

انشر الدوال التسع إلى Supabase:

```bash
supabase functions deploy create-order
supabase functions deploy upload-payment-proof
supabase functions deploy get-payment-proof-url
supabase functions deploy process-notifications
supabase functions deploy telegram-webhook
supabase functions deploy admin-link-code
supabase functions deploy admin-manage-admins
supabase functions deploy contact-submit
supabase functions deploy register-customer
```

ثم عيّن الأسرار (Secrets) في Supabase:

```bash
supabase secrets set APP_BASE_URL="https://sola-naturals.pages.dev"
supabase secrets set TURNSTILE_SECRET_KEY="<YOUR_TURNSTILE_SECRET_KEY>"
supabase secrets set TELEGRAM_BOT_TOKEN="<YOUR_TELEGRAM_BOT_TOKEN>"
supabase secrets set TELEGRAM_WEBHOOK_SECRET="<RANDOM_STRONG_SECRET>"
```

*(للتطوير المحلي فقط عند عدم وجود مفاتيح Turnstile بعد، يمكن إضافة `ALLOW_LOCAL_DEV_BYPASS=true` محلياً فقط، ولا يُستخدم مطلقاً في الإنتاج.)*

---

## 7. إعداد بوت تيليغرام (Sola Naturals Notifications)

1. أنشئ البوت عبر `@BotFather` في تيليغرام باسم **Sola Naturals Notifications** واحصل على `TELEGRAM_BOT_TOKEN`.
2. عيّن `TELEGRAM_BOT_TOKEN` و`TELEGRAM_WEBHOOK_SECRET` في أسرار Supabase كما في القسم 6.
3. اربط Webhook البوت بدالة `telegram-webhook`:
   ```bash
   curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{
       "url": "https://qegevcrkmzmxisifybxe.supabase.co/functions/v1/telegram-webhook",
       "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"
     }'
   ```
4. لربط أي مدير: من لوحة الإدارة (`/admin` ← **إشعارات تيليغرام**)، ينشئ المالك رمز ربط مؤقت (صالح 15 دقيقة لمرة واحدة)، ثم يفتح المدير البوت ويرسل `/start` متبوعاً بالرمز.
5. ترسل الإشعارات رقم الطلب، الإجمالي بالدرهم (`AED`)، وسيلة الدفع، الحالة، ورابط لوحة الإدارة فقط (دون أي بيانات شخصية للعميل).

---

## 8. إعداد Cloudflare Turnstile

1. أنشئ Widget في لوحة Cloudflare Turnstile للنطاق `sola-naturals.pages.dev` (ونطاقك المخصص مستقبلاً).
2. أضف `Site Key` إلى `VITE_TURNSTILE_SITE_KEY` في Cloudflare Pages، و`Secret Key` إلى `TURNSTILE_SECRET_KEY` في Supabase Secrets.

---

## 9. إعداد المدفوعات والشحن داخل الإمارات (AED)

- **الشحن (OWNER فقط)**: من `/admin` ← **الشحن (الإمارات)**، أضف تسعيرات التوصيل لكل إمارة (أبوظبي، دبي، الشارقة، عجمان، أم القيوين، رأس الخيمة، الفجيرة) بالدرهم الإماراتي. لن يتمكن العملاء من إتمام الطلب لإمارة بدون قاعدة شحن مفعّلة.
- **قفل تفعيل وسائل الدفع (OWNER فقط)**:
  - تبدأ جميع وسائل الدفع في حالة `DISABLED`.
  - **الدفع عند الاستلام (`cod`)**: مفتاح تفعيل مستقل بيد المالك.
  - **التحويل البنكي الإماراتي (`bank_transfer`)**: يتطلب إدخال اسم البنك، اسم صاحب الحساب، IBAN، تعليمات التحويل، وتأكيد صلاحية الحساب التجاري والتراخيص قبل أن يسمح مشغّل قاعدة البيانات بتحويل الحالة إلى `ACTIVE`.
  - **البطاقات / Apple Pay / Google Pay**: تبقى معطّلة حتى إتمام التعاقد التجاري، وضع مفاتيح المزود السرية في Edge Function Secrets، التحقق من Webhook، وإتمام اختبار حقيقي.
- **رقم واتساب الرسمي**: يضبطه المالك من `/admin` ← **إعدادات المتجر** بصيغة `+971`.

---

## 10. التشغيل المحلي، البناء، والاختبارات

```bash
# فحص الأنواع (TypeScript)
npm run lint

# تشغيل الاختبارات الآلية (Vitest)
npm run test

# بناء نسخة الإنتاج
npm run build
```

---

## 11. النشر على Cloudflare Pages

- **المستودع**: مستودع GitHub الخاص `sola-naturals`
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Production branch**: `main` (الفرع الحالي المضبوط في المستودع)
- **متغيرات البيئة في Cloudflare Pages**: `VITE_SUPABASE_URL`، `VITE_SUPABASE_PUBLISHABLE_KEY`، `VITE_TURNSTILE_SITE_KEY`، `VITE_APP_URL`
- تم تضمين [`public/_redirects`](public/_redirects) (`/* /index.html 200`) لدعم التوجيه المباشر لصفحات SPA.
- عند إضافة نطاق مخصص لاحقاً، اربطه في Cloudflare Pages وحدّث `VITE_APP_URL` و`APP_BASE_URL` وRedirect URLs في Supabase Auth وTurnstile.
- إضافة المنتجات وتعديل الأسعار والنشر من لوحة الإدارة لا تتطلب إعادة بناء أو إعادة نشر الواجهة.

---

## 12. استكشاف الأخطاء وإصلاحها

- **رسالة "تعذر الاتصال بقاعدة البيانات"**: تحقق من قيم `VITE_SUPABASE_URL` و`VITE_SUPABASE_PUBLISHABLE_KEY` وتأكد من تطبيق الترحيلات.
- **تعطل زر إتمام الطلب مع رسالة "تسعيرة التوصيل غير مهيأة"**: يجب أن يضيف المالك قاعدة شحن للإمارة المختارة في لوحة الإدارة ← الشحن.
- **رسالة "خيارات الدفع غير متاحة مؤقتاً"**: جميع وسائل الدفع معطلة افتراضياً؛ يجب على المالك تفعيل وسيلة دفع واحدة على الأقل من لوحة الإدارة ← المدفوعات.
- **فشل إرسال إشعارات تيليغرام**: تحقق من `TELEGRAM_BOT_TOKEN` و`TELEGRAM_WEBHOOK_SECRET` ومن ربط حساب مدير واحد على الأقل؛ يمكن إعادة الإرسال من طابور الإشعارات في `/admin`.
