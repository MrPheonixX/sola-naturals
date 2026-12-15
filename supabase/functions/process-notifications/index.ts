import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAuthenticatedUser, getServiceClient, verifyAdminWithAal } from '../_shared/supabase.ts';
import { formatTelegramOrderMessage, sendTelegramMessage } from '../_shared/telegram.ts';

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
      return jsonResponse(req, { error: 'صلاحية المدير مطلوبة.' }, 403);
    }

    const body = (await req.json().catch(() => ({}))) as {
      queue_id?: string;
      order_id?: string;
      event_type?: 'ORDER_CANCELLED' | 'ORDER_STATUS_UPDATED';
    };

    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
    if (!botToken) {
      return jsonResponse(
        req,
        { error: 'TELEGRAM_BOT_TOKEN غير مهيأ في أسرار Supabase Edge Functions.' },
        503,
      );
    }

    // Optionally enqueue an important status update or cancellation
    if (body.order_id && body.event_type) {
      const idempotencyKey = `${body.event_type}:${body.order_id}:${Date.now()}`;
      await serviceClient.from('notification_queue').insert({
        order_id: body.order_id,
        event_type: body.event_type,
        idempotency_key: idempotencyKey,
        channel: 'TELEGRAM',
        status: 'PENDING',
      });
    }

    let query = serviceClient
      .from('notification_queue')
      .select('id, order_id, event_type, status, attempts, max_attempts')
      .in('status', ['PENDING', 'FAILED'])
      .order('created_at', { ascending: true })
      .limit(20);

    if (body.queue_id) {
      query = serviceClient
        .from('notification_queue')
        .select('id, order_id, event_type, status, attempts, max_attempts')
        .eq('id', body.queue_id);
    }

    const { data: jobs, error: jobsErr } = await query;
    if (jobsErr) {
      return jsonResponse(req, { error: 'تعذر قراءة طابور الإشعارات.' }, 500);
    }

    const { data: targets } = await serviceClient
      .from('admin_notification_targets')
      .select('telegram_chat_id')
      .eq('enabled', true);

    if (!targets || targets.length === 0) {
      return jsonResponse(req, { error: 'لا يوجد مدراء مرتبطون ببوت تيليغرام حالياً.' }, 400);
    }

    let processed = 0;
    let sent = 0;
    let failed = 0;

    for (const job of jobs ?? []) {
      if (!body.queue_id && job.attempts >= job.max_attempts) {
        continue;
      }
      processed++;

      await serviceClient
        .from('notification_queue')
        .update({ status: 'PROCESSING' })
        .eq('id', job.id);

      const { data: order } = await serviceClient
        .from('orders')
        .select('id, order_number, total, payment_method, status')
        .eq('id', job.order_id)
        .maybeSingle();

      if (!order) {
        failed++;
        await serviceClient
          .from('notification_queue')
          .update({
            status: 'FAILED',
            attempts: job.attempts + 1,
            last_error: 'الطلب المرتبط بالإشعار غير موجود',
          })
          .eq('id', job.id);
        continue;
      }

      const text = formatTelegramOrderMessage({
        orderId: order.id,
        orderNumber: order.order_number,
        totalAed: order.total,
        paymentMethod: order.payment_method,
        status: order.status,
        eventType: job.event_type,
      });

      const errs: string[] = [];
      let anySuccess = false;
      for (const target of targets) {
        const res = await sendTelegramMessage(botToken, target.telegram_chat_id, text);
        if (res.ok) anySuccess = true;
        else if (res.error) errs.push(res.error);
      }

      if (anySuccess) sent++;
      else failed++;

      await serviceClient
        .from('notification_queue')
        .update({
          status: anySuccess ? 'SENT' : 'FAILED',
          attempts: job.attempts + 1,
          last_error: errs.length > 0 ? errs.join(' | ').slice(0, 500) : null,
          sent_at: anySuccess ? new Date().toISOString() : null,
        })
        .eq('id', job.id);
    }

    return jsonResponse(req, { processed, sent, failed });
  } catch (err) {
    console.error('process-notifications error:', err);
    return jsonResponse(req, { error: 'حدث خطأ أثناء معالجة الإشعارات.' }, 500);
  }
});
