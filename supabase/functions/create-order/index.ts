import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { checkRateLimit, getClientIp } from '../_shared/rateLimit.ts';
import { getAuthenticatedUser, getServiceClient } from '../_shared/supabase.ts';
import { formatTelegramOrderMessage, sendTelegramMessage } from '../_shared/telegram.ts';
import { verifyTurnstileToken } from '../_shared/turnstile.ts';
import { isValidUaeEmirate, normalizeUaePhone } from '../_shared/uae.ts';

interface OrderItemInput {
  product_id: string;
  quantity: number;
}

interface CreateOrderPayload {
  idempotency_key: string;
  turnstile_token?: string;
  customer_name: string;
  customer_email?: string;
  customer_phone: string;
  emirate: string;
  city: string;
  area: string;
  street: string;
  building: string;
  unit_number: string;
  delivery_instructions?: string;
  payment_method: string;
  items: OrderItemInput[];
}

function mapAtomicError(message: string): { status: number; error: string } {
  if (message.includes('PAYMENT_METHOD_DISABLED')) {
    return { status: 400, error: 'وسيلة الدفع المختارة غير مفعلة حالياً.' };
  }
  if (message.includes('SHIPPING_RULE_NOT_CONFIGURED')) {
    return {
      status: 400,
      error: 'تسعيرة التوصيل لهذه الإمارة أو المنطقة غير مهيأة بعد من قِبل الإدارة.',
    };
  }
  if (message.includes('INSUFFICIENT_STOCK')) {
    return { status: 409, error: 'الكمية المطلوبة غير متوفرة حالياً في المخزون لأحد المنتجات.' };
  }
  if (message.includes('PRODUCT_UNAVAILABLE')) {
    return { status: 400, error: 'أحد المنتجات في سلتك لم يعد متاحاً للشراء.' };
  }
  if (message.includes('EMPTY_CART')) {
    return { status: 400, error: 'سلة التسوق فارغة.' };
  }
  if (message.includes('INVALID_QUANTITY')) {
    return { status: 400, error: 'كمية المنتج يجب أن تكون رقماً صحيحاً أكبر من صفر.' };
  }
  return { status: 500, error: 'حدث خطأ أثناء إنشاء الطلب. يرجى المحاولة مرة أخرى.' };
}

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

    // Server-side rate limiting: max 12 checkout attempts per 5 minutes per IP
    const allowed = await checkRateLimit(serviceClient, `checkout:${clientIp}`, 12, 300);
    if (!allowed) {
      return jsonResponse(
        req,
        { error: 'تم تجاوز الحد المسموح لمحاولات إتمام الطلب. يرجى الانتظار قليلاً.' },
        429,
      );
    }

    const body = (await req.json()) as CreateOrderPayload;
    const hasAuthHeader = Boolean(req.headers.get('Authorization')?.trim());
    const authUser = await getAuthenticatedUser(req);

    if (hasAuthHeader && !authUser) {
      return jsonResponse(
        req,
        { error: 'انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً قبل إتمام الطلب.' },
        401,
      );
    }

    // Require Turnstile verification for guest checkout (and verify if token is provided)
    if (!authUser || body.turnstile_token) {
      const turnstileCheck = await verifyTurnstileToken(body.turnstile_token, clientIp);
      if (!turnstileCheck.ok) {
        return jsonResponse(req, { error: turnstileCheck.error }, 400);
      }
    }

    if (!body.idempotency_key || body.idempotency_key.trim().length < 8) {
      return jsonResponse(req, { error: 'مفتاح منع التكرار غير صالح.' }, 400);
    }

    if (!body.customer_name || body.customer_name.trim().length < 2) {
      return jsonResponse(req, { error: 'يرجى إدخال الاسم الكامل.' }, 400);
    }

    const emailTrimmed = body.customer_email?.trim() ?? '';
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      return jsonResponse(req, { error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
    }

    const phoneResult = normalizeUaePhone(body.customer_phone ?? '');
    if (!phoneResult.valid) {
      return jsonResponse(req, { error: phoneResult.error }, 400);
    }

    if (!isValidUaeEmirate(body.emirate ?? '')) {
      return jsonResponse(req, { error: 'يرجى اختيار إمارة صحيحة داخل دولة الإمارات العربية المتحدة.' }, 400);
    }

    const requiredAddressFields: Array<[string | undefined, string]> = [
      [body.city, 'المدينة'],
      [body.area, 'المنطقة'],
      [body.street, 'الشارع'],
      [body.building, 'المبنى'],
      [body.unit_number, 'رقم الشقة أو الفيلا'],
    ];

    for (const [val, label] of requiredAddressFields) {
      if (!val || val.trim().length === 0) {
        return jsonResponse(req, { error: `حقل ${label} مطلوب لإتمام التوصيل.` }, 400);
      }
    }

    if (!body.payment_method || !body.payment_method.trim()) {
      return jsonResponse(req, { error: 'يرجى اختيار وسيلة دفع متاحة.' }, 400);
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return jsonResponse(req, { error: 'سلة التسوق فارغة.' }, 400);
    }

    const sanitizedItems = body.items.map((item) => ({
      product_id: String(item.product_id ?? '').trim(),
      quantity: Number(item.quantity),
    }));

    for (const item of sanitizedItems) {
      if (!/^[0-9a-f-]{36}$/i.test(item.product_id) || !Number.isInteger(item.quantity) || item.quantity <= 0) {
        return jsonResponse(req, { error: 'بيانات المنتجات في السلة غير صالحة.' }, 400);
      }
    }

    const { data: orderResult, error: rpcError } = await serviceClient.rpc('create_order_atomic', {
      p_idempotency_key: body.idempotency_key.trim(),
      p_customer_id: authUser?.id ?? null,
      p_customer_name: body.customer_name.trim(),
      p_customer_email: emailTrimmed,
      p_customer_phone: phoneResult.normalized,
      p_emirate: body.emirate,
      p_city: body.city.trim(),
      p_area: body.area.trim(),
      p_street: body.street.trim(),
      p_building: body.building.trim(),
      p_unit_number: body.unit_number.trim(),
      p_delivery_instructions: body.delivery_instructions?.trim() ?? '',
      p_payment_method: body.payment_method.trim(),
      p_items: sanitizedItems,
    });

    if (rpcError) {
      const mapped = mapAtomicError(rpcError.message ?? '');
      return jsonResponse(req, { error: mapped.error }, mapped.status);
    }

    // Attempt immediate Telegram dispatch for non-duplicate orders (failure never invalidates order)
    if (orderResult && !orderResult.duplicate && orderResult.order_id) {
      try {
        const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
        const { data: queueRow } = await serviceClient
          .from('notification_queue')
          .select('id, status, attempts')
          .eq('order_id', orderResult.order_id)
          .eq('event_type', 'NEW_ORDER')
          .maybeSingle();

        if (queueRow && queueRow.status === 'PENDING') {
          if (!botToken) {
            await serviceClient
              .from('notification_queue')
              .update({
                status: 'FAILED',
                attempts: queueRow.attempts + 1,
                last_error: 'TELEGRAM_BOT_TOKEN غير مهيأ في أسرار الخادم',
              })
              .eq('id', queueRow.id);
          } else {
            const { data: targets } = await serviceClient
              .from('admin_notification_targets')
              .select('telegram_chat_id')
              .eq('enabled', true);

            if (!targets || targets.length === 0) {
              await serviceClient
                .from('notification_queue')
                .update({
                  status: 'FAILED',
                  attempts: queueRow.attempts + 1,
                  last_error: 'لا يوجد مدراء مرتبطون ببوت تيليغرام حالياً',
                })
                .eq('id', queueRow.id);
            } else {
              const messageText = formatTelegramOrderMessage({
                orderId: orderResult.order_id,
                orderNumber: orderResult.order_number,
                totalAed: orderResult.total,
                paymentMethod: orderResult.payment_method,
                status: orderResult.status,
                eventType: 'NEW_ORDER',
              });

              const errors: string[] = [];
              let anySent = false;
              for (const t of targets) {
                const res = await sendTelegramMessage(botToken, t.telegram_chat_id, messageText);
                if (res.ok) anySent = true;
                else if (res.error) errors.push(res.error);
              }

              await serviceClient
                .from('notification_queue')
                .update({
                  status: anySent ? 'SENT' : 'FAILED',
                  attempts: queueRow.attempts + 1,
                  last_error: errors.length > 0 ? errors.join(' | ').slice(0, 500) : null,
                  sent_at: anySent ? new Date().toISOString() : null,
                })
                .eq('id', queueRow.id);
            }
          }
        }
      } catch (notifyErr) {
        console.error('Telegram dispatch error (order preserved):', notifyErr);
      }
    }

    return jsonResponse(req, { order: orderResult }, 201);
  } catch (err) {
    console.error('create-order error:', err);
    return jsonResponse(req, { error: 'حدث خطأ غير متوقع أثناء معالجة الطلب.' }, 500);
  }
});
