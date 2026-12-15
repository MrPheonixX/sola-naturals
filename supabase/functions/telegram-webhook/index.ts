import { getServiceClient } from '../_shared/supabase.ts';
import { sendTelegramMessage } from '../_shared/telegram.ts';

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface TelegramUpdate {
  message?: {
    text?: string;
    chat?: { id?: number; username?: string };
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');

  if (!webhookSecret || !botToken) {
    return new Response('Telegram secrets not configured', { status: 503 });
  }

  const providedSecret = req.headers.get('x-telegram-bot-api-secret-token') ?? '';
  if (providedSecret !== webhookSecret) {
    return new Response('Unauthorized', { status: 401 });
  }

  try {
    const update = (await req.json()) as TelegramUpdate;
    const chatId = update.message?.chat?.id;
    const username = update.message?.chat?.username ?? null;
    const rawText = (update.message?.text ?? '').trim();

    if (!chatId) {
      return new Response('OK', { status: 200 });
    }

    const chatIdStr = String(chatId);

    if (rawText === '/start') {
      await sendTelegramMessage(
        botToken,
        chatIdStr,
        'مرحباً بك في بوت إشعارات Sola Naturals.\nيرجى إرسال رمز الربط المؤقت الذي تم إنشاؤه من لوحة الإدارة لإتمام ربط حسابك.',
      );
      return new Response('OK', { status: 200 });
    }

    const candidateCode = rawText.startsWith('/start ')
      ? rawText.slice(7).trim().toUpperCase()
      : rawText.toUpperCase();

    if (!/^[A-Z0-9]{6,16}$/.test(candidateCode)) {
      await sendTelegramMessage(
        botToken,
        chatIdStr,
        'صيغة رمز الربط غير صحيحة. يرجى إرسال الرمز المكوّن من أحرف وأرقام كما ظهر في لوحة الإدارة.',
      );
      return new Response('OK', { status: 200 });
    }

    const serviceClient = getServiceClient();
    const codeHash = await sha256Hex(candidateCode);

    const { data: linkRow } = await serviceClient
      .from('admin_link_codes')
      .select('id, admin_user_id, expires_at, used_at')
      .eq('code_hash', codeHash)
      .maybeSingle();

    if (!linkRow || linkRow.used_at !== null || new Date(linkRow.expires_at) <= new Date()) {
      await sendTelegramMessage(
        botToken,
        chatIdStr,
        'رمز الربط غير صالح أو منتهي الصلاحية أو تم استخدامه مسبقاً.',
      );
      return new Response('OK', { status: 200 });
    }

    // Verify user is still an authorized admin
    const { data: adminRow } = await serviceClient
      .from('admins')
      .select('user_id')
      .eq('user_id', linkRow.admin_user_id)
      .maybeSingle();

    if (!adminRow) {
      await sendTelegramMessage(botToken, chatIdStr, 'الحساب المرتبط بهذا الرمز لم يعد يمتلك صلاحية الإدارة.');
      return new Response('OK', { status: 200 });
    }

    // Atomically mark code used (only if used_at IS NULL)
    const { data: updatedCode, error: consumeErr } = await serviceClient
      .from('admin_link_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', linkRow.id)
      .is('used_at', null)
      .select('id')
      .maybeSingle();

    if (consumeErr || !updatedCode) {
      await sendTelegramMessage(botToken, chatIdStr, 'تم استخدام هذا الرمز بالفعل.');
      return new Response('OK', { status: 200 });
    }

    await serviceClient.from('admin_notification_targets').upsert(
      {
        admin_user_id: linkRow.admin_user_id,
        telegram_chat_id: chatIdStr,
        telegram_username: username,
        enabled: true,
      },
      { onConflict: 'admin_user_id,telegram_chat_id' },
    );

    await sendTelegramMessage(
      botToken,
      chatIdStr,
      'تم ربط حسابك الإداري بنجاح. ستصلك إشعارات الطلبات الجديدة وتحديثاتها من Sola Naturals هنا.',
    );

    return new Response('OK', { status: 200 });
  } catch (err) {
    console.error('telegram-webhook error:', err);
    return new Response('OK', { status: 200 });
  }
});
