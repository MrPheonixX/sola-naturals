import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAuthenticatedUser, getServiceClient, verifyAdminWithAal } from '../_shared/supabase.ts';

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSecureCode(length = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'الطريقة غير مدعومة.' }, 405);
  }

  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return jsonResponse(req, { error: 'تسجيل الدخول مطلوب.' }, 401);
    }

    const serviceClient = getServiceClient();
    const { role, mfaRequired } = await verifyAdminWithAal(req, serviceClient, authUser.id);
    if (mfaRequired) {
      return jsonResponse(req, { error: 'يرجى إتمام التحقق الثنائي (MFA AAL2) أولاً.' }, 403);
    }
    if (role !== 'OWNER') {
      return jsonResponse(req, { error: 'هذه العملية مخصصة للمالك (OWNER) فقط.' }, 403);
    }

    const body = (await req.json()) as {
      action: 'generate' | 'revoke';
      admin_user_id?: string;
      target_id?: string;
    };

    if (body.action === 'generate') {
      const targetAdminId = body.admin_user_id?.trim() || authUser.id;
      const { data: adminRow } = await serviceClient
        .from('admins')
        .select('user_id')
        .eq('user_id', targetAdminId)
        .maybeSingle();

      if (!adminRow) {
        return jsonResponse(req, { error: 'المدير المحدد غير موجود.' }, 404);
      }

      const rawCode = generateSecureCode(10);
      const codeHash = await sha256Hex(rawCode);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      const { error: insertErr } = await serviceClient.from('admin_link_codes').insert({
        admin_user_id: targetAdminId,
        code_hash: codeHash,
        expires_at: expiresAt,
      });

      if (insertErr) {
        return jsonResponse(req, { error: 'تعذر إنشاء رمز الربط.' }, 500);
      }

      return jsonResponse(req, {
        code: rawCode,
        expires_at: expiresAt,
        admin_user_id: targetAdminId,
      });
    }

    if (body.action === 'revoke') {
      if (!body.target_id) {
        return jsonResponse(req, { error: 'معرف ارتباط تيليغرام مطلوب.' }, 400);
      }
      const { error: delErr } = await serviceClient
        .from('admin_notification_targets')
        .delete()
        .eq('id', body.target_id);

      if (delErr) {
        return jsonResponse(req, { error: 'تعذر إلغاء ارتباط تيليغرام.' }, 500);
      }
      return jsonResponse(req, { revoked: true });
    }

    return jsonResponse(req, { error: 'إجراء غير مدعوم.' }, 400);
  } catch (err) {
    console.error('admin-link-code error:', err);
    return jsonResponse(req, { error: 'خطأ في الخادم.' }, 500);
  }
});
