import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAuthenticatedUser, getServiceClient, verifyAdminWithAal } from '../_shared/supabase.ts';

async function findAuthUserByEmail(
  serviceClient: SupabaseClient,
  email: string,
): Promise<string | null> {
  const target = email.trim().toLowerCase();
  const perPage = 200;
  for (let page = 1; page <= 250; page++) {
    const { data, error } = await serviceClient.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users || data.users.length === 0) {
      return null;
    }
    const match = data.users.find((u) => u.email?.toLowerCase() === target);
    if (match) return match.id;
    if (data.users.length < perPage) return null;
  }
  return null;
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
    const { role: callerRole, mfaRequired } = await verifyAdminWithAal(
      req,
      serviceClient,
      authUser.id,
    );
    if (mfaRequired) {
      return jsonResponse(req, { error: 'يرجى إتمام التحقق الثنائي (MFA AAL2) أولاً.' }, 403);
    }
    if (callerRole !== 'OWNER') {
      return jsonResponse(req, { error: 'إدارة المدراء متاحة للمالك (OWNER) فقط.' }, 403);
    }

    const body = (await req.json()) as {
      action: 'list' | 'add' | 'update_role' | 'remove';
      user_id?: string;
      email?: string;
      role?: 'OWNER' | 'ADMIN';
    };

    if (body.action === 'list') {
      const { data: admins, error } = await serviceClient
        .from('admins')
        .select('user_id, role, created_at')
        .order('created_at', { ascending: true });

      if (error) {
        return jsonResponse(req, { error: 'تعذر جلب قائمة المدراء.' }, 500);
      }

      // Enrich ONLY for OWNER panel from Auth API (never stored in admins table)
      const enriched = await Promise.all(
        (admins ?? []).map(async (adm) => {
          const { data: userRes } = await serviceClient.auth.admin.getUserById(adm.user_id);
          return {
            user_id: adm.user_id,
            role: adm.role,
            created_at: adm.created_at,
            email: userRes?.user?.email ?? null,
            last_sign_in_at: userRes?.user?.last_sign_in_at ?? null,
          };
        }),
      );

      return jsonResponse(req, { admins: enriched });
    }

    if (body.action === 'add') {
      const targetRole = body.role === 'OWNER' ? 'OWNER' : 'ADMIN';
      let targetUserId = body.user_id?.trim() ?? '';

      if (!targetUserId && body.email) {
        const email = body.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return jsonResponse(req, { error: 'البريد الإلكتروني غير صالح.' }, 400);
        }

        const existingId = await findAuthUserByEmail(serviceClient, email);
        if (existingId) {
          targetUserId = existingId;
        } else {
          const { data: invited, error: inviteErr } = await serviceClient.auth.admin.inviteUserByEmail(
            email,
            { data: { skip_customer_profile: 'true' } },
          );
          if (inviteErr || !invited?.user) {
            return jsonResponse(req, { error: 'تعذر دعوة المستخدم عبر Supabase Auth.' }, 400);
          }
          targetUserId = invited.user.id;
        }
      }

      if (!/^[0-9a-f-]{36}$/i.test(targetUserId)) {
        return jsonResponse(req, { error: 'يرجى تحديد UUID صالح أو بريد إلكتروني صحيح.' }, 400);
      }

      const { error: upsertErr } = await serviceClient
        .from('admins')
        .upsert({ user_id: targetUserId, role: targetRole }, { onConflict: 'user_id' });

      if (upsertErr) {
        return jsonResponse(req, { error: 'تعذر حفظ صلاحية المدير.' }, 500);
      }

      return jsonResponse(req, { success: true, user_id: targetUserId, role: targetRole });
    }

    if (body.action === 'update_role') {
      if (!body.user_id || !body.role || !['OWNER', 'ADMIN'].includes(body.role)) {
        return jsonResponse(req, { error: 'بيانات تعديل الدور غير صالحة.' }, 400);
      }

      if (body.user_id === authUser.id && body.role !== 'OWNER') {
        const { count } = await serviceClient
          .from('admins')
          .select('user_id', { count: 'exact', head: true })
          .eq('role', 'OWNER');
        if ((count ?? 0) <= 1) {
          return jsonResponse(req, { error: 'لا يمكن تخفيض صلاحية المالك الوحيد في النظام.' }, 400);
        }
      }

      const { error: updErr } = await serviceClient
        .from('admins')
        .update({ role: body.role })
        .eq('user_id', body.user_id);

      if (updErr) {
        return jsonResponse(req, { error: 'تعذر تحديث الدور.' }, 500);
      }
      return jsonResponse(req, { success: true });
    }

    if (body.action === 'remove') {
      if (!body.user_id) {
        return jsonResponse(req, { error: 'معرف المدير مطلوب.' }, 400);
      }
      if (body.user_id === authUser.id) {
        return jsonResponse(req, { error: 'لا يمكنك إزالة صلاحيتك الخاصة.' }, 400);
      }

      const { error: delErr } = await serviceClient.from('admins').delete().eq('user_id', body.user_id);
      if (delErr) {
        return jsonResponse(req, { error: 'تعذر إزالة المدير.' }, 500);
      }
      return jsonResponse(req, { success: true });
    }

    return jsonResponse(req, { error: 'إجراء غير معروف.' }, 400);
  } catch (err) {
    console.error('admin-manage-admins error:', err);
    return jsonResponse(req, { error: 'خطأ في الخادم.' }, 500);
  }
});
