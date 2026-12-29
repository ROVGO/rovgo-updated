import {
  base64UrlDecode,
  base64UrlEncode,
  hmacSha256,
  sha256Hex,
  timingSafeEqualBytes
} from './crypto.js';

export const MATCH_TOKEN_TTL_SECONDS = 48 * 60 * 60;
const encoder = new TextEncoder();

export function matchTokenSecret(env) {
  const secret = env && env.MATCH_TOKEN_SECRET ? String(env.MATCH_TOKEN_SECRET).trim() : '';
  return secret || '';
}

export function requireMatchTokenSecret(env) {
  const secret = matchTokenSecret(env);
  if (!secret) {
    return { ok: false, status: 503, error: 'MATCH_TOKEN_SECRET is not configured' };
  }
  return { ok: true, secret };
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

export const TOKEN_PURPOSES = {
  ACCEPT: 'provider_accept',
  OFFER: 'provider_offer',
  CUSTOMER_OFFERS: 'customer_offers',
  CUSTOMER_ACCEPT: 'customer_accept',
  DEAL: 'deal_confirm',
  GATE: 'subscription_gate',
  OPT_OUT: 'partner_opt_out',
  COMMISSION: 'commission_pay'
};

export async function mintMatchToken(secret, claims) {
  const payload = {
    match_id: Number(claims.match_id),
    request_id: Number(claims.request_id),
    partner_id: Number(claims.partner_id),
    exp: Number(claims.exp)
  };
  if (claims.purpose) payload.purpose = String(claims.purpose);
  if (claims.offer_id) payload.offer_id = Number(claims.offer_id);
  if (claims.deal_id) payload.deal_id = Number(claims.deal_id);
  if (!payload.request_id || !payload.exp) {
    throw new Error('invalid match token claims');
  }
  if (!payload.purpose && (!payload.match_id || !payload.partner_id)) {
    throw new Error('invalid match token claims');
  }
  const body = encodePayload(payload);
  const signature = base64UrlEncode(await hmacSha256(secret, body));
  return `${body}.${signature}`;
}

export async function hashMatchToken(token) {
  return sha256Hex(String(token || ''));
}

export async function verifyMatchToken(secret, token, nowSeconds = Math.floor(Date.now() / 1000)) {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: 'malformed' };
  }

  const expected = await hmacSha256(secret, parts[0]);
  const provided = base64UrlDecode(parts[1]);
  if (!provided || !timingSafeEqualBytes(expected, provided)) {
    return { ok: false, reason: 'invalid_signature' };
  }

  const payload = decodePayload(parts[0]);
  if (!payload) return { ok: false, reason: 'malformed' };

  const matchId = Number(payload.match_id) || 0;
  const requestId = Number(payload.request_id);
  const partnerId = Number(payload.partner_id) || 0;
  const exp = Number(payload.exp);
  const purpose = payload.purpose ? String(payload.purpose) : '';
  if (!requestId || !exp) {
    return { ok: false, reason: 'malformed' };
  }
  if (!purpose && (!matchId || !partnerId)) {
    return { ok: false, reason: 'malformed' };
  }
  const decoded = {
    match_id: matchId,
    request_id: requestId,
    partner_id: partnerId,
    offer_id: Number(payload.offer_id) || 0,
    deal_id: Number(payload.deal_id) || 0,
    purpose,
    exp
  };
  if (nowSeconds > exp) {
    return { ok: false, reason: 'expired', payload: decoded };
  }

  return { ok: true, payload: decoded };
}

export function tokenPurposeAllowed(payload, expected) {
  const purpose = payload && payload.purpose ? String(payload.purpose) : '';
  if (!purpose) return expected === TOKEN_PURPOSES.ACCEPT;
  return purpose === expected;
}

export function matchingPageUrl(path, token) {
  return `https://rovgo.ch${path}?token=${encodeURIComponent(token)}`;
}

export function matchAcceptUrl(token) {
  return `https://rovgo.ch/api/v1/match?action=accept&token=${encodeURIComponent(token)}`;
}
