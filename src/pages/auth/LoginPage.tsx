import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { useAuth } from '../../contexts/AuthContext';
import { hasSupabaseConfig } from '../../lib/env';
import { getSupabaseClient } from '../../lib/supabase';

export const LoginPage: React.FC = () => {
  const { user, mfaRequired, refreshAuthData, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/account';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [awaitingMfa, setAwaitingMfa] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user && !mfaRequired && !awaitingMfa) {
      navigate(fromPath, { replace: true });
      return;
    }
    if (user && mfaRequired && !mfaFactorId && hasSupabaseConfig()) {
      const supabase = getSupabaseClient();
      supabase.auth.mfa.listFactors().then(({ data }) => {
        const verified = data?.totp?.find((f) => f.status === 'verified');
        if (verified) {
          setMfaFactorId(verified.id);
          setAwaitingMfa(true);
        }
      });
    }
  }, [awaitingMfa, fromPath, mfaFactorId, mfaRequired, navigate, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasSupabaseConfig()) {
      setError('إعدادات الاتصال بـ Supabase غير مهيأة.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInErr) {
        if (signInErr.message.toLowerCase().includes('email not confirmed')) {
          setError('يرجى تأكيد بريدك الإلكتروني عبر رابط التفعيل المرسل إليك قبل تسجيل الدخول.');
        } else {
          setError('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
        }
        return;
      }

      const [aalRes, factorsRes] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);

      const verifiedTotp = factorsRes.data?.totp?.find((f) => f.status === 'verified');
      if (
        aalRes.data &&
        aalRes.data.nextLevel === 'aal2' &&
        aalRes.data.currentLevel !== 'aal2' &&
        verifiedTotp
      ) {
        setMfaFactorId(verifiedTotp.id);
        setAwaitingMfa(true);
        await refreshAuthData();
        return;
      }

      await refreshAuthData();
      navigate(fromPath, { replace: true });
    } catch {
      setError('حدث خطأ أثناء تسجيل الدخول.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!mfaFactorId || mfaCode.trim().length < 6) {
      setError('يرجى إدخال رمز التحقق المكوّن من 6 أرقام.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { error: mfaErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: mfaFactorId,
        code: mfaCode.trim(),
      });

      if (mfaErr) {
        setError('رمز المصادقة الثنائية غير صحيح أو منتهي الصلاحية.');
        return;
      }

      setAwaitingMfa(false);
      await refreshAuthData();
      navigate(fromPath, { replace: true });
    } catch {
      setError('تعذر إتمام التحقق الثنائي.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sola-container py-14">
      <PageMeta title="تسجيل الدخول" />
      <div className="mx-auto max-w-md rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-8 shadow-xs">
        {awaitingMfa ? (
          <>
            <div className="flex items-center gap-2.5 text-[#2F3B31]">
              <ShieldCheck className="h-6 w-6 text-[#5F7464]" />
              <h1 className="font-display text-2xl font-bold text-[#232B24]">
                التحقق الثنائي (MFA)
              </h1>
            </div>
            <p className="mt-2 text-sm text-[#646D65]">
              أدخل رمز التحقق المكوّن من 6 أرقام من تطبيق المصادقة لإكمال الدخول الآمن (AAL2).
            </p>

            {error && (
              <Alert tone="error" className="mt-5">
                {error}
              </Alert>
            )}

            <form onSubmit={handleVerifyMfa} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                  رمز المصادقة (6 أرقام)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  dir="ltr"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-center text-lg tracking-widest focus:border-[#5F7464] focus:outline-none"
                />
              </div>

              <Button type="submit" size="lg" loading={loading} className="w-full">
                تأكيد الدخول
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={async () => {
                  await signOut();
                  setAwaitingMfa(false);
                  setMfaFactorId(null);
                  setMfaCode('');
                }}
              >
                تسجيل الخروج والعودة
              </Button>
            </form>
          </>
        ) : (
          <>
            <h1 className="font-display text-3xl font-bold text-[#232B24]">تسجيل الدخول</h1>
            <p className="mt-2 text-sm text-[#646D65]">
              ادخل إلى حسابك لمتابعة طلباتك وإدارة عناوين التوصيل في الإمارات.
            </p>

            {error && (
              <Alert tone="error" className="mt-5">
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#232B24]">
                  البريد الإلكتروني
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
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#232B24]">كلمة المرور</label>
                  <Link to="/forgot-password" className="text-xs text-[#5F7464] hover:underline">
                    نسيت كلمة المرور؟
                  </Link>
                </div>
                <input
                  type="password"
                  required
                  dir="ltr"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left focus:border-[#5F7464] focus:outline-none"
                />
              </div>

              <Button type="submit" size="lg" loading={loading} className="w-full">
                تسجيل الدخول
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-[#646D65]">
              ليس لديك حساب؟{' '}
              <Link to="/register" className="font-semibold text-[#2F3B31] hover:underline">
                إنشاء حساب جديد
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
};
