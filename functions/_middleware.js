const DISCOVERY_LINK =
  '<https://rovgo.ch/.well-known/ai-plugin.json>; rel="ai-plugin", <https://rovgo.ch/llms.txt>; rel="llms-txt", <https://rovgo.ch/openapi.json>; rel="service-desc"';

function sanitizeCookieValue(value) {
  if (value == null) return '';
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export async function onRequest(context) {
  const response = await context.next();
  const newHeaders = new Headers(response.headers);

  newHeaders.append('Link', DISCOVERY_LINK);
  newHeaders.set('X-Content-Type-Options', 'nosniff');
  newHeaders.set('X-Frame-Options', 'SAMEORIGIN');
  newHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  const url = new URL(context.request.url);
  const track = sanitizeCookieValue(url.searchParams.get('track'));
  const ref = sanitizeCookieValue(url.searchParams.get('ref'));

  if (track) {
    newHeaders.append(
      'Set-Cookie',
      `rovgo_track=${track}; Path=/; Max-Age=7776000; Secure; SameSite=Lax`
    );
  }

  if (ref) {
    newHeaders.append(
      'Set-Cookie',
      `rovgo_ref=${ref}; Path=/; Max-Age=7776000; Secure; SameSite=Lax`
    );
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders
  });
}
