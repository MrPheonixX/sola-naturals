import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { TurnstileWidget } from '../../components/ui/TurnstileWidget';
import { env } from '../../lib/env';
import { invokeEdgeFunction } from '../../lib/supabase';
import { normalizeAndValidateUaePhone } from '../../lib/uae';

export const RegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (fullName.trim().length < 2) {
      setError('يرجى إدخال الاسم الكامل.');
      return;
    }

    const phoneRes = normalizeAndValidateUaePhone(phone);
    if (!phoneRes.valid) {
      setError(phoneRes.error);
      return;
    }

    if (password.length < 8) {
      setError('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      return;
    }

    if (password !== confirmPassword) {
      setError('كلمة المرور وتأكيدها غير متطابقين.');
      return;
    }

    setLoading(true);
    const { data, error: fnErr } = await invokeEdgeFunction<{ message?: string }>(
      'register-customer',
      {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phoneRes.normalized,
        password,
        confirm_password: confirmPassword,
        turnstile_token: turnstileToken,
        redirect_to: `${env.appUrl}/login`,
      },
    );
    setLoading(false);
    setTurnstileReset((n) => n + 1);

    if (fnErr) {
      setError(fnErr);
      return;
    }

    setSuccess(
      data?.message ||
        'تم إنشاء الحساب بنجاح. يرجى فتح بريدك الإلكتروني وتأكيد الحساب قبل تسجيل الدخول.',
    );
    setPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="sola-container py-14">
      <PageMeta title="إنشاء حساب جديد" />
      <div className="mx-auto max-w-lg rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-8 shadow-xs">
        <h1 className="font-display text-3xl font-bold text-[#232B24]">إنشاء حساب عميل</h1>
        <p className="mt-2 text-sm text-[#646D65]">
          حساب خاص بعملاء دولة الإمارات العربية المتحدة لمتابعة الطلبات وحفظ العناوين.
        </p>

        {error && (
          <Alert tone="error" className="mt-5">
            {error}
          </Alert>
        )}
        {success && (
          <Alert tone="success" title="تم التسجيل بنجاح" className="mt-5">
            {success}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#232B24]">
              الاسم الكامل *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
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
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#232B24]">
              رقم الهاتف الإماراتي (+971) *
            </label>
            <input
              type="tel"
              required
              dir="ltr"
              placeholder="+971 50 123 4567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                كلمة المرور *
              </label>
              <input
                type="password"
                required
                minLength={8}
                dir="ltr"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                تأكيد كلمة المرور *
              </label>
              <input
                type="password"
                required
                minLength={8}
                dir="ltr"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
              />
            </div>
          </div>

          <TurnstileWidget onVerify={setTurnstileToken} resetSignal={turnstileReset} />

          <Button type="submit" size="lg" loading={loading} className="w-full">
            إنشاء الحساب
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-[#646D65]">
          لديك حساب بالفعل؟{' '}
          <Link to="/login" className="font-semibold text-[#2F3B31] hover:underline">
            تسجيل الدخول
          </Link>
        </p>
      </div>
    </div>
  );
};
