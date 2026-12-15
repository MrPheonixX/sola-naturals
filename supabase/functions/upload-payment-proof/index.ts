import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAuthenticatedUser, getServiceClient } from '../_shared/supabase.ts';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

function detectMimeByMagicBytes(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return { mime: 'application/pdf', ext: 'pdf' };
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
    const serviceClient = getServiceClient();

    // Ensure bank_transfer is strictly ACTIVE
    const { data: bankCfg } = await serviceClient
      .from('payment_method_configurations')
      .select('activation_status')
      .eq('method_code', 'bank_transfer')
      .maybeSingle();

    if (!bankCfg || bankCfg.activation_status !== 'ACTIVE') {
      return jsonResponse(req, { error: 'التحويل البنكي غير مفعل حالياً.' }, 403);
    }

    const formData = await req.formData();
    const orderId = String(formData.get('order_id') ?? '').trim();
    const idempotencyKey = String(formData.get('idempotency_key') ?? '').trim();
    const paymentReference = String(formData.get('payment_reference') ?? '').trim();
    const file = formData.get('file');

    if (!orderId || !(file instanceof File)) {
      return jsonResponse(req, { error: 'معرف الطلب وملف إيصال التحويل مطلوبان.' }, 400);
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return jsonResponse(req, { error: 'حجم الملف يجب أن يكون أقل من 5 ميجابايت.' }, 400);
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    const detected = detectMimeByMagicBytes(buffer);
    if (!detected) {
      return jsonResponse(
        req,
        { error: 'نوع الملف غير مدعوم. يُسمح فقط بصور JPG أو PNG أو WebP أو ملفات PDF.' },
        400,
      );
    }

    const { data: order } = await serviceClient
      .from('orders')
      .select(
        'id, order_number, customer_id, idempotency_key, payment_method, payment_status, status, transfer_proof_path',
      )
      .eq('id', orderId)
      .maybeSingle();

    if (!order || order.payment_method !== 'bank_transfer') {
      return jsonResponse(req, { error: 'الطلب غير موجود أو لا يستخدم التحويل البنكي.' }, 404);
    }

    const authUser = await getAuthenticatedUser(req);
    const isOwnerOfOrder = authUser && order.customer_id && authUser.id === order.customer_id;
    const hasMatchingIdempotency = idempotencyKey !== '' && order.idempotency_key === idempotencyKey;

    if (!isOwnerOfOrder && !hasMatchingIdempotency) {
      return jsonResponse(req, { error: 'غير مصرح لك برفع إيصال لهذا الطلب.' }, 403);
    }

    if (
      order.status === 'Cancelled' ||
      order.status === 'Delivered' ||
      order.payment_status === 'VERIFIED' ||
      order.payment_status === 'PAID'
    ) {
      return jsonResponse(
        req,
        { error: 'لا يمكن رفع أو استبدال إيصال الدفع لهذا الطلب في حالته الحالية.' },
        400,
      );
    }

    const previousProofPath = order.transfer_proof_path;
    const storagePath = `${order.id}/${crypto.randomUUID()}.${detected.ext}`;
    const { error: uploadError } = await serviceClient.storage
      .from('order-proofs')
      .upload(storagePath, buffer, {
        contentType: detected.mime,
        upsert: false,
      });

    if (uploadError) {
      return jsonResponse(req, { error: 'تعذر حفظ ملف الإيصال. حاول مرة أخرى.' }, 500);
    }

    // Never mark payment as VERIFIED just because a customer uploaded a file
    const { error: updateError } = await serviceClient
      .from('orders')
      .update({
        transfer_proof_path: storagePath,
        payment_reference: paymentReference || null,
        payment_status: 'AWAITING_VERIFICATION',
        status: 'Awaiting Payment Verification',
      })
      .eq('id', order.id);

    if (updateError) {
      await serviceClient.storage.from('order-proofs').remove([storagePath]);
      return jsonResponse(req, { error: 'تم رفع الملف ولكن تعذر ربطه بالطلب.' }, 500);
    }

    if (previousProofPath) {
      await serviceClient.storage.from('order-proofs').remove([previousProofPath]);
    }

    return jsonResponse(req, {
      success: true,
      message: 'تم استلام إيصال التحويل وسيتم مراجعته والتحقق منه يدوياً من قِبل الإدارة.',
    });
  } catch (err) {
    console.error('upload-payment-proof error:', err);
    return jsonResponse(req, { error: 'حدث خطأ أثناء رفع الإيصال.' }, 500);
  }
});
