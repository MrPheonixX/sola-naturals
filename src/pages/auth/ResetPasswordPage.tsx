import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { hasSupabaseConfig } from '../../lib/env';
import { getSupabaseClient } from '../../lib/supabase';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setError('كلمة المرور وتأكيدها غير متطابقين.');
      return;
    }
    if (!hasSupabaseConfig()) {
      setError('إعدادات الاتصال غير مهيأة.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) {
        setError('تعذر تحديث كلمة المرور. تأكد من فتح الصفحة عبر رابط الاستعادة الصالح.');
      } else {
        setSuccess(true);
        setTimeout(() => navigate('/account'), 2000);
      }
    } catch {
      setError('حدث خطأ غير متوقع.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sola-container py-14">
      <PageMeta title="تعيين كلمة مرور جديدة" />
      <div className="mx-auto max-w-md rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-8 shadow-xs">
        <h1 className="font-display text-3xl font-bold text-[#232B24]">تعيين كلمة مرور جديدة</h1>
        {error && (
          <Alert tone="error" className="mt-5">
            {error}
          </Alert>
        )}
        {success ? (
          <Alert tone="success" className="mt-5">
            تم تحديث كلمة المرور بنجاح. جارٍ توجيهك إلى حسابك...
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={8}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                type="password"
                required
                minLength={8}
                dir="ltr"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
              />
            </div>
            <Button type="submit" size="lg" loading={loading} className="w-full">
              حفظ كلمة المرور
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
