import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, hasSupabaseConfig } from './env';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!hasSupabaseConfig()) {
    throw new Error('إعدادات الاتصال بقاعدة البيانات (Supabase) مفقودة في متغيرات البيئة.');
  }
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

export function getProductImageUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  if (storagePath.startsWith('http://') || storagePath.startsWith('https://')) {
    return storagePath;
  }
  if (!hasSupabaseConfig()) return null;
  const supabase = getSupabaseClient();
  const { data } = supabase.storage.from('product-images').getPublicUrl(storagePath);
  return data.publicUrl;
}

export async function invokeEdgeFunction<TResponse = Record<string, unknown>>(
  functionName: string,
  body: Record<string, unknown> | FormData,
): Promise<{ data: TResponse | null; error: string | null }> {
  if (!hasSupabaseConfig()) {
    return { data: null, error: 'تعذر الاتصال بالخادم بسبب نقص إعدادات البيئة.' };
  }

  const supabase = getSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers: Record<string, string> = {
    apikey: env.supabasePublishableKey,
  };
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const isFormData = body instanceof FormData;
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(`${env.supabaseUrl}/functions/v1/${functionName}`, {
      method: 'POST',
      headers,
      body: isFormData ? body : JSON.stringify(body),
    });

    const parsed = (await response.json().catch(() => ({}))) as TResponse & { error?: string };
    if (!response.ok) {
      return {
        data: null,
        error: parsed.error || `تعذر إتمام الطلب (${response.status}).`,
      };
    }
    return { data: parsed, error: null };
  } catch {
    return {
      data: null,
      error: 'تعذر الاتصال بخادم المتجر. يرجى التحقق من اتصالك بالإنترنت.',
    };
  }
}
