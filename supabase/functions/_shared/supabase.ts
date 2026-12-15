import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export function getServiceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getAnonClient(authHeader?: string | null): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('VITE_SUPABASE_PUBLISHABLE_KEY');
  if (!url || !anonKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  }
  return createClient(url, anonKey, {
    global: authHeader ? { headers: { Authorization: authHeader } } : undefined,
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getAuthenticatedUser(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return null;
  const anonClient = getAnonClient(authHeader);
  const { data, error } = await anonClient.auth.getUser();
  if (error || !data?.user) return null;
  return data.user;
}

export function getJwtAal(req: Request): string {
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const parts = token.split('.');
  if (parts.length !== 3) return 'aal1';
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { aal?: string };
    return payload.aal ?? 'aal1';
  } catch {
    return 'aal1';
  }
}

export async function getAdminRole(
  serviceClient: SupabaseClient,
  userId: string,
): Promise<'OWNER' | 'ADMIN' | null> {
  const { data, error } = await serviceClient
    .from('admins')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  if (data.role === 'OWNER' || data.role === 'ADMIN') return data.role;
  return null;
}

export async function verifyAdminWithAal(
  req: Request,
  serviceClient: SupabaseClient,
  userId: string,
): Promise<{ role: 'OWNER' | 'ADMIN' | null; mfaRequired: boolean }> {
  const role = await getAdminRole(serviceClient, userId);
  if (!role) return { role: null, mfaRequired: false };

  const { data: factorsData } = await serviceClient.auth.admin.mfa.listFactors({ userId });
  const hasVerifiedMfa = (factorsData?.factors ?? []).some((f) => f.status === 'verified');
  if (hasVerifiedMfa && getJwtAal(req) !== 'aal2') {
    return { role: null, mfaRequired: true };
  }

  return { role, mfaRequired: false };
}
