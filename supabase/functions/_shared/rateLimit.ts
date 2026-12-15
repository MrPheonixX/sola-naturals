import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export async function checkRateLimit(
  serviceClient: SupabaseClient,
  key: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<boolean> {
  const now = new Date();
  const { data: existing } = await serviceClient
    .from('rate_limit_buckets')
    .select('count, window_started_at')
    .eq('key', key)
    .maybeSingle();

  if (!existing) {
    await serviceClient.from('rate_limit_buckets').insert({
      key,
      count: 1,
      window_started_at: now.toISOString(),
    });
    return true;
  }

  const startedAt = new Date(existing.window_started_at);
  const elapsedSeconds = (now.getTime() - startedAt.getTime()) / 1000;

  if (elapsedSeconds > windowSeconds) {
    await serviceClient
      .from('rate_limit_buckets')
      .update({ count: 1, window_started_at: now.toISOString() })
      .eq('key', key);
    return true;
  }

  if (existing.count >= maxRequests) {
    return false;
  }

  await serviceClient
    .from('rate_limit_buckets')
    .update({ count: existing.count + 1 })
    .eq('key', key);
  return true;
}

export function getClientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}
