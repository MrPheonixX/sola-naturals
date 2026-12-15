const PAYMENT_LABELS: Record<string, string> = {
  cod: 'الدفع عند الاستلام',
  bank_transfer: 'التحويل البنكي الإماراتي',
  card: 'البطاقة الائتمانية',
  apple_pay: 'Apple Pay',
  google_pay: 'Google Pay',
};

const STATUS_LABELS: Record<string, string> = {
  'Pending Review': 'قيد المراجعة',
  'Awaiting Payment Verification': 'بانتظار التحقق من الدفع',
  'Confirmed': 'مؤكد',
  'Preparing': 'قيد التجهيز',
  'Shipped': 'تم الشحن',
  'Delivered': 'تم التوصيل',
  'Cancelled': 'ملغي',
};

export interface SanitizedOrderNotification {
  orderId: string;
  orderNumber: string;
  totalAed: number | string;
  paymentMethod: string;
  status: string;
  eventType: string;
}

/**
 * Builds a strictly sanitized Telegram message containing ONLY:
 * - Order number
 * - Total in AED
 * - Payment method
 * - Order status
 * - Secure administration dashboard link
 * NEVER includes customer PII, receipts, tokens, or bank details.
 */
export function formatTelegramOrderMessage(payload: SanitizedOrderNotification): string {
  const baseUrl = (Deno.env.get('APP_BASE_URL') ?? 'https://sola-naturals.pages.dev').replace(/\/$/, '');
  const adminLink = `${baseUrl}/admin?tab=orders&order=${encodeURIComponent(payload.orderId)}`;
  const paymentLabel = PAYMENT_LABELS[payload.paymentMethod] ?? payload.paymentMethod;
  const statusLabel = STATUS_LABELS[payload.status] ?? payload.status;
  const header =
    payload.eventType === 'ORDER_CANCELLED'
      ? '⚠️ إلغاء طلب — Sola Naturals'
      : payload.eventType === 'ORDER_STATUS_UPDATED'
        ? '🔄 تحديث حالة طلب — Sola Naturals'
        : '🛍️ طلب جديد — Sola Naturals';

  return [
    header,
    '',
    `رقم الطلب: ${payload.orderNumber}`,
    `الإجمالي: ${Number(payload.totalAed).toFixed(2)} AED`,
    `وسيلة الدفع: ${paymentLabel}`,
    `الحالة: ${statusLabel}`,
    '',
    `لوحة الإدارة: ${adminLink}`,
  ].join('\n');
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return { ok: false, error: `HTTP ${res.status}: ${errText.slice(0, 200)}` };
  }

  const data = (await res.json()) as { ok?: boolean; description?: string };
  if (!data.ok) {
    return { ok: false, error: data.description ?? 'Telegram API error' };
  }
  return { ok: true };
}
