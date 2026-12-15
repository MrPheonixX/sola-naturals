export const UAE_EMIRATES = [
  'Abu Dhabi',
  'Dubai',
  'Sharjah',
  'Ajman',
  'Umm Al Quwain',
  'Ras Al Khaimah',
  'Fujairah',
] as const;

export type UaeEmirate = (typeof UAE_EMIRATES)[number];

export function isValidUaeEmirate(value: string): value is UaeEmirate {
  return (UAE_EMIRATES as readonly string[]).includes(value);
}

/**
 * Validates and normalizes UAE phone numbers to +971XXXXXXXXX.
 * Accepts mobile prefixes (50, 52, 54, 55, 56, 58) and landline prefixes (2, 3, 4, 6, 7, 9).
 */
export function normalizeUaePhone(raw: string): { valid: true; normalized: string } | { valid: false; error: string } {
  const cleaned = raw.replace(/[\s\-().]/g, '');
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
    return { valid: false, error: 'يجب أن يكون رقم الهاتف إماراتياً (+971).' };
  }

  const uaeRegex = /^\+971(50|52|54|55|56|58|2|3|4|6|7|9)\d{7}$/;
  if (!uaeRegex.test(candidate)) {
    return {
      valid: false,
      error: 'صيغة رقم الهاتف الإماراتي غير صحيحة. مثال: +971501234567 أو 0501234567.',
    };
  }

  return { valid: true, normalized: candidate };
}
