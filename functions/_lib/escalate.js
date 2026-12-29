import { sendPartnerMatchEmail } from './brevo.js';
import { ensureSchemaForEnv, hasDb, listDirectoryPartners, safeAll, safeFirst, safeRun } from './db.js';
import { anonymizeDescription, enrichRequestRegion, isActivatedCompany, rankPartnersByProximity } from './geo.js';
import { isPartnerSuspendedOrBanned } from './bans.js';
import {
  MATCH_TOKEN_TTL_SECONDS,
  hashMatchToken,
  matchAcceptUrl,
  mintMatchToken,
  requireMatchTokenSecret
} from './match-token.js';
import { asTrimmedString, resolveSector } from './platform.js';
import { scheduleInstantAlerts } from './instant-alerts.js';

export const ESCALATE_AFTER_HOURS = 6;
export const ESCALATE_PARTNER_CAP = 3;
export const ESCALATE_REQUEST_CAP = 20;

function sqliteExpiry(fromMs = Date.now()) {
  return new Date(fromMs + MATCH_TOKEN_TTL_SECONDS * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

function hoursOld(createdAt, now) {
  const parsed = Date.parse(createdAt);
  if (!Number.isFinite(parsed)) return 0;
  return (now - parsed) / 36e5;
}

async function requestAccepted(env, requestId) {
  const accepted = await safeFirst(
    env,
    `SELECT id FROM matches WHERE request_id = ? AND status = 'accepted' LIMIT 1`,
    [requestId]
  );
  return Boolean(accepted.ok && accepted.row);
}

async function alreadyMatchedIds(env, requestId) {
  const rows = await safeAll(env, `SELECT partner_id FROM matches WHERE request_id = ?`, [requestId]);
  return new Set((rows.rows || []).map((row) => Number(row.partner_id)));
}

function sectorMatches(row, request) {
  const sector = resolveSector(request.sector || request.category);
  const aliases = new Set(
    [sector && sector.key, sector && sector.name, asTrimmedString(request.sector)]
      .concat(sector && Array.isArray(sector.aliases) ? sector.aliases : [])
      .map((value) => asTrimmedString(value).toLowerCase())
      .filter(Boolean)
  );
  return aliases.has(asTrimmedString(row.sector || row.category).toLowerCase());
}

function nearbyEnough(partner, request) {
  const target = enrichRequestRegion(request);
  const ranked = rankPartnersByProximity([partner], target, 1);
  if (!ranked.length) return false;
  const partnerCanton = asTrimmedString(partner.canton).toLowerCase();
  const requestCanton = asTrimmedString(target.canton).toLowerCase();
  if (partnerCanton && requestCanton && partnerCanton === requestCanton) return true;
  const partnerPlz = Number.parseInt(asTrimmedString(partner.postal_code), 10);
  const requestPlz = Number.parseInt(asTrimmedString(target.postal_code), 10);
  if (Number.isFinite(partnerPlz) && Number.isFinite(requestPlz) && Math.abs(partnerPlz - requestPlz) <= 400) {
    return true;
  }
  return asTrimmedString(partner.city).toLowerCase() === asTrimmedString(target.city).toLowerCase();
}

async function notifyPartner(env, secret, request, partner, dryRun) {
  const placeholder = `pending:escalate:${partner.id}:${request.id}`;
  const inserted = await safeRun(
    env,
    `INSERT INTO matches (request_id, partner_id, token_hash, status, expires_at)
     VALUES (?, ?, ?, 'pending', ?)`,
    [request.id, partner.id, placeholder, sqliteExpiry()]
  );
  if (!inserted.ok) return { ok: false };
  const lookup = await safeFirst(env, `SELECT id FROM matches WHERE token_hash = ? LIMIT 1`, [placeholder]);
  const matchId = lookup.row ? Number(lookup.row.id) : 0;
  if (!matchId) return { ok: false };
  const exp = Math.floor(Date.now() / 1000) + MATCH_TOKEN_TTL_SECONDS;
  const token = await mintMatchToken(secret, {
    match_id: matchId,
    request_id: Number(request.id),
    partner_id: Number(partner.id),
    exp
  });
  await safeRun(env, `UPDATE matches SET token_hash = ? WHERE id = ?`, [await hashMatchToken(token), matchId]);
  if (dryRun) return { ok: true, match_id: matchId, notified: false };
  const acceptUrl = matchAcceptUrl(token);
  let notified = false;
  try {
    const mail = await sendPartnerMatchEmail(env, {
      partner,
      request,
      acceptUrl,
      summary: anonymizeDescription(request.description)
    });
    notified = Boolean(mail && mail.ok);
  } catch {
    notified = false;
  }
  scheduleInstantAlerts(env, { partner, request, acceptUrl }, {});
  return { ok: true, match_id: matchId, notified };
}

export async function runSlowRequestEscalation(env, { dryRun = false, now = Date.now() } = {}) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available', processed: 0, results: [] };
  const secretCheck = requireMatchTokenSecret(env);
  if (!secretCheck.ok) {
    return { ok: true, task: 'escalate_slow_requests', skipped: true, reason: secretCheck.error, processed: 0, results: [] };
  }

  const open = await safeAll(
    env,
    `SELECT * FROM requests
     WHERE status IN ('received', 'open', 'matching')
     ORDER BY id ASC
     LIMIT 80`
  );
  const listed = await listDirectoryPartners(env, { limit: 500 });
  const partners = (listed.rows || []).filter((row) => (
    row.source_table === 'partners'
    && isActivatedCompany(row)
    && !isPartnerSuspendedOrBanned(row)
  ));

  const results = [];
  for (const request of open.rows || []) {
    if (results.length >= ESCALATE_REQUEST_CAP) break;
    if (hoursOld(request.created_at, now) < ESCALATE_AFTER_HOURS) continue;
    if (await requestAccepted(env, request.id)) continue;
    const seen = await alreadyMatchedIds(env, request.id);
    const candidates = partners
      .filter((partner) => !seen.has(Number(partner.id)))
      .filter((partner) => sectorMatches(partner, request))
      .filter((partner) => nearbyEnough(partner, request));
    const ranked = rankPartnersByProximity(candidates, enrichRequestRegion(request), ESCALATE_PARTNER_CAP);
    const notified = [];
    for (const partner of ranked) {
      if (await requestAccepted(env, request.id)) break;
      const created = await notifyPartner(env, secretCheck.secret, request, partner, dryRun);
      if (created.ok) notified.push({ partner_id: partner.id, match_id: created.match_id, notified: created.notified });
    }
    if (notified.length && !dryRun) {
      await safeRun(env, `UPDATE requests SET escalated_at = datetime('now') WHERE id = ?`, [request.id]);
    }
    if (notified.length) {
      results.push({ request_id: request.id, tracking_id: request.tracking_id, partners: notified });
    }
  }

  return { ok: true, task: 'escalate_slow_requests', processed: results.length, results, dry_run: dryRun };
}
