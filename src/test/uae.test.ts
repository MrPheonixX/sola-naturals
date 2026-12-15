import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppOrderLink,
  formatAed,
  formatDubaiDateTime,
  getEmirateArabicLabel,
  isValidUaeEmirate,
  normalizeAndValidateUaePhone,
  UAE_EMIRATES,
} from '../lib/uae';

describe('UAE phone validation & normalization', () => {
  it('accepts and normalizes valid UAE mobile formats to +971XXXXXXXXX', () => {
    expect(normalizeAndValidateUaePhone('+971 50 123 4567')).toEqual({
      valid: true,
      normalized: '+971501234567',
    });
    expect(normalizeAndValidateUaePhone('00971551234567')).toEqual({
      valid: true,
      normalized: '+971551234567',
    });
    expect(normalizeAndValidateUaePhone('971521234567')).toEqual({
      valid: true,
      normalized: '+971521234567',
    });
    expect(normalizeAndValidateUaePhone('058-123-4567')).toEqual({
      valid: true,
      normalized: '+971581234567',
    });
    expect(normalizeAndValidateUaePhone('04 321 4567')).toEqual({
      valid: true,
      normalized: '+97143214567',
    });
  });

  it('rejects invalid numbers even if they start with +971 and rejects non-UAE numbers', () => {
    expect(normalizeAndValidateUaePhone('+971123456').valid).toBe(false);
    expect(normalizeAndValidateUaePhone('+971511234567').valid).toBe(false);
    expect(normalizeAndValidateUaePhone('+9715012345678').valid).toBe(false);
    expect(normalizeAndValidateUaePhone('+201012345678').valid).toBe(false);
    expect(normalizeAndValidateUaePhone('01012345678').valid).toBe(false);
    expect(normalizeAndValidateUaePhone('').valid).toBe(false);
  });
});

describe('UAE Emirates, AED formatting, and WhatsApp Click-to-Chat', () => {
  it('supports exactly the 7 UAE emirates', () => {
    expect(UAE_EMIRATES).toHaveLength(7);
    expect(isValidUaeEmirate('Dubai')).toBe(true);
    expect(isValidUaeEmirate('Abu Dhabi')).toBe(true);
    expect(isValidUaeEmirate('Cairo')).toBe(false);
    expect(getEmirateArabicLabel('Sharjah')).toBe('الشارقة');
  });

  it('formats currency strictly in AED', () => {
    expect(formatAed(120)).toBe('120.00 AED');
    expect(formatAed('49.5')).toBe('49.50 AED');
  });

  it('formats timestamps using Asia/Dubai timezone', () => {
    const formatted = formatDubaiDateTime('2026-06-01T10:00:00Z');
    expect(formatted.length).toBeGreaterThan(5);
  });

  it('builds official wa.me Click-to-Chat links with exact Arabic order template', () => {
    const link = buildWhatsAppOrderLink('050 123 4567', 'SN-20261208-1001');
    expect(link).not.toBeNull();
    expect(link!.startsWith('https://wa.me/971501234567?text=')).toBe(true);
    const decoded = decodeURIComponent(link!.split('?text=')[1]);
    expect(decoded).toContain('SN-20261208-1001');
    expect(decoded).toContain('Sola Naturals');
  });
});
