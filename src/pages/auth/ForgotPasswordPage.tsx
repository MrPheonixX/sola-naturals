import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { env, hasSupabaseConfig } from '../../lib/env';
import { getSupabaseClient } from '../../lib/supabase';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasSupabaseConfig()) {
      setError('إعدادات الاتصال بقاعدة البيانات غير مهيأة.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: `${env.appUrl}/reset-password` },
      );

      if (resetErr) {
        setError('تعذر إرسال رابط استعادة كلمة المرور حالياً.');
      } else {
        setSent(true);
      }
    } catch {
      setError('حدث خطأ غير متوقع.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sola-container py-14">
      <PageMeta title="استعادة كلمة المرور" />
      <div className="mx-auto max-w-md rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-8 shadow-xs">
        <h1 className="font-display text-3xl font-bold text-[#232B24]">استعادة كلمة المرور</h1>
        <p className="mt-2 text-sm text-[#646D65]">
          أدخل بريدك الإلكتروني وسنرسل لك رابطاً لإعادة تعيين كلمة المرور.
        </p>

        {error && (
          <Alert tone="error" className="mt-5">
            {error}
          </Alert>
        )}

        {sent ? (
          <Alert tone="success" className="mt-6">
            إذا كان البريد الإلكتروني مسجلاً لدينا، فسيصلك رابط إعادة تعيين كلمة المرور خلال دقائق.
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                البريد الإلكتروني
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
            <Button type="submit" size="lg" loading={loading} className="w-full">
              إرسال رابط الاستعادة
            </Button>
          </form>
        )}

        <p className="mt-6 text-center text-sm">
          <Link to="/login" className="text-[#5F7464] hover:underline">
            العودة إلى تسجيل الدخول
          </Link>
        </p>
      </div>
    </div>
  );
};
