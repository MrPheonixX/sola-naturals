import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Landmark, Lock, Truck, Upload } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { Spinner } from '../../components/ui/Spinner';
import { TurnstileWidget } from '../../components/ui/TurnstileWidget';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { hasSupabaseConfig } from '../../lib/env';
import { getSupabaseClient, invokeEdgeFunction } from '../../lib/supabase';
import {
  formatAed,
  getEmirateArabicLabel,
  normalizeAndValidateUaePhone,
  UAE_EMIRATES,
} from '../../lib/uae';
import type {
  ActivePaymentMethod,
  CustomerAddress,
  PaymentMethodCode,
  UaeEmirate,
} from '../../types/database';

interface CreateOrderResponse {
  order: {
    duplicate: boolean;
    order_id: string;
    order_number: string;
    subtotal: number;
    shipping_fee: number;
    total: number;
    currency: 'AED';
    status: string;
    payment_method: PaymentMethodCode;
    payment_status: string;
  };
}

export const CheckoutPage: React.FC = () => {
  const { items, subtotal, clearCart } = useCart();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [activePayments, setActivePayments] = useState<ActivePaymentMethod[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  // Customer & UAE Address fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [emirate, setEmirate] = useState<UaeEmirate>('Dubai');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [street, setStreet] = useState('');
  const [building, setBuilding] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  // Shipping resolution
  const [shippingFee, setShippingFee] = useState<number | null>(null);
  const [shippingEstimatedDays, setShippingEstimatedDays] = useState<string | null>(null);
  const [shippingMissing, setShippingMissing] = useState(false);
  const [loadingShipping, setLoadingShipping] = useState(false);

  // Payment & Transfer proof
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethodCode | ''>('');
  const [paymentReference, setPaymentReference] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);

  // Security & Idempotency
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Regenerate idempotency key if cart items change
  const cartFingerprint = useMemo(
    () => items.map((i) => `${i.productId}:${i.quantity}`).join(','),
    [items],
  );
  useEffect(() => {
    setIdempotencyKey(crypto.randomUUID());
  }, [cartFingerprint]);

  // Pre-fill user profile
  useEffect(() => {
    if (user?.email && !email) setEmail(user.email);
    if (profile?.full_name && !fullName) setFullName(profile.full_name);
    if (profile?.phone && !phone) setPhone(profile.phone);
  }, [email, fullName, phone, profile, user]);

  // Load active payment methods & saved addresses
  useEffect(() => {
    let active = true;
    const loadCheckoutMeta = async () => {
      if (!hasSupabaseConfig()) {
        setInitError('تعذر الاتصال بقاعدة البيانات بسبب نقص إعدادات البيئة.');
        setLoadingInit(false);
        return;
      }

      setLoadingInit(true);
      setInitError(null);
      try {
        const supabase = getSupabaseClient();
        const payRes = await supabase.rpc('get_active_payment_methods');

        if (!active) return;

        if (payRes.error) {
          setInitError('تعذر التحقق من وسائل الدفع المتاحة حالياً.');
        } else {
          const methods = (payRes.data as ActivePaymentMethod[]) ?? [];
          setActivePayments(methods);
          if (methods.length > 0) {
            setSelectedPayment(methods[0].method_code);
          }
        }

        if (user) {
          const { data: addrData } = await supabase
            .from('customer_addresses')
            .select('*')
            .eq('user_id', user.id)
            .order('is_default', { ascending: false });

          if (active && addrData && addrData.length > 0) {
            const list = addrData as CustomerAddress[];
            setSavedAddresses(list);
            const def = list[0];
            setFullName(def.full_name);
            setPhone(def.phone);
            setEmirate(def.emirate);
            setCity(def.city);
            setArea(def.area);
            setStreet(def.street);
            setBuilding(def.building);
            setUnitNumber(def.unit_number);
            setDeliveryInstructions(def.delivery_instructions || '');
          }
        }
      } catch {
        if (active) setInitError('تعذر الاتصال بخادم المتجر.');
      } finally {
        if (active) setLoadingInit(false);
      }
    };

    void loadCheckoutMeta();
    return () => {
      active = false;
    };
  }, [user]);

  // Resolve UAE shipping fee whenever emirate / city / area changes
  useEffect(() => {
    let active = true;
    const resolveShipping = async () => {
      if (!hasSupabaseConfig()) return;
      setLoadingShipping(true);
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.rpc('resolve_uae_shipping_fee', {
          p_emirate: emirate,
          p_city: city.trim(),
          p_area: area.trim(),
        });
        if (!active) return;
        const rows = (data as Array<{ shipping_fee: number; estimated_days: string }> | null) ?? [];
        if (error || rows.length === 0) {
          setShippingFee(null);
          setShippingEstimatedDays(null);
          setShippingMissing(true);
        } else {
          setShippingFee(Number(rows[0].shipping_fee));
          setShippingEstimatedDays(rows[0].estimated_days);
          setShippingMissing(false);
        }
      } catch {
        if (active) {
          setShippingFee(null);
          setShippingMissing(true);
        }
      } finally {
        if (active) setLoadingShipping(false);
      }
    };

    void resolveShipping();
    return () => {
      active = false;
    };
  }, [emirate, city, area]);

  const applySavedAddress = (addr: CustomerAddress) => {
    setFullName(addr.full_name);
    setPhone(addr.phone);
    setEmirate(addr.emirate);
    setCity(addr.city);
    setArea(addr.area);
    setStreet(addr.street);
    setBuilding(addr.building);
    setUnitNumber(addr.unit_number);
    setDeliveryInstructions(addr.delivery_instructions || '');
  };

  if (items.length === 0) {
    return (
      <div className="sola-container py-16 text-center">
        <PageMeta title="إتمام الطلب" />
        <h1 className="font-display text-3xl font-bold text-[#232B24]">سلة التسوق فارغة</h1>
        <p className="mt-2 text-sm text-[#646D65]">
          أضف منتجات إلى سلتك قبل المتابعة إلى صفحة إتمام الطلب.
        </p>
        <Link to="/catalog" className="mt-6 inline-block">
          <Button>تصفح المنتجات</Button>
        </Link>
      </div>
    );
  }

  const activeBankConfig =
    activePayments.find((m) => m.method_code === 'bank_transfer')?.public_configuration ?? null;

  const estimatedTotal =
    shippingFee !== null ? Number((subtotal + shippingFee).toFixed(2)) : subtotal;

  const canSubmit =
    !loadingInit &&
    !loadingShipping &&
    !shippingMissing &&
    shippingFee !== null &&
    activePayments.length > 0 &&
    selectedPayment !== '';

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const phoneRes = normalizeAndValidateUaePhone(phone);
    if (!phoneRes.valid) {
      setSubmitError(phoneRes.error);
      return;
    }

    if (shippingMissing || shippingFee === null) {
      setSubmitError(
        'تسعيرة التوصيل لهذه الإمارة أو المنطقة غير مهيأة بعد من قِبل الإدارة ولا يمكن إتمام الطلب.',
      );
      return;
    }

    if (activePayments.length === 0 || !selectedPayment) {
      setSubmitError('لا توجد وسائل دفع مفعلة حالياً لإتمام الطلب.');
      return;
    }

    if (selectedPayment === 'bank_transfer' && proofFile && proofFile.size > 5 * 1024 * 1024) {
      setSubmitError('حجم ملف إيصال التحويل يجب أن يكون أقل من 5 ميجابايت.');
      return;
    }

    setSubmitting(true);
    const { data, error: fnErr } = await invokeEdgeFunction<CreateOrderResponse>('create-order', {
      idempotency_key: idempotencyKey,
      turnstile_token: turnstileToken || undefined,
      customer_name: fullName.trim(),
      customer_email: email.trim().toLowerCase(),
      customer_phone: phoneRes.normalized,
      emirate,
      city: city.trim(),
      area: area.trim(),
      street: street.trim(),
      building: building.trim(),
      unit_number: unitNumber.trim(),
      delivery_instructions: deliveryInstructions.trim(),
      payment_method: selectedPayment,
      items: items.map((item) => ({
        product_id: item.productId,
        quantity: item.quantity,
      })),
    });

    if (fnErr || !data?.order) {
      setSubmitting(false);
      setTurnstileReset((n) => n + 1);
      setSubmitError(fnErr || 'تعذر إنشاء الطلب. يرجى التحقق من البيانات والمحاولة مجدداً.');
      return;
    }

    let proofUploadWarning: string | null = null;
    if (selectedPayment === 'bank_transfer' && proofFile) {
      const formData = new FormData();
      formData.append('order_id', data.order.order_id);
      formData.append('idempotency_key', idempotencyKey);
      formData.append('payment_reference', paymentReference.trim());
      formData.append('file', proofFile);

      const { error: uploadErr } = await invokeEdgeFunction('upload-payment-proof', formData);
      if (uploadErr) {
        proofUploadWarning = uploadErr;
      }
    }

    const confirmationPayload = {
      ...data.order,
      customer_name: fullName.trim(),
      customer_phone: phoneRes.normalized,
      emirate,
      city: city.trim(),
      area: area.trim(),
      street: street.trim(),
      building: building.trim(),
      unit_number: unitNumber.trim(),
      items: items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        unit_price: i.price,
        line_total: Number((i.price * i.quantity).toFixed(2)),
      })),
      proof_uploaded: Boolean(proofFile && !proofUploadWarning),
      proof_warning: proofUploadWarning,
    };

    try {
      sessionStorage.setItem('sola_last_order', JSON.stringify(confirmationPayload));
    } catch {
      // ignore
    }

    clearCart();
    setSubmitting(false);
    navigate('/order-confirmation', { state: { order: confirmationPayload }, replace: true });
  };

  return (
    <div className="sola-container py-10">
      <PageMeta title="إتمام الطلب" />
      <h1 className="font-display text-3xl font-bold text-[#232B24] sm:text-4xl">
        إتمام الطلب (الإمارات العربية المتحدة)
      </h1>
      <p className="mt-1.5 text-sm text-[#646D65]">
        يتم احتساب الإجمالي النهائي وتأكيد الأسعار والمخزون على الخادم بالدرهم الإماراتي (AED).
      </p>

      {initError && (
        <Alert tone="error" className="mt-6">
          {initError}
        </Alert>
      )}

      {loadingInit ? (
        <Spinner label="جارٍ تجهيز بيانات الدفع والتوصيل..." />
      ) : (
        <form onSubmit={handleSubmitOrder} className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {savedAddresses.length > 0 && (
              <div className="rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/60 p-5">
                <p className="mb-3 text-sm font-bold text-[#232B24]">اختيار عنوان محفوظ:</p>
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className="rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3.5 py-2 text-xs font-medium hover:border-[#5F7464] cursor-pointer"
                    >
                      {addr.address_label} — {getEmirateArabicLabel(addr.emirate)} ({addr.area})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Customer Info */}
            <section className="space-y-4 rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-6">
              <h2 className="text-lg font-bold text-[#232B24]">بيانات العميل</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">البريد الإلكتروني *</label>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  رقم الهاتف الإماراتي (+971) *
                </label>
                <input
                  type="tel"
                  required
                  dir="ltr"
                  placeholder="+971 50 123 4567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2.5 text-sm text-left"
                />
              </div>
            </section>

            {/* UAE Address */}
            <section className="space-y-4 rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-6">
              <div className="flex items-center gap-2">
                <Truck className="h-5 w-5 text-[#5F7464]" />
                <h2 className="text-lg font-bold text-[#232B24]">
                  عنوان التوصيل داخل دولة الإمارات
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">الإمارة *</label>
                  <select
                    value={emirate}
                    onChange={(e) => setEmirate(e.target.value as UaeEmirate)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2.5 text-sm"
                  >
                    {UAE_EMIRATES.map((em) => (
                      <option key={em.value} value={em.value}>
                        {em.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">المدينة *</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">المنطقة *</label>
                  <input
                    type="text"
                    required
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">الشارع *</label>
                  <input
                    type="text"
                    required
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">المبنى *</label>
                  <input
                    type="text"
                    required
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">رقم الشقة / الفيلا *</label>
                  <input
                    type="text"
                    required
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  تعليمات التوصيل الإضافية
                </label>
                <textarea
                  rows={2}
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D9C8] bg-[#F4EFE6]/40 px-3.5 py-2 text-sm"
                />
              </div>

              {shippingMissing && (
                <Alert tone="warning" title="تسعيرة التوصيل غير مهيأة">
                  لم يتم ضبط تسعيرة التوصيل لإمارة{' '}
                  <strong>{getEmirateArabicLabel(emirate)}</strong> بعد من قِبل إدارة المتجر. لا
                  يمكن تقديم طلبات لهذه المنطقة قبل اعتماد تسعيرة التوصيل.
                </Alert>
              )}
            </section>

            {/* Payment Method */}
            <section className="space-y-4 rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-6">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-[#5F7464]" />
                <h2 className="text-lg font-bold text-[#232B24]">وسيلة الدفع (AED)</h2>
              </div>

              {activePayments.length === 0 ? (
                <Alert tone="warning" title="خيارات الدفع غير متاحة مؤقتاً">
                  وسائل الدفع عند إتمام الطلب غير متاحة مؤقتاً إلى حين قيام مالك المتجر بتفعيل
                  وسيلة دفع واحدة على الأقل.
                </Alert>
              ) : (
                <div className="space-y-3">
                  {activePayments.map((method) => (
                    <label
                      key={method.method_code}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                        selectedPayment === method.method_code
                          ? 'border-[#2F3B31] bg-[#F4EFE6]'
                          : 'border-[#E2D9C8] hover:border-[#5F7464]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment_method"
                        value={method.method_code}
                        checked={selectedPayment === method.method_code}
                        onChange={() => setSelectedPayment(method.method_code)}
                        className="mt-1 accent-[#2F3B31]"
                      />
                      <div className="flex-1 text-sm">
                        <p className="font-bold text-[#232B24]">{method.method_name}</p>
                        {method.public_configuration?.instructions && (
                          <p className="mt-1 text-xs text-[#646D65]">
                            {method.public_configuration.instructions}
                          </p>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
              )}

              {selectedPayment === 'bank_transfer' && activeBankConfig && (
                <div className="space-y-4 rounded-2xl border border-[#5F7464]/35 bg-[#EFE9DF]/65 p-5 text-sm">
                  <div className="flex items-center gap-2 font-bold text-[#2F3B31]">
                    <Landmark className="h-4 w-4" />
                    <span>بيانات التحويل البنكي المعتمد (الإمارات)</span>
                  </div>
                  <div className="grid gap-2 text-xs text-[#232B24] sm:grid-cols-2">
                    <p>
                      <span className="text-[#646D65]">اسم البنك: </span>
                      <strong>{activeBankConfig.bank_name}</strong>
                    </p>
                    <p>
                      <span className="text-[#646D65]">اسم صاحب الحساب: </span>
                      <strong>{activeBankConfig.account_holder_name}</strong>
                    </p>
                    <p className="sm:col-span-2" dir="ltr">
                      <span className="text-[#646D65]">IBAN: </span>
                      <strong>{activeBankConfig.iban}</strong>
                    </p>
                    {activeBankConfig.swift_bic && (
                      <p dir="ltr">
                        <span className="text-[#646D65]">SWIFT/BIC: </span>
                        <strong>{activeBankConfig.swift_bic}</strong>
                      </p>
                    )}
                  </div>
                  {activeBankConfig.transfer_instructions && (
                    <p className="text-xs leading-relaxed text-[#4A5D4E]">
                      {activeBankConfig.transfer_instructions}
                    </p>
                  )}

                  <div className="grid gap-3 border-t border-[#E2D9C8] pt-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        رقم مرجع التحويل (اختياري)
                      </label>
                      <input
                        type="text"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        className="w-full rounded-xl border border-[#E2D9C8] bg-[#FAF7F2] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        إرفاق إيصال التحويل (JPG / PNG / PDF حتى 5MB)
                      </label>
                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#5F7464] bg-[#FAF7F2] px-3 py-2 text-xs text-[#2F3B31] hover:bg-[#F4EFE6]">
                        <Upload className="h-4 w-4" />
                        <span>{proofFile ? proofFile.name : 'اختر ملف الإيصال'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="hidden"
                          onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Turnstile for Guest Checkout (and optional protection) */}
            {!user && (
              <section className="rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-6">
                <h2 className="mb-3 text-sm font-bold text-[#232B24]">التحقق الأمني</h2>
                <TurnstileWidget onVerify={setTurnstileToken} resetSignal={turnstileReset} />
              </section>
            )}
          </div>

          {/* Order Summary Sidebar */}
          <aside className="lg:col-span-5">
            <div className="sticky top-28 space-y-5 rounded-3xl border border-[#E2D9C8] bg-[#F4EFE6]/70 p-6">
              <h2 className="text-lg font-bold text-[#232B24]">ملخص الطلب</h2>

              <div className="space-y-3 border-b border-[#E2D9C8] pb-4 text-sm">
                {items.map((item) => (
                  <div key={item.productId} className="flex justify-between gap-2">
                    <span className="text-[#232B24]">
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-semibold">{formatAed(item.price * item.quantity)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#646D65]">المجموع الفرعي</span>
                  <span className="font-semibold">{formatAed(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#646D65]">
                    رسوم التوصيل ({getEmirateArabicLabel(emirate)})
                  </span>
                  <span className="font-semibold">
                    {loadingShipping
                      ? 'جارٍ الحساب...'
                      : shippingFee !== null
                        ? formatAed(shippingFee)
                        : 'غير مهيأة'}
                  </span>
                </div>
                {shippingEstimatedDays && (
                  <p className="text-xs text-[#5F7464]">
                    المدة التقديرية للتوصيل: {shippingEstimatedDays}
                  </p>
                )}
                <div className="flex justify-between border-t border-[#E2D9C8] pt-3 text-base font-bold text-[#2F3B31]">
                  <span>الإجمالي المستحق</span>
                  <span>{formatAed(estimatedTotal)}</span>
                </div>
              </div>

              {submitError && <Alert tone="error">{submitError}</Alert>}

              <Button
                type="submit"
                size="lg"
                loading={submitting}
                disabled={!canSubmit || submitting}
                className="w-full"
              >
                تأكيد وإرسال الطلب
              </Button>

              <p className="text-center text-xs leading-relaxed text-[#646D65]">
                سيتم احتساب المجموع النهائي بشكل موثق على الخادم بالدرهم الإماراتي (AED) وإرسال
                طلبك للمراجعة الفورية.
              </p>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
};
