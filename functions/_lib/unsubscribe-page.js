import { unsubscribeByToken } from './outreach.js';
import { asTrimmedString } from './platform.js';

function htmlPage(title, body) {
  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; background: #f7f7f7; color: #1a1a1a; margin: 0; }
    main { max-width: 640px; margin: 48px auto; background: #fff; padding: 28px; border-top: 6px solid #D52B1E; }
    a { color: #D52B1E; }
  </style>
</head>
<body>
  <main>
    <p>ROVGO.CH · 3427 Utzenstorf, Bern</p>
    ${body}
  </main>
</body>
</html>`;
}

export async function handleUnsubscribe(context) {
  const url = new URL(context.request.url);
  let token = asTrimmedString(url.searchParams.get('token'));
  if (!token && String(context.request.method || '').toUpperCase() === 'POST') {
    const contentType = String(context.request.headers.get('Content-Type') || '').toLowerCase();
    try {
      if (contentType.includes('application/json')) {
        const body = await context.request.json();
        token = asTrimmedString(body && (body.token || body.unsubscribe_token));
      } else {
        const form = await context.request.formData();
        token = asTrimmedString(form.get('token'));
      }
    } catch {
      token = token || '';
    }
  }

  if (!token) {
    return new Response(htmlPage('Abmelden', '<h1>Abmelden</h1><p>Der Abmeldelink ist unvollständig.</p>'), {
      status: 400,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  const result = await unsubscribeByToken(context.env, token);
  if (!result.ok) {
    return new Response(htmlPage('Abmelden', '<h1>Abmelden</h1><p>Dieser Abmeldelink ist ungültig.</p>'), {
      status: result.status || 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  return new Response(
    htmlPage('Abgemeldet', '<h1>Abgemeldet</h1><p>Diese Adresse erhält keine weiteren ROVGO-Hinweise zu neuen Anfragen.</p><p><a href="https://rovgo.ch/">rovgo.ch</a></p>'),
    {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    }
  );
}
