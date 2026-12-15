import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { PageMeta } from '../../components/ui/PageMeta';
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '../../lib/constants';
import { formatAed, getEmirateArabicLabel } from '../../lib/uae';
import type { OrderStatus, PaymentMethodCode } from '../../types/database';

interface ConfirmationOrderData {
  order_number: string;
  subtotal: number;
  shipping_fee: number;
  total: number;
  status: OrderStatus;
  payment_method: PaymentMethodCode;
  customer_name: string;
  customer_phone: string;
  emirate: string;
  city: string;
  area: string;
  street: string;
  building: string;
  unit_number: string;
  items: Array<{
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
  proof_uploaded?: boolean;
  proof_warning?: string | null;
}

export const OrderConfirmationPage: React.FC = () => {
  const location = useLocation();
  const stateOrder = (location.state as { order?: ConfirmationOrderData } | null)?.order;

  let orderData: ConfirmationOrderData | null = stateOrder ?? null;
  if (!orderData) {
    try {
      const saved = sessionStorage.getItem('sola_last_order');
      if (saved) orderData = JSON.parse(saved) as ConfirmationOrderData;
    } catch {
      orderData = null;
    }
  }

  if (!orderData) {
    return (
      <div className="sola-container py-16 text-center">
        <PageMeta title="تأكيد الطلب" />
        <h1 className="font-display text-3xl font-bold text-[#232B24]">لا يوجد طلب حالي لعرضه</h1>
        <Link to="/catalog" className="mt-6 inline-block">
          <Button>العودة إلى المتجر</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="sola-container py-12">
      <PageMeta title="تم استلام طلبك" />
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#E2D9C8] bg-[#FAF7F2] p-6 sm:p-10 shadow-xs">
        <div className="flex items-center gap-3 text-[#2F6B48]">
          <CheckCircle2 className="h-9 w-9 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-[#5F7464]">رقم الطلب: {orderData.order_number}</p>
            <h1 className="font-display text-2xl font-bold text-[#232B24] sm:text-3xl">
              تم استلام طلبك بنجاح
            </h1>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-[#5F7464]/30 bg-[#F4EFE6] p-5 text-sm leading-loose text-[#232B24] whitespace-pre-line">
          {`تم استلام طلبك بنجاح.
سيتم مراجعة طلبك والتواصل معك خلال 24 إلى 48 ساعة عبر واتساب أو مكالمة هاتفية لتأكيد الطلب واستكمال إجراءات الشراء.
نشكرك على ثقتك بـ Sola Naturals.`}
        </div>

        {orderData.proof_warning && (
          <Alert tone="warning" className="mt-4">
            تم حفظ طلبك بنجاح، ولكن تعذر رفع إيصال التحويل: {orderData.proof_warning}
          </Alert>
        )}

        <div className="mt-8 grid gap-6 sm:grid-cols-2 text-sm">
          <div className="rounded-2xl border border-[#E2D9C8] p-4 space-y-1.5">
            <h2 className="font-bold text-[#232B24]">حالة الطلب والدفع</h2>
            <p className="text-[#646D65]">
              الحالة الأولية:{' '}
              <strong className="text-[#232B24]">
                {ORDER_STATUS_LABELS[orderData.status] ?? orderData.status}
              </strong>
            </p>
            <p className="text-[#646D65]">
              وسيلة الدفع:{' '}
              <strong className="text-[#232B24]">
                {PAYMENT_METHOD_LABELS[orderData.payment_method] ?? orderData.payment_method}
              </strong>
            </p>
          </div>

          <div className="rounded-2xl border border-[#E2D9C8] p-4 space-y-1.5">
            <h2 className="font-bold text-[#232B24]">معلومات التوصيل (الإمارات)</h2>
            <p className="text-[#646D65]">{orderData.customer_name}</p>
            <p className="text-xs text-[#646D65]" dir="ltr">
              {orderData.customer_phone}
            </p>
            <p className="text-xs leading-relaxed text-[#646D65]">
              {getEmirateArabicLabel(orderData.emirate)} - {orderData.city}، {orderData.area}، شارع{' '}
              {orderData.street}، مبنى {orderData.building}، وحدة {orderData.unit_number}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-[#E2D9C8] bg-[#F4EFE6]/50 p-5 text-sm">
          <h2 className="mb-3 font-bold text-[#232B24]">ملخص المنتجات</h2>
          <div className="space-y-2">
            {orderData.items.map((item, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {item.name} × {item.quantity}
                </span>
                <span className="font-medium">{formatAed(item.line_total)}</span>
              </div>
            ))}
            <div className="border-t border-[#E2D9C8] pt-2 flex justify-between text-[#646D65]">
              <span>المجموع الفرعي</span>
              <span>{formatAed(orderData.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#646D65]">
              <span>رسوم التوصيل</span>
              <span>{formatAed(orderData.shipping_fee)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#2F3B31]">
              <span>الإجمالي النهائي</span>
              <span>{formatAed(orderData.total)}</span>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/catalog">
            <Button>مواصلة التسوق</Button>
          </Link>
          <Link to="/account">
            <Button variant="outline">عرض طلباتي</Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
