import React, { useCallback, useEffect, useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import {
  PAYMENT_ACTIVATION_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../lib/constants';
import { getSupabaseClient } from '../../lib/supabase';
import { formatAed, formatDubaiDateTime } from '../../lib/uae';
import type {
  AdminRole,
  Order,
  PaymentActivationStatus,
  PaymentConfigurationAudit,
  PaymentMethodConfiguration,
} from '../../types/database';

export const AdminPaymentsTab: React.FC<{ role: AdminRole }> = ({ role }) => {
  const { user } = useAuth();
  const isOwner = role === 'OWNER';

  const [methods, setMethods] = useState<PaymentMethodConfiguration[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Order[]>([]);
  const [auditLogs, setAuditLogs] = useState<PaymentConfigurationAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // UAE Bank Transfer form state
  const [bankName, setBankName] = useState('');
  const [holderName, setHolderName] = useState('');
  const [iban, setIban] = useState('');
  const [swiftBic, setSwiftBic] = useState('');
  const [bankInstructions, setBankInstructions] = useState('');
  const [eligibleAccountConfirmed, setEligibleAccountConfirmed] = useState(false);
  const [commercialAuthConfirmed, setCommercialAuthConfirmed] = useState(false);

  // Gateway config draft state
  const [gatewayDrafts, setGatewayDrafts] = useState<
    Record<
      string,
      {
        provider_name: string;
        merchant_onboarding_completed: boolean;
        provider_verified: boolean;
        integration_test_passed: boolean;
      }
    >
  >({});

  const loadPayments = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const [cfgRes, txRes, auditRes] = await Promise.all([
      isOwner
        ? supabase.from('payment_method_configurations').select('*').order('method_code')
        : supabase.rpc('get_payment_methods_status_for_admin'),
      supabase
        .from('orders')
        .select('id, order_number, customer_name, payment_method, payment_status, total, created_at')
        .order('created_at', { ascending: false })
        .limit(30),
      isOwner
        ? supabase
            .from('payment_configuration_audit')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(40)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const cfgs = (cfgRes.data as PaymentMethodConfiguration[]) ?? [];
    setMethods(cfgs);
    setRecentTransactions((txRes.data as Order[]) ?? []);
    setAuditLogs((auditRes.data as PaymentConfigurationAudit[]) ?? []);

    const bank = cfgs.find((m) => m.method_code === 'bank_transfer');
    if (bank) {
      const pub = bank.public_configuration ?? {};
      const priv = bank.private_configuration ?? {};
      setBankName(String(pub.bank_name ?? ''));
      setHolderName(String(pub.account_holder_name ?? ''));
      setIban(String(pub.iban ?? ''));
      setSwiftBic(String(pub.swift_bic ?? ''));
      setBankInstructions(String(pub.transfer_instructions ?? ''));
      setEligibleAccountConfirmed(Boolean(priv.eligible_business_account_confirmed));
      setCommercialAuthConfirmed(Boolean(priv.commercial_authorization_confirmed));
    }

    const drafts: typeof gatewayDrafts = {};
    for (const gw of cfgs.filter((m) => ['card', 'apple_pay', 'google_pay'].includes(m.method_code))) {
      const priv = gw.private_configuration ?? {};
      drafts[gw.method_code] = {
        provider_name: String(priv.provider_name ?? ''),
        merchant_onboarding_completed: Boolean(priv.merchant_onboarding_completed),
        provider_verified: Boolean(priv.provider_verified),
        integration_test_passed: Boolean(priv.integration_test_passed),
      };
    }
    setGatewayDrafts(drafts);
    setLoading(false);
  }, [isOwner]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handleToggleCod = async (currentStatus: PaymentActivationStatus) => {
    if (!isOwner || !user) return;
    setMsg(null);
    setSavingCode('cod');
    const nextStatus: PaymentActivationStatus = currentStatus === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('payment_method_configurations')
      .update({
        activation_status: nextStatus,
        owner_verified: nextStatus === 'ACTIVE',
        configuration_completed: nextStatus === 'ACTIVE',
        updated_by: user.id,
      })
      .eq('method_code', 'cod');

    setSavingCode(null);
    if (error) {
      setMsg({ tone: 'error', text: error.message });
    } else {
      setMsg({
        tone: 'success',
        text:
          nextStatus === 'ACTIVE'
            ? 'تم تفعيل الدفع عند الاستلام.'
            : 'تم تعطيل الدفع عند الاستلام وإزالته من صفحة الدفع.',
      });
      await loadPayments();
    }
  };

  const handleSaveBankConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !user) return;
    setMsg(null);

    const allFilled =
      bankName.trim() !== '' &&
      holderName.trim() !== '' &&
      iban.trim() !== '' &&
      bankInstructions.trim() !== '';
    const ready = allFilled && eligibleAccountConfirmed && commercialAuthConfirmed;

    setSavingCode('bank_transfer');
    const supabase = getSupabaseClient();
    const current = methods.find((m) => m.method_code === 'bank_transfer');
    const nextStatus: PaymentActivationStatus =
      current?.activation_status === 'ACTIVE' && ready
        ? 'ACTIVE'
        : ready
          ? 'READY_FOR_ACTIVATION'
          : 'CONFIGURATION_REQUIRED';

    const { error } = await supabase
      .from('payment_method_configurations')
      .update({
        activation_status: nextStatus,
        public_configuration: {
          bank_name: bankName.trim(),
          account_holder_name: holderName.trim(),
          iban: iban.trim().toUpperCase(),
          swift_bic: swiftBic.trim().toUpperCase(),
          transfer_instructions: bankInstructions.trim(),
        },
        private_configuration: {
          eligible_business_account_confirmed: eligibleAccountConfirmed,
          commercial_authorization_confirmed: commercialAuthConfirmed,
        },
        configuration_completed: allFilled,
        owner_verified: eligibleAccountConfirmed && commercialAuthConfirmed,
        updated_by: user.id,
      })
      .eq('method_code', 'bank_transfer');

    setSavingCode(null);
    if (error) {
      setMsg({ tone: 'error', text: error.message });
    } else {
      setMsg({
        tone: 'success',
        text: ready
          ? 'تم حفظ بيانات التحويل البنكي. يمكنك الآن تفعيله صراحة من زر التفعيل أدناه.'
          : 'تم حفظ المسودة، وتبقى الوسيلة معطلة لحين استكمال جميع الحقول والتأكيدات التجارية.',
      });
      await loadPayments();
    }
  };

  const handleSetMethodStatus = async (
    methodCode: string,
    targetStatus: PaymentActivationStatus,
  ) => {
    if (!isOwner || !user) return;
    setMsg(null);
    setSavingCode(methodCode);
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('payment_method_configurations')
      .update({
        activation_status: targetStatus,
        updated_by: user.id,
      })
      .eq('method_code', methodCode);

    setSavingCode(null);
    if (error) {
      setMsg({ tone: 'error', text: error.message });
    } else {
      setMsg({
        tone: 'success',
        text: `تم تحديث حالة ${PAYMENT_METHOD_LABELS[methodCode as keyof typeof PAYMENT_METHOD_LABELS] ?? methodCode} إلى ${PAYMENT_ACTIVATION_LABELS[targetStatus]}.`,
      });
      await loadPayments();
    }
  };

  const handleSaveGateway = async (methodCode: string) => {
    if (!isOwner || !user) return;
    const draft = gatewayDrafts[methodCode];
    if (!draft) return;

    setMsg(null);
    setSavingCode(methodCode);

    const ready =
      draft.provider_name.trim() !== '' &&
      draft.merchant_onboarding_completed &&
      draft.provider_verified &&
      draft.integration_test_passed;

    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('payment_method_configurations')
      .update({
        activation_status: ready ? 'READY_FOR_ACTIVATION' : 'CONFIGURATION_REQUIRED',
        private_configuration: {
          provider_name: draft.provider_name.trim(),
          merchant_onboarding_completed: draft.merchant_onboarding_completed,
          provider_verified: draft.provider_verified,
          integration_test_passed: draft.integration_test_passed,
        },
        configuration_completed: draft.provider_name.trim() !== '',
        owner_verified: ready,
        updated_by: user.id,
      })
      .eq('method_code', methodCode);

    setSavingCode(null);
    if (error) {
      setMsg({ tone: 'error', text: error.message });
    } else {
      setMsg({
        tone: 'success',
        text: ready
          ? 'تم استكمال متطلبات البوابة وهي جاهزة للتفعيل بواسطة المالك.'
          : 'تم حفظ حالة الإعداد، وتبقى البوابة غير مفعلة حتى اكتمال التحقق والاختبار الفعلي.',
      });
      await loadPayments();
    }
  };

  const codMethod = methods.find((m) => m.method_code === 'cod');
  const bankMethod = methods.find((m) => m.method_code === 'bank_transfer');
  const gatewayMethods = methods.filter((m) =>
    ['card', 'apple_pay', 'google_pay'].includes(m.method_code),
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-[#232B24]">إدارة المدفوعات وتفعيل وسائل الدفع</h2>
        <p className="text-xs text-[#646D65]">
          جميع وسائل الدفع المقيدة تكون معطّلة افتراضياً ولا تظهر للعملاء إلا بعد استكمال الإعداد
          والتفعيل الصريح من المالك (OWNER).
        </p>
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {loading ? (
        <Spinner />
      ) : (
        <>
          {/* Payment Configuration (OWNER ONLY) */}
          {!isOwner ? (
            <Alert tone="warning" title="إعدادات الدفع مقيدة للمالك فقط">
              بصلاحية <strong>ADMIN</strong> يمكنك مراجعة المعاملات والتحقق من إيصالات التحويل
              في قسم الطلبات، بينما يختص <strong>OWNER</strong> بتعديل الحسابات البنكية وتفعيل أو
              تعليق وسائل الدفع.
            </Alert>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center gap-2 text-base font-bold text-[#2F3B31]">
                <Lock className="h-4 w-4" />
                <span>إعدادات وسائل الدفع (OWNER فقط)</span>
              </div>

              {/* 1. Cash on Delivery */}
              {codMethod && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                  <div>
                    <h3 className="font-bold text-[#232B24]">{codMethod.method_name}</h3>
                    <p className="mt-1 text-xs text-[#646D65]">
                      الحالة الحالية:{' '}
                      <strong>{PAYMENT_ACTIVATION_LABELS[codMethod.activation_status]}</strong> •
                      تبقى طلبات الدفع عند الاستلام قيد المراجعة حتى تأكيد المدير.
                    </p>
                  </div>
                  <Button
                    variant={codMethod.activation_status === 'ACTIVE' ? 'danger' : 'primary'}
                    loading={savingCode === 'cod'}
                    onClick={() => handleToggleCod(codMethod.activation_status)}
                  >
                    {codMethod.activation_status === 'ACTIVE'
                      ? 'تعطيل الدفع عند الاستلام'
                      : 'تفعيل الدفع عند الاستلام'}
                  </Button>
                </div>
              )}

              {/* 2. UAE Bank Transfer */}
              {bankMethod && (
                <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-[#232B24]">{bankMethod.method_name}</h3>
                      <p className="text-xs text-[#646D65]">
                        الحالة:{' '}
                        <strong>{PAYMENT_ACTIVATION_LABELS[bankMethod.activation_status]}</strong>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {bankMethod.activation_status !== 'ACTIVE' ? (
                        <Button
                          variant="secondary"
                          loading={savingCode === 'bank_transfer'}
                          onClick={() => handleSetMethodStatus('bank_transfer', 'ACTIVE')}
                        >
                          تفعيل التحويل البنكي
                        </Button>
                      ) : (
                        <Button
                          variant="danger"
                          loading={savingCode === 'bank_transfer'}
                          onClick={() => handleSetMethodStatus('bank_transfer', 'SUSPENDED')}
                        >
                          تعليق التحويل البنكي فوراً
                        </Button>
                      )}
                    </div>
                  </div>

                  <form onSubmit={handleSaveBankConfig} className="space-y-4 text-sm">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">اسم البنك الإماراتي *</label>
                        <input
                          type="text"
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          اسم صاحب الحساب التجاري *
                        </label>
                        <input
                          type="text"
                          value={holderName}
                          onChange={(e) => setHolderName(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          رقم الآيبان التجاري (UAE IBAN) *
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          placeholder="AE00..."
                          value={iban}
                          onChange={(e) => setIban(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          رمز SWIFT / BIC (اختياري)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={swiftBic}
                          onChange={(e) => setSwiftBic(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        تعليمات التحويل للعملاء *
                      </label>
                      <textarea
                        rows={2}
                        value={bankInstructions}
                        onChange={(e) => setBankInstructions(e.target.value)}
                        className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="space-y-2 rounded-xl bg-[#F4EFE6]/60 p-4 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={eligibleAccountConfirmed}
                          onChange={(e) => setEligibleAccountConfirmed(e.target.checked)}
                          className="h-4 w-4 accent-[#2F3B31]"
                        />
                        <span>أؤكد أن الحساب المذكور هو حساب بنكي تجاري مؤهل للنشاط في الإمارات.</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={commercialAuthConfirmed}
                          onChange={(e) => setCommercialAuthConfirmed(e.target.checked)}
                          className="h-4 w-4 accent-[#2F3B31]"
                        />
                        <span>أؤكد اكتمال التراخيص والتفويضات التجارية اللازمة لاستلام التحويلات.</span>
                      </label>
                    </div>

                    <Button type="submit" variant="outline" loading={savingCode === 'bank_transfer'}>
                      حفظ إعدادات التحويل البنكي
                    </Button>
                  </form>
                </div>
              )}

              {/* 3. Payment Gateways (Card, Apple Pay, Google Pay) */}
              <div className="space-y-4">
                <div className="flex items-start gap-2 rounded-xl border border-[#B08D57]/40 bg-[#B08D57]/10 p-4 text-xs text-[#6F5323]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    مفاتيح API السرية لبوابات الدفع لا تُخزن مطلقاً في قاعدة البيانات؛ يجب وضعها
                    فقط في <strong>Supabase Edge Function Secrets</strong> مع التحقق الخادمي عبر
                    Webhook رسمي من مزود الدفع الإماراتي قبل التفعيل.
                  </p>
                </div>

                {gatewayMethods.map((gw) => {
                  const draft = gatewayDrafts[gw.method_code] ?? {
                    provider_name: '',
                    merchant_onboarding_completed: false,
                    provider_verified: false,
                    integration_test_passed: false,
                  };
                  return (
                    <div
                      key={gw.method_code}
                      className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5 space-y-4 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="font-bold text-[#232B24]">{gw.method_name}</h4>
                          <p className="text-xs text-[#646D65]">
                            الحالة:{' '}
                            <strong>{PAYMENT_ACTIVATION_LABELS[gw.activation_status]}</strong>
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {gw.activation_status !== 'ACTIVE' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={savingCode === gw.method_code}
                              onClick={() => handleSetMethodStatus(gw.method_code, 'ACTIVE')}
                            >
                              تفعيل
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="danger"
                              loading={savingCode === gw.method_code}
                              onClick={() => handleSetMethodStatus(gw.method_code, 'SUSPENDED')}
                            >
                              تعليق فوري
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold">
                            مزود الدفع المعتمد (مثال: Stripe UAE / Telr / Network / Checkout)
                          </label>
                          <input
                            type="text"
                            value={draft.provider_name}
                            onChange={(e) =>
                              setGatewayDrafts((prev) => ({
                                ...prev,
                                [gw.method_code]: { ...draft, provider_name: e.target.value },
                              }))
                            }
                            className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs text-[#232B24]">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.merchant_onboarding_completed}
                            onChange={(e) =>
                              setGatewayDrafts((prev) => ({
                                ...prev,
                                [gw.method_code]: {
                                  ...draft,
                                  merchant_onboarding_completed: e.target.checked,
                                },
                              }))
                            }
                            className="h-4 w-4 accent-[#2F3B31]"
                          />
                          <span>تم استكمال تسجيل التاجر وقبول الوثائق التجارية لدى المزود.</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.provider_verified}
                            onChange={(e) =>
                              setGatewayDrafts((prev) => ({
                                ...prev,
                                [gw.method_code]: { ...draft, provider_verified: e.target.checked },
                              }))
                            }
                            className="h-4 w-4 accent-[#2F3B31]"
                          />
                          <span>تم ربط مفاتيح الخادم والتحقق من توقيع Webhook.</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.integration_test_passed}
                            onChange={(e) =>
                              setGatewayDrafts((prev) => ({
                                ...prev,
                                [gw.method_code]: {
                                  ...draft,
                                  integration_test_passed: e.target.checked,
                                },
                              }))
                            }
                            className="h-4 w-4 accent-[#2F3B31]"
                          />
                          <span>نجح اختبار الدفع والتحقق الفعلي عبر الخادم.</span>
                        </label>
                      </div>

                      <Button
                        size="sm"
                        variant="outline"
                        loading={savingCode === gw.method_code}
                        onClick={() => handleSaveGateway(gw.method_code)}
                      >
                        حفظ حالة التحقق
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Recent Payment Transactions */}
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-[#232B24]">سجل معاملات الطلبات (AED)</h3>
            <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-xs text-[#646D65]">
                  <tr>
                    <th className="p-3">رقم الطلب</th>
                    <th className="p-3">العميل</th>
                    <th className="p-3">وسيلة الدفع</th>
                    <th className="p-3">حالة الدفع</th>
                    <th className="p-3">المبلغ (AED)</th>
                    <th className="p-3">التاريخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2D9C8]">
                  {recentTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="p-3 font-bold">{tx.order_number}</td>
                      <td className="p-3">{tx.customer_name}</td>
                      <td className="p-3">
                        {PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method}
                      </td>
                      <td className="p-3">
                        {PAYMENT_STATUS_LABELS[tx.payment_status] ?? tx.payment_status}
                      </td>
                      <td className="p-3 font-bold">{formatAed(tx.total)}</td>
                      <td className="p-3 text-xs text-[#646D65]">
                        {formatDubaiDateTime(tx.created_at)}
                      </td>
                    </tr>
                  ))}
                  {recentTransactions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-[#646D65]">
                        لا توجد معاملات مسجلة بعد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment Audit Log (OWNER only) */}
          {isOwner && (
            <div className="space-y-3">
              <h3 className="text-lg font-bold text-[#232B24]">سجل تدقيق تغييرات الدفع</h3>
              <div className="overflow-x-auto rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2]">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-[#E2D9C8] bg-[#F4EFE6]/70 text-[#646D65]">
                    <tr>
                      <th className="p-3">الوسيلة</th>
                      <th className="p-3">من حالة</th>
                      <th className="p-3">إلى حالة</th>
                      <th className="p-3">التفاصيل</th>
                      <th className="p-3">معرف المدير</th>
                      <th className="p-3">التاريخ (الإمارات)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2D9C8]">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="p-3 font-semibold">{log.payment_method}</td>
                        <td className="p-3">{log.previous_status || '—'}</td>
                        <td className="p-3">{log.new_status}</td>
                        <td className="p-3">{log.change_description}</td>
                        <td className="p-3 font-mono text-[11px]" dir="ltr">
                          {log.administrator_uuid.slice(0, 8)}...
                        </td>
                        <td className="p-3 text-[#646D65]">
                          {formatDubaiDateTime(log.created_at)}
                        </td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[#646D65]">
                          لا توجد تعديلات مسجلة في سجل التدقيق بعد.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
