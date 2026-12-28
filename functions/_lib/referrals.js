import { looksLikeReferralCode } from './billing.js';
import { safeAll, safeFirst } from './db.js';
import { asTrimmedString } from './platform.js';

export async function readReferralStats(env, code) {
  const referral = looksLikeReferralCode(code);
  if (!referral) {
    return { ok: false, status: 400, error: 'code is required' };
  }

  const partner = await safeFirst(
    env,
    `SELECT id, slug, referral_code, company_name, free_months_earned FROM partners
     WHERE referral_code = ? OR slug = ? LIMIT 1`,
    [referral, referral]
  );
  if (!partner.ok) {
    return {
      ok: true,
      status: 200,
      code: referral,
      referral_count: 0,
      bonus_months_earned: 0,
      fallback: true
    };
  }
  if (!partner.row) {
    return { ok: false, status: 404, error: 'Referral code not found' };
  }

  const listed = await safeAll(
    env,
    `SELECT status, rewarded, bonus_months FROM referrals WHERE referrer_partner_id = ?`,
    [partner.row.id]
  );
  const rows = listed.ok ? listed.rows : [];
  const bonus = rows.reduce((sum, row) => sum + (Number(row.bonus_months) || 1), 0);
  return {
    ok: true,
    status: 200,
    code: partner.row.referral_code || referral,
    partner_slug: partner.row.slug,
    company_name: partner.row.company_name || '',
    referral_count: rows.length,
    bonus_months_earned: listed.ok ? bonus : 0,
    referrals: rows.map((row) => ({
      status: row.status || 'pending',
      rewarded: Number(row.rewarded || 0),
      bonus_months: Number(row.bonus_months || 1)
    }))
  };
}

export { asTrimmedString };
