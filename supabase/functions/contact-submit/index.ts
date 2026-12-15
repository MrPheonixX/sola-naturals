import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { checkRateLimit, getClientIp } from '../_shared/rateLimit.ts';
import { getServiceClient } from '../_shared/supabase.ts';
import { verifyTurnstileToken } from '../_shared/turnstile.ts';
import { normalizeUaePhone } from '../_shared/uae.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'الطريقة غير مدعومة.' }, 405);
  }

  try {
    const serviceClient = getServiceClient();
    const clientIp = getClientIp(req);

    const allowed = await checkRateLimit(serviceClient, `contact:${clientIp}`, 8, 300);
    if (!allowed) {
      return jsonResponse(req, { error: 'تم تجاوز الحد المسموح للرسائل. حاول لاحقاً.' }, 429);
    }

    const body = (await req.json()) as {
      name?: string;
      email?: string;
      phone?: string;
      subject?: string;
      message?: string;
      turnstile_token?: string;
    };

    const turnstile = await verifyTurnstileToken(body.turnstile_token, clientIp);
    if (!turnstile.ok) {
      return jsonResponse(req, { error: turnstile.error }, 400);
    }

    const name = body.name?.trim() ?? '';
    const email = body.email?.trim() ?? '';
    const subject = body.subject?.trim() ?? '';
    const message = body.message?.trim() ?? '';

    if (name.length < 2) return jsonResponse(req, { error: 'يرجى إدخال الاسم الكامل.' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(req, { error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
    }
    if (subject.length < 2) return jsonResponse(req, { error: 'يرجى إدخال موضوع الرسالة.' }, 400);
    if (message.length < 5) return jsonResponse(req, { error: 'يرجى كتابة نص الرسالة.' }, 400);

    let normalizedPhone: string | null = null;
    if (body.phone && body.phone.trim() !== '') {
      const phoneRes = normalizeUaePhone(body.phone);
      if (!phoneRes.valid) return jsonResponse(req, { error: phoneRes.error }, 400);
      normalizedPhone = phoneRes.normalized;
    }

    const { error: insertErr } = await serviceClient.from('contact_messages').insert({
      name,
      email,
      phone: normalizedPhone,
      subject,
      message,
    });

    if (insertErr) {
      return jsonResponse(req, { error: 'تعذر حفظ رسالتك. حاول مجدداً.' }, 500);
    }

    return jsonResponse(req, {
      success: true,
      message: 'تم استلام رسالتك بنجاح. سيتواصل معك فريق Sola Naturals قريباً.',
    });
  } catch (err) {
    console.error('contact-submit error:', err);
    return jsonResponse(req, { error: 'حدث خطأ أثناء إرسال الرسالة.' }, 500);
  }
});
