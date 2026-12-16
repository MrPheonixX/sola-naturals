const ALLOWED_ORIGINS = new Set([
  'https://sola-naturals.falling-boat-6c89.workers.dev',
  'https://sola-naturals.pages.dev',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const appBase = Deno.env.get('APP_BASE_URL')?.replace(/\/$/, '') ?? '';

  const isAllowed =
    ALLOWED_ORIGINS.has(origin) ||
    (appBase !== '' && origin === appBase) ||
    origin.endsWith('.sola-naturals.pages.dev');

  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : 'https://sola-naturals.falling-boat-6c89.workers.dev',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-idempotency-key',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  body: Record<string, unknown>,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}
