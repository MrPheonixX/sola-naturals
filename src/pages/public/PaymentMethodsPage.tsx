import React, { useEffect, useState } from 'react';
import { CreditCard, Landmark, ShieldCheck, Wallet } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { PageMeta } from '../../components/ui/PageMeta';
import { Spinner } from '../../components/ui/Spinner';
import { hasSupabaseConfig } from '../../lib/env';
import { getSupabaseClient } from '../../lib/supabase';
import type { ActivePaymentMethod } from '../../types/database';

export const PaymentMethodsPage: React.FC = () => {
  const [methods, setMethods] = useState<ActivePaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!hasSupabaseConfig()) {
        setError('تعذر الاتصال بقاعدة البيانات.');
        setLoading(false);
        return;
      }
      try {
        const supabase = getSupabaseClient();
        const { data, error: rpcErr } = await supabase.rpc('get_active_payment_methods');
        if (!active) return;
        if (rpcErr) {
          setError('تعذر جلب وسائل الدفع المعتمدة حالياً.');
        } else {
          setMethods((data as ActivePaymentMethod[]) ?? []);
        }
      } catch {
        if (active) setError('تعذر الاتصال بالخادم.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const renderIcon = (code: string) => {
    switch (code) {
      case 'bank_transfer':
        return <Landmark className="h-6 w-6 text-[#5F7464]" />;
      case 'card':
      case 'apple_pay':
      case 'google_pay':
        return <CreditCard className="h-6 w-6 text-[#5F7464]" />;
      default:
        return <Wallet className="h-6 w-6 text-[#5F7464]" />;
    }
  };

  return (
    <div className="sola-container py-12">
      <PageMeta
        title="وسائل الدفع"
        description="وسائل الدفع المتاحة والمعتمدة في Sola Naturals بالدرهم الإماراتي (AED)."
      />
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-3xl font-bold text-[#232B24] sm:text-4xl">
          وسائل الدفع المعتمدة
        </h1>
        <p className="mt-2 text-sm text-[#646D65]">
          تُحتسب جميع المدفوعات حصرياً بالدرهم الإماراتي (AED) داخل دولة الإمارات العربية المتحدة.
        </p>

        {error && (
          <Alert tone="error" className="mt-6">
            {error}
          </Alert>
        )}

        {loading ? (
          <Spinner label="جارٍ التحقق من وسائل الدفع المتاحة..." />
        ) : methods.length === 0 && !error ? (
          <Alert tone="warning" title="لا توجد وسائل دفع مفعلة حالياً" className="mt-8">
            تعمل إدارة المتجر على استكمال الترتيبات التشغيلية والتجارية لتفعيل وسائل الدفع المعتمدة
            في دولة الإمارات العربية المتحدة.
          </Alert>
        ) : (
          <div className="mt-8 space-y-4">
            {methods.map((method) => (
              <div
                key={method.method_code}
                className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-6"
              >
                <div className="flex items-center gap-3">
                  {renderIcon(method.method_code)}
                  <h2 className="text-lg font-bold text-[#232B24]">{method.method_name}</h2>
                </div>

                {method.method_code === 'bank_transfer' ? (
                  <div className="mt-4 space-y-1.5 text-sm text-[#646D65]">
                    {method.public_configuration?.bank_name && (
                      <p>البنك: {method.public_configuration.bank_name}</p>
                    )}
                    {method.public_configuration?.transfer_instructions && (
                      <p>{method.public_configuration.transfer_instructions}</p>
                    )}
                    <p className="text-xs text-[#5F7464]">
                      تظهر تفاصيل رقم الحساب (IBAN) كاملة عند إتمام الطلب واختيار التحويل البنكي.
                    </p>
                  </div>
                ) : (
                  method.public_configuration?.instructions && (
                    <p className="mt-3 text-sm text-[#646D65]">
                      {method.public_configuration.instructions}
                    </p>
                  )
                )}
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 flex items-start gap-3 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5 text-xs leading-relaxed text-[#646D65]">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[#5F7464]" />
          <p>
            لا يتم تفعيل أي بوابة دفع إلكترونية أو تحويل بنكي إلا بعد استكمال التراخيص التجارية
            والتحقق المباشر من المالك لضمان أمان جميع معاملات العملاء في الإمارات.
          </p>
        </div>
      </div>
    </div>
  );
};
