import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useStoreSettings } from '../../contexts/StoreSettingsContext';
import { getSupabaseClient } from '../../lib/supabase';
import { normalizeAndValidateUaePhone } from '../../lib/uae';
import type { AdminRole } from '../../types/database';

interface PrivateSettingsRow {
  shipping_configuration: {
    default_preparation_hours?: string;
    dispatch_cutoff_time_dubai?: string;
    packing_notes?: string;
  };
  private_contact_information: {
    internal_operations_phone?: string;
    escalation_email?: string;
    warehouse_area?: string;
  };
  administrative_preferences: {
    order_review_sla_hours?: string;
    internal_compliance_notes?: string;
  };
  provider_configuration_references: {
    payment_provider_account_ref?: string;
    whatsapp_api_mode?: string;
  };
}

export const AdminSettingsTab: React.FC<{ role: AdminRole }> = ({ role }) => {
  const isOwner = role === 'OWNER';
  const { settings, loading, refreshSettings } = useStoreSettings();

  // Public settings
  const [storeName, setStoreName] = useState('Sola Naturals');
  const [logoUrl, setLogoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [workingHours, setWorkingHours] = useState('');

  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [aboutBody, setAboutBody] = useState('');
  const [shoppingGuide, setShoppingGuide] = useState('');
  const [shippingPolicy, setShippingPolicy] = useState('');
  const [returnPolicy, setReturnPolicy] = useState('');
  const [privacyPolicy, setPrivacyPolicy] = useState('');
  const [termsConditions, setTermsConditions] = useState('');

  // Private settings (OWNER only)
  const [privateLoading, setPrivateLoading] = useState(true);
  const [internalOpsPhone, setInternalOpsPhone] = useState('');
  const [escalationEmail, setEscalationEmail] = useState('');
  const [warehouseArea, setWarehouseArea] = useState('');
  const [prepHours, setPrepHours] = useState('');
  const [cutoffTime, setCutoffTime] = useState('');
  const [packingNotes, setPackingNotes] = useState('');
  const [reviewSlaHours, setReviewSlaHours] = useState('24-48');
  const [complianceNotes, setComplianceNotes] = useState('');
  const [providerAccountRef, setProviderAccountRef] = useState('');
  const [whatsappApiMode, setWhatsappApiMode] = useState('click_to_chat');

  const [saving, setSaving] = useState(false);
  const [savingPrivate, setSavingPrivate] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!settings) return;
    setStoreName(settings.store_name || 'Sola Naturals');
    setLogoUrl(settings.logo_url || '');
    setDescription(settings.description || '');
    setWhatsappNumber(settings.public_contact_information?.whatsapp_number || '');
    setSupportEmail(settings.public_contact_information?.support_email || '');
    setWorkingHours(settings.public_contact_information?.working_hours || '');
    setHeroTitle(settings.public_content?.hero_title || '');
    setHeroSubtitle(settings.public_content?.hero_subtitle || '');
    setAboutBody(settings.public_content?.about_body || '');
    setShoppingGuide(settings.public_content?.shopping_guide || '');
    setShippingPolicy(settings.public_content?.shipping_policy || '');
    setReturnPolicy(settings.public_content?.return_policy || '');
    setPrivacyPolicy(settings.public_content?.privacy_policy || '');
    setTermsConditions(settings.public_content?.terms_conditions || '');
  }, [settings]);

  useEffect(() => {
    if (!isOwner) {
      setPrivateLoading(false);
      return;
    }
    let active = true;
    const loadPrivate = async () => {
      setPrivateLoading(true);
      const supabase = getSupabaseClient();
      const { data } = await supabase
        .from('store_private_settings')
        .select(
          'shipping_configuration, private_contact_information, administrative_preferences, provider_configuration_references',
        )
        .eq('id', 'default')
        .maybeSingle();

      if (!active) return;
      const row = data as PrivateSettingsRow | null;
      if (row) {
        setInternalOpsPhone(row.private_contact_information?.internal_operations_phone || '');
        setEscalationEmail(row.private_contact_information?.escalation_email || '');
        setWarehouseArea(row.private_contact_information?.warehouse_area || '');
        setPrepHours(row.shipping_configuration?.default_preparation_hours || '');
        setCutoffTime(row.shipping_configuration?.dispatch_cutoff_time_dubai || '');
        setPackingNotes(row.shipping_configuration?.packing_notes || '');
        setReviewSlaHours(row.administrative_preferences?.order_review_sla_hours || '24-48');
        setComplianceNotes(row.administrative_preferences?.internal_compliance_notes || '');
        setProviderAccountRef(
          row.provider_configuration_references?.payment_provider_account_ref || '',
        );
        setWhatsappApiMode(
          row.provider_configuration_references?.whatsapp_api_mode || 'click_to_chat',
        );
      }
      setPrivateLoading(false);
    };
    void loadPrivate();
    return () => {
      active = false;
    };
  }, [isOwner]);

  if (!isOwner) {
    return (
      <Alert tone="warning" title="صلاحية المالك مطلوبة">
        تعديل إعدادات المتجر العامة والخاصة متاح للمالك (OWNER) فقط.
      </Alert>
    );
  }

  const handleSavePublic = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    let normalizedWa = '';
    if (whatsappNumber.trim()) {
      const res = normalizeAndValidateUaePhone(whatsappNumber);
      if (!res.valid) {
        setMsg({ tone: 'error', text: res.error });
        return;
      }
      normalizedWa = res.normalized;
    }

    setSaving(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('store_public_settings')
      .update({
        store_name: storeName.trim() || 'Sola Naturals',
        logo_url: logoUrl.trim(),
        description: description.trim(),
        currency: 'AED',
        public_contact_information: {
          country: 'الإمارات العربية المتحدة',
          timezone: 'Asia/Dubai',
          whatsapp_number: normalizedWa,
          support_email: supportEmail.trim(),
          working_hours: workingHours.trim(),
        },
        public_content: {
          hero_title: heroTitle.trim(),
          hero_subtitle: heroSubtitle.trim(),
          about_body: aboutBody.trim(),
          shopping_guide: shoppingGuide.trim(),
          shipping_policy: shippingPolicy.trim(),
          return_policy: returnPolicy.trim(),
          privacy_policy: privacyPolicy.trim(),
          terms_conditions: termsConditions.trim(),
        },
      })
      .eq('id', 'default');

    setSaving(false);
    if (error) {
      setMsg({ tone: 'error', text: 'تعذر حفظ إعدادات المتجر العامة.' });
    } else {
      await refreshSettings();
      setMsg({ tone: 'success', text: 'تم حفظ إعدادات المتجر العامة ونشرها بنجاح.' });
    }
  };

  const handleSavePrivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    let normalizedOpsPhone = '';
    if (internalOpsPhone.trim()) {
      const res = normalizeAndValidateUaePhone(internalOpsPhone);
      if (!res.valid) {
        setMsg({ tone: 'error', text: res.error });
        return;
      }
      normalizedOpsPhone = res.normalized;
    }

    setSavingPrivate(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('store_private_settings')
      .upsert(
        {
          id: 'default',
          private_contact_information: {
            internal_operations_phone: normalizedOpsPhone,
            escalation_email: escalationEmail.trim(),
            warehouse_area: warehouseArea.trim(),
          },
          shipping_configuration: {
            default_preparation_hours: prepHours.trim(),
            dispatch_cutoff_time_dubai: cutoffTime.trim(),
            packing_notes: packingNotes.trim(),
          },
          administrative_preferences: {
            order_review_sla_hours: reviewSlaHours.trim() || '24-48',
            internal_compliance_notes: complianceNotes.trim(),
          },
          provider_configuration_references: {
            payment_provider_account_ref: providerAccountRef.trim(),
            whatsapp_api_mode: whatsappApiMode,
          },
        },
        { onConflict: 'id' },
      );

    setSavingPrivate(false);
    if (error) {
      setMsg({ tone: 'error', text: error.message || 'تعذر حفظ الإعدادات الخاصة.' });
    } else {
      setMsg({ tone: 'success', text: 'تم حفظ الإعدادات التشغيلية الخاصة بالمالك بنجاح.' });
    }
  };

  if (loading || privateLoading) return <Spinner />;

  return (
    <div className="space-y-10">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <form onSubmit={handleSavePublic} className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#232B24]">إعدادات المتجر والمحتوى العام</h2>
          <p className="text-xs text-[#646D65]">
            جميع التغييرات تظهر فوراً في صفحات المتجر العامة دون إعادة نشر.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6 space-y-4">
          <h3 className="text-base font-bold">الهوية والتواصل الرسمي (الإمارات)</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">اسم المتجر</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">رابط الشعار (اختياري)</label>
              <input
                type="url"
                dir="ltr"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                رقم واتساب الرسمي للمتجر (+971)
              </label>
              <input
                type="tel"
                dir="ltr"
                placeholder="+971 50 123 4567"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">البريد العام للدعم</label>
              <input
                type="email"
                dir="ltr"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">ساعات العمل (بتوقيت الإمارات)</label>
            <input
              type="text"
              value={workingHours}
              onChange={(e) => setWorkingHours(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">الوصف العام للمتجر</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6 space-y-4">
          <h3 className="text-base font-bold">نصوص الصفحة الرئيسية وصفحات السياسات</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">عنوان الواجهة الرئيسية (Hero)</label>
              <input
                type="text"
                value={heroTitle}
                onChange={(e) => setHeroTitle(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">النص الفرعي للواجهة</label>
              <input
                type="text"
                value={heroSubtitle}
                onChange={(e) => setHeroSubtitle(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {(
            [
              ['من نحن', aboutBody, setAboutBody],
              ['دليل التسوق', shoppingGuide, setShoppingGuide],
              ['سياسة الشحن والتوصيل', shippingPolicy, setShippingPolicy],
              ['سياسة الاستبدال والاسترجاع', returnPolicy, setReturnPolicy],
              ['سياسة الخصوصية', privacyPolicy, setPrivacyPolicy],
              ['الشروط والأحكام', termsConditions, setTermsConditions],
            ] as Array<[string, string, React.Dispatch<React.SetStateAction<string>>]>
          ).map(([label, val, setter]) => (
            <div key={label}>
              <label className="mb-1 block text-xs font-semibold">{label}</label>
              <textarea
                rows={3}
                value={val}
                onChange={(e) => setter(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
          ))}
        </div>

        <Button type="submit" size="lg" loading={saving}>
          حفظ الإعدادات العامة
        </Button>
      </form>

      {/* Private Settings Section (OWNER ONLY) */}
      <form onSubmit={handleSavePrivate} className="space-y-5 border-t border-[#E2D9C8] pt-8">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-[#5F7464]" />
          <div>
            <h2 className="text-xl font-bold text-[#232B24]">
              الإعدادات التشغيلية الخاصة (OWNER فقط)
            </h2>
            <p className="text-xs text-[#646D65]">
              معلومات داخلية محمية بسياسات RLS للمالك فقط. لا تُخزن أي مفاتيح API سرية أو كلمات
              مرور هنا (تُحفظ الأسرار حصراً في Supabase Edge Function Secrets).
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                هاتف العمليات الداخلي (+971)
              </label>
              <input
                type="tel"
                dir="ltr"
                placeholder="+971 50 000 0000"
                value={internalOpsPhone}
                onChange={(e) => setInternalOpsPhone(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">بريد التصعيد الداخلي</label>
              <input
                type="email"
                dir="ltr"
                value={escalationEmail}
                onChange={(e) => setEscalationEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">منطقة المستودع / التجهيز</label>
              <input
                type="text"
                value={warehouseArea}
                onChange={(e) => setWarehouseArea(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">ساعات التجهيز الافتراضية</label>
              <input
                type="text"
                value={prepHours}
                onChange={(e) => setPrepHours(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                وقت إغلاق الشحن اليومي (Asia/Dubai)
              </label>
              <input
                type="text"
                value={cutoffTime}
                onChange={(e) => setCutoffTime(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">مهلة مراجعة الطلب (ساعات)</label>
              <input
                type="text"
                value={reviewSlaHours}
                onChange={(e) => setReviewSlaHours(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                معرف حساب مزود الدفع المرجعي (غير سري)
              </label>
              <input
                type="text"
                dir="ltr"
                value={providerAccountRef}
                onChange={(e) => setProviderAccountRef(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">وضع تكامل واتساب</label>
              <select
                value={whatsappApiMode}
                onChange={(e) => setWhatsappApiMode(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
              >
                <option value="click_to_chat">WhatsApp Click-to-Chat الرسمي (افتراضي)</option>
                <option value="cloud_api_pending">
                  WhatsApp Business Cloud API (يتطلب أسرار خادم)
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">ملاحظات التغليف والتشغيل</label>
            <textarea
              rows={2}
              value={packingNotes}
              onChange={(e) => setPackingNotes(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">ملاحظات الامتثال والتدقيق الداخلي</label>
            <textarea
              rows={2}
              value={complianceNotes}
              onChange={(e) => setComplianceNotes(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <Button type="submit" variant="secondary" size="lg" loading={savingPrivate}>
          حفظ الإعدادات الخاصة
        </Button>
      </form>
    </div>
  );
};
