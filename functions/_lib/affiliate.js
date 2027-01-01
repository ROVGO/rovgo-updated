import { randomToken, sha256Hex } from './crypto.js';
import { safeFirst, safeRun } from './db.js';
import { authenticatePartnerRequest } from './partner-auth.js';

export async function affiliateIdentity(env, request) {
  const authorization = request.headers.get('Authorization') || '';
  if (/^Bearer\s+rvga_/i.test(authorization)) {
    const token = authorization.replace(/^Bearer\s+/i, '');
    if (!/^rvga_[a-f0-9]{64}$/.test(token)) return { ok: false, status: 401, error: 'Authentication required' };
    const hash = await sha256Hex(token);
    const result = await safeFirst(env,
      `SELECT p.* FROM affiliate_api_keys k JOIN partners p ON p.id = k.partner_id
       WHERE k.key_hash = ? AND COALESCE(p.banned, 0) = 0`, [hash]);
    if (!result.ok) return { ok: false, status: 503, error: 'Affiliate data unavailable' };
    if (!result.row) return { ok: false, status: 401, error: 'Authentication required' };
    return { ok: true, partner: result.row, apiKey: true };
  }
  return authenticatePartnerRequest(env, request);
}

export async function affiliateStats(env, partner) {
  let code = partner.referral_code;
  if (!code) {
    const candidate = `R${randomToken(16)}`;
    const updated = await safeRun(env,
      `UPDATE partners SET referral_code = ? WHERE id = ? AND (referral_code IS NULL OR referral_code = '')`,
      [candidate, partner.id]);
    if (!updated.ok) return { ok: false, status: 503, error: 'Referral code unavailable' };
    const result = await safeFirst(env, `SELECT referral_code FROM partners WHERE id = ?`, [partner.id]);
    if (!result.ok || !result.row || !result.row.referral_code) {
      return { ok: false, status: 503, error: 'Referral code unavailable' };
    }
    code = result.row.referral_code;
  }
  const counts = await safeFirst(env,
    `SELECT
      (SELECT COUNT(DISTINCT referred_partner_id) FROM referrals WHERE referrer_partner_id = ?) AS companies,
      (SELECT COUNT(*) FROM paid_leads WHERE referrer_partner_id = ? AND verified_at IS NOT NULL) AS verified_requests`,
    [partner.id, partner.id]);
  if (!counts.ok || !counts.row) return { ok: false, status: 503, error: 'Affiliate statistics unavailable' };
  return {
    ok: true,
    referral_code: code,
    referral_url: `https://rovgo.ch/?ref=${encodeURIComponent(code)}`,
    companies: Number(counts.row.companies),
    verified_requests: Number(counts.row.verified_requests)
  };
}

export async function rotateAffiliateKey(env, partnerId) {
  const token = `rvga_${randomToken(32)}`;
  const hash = await sha256Hex(token);
  const saved = await safeRun(env,
    `INSERT INTO affiliate_api_keys (partner_id, key_hash) VALUES (?, ?)
     ON CONFLICT(partner_id) DO UPDATE SET key_hash = excluded.key_hash, created_at = datetime('now')`,
    [partnerId, hash]);
  if (!saved.ok) return { ok: false, status: 503, error: 'API key could not be created' };
  return { ok: true, api_key: token };
}

export async function revokeAffiliateKey(env, partnerId) {
  const deleted = await safeRun(env, `DELETE FROM affiliate_api_keys WHERE partner_id = ?`, [partnerId]);
  return deleted.ok ? { ok: true } : { ok: false, status: 503, error: 'API key could not be revoked' };
}
