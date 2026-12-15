import type {
  OrderStatus,
  PaymentActivationStatus,
  PaymentMethodCode,
  PaymentStatus,
} from '../types/database';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  'Pending Review': 'قيد المراجعة',
  'Awaiting Payment Verification': 'بانتظار التحقق من الدفع',
  Confirmed: 'مؤكد',
  Preparing: 'قيد التجهيز',
  Shipped: 'تم الشحن',
  Delivered: 'تم التوصيل',
  Cancelled: 'ملغي',
};

export const ORDER_STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  'Pending Review': 'bg-[#B08D57]/15 text-[#7A5E2E] border-[#B08D57]/30',
  'Awaiting Payment Verification': 'bg-[#A66E24]/15 text-[#855415] border-[#A66E24]/30',
  Confirmed: 'bg-[#5F7464]/15 text-[#2F3B31] border-[#5F7464]/30',
  Preparing: 'bg-[#4A5D4E]/15 text-[#2F3B31] border-[#4A5D4E]/30',
  Shipped: 'bg-[#2F6B48]/15 text-[#235237] border-[#2F6B48]/30',
  Delivered: 'bg-[#2F6B48]/20 text-[#1F4A31] border-[#2F6B48]/40',
  Cancelled: 'bg-[#9B3B3B]/15 text-[#7E2C2C] border-[#9B3B3B]/30',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodCode, string> = {
  cod: 'الدفع عند الاستلام',
  bank_transfer: 'التحويل البنكي الإماراتي',
  card: 'البطاقة الائتمانية / بطاقة الخصم',
  apple_pay: 'Apple Pay',
  google_pay: 'Google Pay',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: 'غير مدفوع',
  AWAITING_VERIFICATION: 'بانتظار التحقق',
  VERIFIED: 'تم التحقق',
  REJECTED: 'مرفوض',
  PAID: 'مدفوع',
  REFUNDED: 'مسترد',
};

export const PAYMENT_ACTIVATION_LABELS: Record<PaymentActivationStatus, string> = {
  DISABLED: 'معطّل',
  CONFIGURATION_REQUIRED: 'يتطلب استكمال الإعداد',
  READY_FOR_ACTIVATION: 'جاهز للتفعيل',
  ACTIVE: 'مفعّل',
  SUSPENDED: 'معلّق',
};

export function createSafeSlug(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (cleaned.length >= 2) return cleaned;
  return `item-${Date.now().toString(36)}`;
}
