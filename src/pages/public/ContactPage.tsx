import React, { useState } from 'react';
import { Clock, Mail, MapPin, MessageCircle } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { TurnstileWidget } from '../../components/ui/TurnstileWidget';
import { useStoreSettings } from '../../contexts/StoreSettingsContext';
import { invokeEdgeFunction } from '../../lib/supabase';
import { buildWhatsAppStoreLink, normalizeAndValidateUaePhone } from '../../lib/uae';

export const ContactPage: React.FC = () => {
  const { settings } = useStoreSettings();
  const contact = settings?.public_contact_information ?? {};

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const whatsappUrl = contact.whatsapp_number
    ? buildWhatsAppStoreLink(contact.whatsapp_number)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (phone.trim()) {
      const phoneRes = normalizeAndValidateUaePhone(phone);
      if (!phoneRes.valid) {
        setError(phoneRes.error);
        return;
      }
    }

    setSubmitting(true);
    const { data, error: fnError } = await invokeEdgeFunction<{ message?: string }>(
      'contact-submit',
      {
        name,
        email,
        phone: phone.trim() || undefined,
        subject,
        message,
        turnstile_token: turnstileToken,
      },
    );
    setSubmitting(false);
    setTurnstileReset((n) => n + 1);

    if (fnError) {
      setError(fnError);
      return;
    }

    setSuccess(data?.message || 'تم إرسال رسالتك بنجاح.');
    setName('');
    setEmail('');
    setPhone('');
    setSubject('');
    setMessage('');
  };

  return (
    <div className="sola-container py-12">
      <PageMeta title="تواصل معنا" description="تواصل مع فريق Sola Naturals في دولة الإمارات." />

      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-3xl font-bold text-[#232B24] sm:text-4xl">تواصل معنا</h1>
        <p className="mt-2 text-sm text-[#646D65]">
          يسعد فريق Sola Naturals بالإجابة على استفساراتكم وطلباتكم في دولة الإمارات العربية
          المتحدة.
        </p>

        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-6 space-y-5">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 text-[#5F7464]" />
                <div>
                  <h2 className="text-sm font-bold text-[#232B24]">نطاق الخدمة</h2>
                  <p className="mt-1 text-sm text-[#646D65]">
                    {contact.country || 'دولة الإمارات العربية المتحدة (جميع الإمارات السبع)'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 text-[#5F7464]" />
                <div>
                  <h2 className="text-sm font-bold text-[#232B24]">ساعات العمل</h2>
                  <p className="mt-1 text-sm text-[#646D65]">
                    {contact.working_hours || 'بتوقيت الإمارات (Asia/Dubai)'}
                  </p>
                </div>
              </div>

              {contact.support_email && (
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 text-[#5F7464]" />
                  <div>
                    <h2 className="text-sm font-bold text-[#232B24]">البريد الإلكتروني</h2>
                    <p className="mt-1 text-sm text-[#646D65]" dir="ltr">
                      {contact.support_email}
                    </p>
                  </div>
                </div>
              )}

              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2F3B31] px-4 py-3 text-sm font-semibold text-[#FAF7F2] hover:bg-[#4A5D4E]"
                >
                  <MessageCircle className="h-5 w-5" />
                  <span>التواصل المباشر عبر واتساب</span>
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-6 sm:p-8 shadow-xs"
            >
              {error && <Alert tone="error">{error}</Alert>}
              {success && <Alert tone="success">{success}</Alert>}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                    الاسم الكامل *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm focus:border-[#5F7464] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                    البريد الإلكتروني *
                  </label>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                    رقم الهاتف الإماراتي (اختياري)
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    placeholder="+971 50 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                    الموضوع *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm focus:border-[#5F7464] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                  الرسالة *
                </label>
                <textarea
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm focus:border-[#5F7464] focus:outline-none"
                />
              </div>

              <TurnstileWidget onVerify={setTurnstileToken} resetSignal={turnstileReset} />

              <Button type="submit" size="lg" loading={submitting} className="w-full sm:w-auto">
                إرسال الرسالة
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
