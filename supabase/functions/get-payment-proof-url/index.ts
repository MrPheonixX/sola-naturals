import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAuthenticatedUser, getServiceClient, verifyAdminWithAal } from '../_shared/supabase.ts';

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
    if (!role) {
      return jsonResponse(req, { error: 'غير مصرح لك بالوصول إلى إيصالات الدفع.' }, 403);
    }

    const { order_id } = (await req.json()) as { order_id?: string };
    if (!order_id) {
      return jsonResponse(req, { error: 'معرف الطلب مطلوب.' }, 400);
    }

    const { data: order } = await serviceClient
      .from('orders')
      .select('transfer_proof_path')
      .eq('id', order_id)
      .maybeSingle();

    if (!order?.transfer_proof_path) {
      return jsonResponse(req, { error: 'لا يوجد إيصال مرفق لهذا الطلب.' }, 404);
    }

    const { data: signed, error: signErr } = await serviceClient.storage
      .from('order-proofs')
      .createSignedUrl(order.transfer_proof_path, 120);

    if (signErr || !signed?.signedUrl) {
      return jsonResponse(req, { error: 'تعذر إنشاء رابط آمن لعرض الإيصال.' }, 500);
    }

    return jsonResponse(req, { signed_url: signed.signedUrl, expires_in: 120 });
  } catch (err) {
    console.error('get-payment-proof-url error:', err);
    return jsonResponse(req, { error: 'خطأ في الخادم.' }, 500);
  }
});
