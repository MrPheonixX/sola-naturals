# مراجعة ترحيلات قاعدة البيانات — Sola Naturals

> [!IMPORTANT]
> **لم يتم تنفيذ هذه الترحيلات تلقائياً على قاعدة بيانات الإنتاج.**
> يجب مراجعة كل ملف SQL أدناه ثم تطبيقه بالترتيب عبر Supabase SQL Editor أو `supabase db push` بعد ربط المشروع.

## ملخص ملفات الترحيل

1. **`0001_initial_schema.sql`**
   - ينشئ جداول الكتالوج (`categories`, `products`, `product_images`) بعملة `AED` فقط.
   - ينشئ جداول العملاء (`customer_profiles`, `customer_addresses`) المقيدة بإمارات الدولة السبع وبأرقام هواتف `+971`.
   - ينشئ جدول المدراء (`admins`) باستخدام `user_id` و`role` (`OWNER` / `ADMIN`) دون تخزين أي بريد إلكتروني أو كلمة مرور.
   - ينشئ جداول الطلبات (`orders`, `order_items`, `order_status_history`) مع حفظ لقطات الأسعار والأسماء في `order_items` وقواعد `ON DELETE SET NULL`.
   - ينشئ جداول الإعدادات العامة والخاصة، مناطق الشحن الإماراتية (`shipping_zones`)، إعدادات الدفع (`payment_method_configurations`)، سجل تدقيق الدفع (`payment_configuration_audit`)، طابور إشعارات تيليغرام (`notification_queue`)، وأكواد الربط المشفرة (`admin_link_codes`).

2. **`0002_rls_and_security_functions.sql`**
   - ينشئ دوال التحقق الآمنة (`is_admin()`, `is_owner()`, `current_admin_role()`) بصلاحية `SECURITY DEFINER` ومسار بحث آمن `SET search_path = public, auth`.
   - ينشئ مشغّل `enforce_payment_method_activation` الذي يمنع تفعيل التحويل البنكي أو بوابات الدفع قبل استكمال الإعداد والتحقق من المالك (`OWNER`)، ويمنع تخزين مفاتيح سرية داخل JSONB.
   - ينشئ الدالة الذرية `create_order_atomic` المقصورة على `service_role` فقط، للتحقق من المخزون والأسعار وحساب الشحن ومنع الطلبات المكررة.
   - يفعّل Row Level Security (RLS) على جميع الجداول الـ 19 مع عزل تام لبيانات العملاء وحماية الإعدادات الخاصة.

3. **`0003_storage_buckets_and_policies.sql`**
   - ينشئ حاوية `product-images` (قراءة عامة، رفع وتعديل وحذف للمدراء فقط).
   - ينشئ حاوية `order-proofs` (خاصة بالكامل، لا قراءة عامة ولا استعراض عام، للمدراء المصرح لهم فقط).

4. **`0004_initial_seed_defaults.sql`**
   - يدرج الإعدادات الافتراضية العامة لمتجر `Sola Naturals` بالدرهم الإماراتي وتوقيت `Asia/Dubai`.
   - يدرج وسائل الدفع الخمس في حالة `DISABLED` افتراضياً.
   - **ملاحظة**: لا يُدرج أي أسعار شحن وهمية أو منتجات وهمية.

5. **`0005_security_hardening.sql`**
   - يفرض مستوى التحقق الثنائي `aal2` عبر `has_required_aal()` داخل `is_admin()` و`is_owner()` و`current_admin_role()` متى كان لدى المدير عامل MFA مفعّل.
   - يمنع تعديل الحقول المالية وحقول العميل في `orders` بعد الإنشاء (عبر Trigger `SECURITY INVOKER` وصلاحيات أعمدة محددة)، ويسحب الصلاحيات الافتراضية من `PUBLIC` و`anon` عن جميع الجداول الخاصة.
   - يقصر القراءة المباشرة لجدول `payment_method_configurations` على `OWNER` فقط ويوفر دالة `get_payment_methods_status_for_admin()` لحالات العرض الآمنة لـ `ADMIN`، ويثبّت `updated_by := auth.uid()`.
   - يزيل أرقام المبيعات (`units_sold`) من دالة `get_best_selling_products` العامة ويعيد ترتيب المعرفات فقط دون كشف أرقام المبيعات للزوار.
   - يجمّع كميات المنتجات المكررة داخل `create_order_atomic` قبل قفل المخزون وخصمه.
   - يمنع تخزين مفاتيح سرية أو كلمات مرور في `store_private_settings`.

## تهيئة المالك الأول (OWNER Bootstrap)

بعد إنشاء حساب المالك في **Supabase Auth → Users** ونسخ `User UID`:

```sql
INSERT INTO public.admins (user_id, role)
VALUES ('<USER_UUID_FROM_SUPABASE_AUTH>', 'OWNER');
```

لإضافة مدراء لاحقين، يمكن للمالك إضافتهم من لوحة الإدارة (`/admin`) دون لمس قاعدة البيانات يدوياً.
