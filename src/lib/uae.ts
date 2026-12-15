import type { UaeEmirate } from '../types/database';

export const UAE_EMIRATES: ReadonlyArray<{ value: UaeEmirate; label: string }> = [
  { value: 'Abu Dhabi', label: 'أبوظبي' },
  { value: 'Dubai', label: 'دبي' },
  { value: 'Sharjah', label: 'الشارقة' },
  { value: 'Ajman', label: 'عجمان' },
  { value: 'Umm Al Quwain', label: 'أم القيوين' },
  { value: 'Ras Al Khaimah', label: 'رأس الخيمة' },
  { value: 'Fujairah', label: 'الفجيرة' },
];

export function getEmirateArabicLabel(emirate: string): string {
  return UAE_EMIRATES.find((e) => e.value === emirate)?.label ?? emirate;
}

export function isValidUaeEmirate(value: string): value is UaeEmirate {
  return UAE_EMIRATES.some((e) => e.value === value);
}

/**
 * Validates and normalizes UAE phone numbers to +971XXXXXXXXX.
 * Supports mobile prefixes (50, 52, 54, 55, 56, 58) and landline area codes (2, 3, 4, 6, 7, 9).
 * Rejects invalid numbers even if they start with +971.
 */
export function normalizeAndValidateUaePhone(
  raw: string,
): { valid: true; normalized: string } | { valid: false; error: string } {
  const cleaned = raw.replace(/[\s\-().\u200F\u200E]/g, '');
  if (!cleaned) {
    return { valid: false, error: 'رقم الهاتف الإماراتي مطلوب.' };
  }

  let candidate = cleaned;
  if (candidate.startsWith('00971')) {
    candidate = '+971' + candidate.slice(5);
  } else if (candidate.startsWith('971')) {
    candidate = '+971' + candidate.slice(3);
  } else if (candidate.startsWith('0')) {
    candidate = '+971' + candidate.slice(1);
  } else if (!candidate.startsWith('+971')) {
    return { valid: false, error: 'يجب إدخال رقم هاتف إماراتي صحيح يبدأ بـ +971 أو 05.' };
  }

  const uaeRegex = /^\+971(50|52|54|55|56|58|2|3|4|6|7|9)\d{7}$/;
  if (!uaeRegex.test(candidate)) {
    return {
      valid: false,
      error: 'رقم الهاتف الإماراتي غير صالح. مثال: +971501234567 أو 050 123 4567.',
    };
  }

  return { valid: true, normalized: candidate };
}

export function formatAed(amount: number | string): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `${safe.toFixed(2)} AED`;
}

export function formatDubaiDateTime(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return isoDate;
    return new Intl.DateTimeFormat('ar-AE', {
      timeZone: 'Asia/Dubai',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return isoDate;
  }
}

export function buildWhatsAppOrderLink(customerPhone: string, orderNumber: string): string | null {
  const parsed = normalizeAndValidateUaePhone(customerPhone);
  if (!parsed.valid) return null;
  const digitsOnly = parsed.normalized.replace('+', '');
  const message = `مرحبًا، معك فريق Sola Naturals.\nنتواصل معك بخصوص طلبك رقم ${orderNumber}.\nنرغب في تأكيد تفاصيل الطلب واستكمال إجراءات الشراء.\nشكرًا لثقتك بنا.`;
  return `https://wa.me/${digitsOnly}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppStoreLink(storePhone: string, customText?: string): string | null {
  const parsed = normalizeAndValidateUaePhone(storePhone);
  if (!parsed.valid) return null;
  const digitsOnly = parsed.normalized.replace('+', '');
  const text = customText ?? 'مرحباً فريق Sola Naturals، لدي استفسار بخصوص منتجاتكم.';
  return `https://wa.me/${digitsOnly}?text=${encodeURIComponent(text)}`;
}
