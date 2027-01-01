import {
  base64UrlDecode,
  base64UrlEncode,
  hmacSha256,
  timingSafeEqualBytes
} from './crypto.js';

const encoder = new TextEncoder();
export const SSO_TOKEN_TTL_SECONDS = 300;
export const SSO_ISSUER = 'https://rovgo.ch';

export function ecosystemJwtSecret(env) {
  if (!env) return '';
  const primary = env.ECOSYSTEM_JWT_SECRET ? String(env.ECOSYSTEM_JWT_SECRET).trim() : '';
  if (primary) return primary;
  return env.MATCH_TOKEN_SECRET ? String(env.MATCH_TOKEN_SECRET).trim() : '';
}

function encodeJson(value) {
  return base64UrlEncode(encoder.encode(JSON.stringify(value)));
}

function decodeJson(value) {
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

export async function signSsoJwt(secret, claims, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!secret) throw new Error('missing jwt secret');
  const iat = Number(claims.iat) || nowSeconds;
  const exp = Number(claims.exp) || (iat + SSO_TOKEN_TTL_SECONDS);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: SSO_ISSUER,
    sub: String(claims.sub || ''),
    email: String(claims.email || ''),
    status: String(claims.status || ''),
    tier: String(claims.tier || ''),
    locked_price: claims.locked_price == null ? null : Number(claims.locked_price),
    iat,
    exp
  };
  const encoded = `${encodeJson(header)}.${encodeJson(payload)}`;
  const signature = base64UrlEncode(await hmacSha256(secret, encoded));
  return `${encoded}.${signature}`;
}

export async function verifySsoJwt(secret, token, nowSeconds = Math.floor(Date.now() / 1000)) {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (!secret || parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { ok: false, reason: 'malformed' };
  }

  const encoded = `${parts[0]}.${parts[1]}`;
  const expected = await hmacSha256(secret, encoded);
  const provided = base64UrlDecode(parts[2]);
  if (!provided || !timingSafeEqualBytes(expected, provided)) {
    return { ok: false, reason: 'invalid_signature' };
  }

  const header = decodeJson(parts[0]);
  const payload = decodeJson(parts[1]);
  if (!header || header.alg !== 'HS256' || !payload) {
    return { ok: false, reason: 'malformed' };
  }
  if (payload.iss !== SSO_ISSUER) {
    return { ok: false, reason: 'invalid_issuer' };
  }
  const exp = Number(payload.exp);
  if (!Number.isFinite(exp) || exp <= nowSeconds) {
    return { ok: false, reason: 'expired' };
  }
  return { ok: true, payload };
}

export async function maybeMintSsoToken(env, account) {
  const secret = ecosystemJwtSecret(env);
  if (!secret || !account || !account.verified || !account.active) return null;
  if (account.account_type !== 'provider' && account.account_type !== 'partner') return null;

  const now = Math.floor(Date.now() / 1000);
  const token = await signSsoJwt(secret, {
    sub: account.ecosystem_user_id || account.email || account.referral_code || 'rovgo-account',
    email: account.email || '',
    status: account.subscription_status || account.status || 'active',
    tier: account.tier || '',
    locked_price: account.locked_price,
    iat: now,
    exp: now + SSO_TOKEN_TTL_SECONDS
  }, now);

  return {
    sso_token: token,
    token_type: 'Bearer',
    expires_in: SSO_TOKEN_TTL_SECONDS
  };
}
