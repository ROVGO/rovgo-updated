import { authenticatePartnerRequest } from '../../../_lib/partner-auth.js';
import { citySlug } from '../../../_lib/paid-leads.js';
import { safeFirst } from '../../../_lib/db.js';
import { asTrimmedString } from '../../../_lib/platform.js';
import { privateJson } from '../../../_lib/private-response.js';

export async function onRequestGet({ env, request }) {
  const auth = await authenticatePartnerRequest(env, request);
  if (!auth.ok) return privateJson({ ok: false, error: auth.error }, auth.status || 401);
  const city = citySlug(auth.partner.city);
  const profession = asTrimmedString(auth.partner.sector);
  if (!city || !profession) {
    return privateJson({ ok: false, error: 'Partner city and profession are required' }, 400);
  }
  const result = await safeFirst(env,
    `SELECT COUNT(*) AS occupied FROM vip_city_slots
     WHERE city_slug = ? AND profession_id = ? AND status IN ('reserved', 'active')`,
    [city, profession]);
  if (!result.ok || !result.row) {
    return privateJson({ ok: false, error: 'VIP seat availability is unavailable' }, 503);
  }
  const occupied = Number(result.row.occupied);
  return privateJson({ ok: true, occupied, remaining: Math.max(0, 3 - occupied), total: 3 });
}
