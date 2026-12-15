export const env = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '',
  supabasePublishableKey:
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '',
  turnstileSiteKey:
    (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? '',
  appUrl:
    (import.meta.env.VITE_APP_URL as string | undefined)?.trim() ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://sola-naturals.pages.dev'),
};

export function hasSupabaseConfig(): boolean {
  return env.supabaseUrl.startsWith('https://') && env.supabasePublishableKey.length > 10;
}
