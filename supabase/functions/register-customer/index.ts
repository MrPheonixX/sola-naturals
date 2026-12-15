import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { checkRateLimit, getClientIp } from '../_shared/rateLimit.ts';
import { getAnonClient, getServiceClient } from '../_shared/supabase.ts';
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

    const allowed = await checkRateLimit(serviceClient, `register:${clientIp}`, 8, 600);
    if (!allowed) {
      return jsonResponse(req, { error: 'تم تجاوز الحد المسموح لمحاولات التسجيل. يرجى الانتظار.' }, 429);
    }

    const body = (await req.json()) as {
      full_name?: string;
      email?: string;
      password?: string;
      confirm_password?: string;
      phone?: string;
      turnstile_token?: string;
      redirect_to?: string;
    };

    const turnstile = await verifyTurnstileToken(body.turnstile_token, clientIp);
    if (!turnstile.ok) {
      return jsonResponse(req, { error: turnstile.error }, 400);
    }

    const fullName = body.full_name?.trim() ?? '';
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    const confirmPassword = body.confirm_password ?? '';

    if (fullName.length < 2) {
      return jsonResponse(req, { error: 'يرجى إدخال الاسم الكامل.' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(req, { error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
    }
    if (password.length < 8) {
      return jsonResponse(req, { error: 'كلمة المرور يجب أن تتكون من 8 أحرف على الأقل.' }, 400);
    }
    if (password !== confirmPassword) {
      return jsonResponse(req, { error: 'تأكيد كلمة المرور غير مطابق.' }, 400);
    }

    const phoneRes = normalizeUaePhone(body.phone ?? '');
    if (!phoneRes.valid) {
      return jsonResponse(req, { error: phoneRes.error }, 400);
    }

    const anonClient = getAnonClient();
    const { data, error } = await anonClient.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: body.redirect_to || undefined,
        data: {
          full_name: fullName,
          phone: phoneRes.normalized,
        },
      },
    });

    if (error) {
      return jsonResponse(
        req,
        { error: error.message.includes('already') ? 'هذا البريد الإلكتروني مسجل مسبقاً.' : 'تعذر إنشاء الحساب. تحقق من البيانات.' },
        400,
      );
    }

    return jsonResponse(req, {
      success: true,
      user_id: data.user?.id ?? null,
      email_confirmation_required: !data.session,
      message: 'تم إنشاء الحساب بنجاح. يرجى التحقق من بريدك الإلكتروني لتفعيل الحساب قبل تسجيل الدخول.',
    }, 201);
  } catch (err) {
    console.error('register-customer error:', err);
    return jsonResponse(req, { error: 'حدث خطأ أثناء إنشاء الحساب.' }, 500);
  }
});
