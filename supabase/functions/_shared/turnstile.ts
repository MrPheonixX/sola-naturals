export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteIp: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const secretKey = Deno.env.get('TURNSTILE_SECRET_KEY');

  if (!secretKey) {
    // Allow explicit local-only dev bypass if explicitly configured outside production
    if (Deno.env.get('ALLOW_LOCAL_DEV_BYPASS') === 'true') {
      return { ok: true };
    }
    return {
      ok: false,
      error: 'خدمة التحقق الأمني (Cloudflare Turnstile) غير مهيأة على الخادم.',
    };
  }

  if (!token || token.trim().length < 10) {
    return {
      ok: false,
      error: 'يرجى إتمام التحقق الأمني (Turnstile) قبل المتابعة.',
    };
  }

  const formData = new FormData();
  formData.append('secret', secretKey);
  formData.append('response', token.trim());
  if (remoteIp) {
    formData.append('remoteip', remoteIp);
  }

  const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: formData,
  });

  if (!resp.ok) {
    return { ok: false, error: 'تعذر الاتصال بخدمة التحقق الأمني. حاول مجدداً.' };
  }

  const result = (await resp.json()) as { success?: boolean };
  if (!result.success) {
    return { ok: false, error: 'فشل التحقق الأمني. يرجى إعادة المحاولة.' };
  }

  return { ok: true };
}
