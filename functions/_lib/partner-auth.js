import {
  base64UrlDecode,
  base64UrlEncode,
  hmacSha256,
  randomToken,
  sha256Hex,
  timingSafeEqualBytes
} from './crypto.js';
import { ensureSchemaForEnv, hasDb, safeFirst, safeRun } from './db.js';
import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { assertPartnerIban, normalizeIban } from './iban.js';
import { CONTACT_EMAIL, SITE_ORIGIN, asTrimmedString, isValidEmail } from './platform.js';
import { readCookie } from './private-response.js';
import { validateHttpsWebhookUrl, validateTelegramChatId } from './ssrf.js';
import { ROVGO_SUBSCRIPTION_IBAN } from './swiss-qr-bill.js';

export const PARTNER_SESSION_COOKIE = 'rovgo_partner_session';
export const MAGIC_LINK_TTL_SECONDS = 15 * 60;
export const PARTNER_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const GENERIC_MAGIC_LINK_MESSAGE =
  'If an account exists for this email, a sign-in link has been sent.';

const encoder = new TextEncoder();

export function partnerSessionSecret(env) {
  const primary = env && env.PARTNER_SESSION_SECRET ? String(env.PARTNER_SESSION_SECRET).trim() : '';
  if (primary) return primary;
  const fallback = env && env.MATCH_TOKEN_SECRET ? String(env.MATCH_TOKEN_SECRET).trim() : '';
  return fallback || '';
}

export function requirePartnerSessionSecret(env) {
  const secret = partnerSessionSecret(env);
  if (!secret) {
    return { ok: false, status: 503, error: 'PARTNER_SESSION_SECRET is not configured' };
  }
  return { ok: true, secret };
}

function sqliteExpiry(fromMs, ttlSeconds) {
  return new Date(fromMs + ttlSeconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

function encodePayload(payload) {
  return base64UrlEncode(encoder.encode(JSON.stringify(payload)));
}

function decodePayload(value) {
  const bytes = base64UrlDecode(value);
  if (!bytes) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function mintPartnerSession(secret, claims) {
  const payload = {
    partner_id: Number(claims.partner_id),
    slug: asTrimmedString(claims.slug),
    email: asTrimmedString(claims.email).toLowerCase(),
    exp: Number(claims.exp)
  };
  if (!payload.partner_id || !payload.slug || !payload.email || !payload.exp) {
    throw new Error('invalid partner session claims');
  }
  const body = encodePayload(payload);
  const signature = base64UrlEncode(await hmacSha256(secret, body));
  return `${body}.${signature}`;
}

export async function verifyPartnerSession(secret, token, nowSeconds = Math.floor(Date.now() / 1000)) {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: 'malformed' };
  const expected = await hmacSha256(secret, parts[0]);
  const provided = base64UrlDecode(parts[1]);
  if (!provided || !timingSafeEqualBytes(expected, provided)) {
    return { ok: false, reason: 'invalid_signature' };
  }
  const payload = decodePayload(parts[0]);
  if (!payload) return { ok: false, reason: 'malformed' };
  const partnerId = Number(payload.partner_id);
  const slug = asTrimmedString(payload.slug);
  const email = asTrimmedString(payload.email).toLowerCase();
  const exp = Number(payload.exp);
  if (!partnerId || !slug || !email || !exp) return { ok: false, reason: 'malformed' };
  if (nowSeconds > exp) return { ok: false, reason: 'expired' };
  return { ok: true, payload: { partner_id: partnerId, slug, email, exp } };
}

export function partnerSessionCookie(token, maxAge = PARTNER_SESSION_TTL_SECONDS) {
  return `${PARTNER_SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

export function clearPartnerSessionCookie() {
  return `${PARTNER_SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export async function findPartnerByEmail(env, email) {
  const normalized = asTrimmedString(email).toLowerCase();
  if (!normalized) return null;
  const partner = await safeFirst(
    env,
    `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [normalized]
  );
  if (partner.ok && partner.row) return partner.row;

  const provider = await safeFirst(
    env,
    `SELECT * FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [normalized]
  );
  if (!provider.ok || !provider.row) return null;

  const linked = await safeFirst(
    env,
    `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [normalized]
  );
  return linked.ok ? linked.row : null;
}

export async function loadPartnerById(env, partnerId) {
  const id = Number(partnerId);
  if (!id) return null;
  const found = await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [id]);
  return found.ok ? found.row : null;
}

export function partnerSummary(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    slug: row.slug,
    company_name: row.company_name || '',
    contact_name: row.contact_name || '',
    email: row.email || '',
    phone: row.phone || '',
    sector: row.sector || '',
    city: row.city || '',
    postal_code: row.postal_code || '',
    canton: row.canton || '',
    country: row.country || 'CH',
    iban: row.iban || '',
    street: row.street || '',
    address: row.address || '',
    status: row.status || '',
    telegram_chat_id: row.telegram_chat_id || '',
    whatsapp_webhook_url: row.whatsapp_webhook_url || '',
    instant_alerts_enabled: Number(row.instant_alerts_enabled) === 1,
    professions: row.professions || '',
    receive_requests: Number(row.receive_requests) === 1,
    earning_model: row.earning_model === 'commission' ? 'commission' : 'subscription',
    earning_model_until: row.earning_model_until || '',
    strikes_count: Number(row.strikes_count || 0),
    suspended_until: row.suspended_until || '',
    banned: Number(row.banned) === 1
  };
}

async function sendMagicLinkEmail(env, partner, rawToken) {
  const url = `${SITE_ORIGIN}/partner/portal?token=${encodeURIComponent(rawToken)}`;
  const name = asTrimmedString(partner.contact_name || partner.company_name) || 'Partner';
  const subject = 'ROVGO.CH · Partner-Login Link';
  const text = [
    `Guten Tag ${name},`,
    '',
    'hier ist Ihr sicherer Anmeldelink für das ROVGO Partner-Portal.',
    'Der Link ist 15 Minuten gültig und kann nur einmal verwendet werden.',
    url,
    '',
    'Wenn Sie diesen Link nicht angefordert haben, ignorieren Sie diese Nachricht.',
    '',
    'Freundliche Grüsse',
    'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="de">
<body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#1a1a1a;">
  <p>Guten Tag ${escapeHtml(name)},</p>
  <p>hier ist Ihr sicherer Anmeldelink für das ROVGO Partner-Portal. Der Link ist 15 Minuten gültig und kann nur einmal verwendet werden.</p>
  <p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>
  <p>Wenn Sie diesen Link nicht angefordert haben, ignorieren Sie diese Nachricht.</p>
  <p>Freundliche Grüsse<br>ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland</p>
</body>
</html>`;
  return sendBrevoEmail(env, {
    sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
    to: [{ email: partner.email, name: partner.company_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject,
    htmlContent: html,
    textContent: text
  });
}

export async function requestPartnerMagicLink(env, email) {
  const generic = { ok: true, status: 200, message: GENERIC_MAGIC_LINK_MESSAGE };
  if (!isValidEmail(email)) return generic;

  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return generic;

  const partner = await findPartnerByEmail(env, email);
  if (!partner || !partner.id) return generic;

  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = sqliteExpiry(Date.now(), MAGIC_LINK_TTL_SECONDS);
  const inserted = await safeRun(
    env,
    `INSERT INTO partner_magic_links (partner_id, token_hash, expires_at) VALUES (?, ?, ?)`,
    [partner.id, tokenHash, expiresAt]
  );
  if (!inserted.ok) return generic;

  try {
    await sendMagicLinkEmail(env, partner, rawToken);
  } catch {
    // Generic response must not leak delivery failures.
  }
  return generic;
}

export async function verifyPartnerMagicLink(env, rawToken) {
  const secretCheck = requirePartnerSessionSecret(env);
  if (!secretCheck.ok) return secretCheck;

  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };

  const token = asTrimmedString(rawToken);
  if (!token || token.length < 16) return { ok: false, status: 401, error: 'Invalid or expired sign-in link' };

  const tokenHash = await sha256Hex(token);
  const consumed = await safeRun(
    env,
    `UPDATE partner_magic_links
     SET used_at = datetime('now')
     WHERE token_hash = ?
       AND used_at IS NULL
       AND expires_at >= datetime('now')`,
    [tokenHash]
  );
  const changes = consumed.ok && consumed.result && consumed.result.meta
    ? Number(consumed.result.meta.changes || 0)
    : 0;
  if (changes < 1) return { ok: false, status: 401, error: 'Invalid or expired sign-in link' };

  const link = await safeFirst(
    env,
    `SELECT partner_id FROM partner_magic_links WHERE token_hash = ? LIMIT 1`,
    [tokenHash]
  );
  const partner = link.ok && link.row ? await loadPartnerById(env, link.row.partner_id) : null;
  if (!partner) return { ok: false, status: 401, error: 'Invalid or expired sign-in link' };

  const session = await mintPartnerSession(secretCheck.secret, {
    partner_id: partner.id,
    slug: partner.slug,
    email: partner.email,
    exp: Math.floor(Date.now() / 1000) + PARTNER_SESSION_TTL_SECONDS
  });

  return {
    ok: true,
    status: 200,
    session,
    partner: partnerSummary(partner)
  };
}

export async function authenticatePartnerRequest(env, request) {
  const secretCheck = requirePartnerSessionSecret(env);
  if (!secretCheck.ok) return secretCheck;
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };

  const cookie = readCookie(request, PARTNER_SESSION_COOKIE);
  const header = asTrimmedString(request.headers.get('Authorization'));
  const bearer = header.match(/^Bearer\s+(.+)$/i);
  const token = cookie || (bearer ? bearer[1].trim() : '');
  if (!token) return { ok: false, status: 401, error: 'Authentication required' };

  const verified = await verifyPartnerSession(secretCheck.secret, token);
  if (!verified.ok) return { ok: false, status: 401, error: 'Authentication required' };

  const partner = await loadPartnerById(env, verified.payload.partner_id);
  if (!partner || Number(partner.id) !== Number(verified.payload.partner_id)) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }
  if (asTrimmedString(partner.email).toLowerCase() !== verified.payload.email) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }
  if (Number(partner.banned) === 1) {
    return { ok: false, status: 403, error: 'Account is not available' };
  }
  return { ok: true, partner, session: verified.payload };
}

export async function updatePartnerProfile(env, partner, body) {
  const company = asTrimmedString(body.company_name).slice(0, 160);
  const contact = asTrimmedString(body.contact_name).slice(0, 120);
  const phone = asTrimmedString(body.phone).slice(0, 32);
  const city = asTrimmedString(body.city).slice(0, 80);
  const postal = asTrimmedString(body.postal_code).slice(0, 16);
  const street = asTrimmedString(body.street || body.address).slice(0, 160);
  const address = asTrimmedString(body.address || body.street).slice(0, 200);
  const ibanRaw = asTrimmedString(body.iban);

  const fields = [];
  const params = [];
  if (company) {
    fields.push('company_name = ?');
    params.push(company);
  }
  if (body.contact_name !== undefined) {
    fields.push('contact_name = ?');
    params.push(contact);
  }
  if (body.phone !== undefined) {
    fields.push('phone = ?');
    params.push(phone);
  }
  if (body.city !== undefined) {
    fields.push('city = ?');
    params.push(city);
  }
  if (body.postal_code !== undefined) {
    fields.push('postal_code = ?');
    params.push(postal);
  }
  if (body.street !== undefined || body.address !== undefined) {
    fields.push('street = ?');
    params.push(street);
    fields.push('address = ?');
    params.push(address);
  }
  if (body.iban !== undefined) {
    if (ibanRaw) {
      const check = assertPartnerIban(ibanRaw);
      if (!check.ok) return { ok: false, status: 400, error: check.error };
      if (normalizeIban(check.iban) === ROVGO_SUBSCRIPTION_IBAN) {
        return { ok: false, status: 400, error: 'QR-Rechnung must use the partner IBAN' };
      }
      fields.push('iban = ?');
      params.push(check.iban);
    } else {
      fields.push('iban = ?');
      params.push('');
    }
  }
  if (body.telegram_chat_id !== undefined) {
    const chat = validateTelegramChatId(body.telegram_chat_id);
    if (!chat.ok) return { ok: false, status: 400, error: chat.error };
    fields.push('telegram_chat_id = ?');
    params.push(chat.chatId);
  }
  if (body.whatsapp_webhook_url !== undefined) {
    const hook = validateHttpsWebhookUrl(body.whatsapp_webhook_url);
    if (!hook.ok) return { ok: false, status: 400, error: hook.error };
    fields.push('whatsapp_webhook_url = ?');
    params.push(hook.url);
  }
  if (body.professions !== undefined || body.profession !== undefined) {
    const { serializeProfessions } = await import('./matching-standard.js');
    fields.push('professions = ?');
    params.push(serializeProfessions(body.professions || body.profession || ''));
  }
  if (body.earning_model !== undefined) {
    const { setPartnerEarningModel } = await import('./commission.js');
    const changed = await setPartnerEarningModel(env, partner, body.earning_model);
    if (!changed.ok) return { ok: false, status: 409, error: changed.error || 'model_locked' };
  }
  if (body.receive_requests !== undefined) {
    const enabled = body.receive_requests === true || body.receive_requests === 1 || body.receive_requests === '1';
    fields.push('receive_requests = ?');
    params.push(enabled ? 1 : 0);
  }
  if (body.instant_alerts_enabled !== undefined) {
    const enabled = body.instant_alerts_enabled === true || body.instant_alerts_enabled === 1 || body.instant_alerts_enabled === '1';
    fields.push('instant_alerts_enabled = ?');
    params.push(enabled ? 1 : 0);
  }

  if (!fields.length) {
    return { ok: true, partner: partnerSummary(partner) };
  }

  fields.push(`updated_at = datetime('now')`);
  params.push(partner.id);
  const updated = await safeRun(
    env,
    `UPDATE partners SET ${fields.join(', ')} WHERE id = ?`,
    params
  );
  if (!updated.ok) return { ok: false, status: 500, error: 'Profile could not be updated' };
  const fresh = await loadPartnerById(env, partner.id);
  return { ok: true, partner: partnerSummary(fresh) };
}
