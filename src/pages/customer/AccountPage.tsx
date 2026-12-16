import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogOut,
  MapPin,
  Package,
  Shield,
  Upload,
  User,
  MessageSquare,
} from 'lucide-react';

import { CustomerMessagesTab } from './CustomerMessagesTab';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../contexts/AuthContext';
import {
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../lib/constants';
import { getSupabaseClient, invokeEdgeFunction } from '../../lib/supabase';
import {
  formatAed,
  formatDubaiDateTime,
  getEmirateArabicLabel,
  normalizeAndValidateUaePhone,
  UAE_EMIRATES,
} from '../../lib/uae';
import type {
  ActivePaymentMethod,
  CustomerAddress,
  Order,
  UaeEmirate,
} from '../../types/database';

type TabKey =
  | 'overview'
  | 'profile'
  | 'orders'
  | 'addresses'
  | 'messages'
  | 'security';

export const AccountPage: React.FC = () => {
  const {
    user,
    profile,
    loading: authLoading,
    refreshAuthData,
    signOut,
  } = useAuth();

  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [bankTransferActive, setBankTransferActive] = useState(false);
  const [proofRefByOrder, setProofRefByOrder] = useState<Record<string, string>>({});
  const [proofFileByOrder, setProofFileByOrder] = useState<Record<string, File | null>>({});
  const [uploadingOrderId, setUploadingOrderId] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [message, setMessage] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Profile form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Address form
  const [addrLabel, setAddrLabel] = useState('المنزل');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrEmirate, setAddrEmirate] = useState<UaeEmirate>('Dubai');
  const [addrCity, setAddrCity] = useState('');
  const [addrArea, setAddrArea] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrBuilding, setAddrBuilding] = useState('');
  const [addrUnit, setAddrUnit] = useState('');
  const [addrNotes, setAddrNotes] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  // Security: password & optional MFA
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [mfaQr, setMfaQr] = useState<string | null>(null);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaFactors, setMfaFactors] = useState<
    Array<{ id: string; status: string }>
  >([]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login', { state: { from: '/account' }, replace: true });
    }
  }, [authLoading, navigate, user]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setPhone(profile.phone || '');
      setAddrName(profile.full_name || '');
      setAddrPhone(profile.phone || '');
    }
  }, [profile]);

  const loadAccountData = useCallback(async () => {
    if (!user) return;

    setDataLoading(true);

    try {
      const supabase = getSupabaseClient();

      const [ordersRes, addrRes, mfaRes, payRes] = await Promise.all([
        supabase
          .from('orders')
          .select('*, order_items(*), order_status_history(*)')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('customer_addresses')
          .select('*')
          .eq('user_id', user.id)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),

        supabase.auth.mfa.listFactors(),

        supabase.rpc('get_active_payment_methods'),
      ]);

      setOrders((ordersRes.data as Order[]) ?? []);
      setAddresses((addrRes.data as CustomerAddress[]) ?? []);

      setMfaFactors(
        (mfaRes.data?.totp ?? []).map((f) => ({
          id: f.id,
          status: f.status,
        })),
      );

      const activeMethods =
        (payRes.data as ActivePaymentMethod[] | null) ?? [];

      setBankTransferActive(
        activeMethods.some((m) => m.method_code === 'bank_transfer'),
      );
    } finally {
      setDataLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadAccountData();
    }
  }, [loadAccountData, user]);

  if (authLoading || !user) {
    return (
      <div className="sola-container py-16">
        <Spinner label="جارٍ التحقق من الجلسة..." />
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    const phoneRes = normalizeAndValidateUaePhone(phone);

    if (!phoneRes.valid) {
      setMessage({ tone: 'error', text: phoneRes.error });
      return;
    }

    setSavingProfile(true);

    const supabase = getSupabaseClient();

    const { error } = await supabase.from('customer_profiles').upsert(
      {
        user_id: user.id,
        full_name: fullName.trim(),
        phone: phoneRes.normalized,
      },
      { onConflict: 'user_id' },
    );

    setSavingProfile(false);

    if (error) {
      setMessage({
        tone: 'error',
        text: 'تعذر تحديث الملف الشخصي.',
      });
    } else {
      await refreshAuthData();

      setMessage({
        tone: 'success',
        text: 'تم تحديث معلوماتك الشخصية بنجاح.',
      });
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    const phoneRes = normalizeAndValidateUaePhone(addrPhone);

    if (!phoneRes.valid) {
      setMessage({ tone: 'error', text: phoneRes.error });
      return;
    }

    setSavingAddr(true);

    const supabase = getSupabaseClient();

    const { error } = await supabase.from('customer_addresses').insert({
      user_id: user.id,
      address_label: addrLabel.trim() || 'المنزل',
      full_name: addrName.trim(),
      phone: phoneRes.normalized,
      emirate: addrEmirate,
      city: addrCity.trim(),
      area: addrArea.trim(),
      street: addrStreet.trim(),
      building: addrBuilding.trim(),
      unit_number: addrUnit.trim(),
      delivery_instructions: addrNotes.trim(),
      is_default: addresses.length === 0,
    });

    setSavingAddr(false);

    if (error) {
      setMessage({
        tone: 'error',
        text: 'تعذر حفظ العنوان. تأكد من جميع الحقول.',
      });
    } else {
      setAddrCity('');
      setAddrArea('');
      setAddrStreet('');
      setAddrBuilding('');
      setAddrUnit('');
      setAddrNotes('');

      await loadAccountData();

      setMessage({
        tone: 'success',
        text: 'تم حفظ العنوان الإماراتي بنجاح.',
      });
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const supabase = getSupabaseClient();

    await supabase
      .from('customer_addresses')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    await loadAccountData();
  };

  const handleSetDefaultAddress = async (id: string) => {
    const supabase = getSupabaseClient();

    await supabase
      .from('customer_addresses')
      .update({ is_default: false })
      .eq('user_id', user.id);

    await supabase
      .from('customer_addresses')
      .update({ is_default: true })
      .eq('id', id)
      .eq('user_id', user.id);

    await loadAccountData();
  };

  const handleUploadOrderProof = async (
    e: React.FormEvent,
    ord: Order,
  ) => {
    e.preventDefault();
    setMessage(null);

    const file = proofFileByOrder[ord.id];

    if (!file) {
      setMessage({
        tone: 'error',
        text: 'يرجى اختيار ملف إيصال التحويل أولاً.',
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage({
        tone: 'error',
        text: 'حجم الملف يجب أن يكون أقل من 5 ميجابايت.',
      });
      return;
    }

    setUploadingOrderId(ord.id);

    const formData = new FormData();

    formData.append('order_id', ord.id);
    formData.append(
      'payment_reference',
      (proofRefByOrder[ord.id] ?? '').trim(),
    );
    formData.append('file', file);

    const { data, error } = await invokeEdgeFunction<{
      message?: string;
    }>('upload-payment-proof', formData);

    setUploadingOrderId(null);

    if (error) {
      setMessage({ tone: 'error', text: error });
      return;
    }

    setProofFileByOrder((prev) => ({
      ...prev,
      [ord.id]: null,
    }));

    setMessage({
      tone: 'success',
      text:
        data?.message ||
        'تم استلام إيصال التحويل وسيتم مراجعته والتحقق منه يدوياً من قِبل الإدارة.',
    });

    await loadAccountData();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (newPassword.length < 8) {
      setMessage({
        tone: 'error',
        text: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage({
        tone: 'error',
        text: 'تأكيد كلمة المرور غير مطابق.',
      });
      return;
    }

    setSavingPassword(true);

    const supabase = getSupabaseClient();

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    setSavingPassword(false);

    if (error) {
      setMessage({
        tone: 'error',
        text: 'تعذر تغيير كلمة المرور حالياً.',
      });
    } else {
      setNewPassword('');
      setConfirmPassword('');

      setMessage({
        tone: 'success',
        text: 'تم تحديث كلمة المرور بنجاح.',
      });
    }
  };

  const handleEnrollMfa = async () => {
    setMessage(null);

    const supabase = getSupabaseClient();

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
    });

    if (error || !data) {
      setMessage({
        tone: 'error',
        text: 'تعذر بدء تفعيل المصادقة الثنائية (MFA).',
      });
      return;
    }

    setMfaFactorId(data.id);
    setMfaQr(data.totp.qr_code);
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!mfaFactorId) return;

    const supabase = getSupabaseClient();

    const { data: challengeData, error: chErr } =
      await supabase.auth.mfa.challenge({
        factorId: mfaFactorId,
      });

    if (chErr || !challengeData) {
      setMessage({
        tone: 'error',
        text: 'تعذر إنشاء تحدي التحقق.',
      });
      return;
    }

    const { error: verErr } = await supabase.auth.mfa.verify({
      factorId: mfaFactorId,
      challengeId: challengeData.id,
      code: mfaCode.trim(),
    });

    if (verErr) {
      setMessage({
        tone: 'error',
        text: 'رمز التحقق غير صحيح.',
      });
      return;
    }

    setMfaQr(null);
    setMfaFactorId(null);
    setMfaCode('');

    await refreshAuthData();
    await loadAccountData();

    setMessage({
      tone: 'success',
      text: 'تم تفعيل المصادقة الثنائية (MFA) لحسابك.',
    });
  };

  // Account navigation tabs
  const tabs: Array<{
    key: TabKey;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'overview',
      label: 'نظرة عامة',
      icon: <User className="h-4 w-4" />,
    },
    {
      key: 'profile',
      label: 'المعلومات الشخصية',
      icon: <User className="h-4 w-4" />,
    },
    {
      key: 'orders',
      label: 'طلباتي',
      icon: <Package className="h-4 w-4" />,
    },
    {
      key: 'addresses',
      label: 'العناوين المحفوظة',
      icon: <MapPin className="h-4 w-4" />,
    },
    {
      key: 'messages',
      label: 'رسائلي',
      icon: <MessageSquare className="h-4 w-4" />,
    },
    {
      key: 'security',
      label: 'أمان الحساب',
      icon: <Shield className="h-4 w-4" />,
    },
  ];

  return (
    <div className="sola-container py-10">
      <PageMeta title="حسابي" />

      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2D9C8] pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#232B24]">
            مرحباً، {profile?.full_name || user.email}
          </h1>

          <p className="mt-1 text-sm text-[#646D65]" dir="ltr">
            {user.email}
          </p>
        </div>

        <Button
          variant="outline"
          onClick={async () => {
            await signOut();
            navigate('/');
          }}
        >
          <LogOut className="h-4 w-4" />
          <span>تسجيل الخروج</span>
        </Button>
      </div>

      {message && (
        <Alert tone={message.tone} className="mb-6">
          {message.text}
        </Alert>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className="space-y-1.5 rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-3">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium transition cursor-pointer ${
                  tab === t.key
                    ? 'bg-[#2F3B31] text-[#FAF7F2]'
                    : 'text-[#232B24] hover:bg-[#EFE9DF]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </aside>

        <div className="lg:col-span-9">
          {dataLoading ? (
            <Spinner />
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <p className="text-xs text-[#646D65]">
                        إجمالي الطلبات
                      </p>
                      <p className="mt-2 text-2xl font-bold text-[#232B24]">
                        {orders.length}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <p className="text-xs text-[#646D65]">
                        العناوين المحفوظة
                      </p>
                      <p className="mt-2 text-2xl font-bold text-[#232B24]">
                        {addresses.length}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5">
                      <p className="text-xs text-[#646D65]">
                        رقم الهاتف الإماراتي
                      </p>
                      <p
                        className="mt-2 text-base font-bold text-[#2F3B31]"
                        dir="ltr"
                      >
                        {profile?.phone || 'غير مسجل'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6">
                    <h2 className="text-lg font-bold text-[#232B24]">
                      أحدث الطلبات
                    </h2>

                    {orders.length === 0 ? (
                      <div className="mt-4 text-sm text-[#646D65]">
                        لم تقم بإنشاء أي طلبات بعد.{' '}
                        <Link
                          to="/catalog"
                          className="font-semibold text-[#4A5D4E] underline"
                        >
                          تصفح المنتجات
                        </Link>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {orders.slice(0, 3).map((ord) => (
                          <div
                            key={ord.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 p-4"
                          >
                            <div>
                              <p className="font-bold text-[#232B24]">
                                {ord.order_number}
                              </p>
                              <p className="text-xs text-[#646D65]">
                                {formatDubaiDateTime(ord.created_at)}
                              </p>
                            </div>

                            <span
                              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                                ORDER_STATUS_BADGE_CLASSES[ord.status]
                              }`}
                            >
                              {ORDER_STATUS_LABELS[ord.status]}
                            </span>

                            <div className="flex items-center gap-3">
                              <span className="font-bold text-[#2F3B31]">
                                {formatAed(ord.total)}
                              </span>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedOrder(ord);
                                  setTab('orders');
                                }}
                              >
                                التفاصيل
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'profile' && (
                <form
                  onSubmit={handleSaveProfile}
                  className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6"
                >
                  <h2 className="text-lg font-bold text-[#232B24]">
                    المعلومات الشخصية
                  </h2>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      الاسم الكامل
                    </label>

                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      رقم الهاتف الإماراتي (+971)
                    </label>

                    <input
                      type="tel"
                      required
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left"
                    />
                  </div>

                  <Button type="submit" loading={savingProfile}>
                    حفظ التغييرات
                  </Button>
                </form>
              )}

              {tab === 'orders' && (
                <div className="space-y-6">
                  {orders.length === 0 ? (
                    <Alert tone="info">
                      لا توجد طلبات مسجلة في حسابك حتى الآن.
                    </Alert>
                  ) : (
                    orders.map((ord) => {
                      const isExpanded = selectedOrder?.id === ord.id;

                      return (
                        <div
                          key={ord.id}
                          className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <h3 className="text-base font-bold text-[#232B24]">
                                طلب رقم: {ord.order_number}
                              </h3>

                              <p className="text-xs text-[#646D65]">
                                {formatDubaiDateTime(ord.created_at)} •{' '}
                                {PAYMENT_METHOD_LABELS[ord.payment_method] ??
                                  ord.payment_method}
                              </p>
                            </div>

                            <div className="flex items-center gap-3">
                              <span
                                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                                  ORDER_STATUS_BADGE_CLASSES[ord.status]
                                }`}
                              >
                                {ORDER_STATUS_LABELS[ord.status]}
                              </span>

                              <span className="font-bold text-[#2F3B31]">
                                {formatAed(ord.total)}
                              </span>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setSelectedOrder(isExpanded ? null : ord)
                                }
                              >
                                {isExpanded
                                  ? 'إخفاء التفاصيل'
                                  : 'عرض التفاصيل'}
                              </Button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-5 space-y-4 border-t border-[#E2D9C8] pt-5 text-sm">
                              <div>
                                <p className="font-semibold text-[#232B24]">
                                  عنوان التوصيل (الإمارات):
                                </p>

                                <p className="mt-1 text-[#646D65]">
                                  {getEmirateArabicLabel(ord.emirate)} -{' '}
                                  {ord.city}، {ord.area}، شارع {ord.street}،
                                  مبنى {ord.building}، وحدة {ord.unit_number}
                                </p>
                              </div>

                              <div>
                                <p className="font-semibold text-[#232B24]">
                                  حالة الدفع:
                                </p>

                                <p className="mt-1 text-[#646D65]">
                                  {PAYMENT_STATUS_LABELS[ord.payment_status] ??
                                    ord.payment_status}
                                </p>
                              </div>

                              {ord.payment_method === 'bank_transfer' &&
                                bankTransferActive &&
                                ord.status !== 'Cancelled' &&
                                ord.status !== 'Delivered' &&
                                ord.payment_status !== 'VERIFIED' &&
                                ord.payment_status !== 'PAID' && (
                                  <form
                                    onSubmit={(e) =>
                                      handleUploadOrderProof(e, ord)
                                    }
                                    className="space-y-3 rounded-xl border border-[#5F7464]/35 bg-[#EFE9DF]/60 p-4"
                                  >
                                    <p className="font-bold text-[#2F3B31]">
                                      {ord.transfer_proof_path
                                        ? 'استبدال إيصال التحويل البنكي'
                                        : 'رفع إيصال التحويل البنكي'}
                                    </p>

                                    {ord.payment_status === 'REJECTED' && (
                                      <p className="text-xs text-[#9B3B3B]">
                                        تم رفض الإيصال السابق. يرجى رفع إيصال
                                        تحويل واضح ومطابق.
                                      </p>
                                    )}

                                    <div className="grid gap-3 sm:grid-cols-2">
                                      <div>
                                        <label className="mb-1 block text-xs font-semibold">
                                          رقم مرجع التحويل (اختياري)
                                        </label>

                                        <input
                                          type="text"
                                          value={
                                            proofRefByOrder[ord.id] ??
                                            ord.payment_reference ??
                                            ''
                                          }
                                          onChange={(e) =>
                                            setProofRefByOrder((prev) => ({
                                              ...prev,
                                              [ord.id]: e.target.value,
                                            }))
                                          }
                                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3 py-2 text-xs"
                                        />
                                      </div>

                                      <div>
                                        <label className="mb-1 block text-xs font-semibold">
                                          ملف الإيصال (JPG / PNG / WebP / PDF
                                          حتى 5MB)
                                        </label>

                                        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#5F7464] bg-[#FAF7F2] px-3 py-2 text-xs text-[#2F3B31]">
                                          <Upload className="h-4 w-4" />

                                          <span>
                                            {proofFileByOrder[ord.id]?.name ||
                                              'اختر ملف الإيصال'}
                                          </span>

                                          <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp,application/pdf"
                                            className="hidden"
                                            onChange={(e) =>
                                              setProofFileByOrder((prev) => ({
                                                ...prev,
                                                [ord.id]:
                                                  e.target.files?.[0] ?? null,
                                              }))
                                            }
                                          />
                                        </label>
                                      </div>
                                    </div>

                                    <Button
                                      type="submit"
                                      size="sm"
                                      loading={uploadingOrderId === ord.id}
                                    >
                                      {ord.transfer_proof_path
                                        ? 'استبدال وإرسال الإيصال'
                                        : 'رفع وإرسال الإيصال'}
                                    </Button>
                                  </form>
                                )}

                              <div>
                                <p className="mb-2 font-semibold text-[#232B24]">
                                  المنتجات:
                                </p>

                                <div className="space-y-2 rounded-xl bg-[#F4EFE6]/60 p-4">
                                  {(ord.order_items ?? []).map((item) => (
                                    <div
                                      key={item.id}
                                      className="flex justify-between"
                                    >
                                      <span>
                                        {item.product_name_snapshot} ×{' '}
                                        {item.quantity}
                                      </span>

                                      <span className="font-medium">
                                        {formatAed(item.line_total)}
                                      </span>
                                    </div>
                                  ))}

                                  <div className="flex justify-between border-t border-[#E2D9C8] pt-2 text-xs text-[#646D65]">
                                    <span>المجموع الفرعي</span>
                                    <span>{formatAed(ord.subtotal)}</span>
                                  </div>

                                  <div className="flex justify-between text-xs text-[#646D65]">
                                    <span>رسوم التوصيل</span>
                                    <span>{formatAed(ord.shipping_fee)}</span>
                                  </div>

                                  <div className="flex justify-between font-bold text-[#2F3B31]">
                                    <span>الإجمالي</span>
                                    <span>{formatAed(ord.total)}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'addresses' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-5 text-sm"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#232B24]">
                            {addr.address_label}
                          </span>

                          {addr.is_default && (
                            <span className="rounded-full bg-[#5F7464]/15 px-2.5 py-0.5 text-xs font-medium text-[#2F3B31]">
                              افتراضي
                            </span>
                          )}
                        </div>

                        <p className="mt-2 font-medium">{addr.full_name}</p>

                        <p className="text-xs text-[#646D65]" dir="ltr">
                          {addr.phone}
                        </p>

                        <p className="mt-2 text-xs leading-relaxed text-[#646D65]">
                          {getEmirateArabicLabel(addr.emirate)} - {addr.city}،
                          {addr.area}، شارع {addr.street}، مبنى {addr.building}،
                          وحدة {addr.unit_number}
                        </p>

                        <div className="mt-4 flex gap-2">
                          {!addr.is_default && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleSetDefaultAddress(addr.id)
                              }
                            >
                              تعيين كافتراضي
                            </Button>
                          )}

                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteAddress(addr.id)}
                          >
                            حذف
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleAddAddress}
                    className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6"
                  >
                    <h2 className="text-lg font-bold text-[#232B24]">
                      إضافة عنوان إماراتي جديد
                    </h2>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          تسمية العنوان
                        </label>

                        <input
                          type="text"
                          value={addrLabel}
                          onChange={(e) => setAddrLabel(e.target.value)}
                          placeholder="المنزل / العمل"
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          الاسم الكامل *
                        </label>

                        <input
                          type="text"
                          required
                          value={addrName}
                          onChange={(e) => setAddrName(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          رقم الهاتف (+971) *
                        </label>

                        <input
                          type="tel"
                          required
                          dir="ltr"
                          value={addrPhone}
                          onChange={(e) => setAddrPhone(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          الإمارة *
                        </label>

                        <select
                          value={addrEmirate}
                          onChange={(e) =>
                            setAddrEmirate(e.target.value as UaeEmirate)
                          }
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        >
                          {UAE_EMIRATES.map((em) => (
                            <option key={em.value} value={em.value}>
                              {em.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          المدينة *
                        </label>

                        <input
                          type="text"
                          required
                          value={addrCity}
                          onChange={(e) => setAddrCity(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          المنطقة *
                        </label>

                        <input
                          type="text"
                          required
                          value={addrArea}
                          onChange={(e) => setAddrArea(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          الشارع *
                        </label>

                        <input
                          type="text"
                          required
                          value={addrStreet}
                          onChange={(e) => setAddrStreet(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          المبنى *
                        </label>

                        <input
                          type="text"
                          required
                          value={addrBuilding}
                          onChange={(e) => setAddrBuilding(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          رقم الشقة / الفيلا *
                        </label>

                        <input
                          type="text"
                          required
                          value={addrUnit}
                          onChange={(e) => setAddrUnit(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        تعليمات التوصيل
                      </label>

                      <input
                        type="text"
                        value={addrNotes}
                        onChange={(e) => setAddrNotes(e.target.value)}
                        className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm"
                      />
                    </div>

                    <Button type="submit" loading={savingAddr}>
                      حفظ العنوان
                    </Button>
                  </form>
                </div>
              )}

              {tab === 'messages' && <CustomerMessagesTab />}

              {tab === 'security' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleChangePassword}
                    className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6"
                  >
                    <h2 className="text-lg font-bold text-[#232B24]">
                      تغيير كلمة المرور
                    </h2>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          كلمة المرور الجديدة
                        </label>

                        <input
                          type="password"
                          required
                          minLength={8}
                          dir="ltr"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          تأكيد كلمة المرور
                        </label>

                        <input
                          type="password"
                          required
                          minLength={8}
                          dir="ltr"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left"
                        />
                      </div>
                    </div>

                    <Button type="submit" loading={savingPassword}>
                      تحديث كلمة المرور
                    </Button>
                  </form>

                  <div className="space-y-4 rounded-2xl border border-[#E2D9C8] bg-[#FAF7F2] p-6">
                    <h2 className="text-lg font-bold text-[#232B24]">
                      المصادقة الثنائية (MFA — تطبيق التحقق)
                    </h2>

                    <p className="text-xs leading-relaxed text-[#646D65]">
                      يمكنك تفعيل المصادقة الثنائية الاختيارية لحماية إضافية
                      لحسابك عبر تطبيقات المصادقة (مثل Google Authenticator أو
                      Authy).
                    </p>

                    {mfaFactors.some((f) => f.status === 'verified') ? (
                      <Alert tone="success">
                        المصادقة الثنائية مفعّلة على حسابك.
                      </Alert>
                    ) : !mfaQr ? (
                      <Button
                        variant="outline"
                        onClick={handleEnrollMfa}
                      >
                        بدء تفعيل المصادقة الثنائية
                      </Button>
                    ) : (
                      <form
                        onSubmit={handleVerifyMfa}
                        className="space-y-4"
                      >
                        <img
                          src={mfaQr}
                          alt="رمز QR للمصادقة الثنائية"
                          className="h-44 w-44 rounded-xl border border-[#E2D9C8] bg-white p-2"
                        />

                        <div className="max-w-xs">
                          <label className="mb-1 block text-xs font-semibold">
                            أدخل الرمز المكوّن من 6 أرقام
                          </label>

                          <input
                            type="text"
                            required
                            dir="ltr"
                            value={mfaCode}
                            onChange={(e) => setMfaCode(e.target.value)}
                            className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2 text-sm text-left"
                          />
                        </div>

                        <Button type="submit">
                          تأكيد وتفعيل
                        </Button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
