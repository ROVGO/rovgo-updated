import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { isPartnerSuspendedOrBanned } from './bans.js';
import {
  findPartnerRecord,
  listDirectoryPartners,
  safeAll,
  safeFirst,
  safeRun
} from './db.js';
import {
  anonymizeDescription,
  distanceKm,
  enrichRequestRegion,
  isActivatedCompany,
  sameServiceRegion
} from './geo.js';
import {
  TOKEN_PURPOSES,
  hashMatchToken,
  matchingPageUrl,
  mintMatchToken,
  requireMatchTokenSecret,
  tokenPurposeAllowed,
  verifyMatchToken
} from './match-token.js';
import { matchingCopy, matchingLang } from './matching-copy.js';
import {
  DEFAULT_MATCHING_MODE,
  MATCHING_MODES,
  MAX_CONTACTED,
  MAX_OFFERS,
  MAX_PER_ROUND,
  NOMINATE_LIMIT,
  OFFER_ACCEPT_HOURS,
  OFFER_SUBMIT_HOURS,
  RADIUS_NEAR_KM,
  RADIUS_WIDE_KM,
  RATING_PRIOR,
  RATING_PRIOR_WEIGHT,
  SEARCH_CLOSE_HOURS,
  STILL_SEARCHING_HOURS,
  SUBSCRIPTION_GATE_HOURS,
  TOKEN_TTL_HOURS,
  WIDEN_AFTER_MINUTES,
  hoursSince,
  isNewFlowMode,
  minutesSince,
  sqlitePlusHours
} from './matching-config.js';
import { resolveProfession } from './professions.js';
import { attachReviewStats } from './reviews.js';
import { isFreePeriodActive, hasPaidStripeSubscription } from './treuhaender.js';
import {
  CONTACT_EMAIL,
  STRIPE_PAYMENT_LINKS,
  asTrimmedString,
  isValidEmail,
  resolveSector
} from './platform.js';
import { scheduleInstantAlerts } from './instant-alerts.js';
import {
  ACTIVE_DEAL_STATUS_SQL,
  isSubscriptionOnlySector,
  normalizeEarningModel,
  stripeSecret
} from './earning-models.js';

function lastInsertId(result) {
  const meta = result && result.result && result.result.meta ? result.result.meta : {};
  return Number(meta.last_row_id || meta.lastInsertRowid || 0);
}

function changesCount(result) {
  const meta = result && result.result && result.result.meta ? result.result.meta : {};
  return Number(meta.changes || 0);
}

export function requestMode(request) {
  const mode = asTrimmedString(request && request.matching_mode).toLowerCase();
  return isNewFlowMode(mode) ? mode : '';
}

export function isNewFlowRequest(request) {
  return Boolean(requestMode(request));
}

export function parseProfessions(value) {
  const raw = asTrimmedString(value);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => asTrimmedString(item)).filter(Boolean);
    }
  } catch {
    // Stored as a comma-separated list on older writes.
  }
  return raw.split(',').map((item) => asTrimmedString(item)).filter(Boolean);
}

export function serializeProfessions(value) {
  const list = Array.isArray(value)
    ? value
    : asTrimmedString(value).split(/[,;|]/);
  const ids = [];
  for (const item of list) {
    const resolved = resolveProfession(item);
    const id = resolved ? resolved.id : asTrimmedString(item);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids.length ? JSON.stringify(ids) : '';
}

function professionFit(request, partner) {
  const wanted = resolveProfession(request && request.profession);
  const have = parseProfessions(partner && partner.professions);
  if (!wanted) return 1;
  if (!have.length) return 1;
  const ids = have.map((item) => {
    const resolved = resolveProfession(item);
    return resolved ? resolved.id : item;
  });
  if (ids.includes(wanted.id) || have.includes(wanted.title)) return 2;
  return 0;
}

function bayesianRating(partner) {
  const count = Number(partner.review_count) || 0;
  const rating = Number(partner.verified_rating);
  const sum = Number.isFinite(rating) ? rating * count : 0;
  return (RATING_PRIOR * RATING_PRIOR_WEIGHT + sum) / (RATING_PRIOR_WEIGHT + count);
}

export function isActiveSubscriber(row) {
  if (!row || isPartnerSuspendedOrBanned(row)) return false;
  if (isActivatedCompany(row)) return true;
  if (hasPaidStripeSubscription(row)) return true;
  if (isFreePeriodActive(row.subscription_free_until)) return true;
  return false;
}

function isOptedInRegistered(row) {
  if (!row || isPartnerSuspendedOrBanned(row)) return false;
  const status = asTrimmedString(row.status).toLowerCase();
  if (status === 'inactive' || status === 'disabled' || status === 'rejected') return false;
  return Number(row.receive_requests) === 1;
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

function isRemoteRequest(request) {
  if (Number(request && request.remote_service) === 1) return true;
  const source = asTrimmedString(request && request.source).toLowerCase();
  return source === 'remote' || source.includes('remote');
}

async function loadRegisteredPartners(env) {
  const listed = await safeAll(
    env,
    `SELECT * FROM partners WHERE status IN ('active', 'pending') OR status IS NULL OR status = ''`
  );
  const partners = listed.ok ? listed.rows.map((row) => ({ ...row, source_table: 'partners' })) : [];
  const emails = new Set(partners.map((row) => asTrimmedString(row.email).toLowerCase()).filter(Boolean));
  const directory = await listDirectoryPartners(env, { limit: 500 });
  for (const row of directory.rows || []) {
    if (!isActivatedCompany(row) || isPartnerSuspendedOrBanned(row)) continue;
    const email = asTrimmedString(row.email).toLowerCase();
    if (email && emails.has(email)) continue;
    partners.push(row);
    if (email) emails.add(email);
  }
  return partners;
}

export function withinRadius(partner, request, radiusKm) {
  if (isRemoteRequest(request)) return true;
  const target = enrichRequestRegion(request || {});
  const rowCountry = asTrimmedString(partner && partner.country).toUpperCase() || 'CH';
  const targetCountry = asTrimmedString(target.country).toUpperCase() || 'CH';
  if (rowCountry !== targetCountry) return false;
  const km = distanceKm(partner, target);
  if (km != null) return km <= radiusKm + 0.05;
  return sameServiceRegion(partner, target);
}

export function rankStandardPartners(partners, request, limit = NOMINATE_LIMIT) {
  const region = enrichRequestRegion(request);
  const scored = partners.map((partner) => ({
    partner,
    fit: professionFit(request, partner),
    rating: bayesianRating(partner),
    km: distanceKm(partner, region),
    id: Number(partner.id) || 0
  })).filter((entry) => entry.fit > 0);

  scored.sort((left, right) => {
    if (left.fit !== right.fit) return right.fit - left.fit;
    const leftSub = isActiveSubscriber(left.partner) ? 1 : 0;
    const rightSub = isActiveSubscriber(right.partner) ? 1 : 0;
    if (leftSub !== rightSub) return rightSub - leftSub;
    if (left.rating !== right.rating) return right.rating - left.rating;
    const leftKm = left.km == null ? 1e9 : left.km;
    const rightKm = right.km == null ? 1e9 : right.km;
    if (leftKm !== rightKm) return leftKm - rightKm;
    return left.id - right.id;
  });
  return scored.slice(0, Math.min(Math.max(Number(limit) || NOMINATE_LIMIT, 1), MAX_PER_ROUND)).map((entry) => ({
    ...entry.partner,
    distance_km: entry.km
  }));
}

async function contactedIds(env, requestId) {
  const rows = await safeAll(env, `SELECT partner_id FROM matches WHERE request_id = ?`, [requestId]);
  return new Set((rows.rows || []).map((row) => Number(row.partner_id)));
}

async function contactedCount(env, requestId) {
  const row = await safeFirst(env, `SELECT COUNT(*) AS total FROM matches WHERE request_id = ?`, [requestId]);
  return row.ok && row.row ? Number(row.row.total || 0) : 0;
}

async function mintPartnerToken(secret, purpose, request, partner, matchId) {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_HOURS * 3600;
  return mintMatchToken(secret, {
    purpose,
    match_id: matchId,
    request_id: Number(request.id),
    partner_id: Number(partner.id),
    exp
  });
}

async function sendMail(env, { to, name, subject, text, html }) {
  if (!isValidEmail(to)) return { ok: false };
  try {
    return await sendBrevoEmail(env, {
      sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
      to: [{ email: to, name: name || undefined }],
      replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
      subject,
      htmlContent: html,
      textContent: text
    });
  } catch {
    return { ok: false };
  }
}

async function createMatchRow(env, secret, request, partner, round) {
  const existing = await safeFirst(
    env,
    `SELECT id, status FROM matches WHERE request_id = ? AND partner_id = ? LIMIT 1`,
    [request.id, partner.id]
  );
  if (existing.ok && existing.row) return { ok: true, skipped: true, match_id: existing.row.id };

  const placeholder = `pending:std:${request.id}:${partner.id}:${Date.now()}`;
  const inserted = await safeRun(
    env,
    `INSERT INTO matches (request_id, partner_id, token_hash, status, expires_at, round, distance_km)
     VALUES (?, ?, ?, 'pending', ?, ?, ?)`,
    [request.id, partner.id, placeholder, sqlitePlusHours(TOKEN_TTL_HOURS), round, partner.distance_km == null ? null : partner.distance_km]
  );
  if (!inserted.ok) return { ok: false };
  let matchId = lastInsertId(inserted);
  if (!matchId) {
    const lookup = await safeFirst(env, `SELECT id FROM matches WHERE token_hash = ? LIMIT 1`, [placeholder]);
    matchId = lookup.row ? Number(lookup.row.id) : 0;
  }
  if (!matchId) return { ok: false };

  const purpose = requestMode(request) === MATCHING_MODES.OFFERTEN ? TOKEN_PURPOSES.OFFER : TOKEN_PURPOSES.ACCEPT;
  const token = await mintPartnerToken(secret, purpose, request, partner, matchId);
  await safeRun(env, `UPDATE matches SET token_hash = ? WHERE id = ?`, [await hashMatchToken(token), matchId]);
  return { ok: true, skipped: false, match_id: matchId, token, purpose };
}

async function notifyNominated(env, request, partner, created, options) {
  const copy = matchingCopy(matchingLang(request));
  const summary = anonymizeDescription(request.description);
  const area = [request.postal_code, request.city].filter(Boolean).join(' ') || request.canton || 'CH';
  const offerMode = created.purpose === TOKEN_PURPOSES.OFFER;
  const url = offerMode
    ? matchingPageUrl('/anfrage/offerte', created.token)
    : `https://rovgo.ch/api/v1/match?action=accept&token=${encodeURIComponent(created.token)}`;
  let optOutUrl = '';
  if (!isActiveSubscriber(partner)) {
    const optToken = await mintMatchToken(requireMatchTokenSecret(env).secret, {
      purpose: TOKEN_PURPOSES.OPT_OUT,
      request_id: Number(request.id),
      partner_id: Number(partner.id),
      match_id: Number(created.match_id) || 0,
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_HOURS * 3600
    });
    optOutUrl = matchingPageUrl('/anfrage/abmelden', optToken);
  }
  const subject = `ROVGO. · ${copy.t.summary} · ${request.tracking_id}`;
  const text = [
    `${copy.t.nominated}`,
    `${copy.t.requestNo}: ${request.tracking_id}`,
    `${copy.t.area}: ${area}`,
    summary,
    url,
    optOutUrl ? `${copy.t.optOut}: ${optOutUrl}` : ''
  ].filter(Boolean).join('\n');
  const html = `<p>${escapeHtml(copy.t.nominated)}</p>
    <p><strong>${escapeHtml(copy.t.requestNo)}:</strong> ${escapeHtml(request.tracking_id)}<br>
    <strong>${escapeHtml(copy.t.area)}:</strong> ${escapeHtml(area)}</p>
    <p>${escapeHtml(summary)}</p>
    <p><a href="${escapeHtml(url)}">${escapeHtml(offerMode ? copy.t.sendOffer : copy.t.confirmAccept)}</a></p>
    ${optOutUrl ? `<p><a href="${escapeHtml(optOutUrl)}">${escapeHtml(copy.t.optOut)}</a></p>` : ''}`;
  let notified = false;
  if (options.notify !== false) {
    const mail = await sendMail(env, {
      to: partner.email,
      name: partner.company_name,
      subject,
      text,
      html
    });
    notified = Boolean(mail && mail.ok);
    scheduleInstantAlerts(env, { partner, request, acceptUrl: url }, options);
  }
  return notified;
}

export async function nominateRound(env, request, { widen = false, notify = true, waitUntil } = {}) {
  const secretCheck = requireMatchTokenSecret(env);
  if (!secretCheck.ok) return { ok: false, matched: 0, partners: [] };

  const already = await contactedCount(env, request.id);
  if (already >= MAX_CONTACTED) return { ok: true, matched: 0, partners: [], bounded: true };

  const seen = await contactedIds(env, request.id);
  const listed = await loadRegisteredPartners(env);
  const rated = await attachReviewStats(env, listed.filter((row) => (
    sectorMatches(row, request) && !seen.has(Number(row.id)) && professionFit(request, row) > 0
  )));

  const commissionRound1 = (row) => (
    !isSubscriptionOnlySector(request.sector || request.category)
    && normalizeEarningModel(row.earning_model) === 'commission'
    && Number(row.receive_requests) === 1
    && !isActiveSubscriber(row)
  );
  const subscribers = rated.filter((row) => (
    (isActiveSubscriber(row) || commissionRound1(row))
    && withinRadius(row, request, widen ? RADIUS_WIDE_KM : RADIUS_NEAR_KM)
  ));
  let pool = subscribers;
  if (widen) {
    pool = rated.filter((row) => (
      (isActiveSubscriber(row) && withinRadius(row, request, RADIUS_WIDE_KM))
      || (commissionRound1(row) && withinRadius(row, request, RADIUS_WIDE_KM))
      || (isOptedInRegistered(row) && !isActiveSubscriber(row) && withinRadius(row, request, RADIUS_WIDE_KM))
    ));
  }

  const remainingSlots = Math.min(MAX_PER_ROUND, MAX_CONTACTED - already, NOMINATE_LIMIT);
  const ranked = rankStandardPartners(pool, request, remainingSlots);
  const round = widen || Number(request.match_round) >= 1 ? 2 : 1;
  const results = [];

  for (const partner of ranked) {
    const created = await createMatchRow(env, secretCheck.secret, request, partner, round);
    if (!created.ok || created.skipped) continue;
    const notified = await notifyNominated(env, request, partner, created, { notify, waitUntil });
    results.push({
      partner_id: partner.id,
      company_name: partner.company_name,
      postal_code: partner.postal_code || '',
      city: partner.city || '',
      match_id: created.match_id,
      notified
    });
  }

  if (results.length) {
    await safeRun(env, `UPDATE requests SET status = 'matching', match_round = ? WHERE id = ?`, [round, request.id]);
  }
  if (widen) {
    await safeRun(env, `UPDATE requests SET match_widened_at = datetime('now') WHERE id = ? AND match_widened_at IS NULL`, [request.id]);
  }
  return { ok: true, matched: results.length, partners: results, round };
}

export async function runStandardMatch(env, request, options = {}) {
  const secretCheck = requireMatchTokenSecret(env);
  if (!secretCheck.ok) {
    return { ok: false, status: 503, error: secretCheck.error, matched: 0, partners: [] };
  }
  const closed = asTrimmedString(request.status).toLowerCase();
  if (closed === 'accepted' || closed === 'closed' || closed === 'completed') {
    return { ok: true, status: 200, already_accepted: closed === 'accepted', tracking_id: request.tracking_id, matched: 0, partners: [] };
  }

  const first = await nominateRound(env, request, { widen: false, notify: options.notify !== false, waitUntil: options.waitUntil });
  if (!first.matched && !request.match_widened_at) {
    const widened = await nominateRound(env, request, { widen: true, notify: options.notify !== false, waitUntil: options.waitUntil });
    return {
      ok: true,
      status: 200,
      tracking_id: request.tracking_id,
      request_id: request.id,
      matched: widened.matched,
      partners: widened.partners,
      widened: true
    };
  }
  return {
    ok: true,
    status: 200,
    tracking_id: request.tracking_id,
    request_id: request.id,
    matched: first.matched,
    partners: first.partners
  };
}

export function stripOfferNote(value) {
  return anonymizeDescription(value, 400)
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/\bwww\.\S+/gi, '[link]');
}

function requestBasis(request) {
  const basis = asTrimmedString(request && request.recurrence).toLowerCase();
  if (basis === 'weekly' || basis === 'monthly' || basis === 'hourly') return basis;
  return 'once';
}

async function loadMatchByToken(env, token, expectedPurpose) {
  const secretCheck = requireMatchTokenSecret(env);
  if (!secretCheck.ok) return { ok: false, status: 503, error: secretCheck.error };
  const verified = await verifyMatchToken(secretCheck.secret, token);
  if (!verified.ok) return { ok: false, status: verified.reason === 'expired' ? 410 : 401, reason: verified.reason };
  if (!tokenPurposeAllowed(verified.payload, expectedPurpose)) {
    return { ok: false, status: 401, reason: 'wrong_purpose' };
  }
  return { ok: true, payload: verified.payload, secret: secretCheck.secret };
}

async function requestAcceptedOrClosed(env, requestId) {
  const request = await safeFirst(env, `SELECT status FROM requests WHERE id = ? LIMIT 1`, [requestId]);
  const status = request.ok && request.row ? asTrimmedString(request.row.status).toLowerCase() : '';
  if (status === 'accepted' || status === 'closed' || status === 'completed') return true;
  const deal = await safeFirst(
    env,
    `SELECT id FROM deals WHERE request_id = ? AND status IN (${ACTIVE_DEAL_STATUS_SQL}) LIMIT 1`,
    [requestId]
  );
  return Boolean(deal.ok && deal.row);
}

function stripeLinkFor(partner) {
  const price = Number(partner && partner.locked_price);
  if (price === 14 || price === 14.9) return STRIPE_PAYMENT_LINKS[14];
  if (price === 7) return STRIPE_PAYMENT_LINKS[7];
  return STRIPE_PAYMENT_LINKS[29];
}

async function insertDeal(env, { request, partner, offer, mode, status, fees = {} }) {
  const existing = await safeFirst(
    env,
    `SELECT * FROM deals WHERE request_id = ? AND status IN (${ACTIVE_DEAL_STATUS_SQL}) LIMIT 1`,
    [request.id]
  );
  if (existing.ok && existing.row) {
    if (Number(existing.row.partner_id) === Number(partner.id)) {
      return { ok: true, deal: existing.row, existed: true };
    }
    return { ok: false, conflict: true };
  }

  const inserted = await safeRun(
    env,
    `INSERT INTO deals (
      reference, request_id, partner_id, offer_id, customer_email, partner_email,
      price_chf, price_kind, price_basis, earliest_date, notice_terms, mode, status,
      settlement, subscription_deadline, customer_fee_minor, partner_fee_minor, fee_currency,
      commission_deadline, basis_note, estimated_hours
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'direct', ?, ?, ?, ?, ?, ?, ?)`,
    [
      request.tracking_id,
      request.id,
      partner.id,
      offer && offer.id ? offer.id : null,
      request.customer_email,
      partner.email,
      fees.price_chf != null ? fees.price_chf : (offer && offer.price_chf != null ? offer.price_chf : null),
      (offer && offer.price_kind) || fees.price_kind || null,
      (offer && offer.price_basis) || fees.price_basis || requestBasis(request),
      (offer && offer.earliest_date) || null,
      (offer && offer.notice_terms) || null,
      mode,
      status,
      status === 'awaiting_subscription' ? sqlitePlusHours(SUBSCRIPTION_GATE_HOURS) : null,
      fees.customer_fee_minor || 0,
      fees.partner_fee_minor || 0,
      fees.fee_currency || 'CHF',
      status === 'awaiting_commission' ? sqlitePlusHours(1) : null,
      fees.basis_note || null,
      fees.estimated_hours || null
    ]
  );
  if (!inserted.ok) {
    const winner = await safeFirst(
      env,
      `SELECT * FROM deals WHERE request_id = ? AND status IN (${ACTIVE_DEAL_STATUS_SQL}) LIMIT 1`,
      [request.id]
    );
    if (winner.ok && winner.row && Number(winner.row.partner_id) !== Number(partner.id)) {
      return { ok: false, conflict: true };
    }
    if (winner.ok && winner.row) return { ok: true, deal: winner.row, existed: true };
    return { ok: false };
  }
  const deal = await safeFirst(env, `SELECT * FROM deals WHERE request_id = ? ORDER BY id DESC LIMIT 1`, [request.id]);
  return { ok: true, deal: deal.row, existed: false };
}

async function releaseDeal(env, deal, request, partner) {
  const updated = await safeRun(
    env,
    `UPDATE deals SET status = 'completed', completed_at = datetime('now')
     WHERE id = ? AND status IN ('pending', 'awaiting_subscription', 'awaiting_commission')`,
    [deal.id]
  );
  if (!updated.ok || changesCount(updated) < 1) {
    const fresh = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [deal.id]);
    return fresh.row;
  }
  await safeRun(env, `UPDATE requests SET status = 'accepted' WHERE id = ?`, [request.id]);
  await safeRun(
    env,
    `UPDATE matches SET status = 'closed', responded_at = datetime('now')
     WHERE request_id = ? AND partner_id != ? AND status IN ('pending', 'offered')`,
    [request.id, partner.id]
  );
  await safeRun(
    env,
    `UPDATE offers SET status = 'declined' WHERE request_id = ? AND partner_id != ? AND status = 'submitted'`,
    [request.id, partner.id]
  );
  if (deal.offer_id) {
    await safeRun(env, `UPDATE offers SET status = 'accepted' WHERE id = ?`, [deal.offer_id]);
  }

  const copy = matchingCopy(matchingLang(request));
  const confirmUrl = matchingPageUrl('/anfrage/bestaetigung', await mintMatchToken(requireMatchTokenSecret(env).secret, {
    purpose: TOKEN_PURPOSES.DEAL,
    request_id: Number(request.id),
    partner_id: Number(partner.id),
    deal_id: Number(deal.id),
    match_id: 0,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_HOURS * 3600
  }));
  const thanks = copy.t.confirmThanks;
  await sendMail(env, {
    to: request.customer_email,
    name: request.customer_name,
    subject: `ROVGO. · ${copy.t.confirmTitle} · ${request.tracking_id}`,
    text: `${thanks}\n${copy.t.contacts}: ${partner.company_name} ${partner.email || ''} ${partner.phone || ''}\n${confirmUrl}`,
    html: `<p>${escapeHtml(thanks)}</p><p>${escapeHtml(partner.company_name || '')}<br>${escapeHtml(partner.email || '')}<br>${escapeHtml(partner.phone || '')}</p><p><a href="${escapeHtml(confirmUrl)}">${escapeHtml(copy.t.confirmTitle)}</a></p>`
  });
  await sendMail(env, {
    to: partner.email,
    name: partner.company_name,
    subject: `ROVGO. · ${copy.t.confirmTitle} · ${request.tracking_id}`,
    text: `${thanks}\n${copy.t.contacts}: ${request.customer_name} ${request.customer_email} ${request.customer_phone || ''}\n${confirmUrl}`,
    html: `<p>${escapeHtml(thanks)}</p><p>${escapeHtml(request.customer_name || '')}<br>${escapeHtml(request.customer_email || '')}<br>${escapeHtml(request.customer_phone || '')}</p><p><a href="${escapeHtml(confirmUrl)}">${escapeHtml(copy.t.confirmTitle)}</a></p>`
  });
  return { ...deal, status: 'completed' };
}

async function holdForSubscription(env, deal, request, partner) {
  const copy = matchingCopy(partner.language || 'de');
  const token = await mintMatchToken(requireMatchTokenSecret(env).secret, {
    purpose: TOKEN_PURPOSES.GATE,
    request_id: Number(request.id),
    partner_id: Number(partner.id),
    deal_id: Number(deal.id),
    match_id: 0,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_HOURS * 3600
  });
  const url = matchingPageUrl('/anfrage/abo', token);
  await sendMail(env, {
    to: partner.email,
    name: partner.company_name,
    subject: `ROVGO. · ${copy.t.pay} · ${request.tracking_id}`,
    text: `${copy.t.gate}\n${url}\n${stripeLinkFor(partner)}`,
    html: `<p>${escapeHtml(copy.t.gate)}</p><p><a href="${escapeHtml(stripeLinkFor(partner))}">${escapeHtml(copy.t.pay)}</a></p>`
  });
  return { deal, gate_url: url, stripe_url: stripeLinkFor(partner) };
}

export async function completeDealIfSubscribed(env, request, partner, offer, mode, extras = {}) {
  if (isPartnerSuspendedOrBanned(partner)) return { ok: false, status: 403, reason: 'suspended' };
  const { prepareCommissionDeal, holdForCommission } = await import('./commission.js');
  const offerLike = offer || (extras.price_chf ? {
    price_chf: extras.price_chf,
    price_kind: extras.price_kind || 'fixed',
    price_basis: extras.price_basis || requestBasis(request),
    estimated_hours: extras.estimated_hours
  } : null);
  const commission = await prepareCommissionDeal(env, { request, partner, offer: offerLike, extras });
  if (commission.needed && !commission.ok) {
    return { ok: false, status: commission.status || 400, reason: commission.reason || 'commission' };
  }

  const partnerNeedsSubscription = !isActiveSubscriber(partner) && (
    !stripeSecret(env)
    || isSubscriptionOnlySector(request.sector || request.category)
    || normalizeEarningModel(partner.earning_model) !== 'commission'
  );

  if (partnerNeedsSubscription) {
    const created = await insertDeal(env, {
      request,
      partner,
      offer: offerLike,
      mode,
      status: 'awaiting_subscription',
      fees: {
        price_chf: offerLike && offerLike.price_chf,
        price_kind: offerLike && offerLike.price_kind,
        price_basis: (offerLike && offerLike.price_basis) || extras.price_basis,
        estimated_hours: (offerLike && offerLike.estimated_hours) || extras.estimated_hours
      }
    });
    if (!created.ok) return { ok: false, status: created.conflict ? 409 : 500, reason: created.conflict ? 'already' : 'deal' };
    if (created.existed && Number(created.deal.partner_id) !== Number(partner.id)) {
      return { ok: false, status: 409, reason: 'already' };
    }
    await safeRun(env, `UPDATE requests SET status = 'awaiting_subscription' WHERE id = ?`, [request.id]);
    const held = await holdForSubscription(env, created.deal, request, partner);
    return { ok: true, completed: false, gated: true, deal: created.deal, ...held };
  }

  if (commission.needed) {
    const created = await insertDeal(env, {
      request,
      partner,
      offer: offerLike,
      mode,
      status: 'awaiting_commission',
      fees: {
        price_chf: commission.basis.amount_chf,
        price_kind: offerLike && offerLike.price_kind,
        price_basis: commission.basis.basis,
        customer_fee_minor: commission.customer_fee_minor,
        partner_fee_minor: commission.partner_fee_minor,
        fee_currency: commission.fee_currency,
        basis_note: commission.basis.note,
        estimated_hours: commission.basis.hours
      }
    });
    if (!created.ok) return { ok: false, status: created.conflict ? 409 : 500, reason: created.conflict ? 'already' : 'deal' };
    if (created.existed && Number(created.deal.partner_id) !== Number(partner.id)) {
      return { ok: false, status: 409, reason: 'already' };
    }
    await safeRun(env, `UPDATE requests SET status = 'awaiting_commission' WHERE id = ?`, [request.id]);
    const held = await holdForCommission(env, created.deal, request, partner);
    return { ok: true, completed: false, commission: true, deal: created.deal, ...held };
  }

  const created = await insertDeal(env, { request, partner, offer: offerLike, mode, status: 'pending' });
  if (!created.ok) return { ok: false, status: created.conflict ? 409 : 500, reason: created.conflict ? 'already' : 'deal' };
  if (created.existed && Number(created.deal.partner_id) !== Number(partner.id)) {
    return { ok: false, status: 409, reason: 'already' };
  }
  const deal = await releaseDeal(env, created.deal, request, partner);
  return { ok: true, completed: true, deal };
}

export async function releaseCommissionDeal(env, deal) {
  const requestRow = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [deal.request_id]);
  const partnerLookup = await findPartnerRecord(env, deal.partner_id);
  if (!requestRow.row || !partnerLookup.row) return { ok: false, completed: false };
  const released = await releaseDeal(env, deal, requestRow.row, partnerLookup.row);
  return { ok: true, completed: released && released.status === 'completed', deal: released };
}

export async function completePendingDealsForPartner(env, partner) {
  if (!partner || !isActiveSubscriber(partner)) return { ok: true, completed: 0 };
  const pending = await safeAll(
    env,
    `SELECT * FROM deals WHERE partner_id = ? AND status = 'awaiting_subscription'`,
    [partner.id]
  );
  let completed = 0;
  for (const deal of pending.rows || []) {
    const deadline = Date.parse(String(deal.subscription_deadline || '').replace(' ', 'T') + 'Z');
    if (Number.isFinite(deadline) && deadline < Date.now()) continue;
    const requestRow = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [deal.request_id]);
    if (!requestRow.ok || !requestRow.row) continue;
    const offerRow = deal.offer_id
      ? await safeFirst(env, `SELECT * FROM offers WHERE id = ? LIMIT 1`, [deal.offer_id])
      : { row: null };
    const { prepareCommissionDeal, holdForCommission } = await import('./commission.js');
    const commission = await prepareCommissionDeal(env, {
      request: requestRow.row,
      partner,
      offer: offerRow.row,
      extras: { price_chf: deal.price_chf, estimated_hours: deal.estimated_hours }
    });
    if (commission.needed && !commission.ok) continue;
    if (commission.needed) {
      await safeRun(
        env,
        `UPDATE deals SET status = 'awaiting_commission', customer_fee_minor = ?, partner_fee_minor = ?,
                commission_deadline = ?, basis_note = ?, price_chf = COALESCE(price_chf, ?)
         WHERE id = ? AND status = 'awaiting_subscription'`,
        [
          commission.customer_fee_minor,
          commission.partner_fee_minor,
          sqlitePlusHours(1),
          commission.basis.note,
          commission.basis.amount_chf,
          deal.id
        ]
      );
      const fresh = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [deal.id]);
      await holdForCommission(env, fresh.row || deal, requestRow.row, partner);
      await safeRun(env, `UPDATE requests SET status = 'awaiting_commission' WHERE id = ?`, [deal.request_id]);
      continue;
    }
    await releaseDeal(env, deal, requestRow.row, partner);
    completed += 1;
  }
  return { ok: true, completed };
}

export async function acceptSofortMatch(env, token, extras = {}) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.ACCEPT);
  if (!loaded.ok) return loaded;
  const matchRow = await safeFirst(env, `SELECT * FROM matches WHERE id = ? LIMIT 1`, [loaded.payload.match_id]);
  if (!matchRow.ok || !matchRow.row) return { ok: false, status: 404 };
  const match = matchRow.row;
  const hashMatches = (await hashMatchToken(token)) === String(match.token_hash);
  if (!hashMatches) return { ok: false, status: 401, reason: 'invalid' };
  const requestLookup = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [match.request_id]);
  const partnerLookup = await findPartnerRecord(env, match.partner_id);
  if (!requestLookup.row || !partnerLookup.row) return { ok: false, status: 404 };
  const request = requestLookup.row;
  const partner = partnerLookup.row;
  if (!isNewFlowRequest(request) || requestMode(request) !== MATCHING_MODES.SOFORT) {
    return { ok: false, status: 409, reason: 'wrong_mode' };
  }
  if (isPartnerSuspendedOrBanned(partner)) return { ok: false, status: 403, reason: 'suspended' };
  if (await requestAcceptedOrClosed(env, request.id) && match.status !== 'accepted') {
    return { ok: false, status: 409, reason: 'already' };
  }

  const claimed = await safeRun(
    env,
    `UPDATE matches SET status = 'accepted', responded_at = datetime('now')
     WHERE id = ? AND token_hash = ? AND status = 'pending'
       AND NOT EXISTS (
         SELECT 1 FROM matches AS claimed
         WHERE claimed.request_id = matches.request_id AND claimed.status = 'accepted'
       )
       AND NOT EXISTS (
         SELECT 1 FROM deals WHERE deals.request_id = matches.request_id
           AND deals.status IN (${ACTIVE_DEAL_STATUS_SQL})
       )`,
    [match.id, match.token_hash]
  );
  if (!claimed.ok || changesCount(claimed) < 1) {
    const raced = await safeFirst(env, `SELECT partner_id, status FROM matches WHERE request_id = ? AND status = 'accepted' LIMIT 1`, [request.id]);
    if (raced.ok && raced.row && Number(raced.row.partner_id) === Number(partner.id)) {
      return { ok: true, status: 200, request, partner, already: true };
    }
    return { ok: false, status: 409, reason: 'already' };
  }

  const result = await completeDealIfSubscribed(env, request, partner, null, MATCHING_MODES.SOFORT, extras);
  if (!result.ok) return { ok: false, status: result.status || 409, reason: result.reason || 'already' };
  return { ok: true, status: 200, request, partner, ...result };
}

export async function submitOffer(env, token, body = {}) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.OFFER);
  if (!loaded.ok) return loaded;
  const matchRow = await safeFirst(env, `SELECT * FROM matches WHERE id = ? LIMIT 1`, [loaded.payload.match_id]);
  if (!matchRow.ok || !matchRow.row) return { ok: false, status: 404 };
  const match = matchRow.row;
  if (String(match.token_hash) !== await hashMatchToken(token)) return { ok: false, status: 401 };
  const requestLookup = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [match.request_id]);
  const partnerLookup = await findPartnerRecord(env, match.partner_id);
  if (!requestLookup.row || !partnerLookup.row) return { ok: false, status: 404 };
  const request = requestLookup.row;
  const partner = partnerLookup.row;
  if (requestMode(request) !== MATCHING_MODES.OFFERTEN) return { ok: false, status: 409, reason: 'wrong_mode' };
  if (isPartnerSuspendedOrBanned(partner)) return { ok: false, status: 403, reason: 'suspended' };
  if (hoursSince(match.created_at) > OFFER_SUBMIT_HOURS) return { ok: false, status: 410, reason: 'offer_window' };
  if (await requestAcceptedOrClosed(env, request.id)) return { ok: false, status: 409, reason: 'already' };

  const count = await safeFirst(env, `SELECT COUNT(*) AS total FROM offers WHERE request_id = ? AND status = 'submitted'`, [request.id]);
  if (count.ok && count.row && Number(count.row.total) >= MAX_OFFERS) {
    return { ok: false, status: 409, reason: 'max_offers' };
  }

  const price = Number(body.price_chf || body.price);
  if (!Number.isFinite(price) || price <= 0) return { ok: false, status: 400, reason: 'price' };
  const kind = asTrimmedString(body.price_kind || body.kind).toLowerCase() === 'estimate' ? 'estimate' : 'fixed';
  const requestedBasis = asTrimmedString(body.price_basis || body.basis).toLowerCase();
  const basis = ['once', 'weekly', 'monthly', 'hourly'].includes(requestedBasis) ? requestedBasis : requestBasis(request);
  const earliest = asTrimmedString(body.earliest_date || body.date).slice(0, 32);
  const note = stripOfferNote(body.note || body.message || '');
  const notice = stripOfferNote(body.notice_terms || body.notice || '').slice(0, 160);
  const hours = Number(body.estimated_hours || body.hours || 0);
  if (basis === 'hourly' && (!Number.isFinite(hours) || hours <= 0)) {
    return { ok: false, status: 400, reason: 'hours' };
  }

  const inserted = await safeRun(
    env,
    `INSERT INTO offers (
      request_id, partner_id, match_id, price_chf, price_kind, price_basis, earliest_date, note, notice_terms, status, expires_at, estimated_hours
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`,
    [request.id, partner.id, match.id, price, kind, basis, earliest, note, notice, sqlitePlusHours(OFFER_ACCEPT_HOURS), basis === 'hourly' ? hours : null]
  );
  if (!inserted.ok) return { ok: false, status: 409, reason: 'duplicate' };
  await safeRun(env, `UPDATE matches SET status = 'offered', responded_at = datetime('now') WHERE id = ?`, [match.id]);

  const offerCount = await safeFirst(env, `SELECT COUNT(*) AS total FROM offers WHERE request_id = ?`, [request.id]);
  const total = offerCount.ok && offerCount.row ? Number(offerCount.row.total) : 1;
  const notified = Number(request.offers_notified_count || 0);
  const copy = matchingCopy(matchingLang(request));
  const customerToken = await mintMatchToken(loaded.secret, {
    purpose: TOKEN_PURPOSES.CUSTOMER_OFFERS,
    request_id: Number(request.id),
    partner_id: 0,
    match_id: 0,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_HOURS * 3600
  });
  const offersUrl = matchingPageUrl('/anfrage/offerten', customerToken);
  if (total === 1 && notified < 1) {
    await sendMail(env, {
      to: request.customer_email,
      name: request.customer_name,
      subject: `ROVGO. · ${copy.t.yourOffers} · ${request.tracking_id}`,
      text: `${copy.t.firstOffer}\n${offersUrl}`,
      html: `<p>${escapeHtml(copy.t.firstOffer)}</p><p><a href="${escapeHtml(offersUrl)}">${escapeHtml(copy.t.yourOffers)}</a></p>`
    });
    await safeRun(env, `UPDATE requests SET offers_notified_count = 1, customer_token_hash = ? WHERE id = ?`, [await hashMatchToken(customerToken), request.id]);
  } else if (total > 1 && !request.offers_followup_sent_at) {
    await sendMail(env, {
      to: request.customer_email,
      name: request.customer_name,
      subject: `ROVGO. · ${copy.t.yourOffers} · ${request.tracking_id}`,
      text: `${copy.t.moreOffers}\n${offersUrl}`,
      html: `<p>${escapeHtml(copy.t.moreOffers)}</p><p><a href="${escapeHtml(offersUrl)}">${escapeHtml(copy.t.yourOffers)}</a></p>`
    });
    await safeRun(env, `UPDATE requests SET offers_followup_sent_at = datetime('now') WHERE id = ? AND offers_followup_sent_at IS NULL`, [request.id]);
  }

  return { ok: true, status: 200, request, partner, offers_url: offersUrl };
}

export async function listCustomerOffers(env, token) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.CUSTOMER_OFFERS);
  if (!loaded.ok) return loaded;
  const requestLookup = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [loaded.payload.request_id]);
  if (!requestLookup.row) return { ok: false, status: 404 };
  const request = requestLookup.row;
  const offers = await safeAll(
    env,
    `SELECT offers.*, partners.company_name, partners.slug, partners.city
     FROM offers JOIN partners ON partners.id = offers.partner_id
     WHERE offers.request_id = ? AND offers.status IN ('submitted', 'accepted')
     ORDER BY offers.created_at ASC`,
    [request.id]
  );
  const { commissionMinorFromBasis, formatFee, majorToMinor, partnerRatePercent } = await import('./earning-models.js');
  const { customerOwesCommission } = await import('./commission.js');
  const customerPays = Boolean(stripeSecret(env)) && await customerOwesCommission(env, request, { lock: false });
  const rows = [];
  for (const offer of offers.rows || []) {
    if (!customerPays) {
      rows.push({ ...offer });
      continue;
    }
    const partnerLookup = await findPartnerRecord(env, offer.partner_id);
    const basisAmount = offer.price_basis === 'hourly' && offer.estimated_hours
      ? Number(offer.price_chf) * Number(offer.estimated_hours)
      : Number(offer.price_chf);
    const fee = formatFee(commissionMinorFromBasis(majorToMinor(basisAmount), partnerRatePercent(partnerLookup.row)));
    rows.push({ ...offer, fee_preview: fee });
  }
  return { ok: true, request, offers: rows, secret: loaded.secret };
}

export async function acceptCustomerOffer(env, token, offerId) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.CUSTOMER_ACCEPT);
  if (!loaded.ok) {
    const offersToken = await loadMatchByToken(env, token, TOKEN_PURPOSES.CUSTOMER_OFFERS);
    if (!offersToken.ok) return loaded;
    loaded.ok = true;
    loaded.payload = offersToken.payload;
    loaded.secret = offersToken.secret;
  }
  const requestLookup = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [loaded.payload.request_id]);
  if (!requestLookup.row) return { ok: false, status: 404 };
  const request = requestLookup.row;
  const offerLookup = await safeFirst(
    env,
    `SELECT * FROM offers WHERE id = ? AND request_id = ? LIMIT 1`,
    [Number(offerId || loaded.payload.offer_id), request.id]
  );
  if (!offerLookup.row) return { ok: false, status: 404 };
  const offer = offerLookup.row;
  if (offer.status !== 'submitted') return { ok: false, status: 409, reason: 'already' };
  if (hoursSince(offer.created_at) > OFFER_ACCEPT_HOURS) return { ok: false, status: 410, reason: 'expired' };
  if (await requestAcceptedOrClosed(env, request.id)) return { ok: false, status: 409, reason: 'already' };

  const claimed = await safeRun(
    env,
    `UPDATE offers SET status = 'selected' WHERE id = ? AND status = 'submitted'
       AND NOT EXISTS (
         SELECT 1 FROM deals WHERE request_id = ? AND status IN (${ACTIVE_DEAL_STATUS_SQL})
       )`,
    [offer.id, request.id]
  );
  if (!claimed.ok || changesCount(claimed) < 1) return { ok: false, status: 409, reason: 'already' };

  const partnerLookup = await findPartnerRecord(env, offer.partner_id);
  if (!partnerLookup.row) return { ok: false, status: 404 };
  if (isPartnerSuspendedOrBanned(partnerLookup.row)) return { ok: false, status: 403, reason: 'suspended' };
  const result = await completeDealIfSubscribed(env, request, partnerLookup.row, offer, MATCHING_MODES.OFFERTEN);
  if (!result.ok) return { ok: false, status: result.status || 409, reason: result.reason || 'already' };
  return { ok: true, status: 200, request, partner: partnerLookup.row, offer, ...result };
}

export async function loadDealPage(env, token) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.DEAL);
  if (!loaded.ok) return loaded;
  const deal = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [loaded.payload.deal_id]);
  const request = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [loaded.payload.request_id]);
  const partner = await findPartnerRecord(env, loaded.payload.partner_id);
  if (!deal.row || !request.row || !partner.row) return { ok: false, status: 404 };
  return { ok: true, deal: deal.row, request: request.row, partner: partner.row };
}

export async function loadOfferForm(env, token) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.OFFER);
  if (!loaded.ok) return loaded;
  const match = await safeFirst(env, `SELECT * FROM matches WHERE id = ? LIMIT 1`, [loaded.payload.match_id]);
  if (!match.row) return { ok: false, status: 404 };
  if (String(match.row.token_hash) !== await hashMatchToken(token)) return { ok: false, status: 401 };
  const request = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [match.row.request_id]);
  const partner = await findPartnerRecord(env, match.row.partner_id);
  if (!request.row || !partner.row) return { ok: false, status: 404 };
  return { ok: true, request: request.row, partner: partner.row, match: match.row };
}

export async function loadOptOutPage(env, token) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.OPT_OUT);
  if (!loaded.ok) return loaded;
  const partner = await findPartnerRecord(env, loaded.payload.partner_id);
  if (!partner.row) return { ok: false, status: 404 };
  return { ok: true, partner: partner.row };
}

export async function confirmOptOut(env, token) {
  const loaded = await loadOptOutPage(env, token);
  if (!loaded.ok) return loaded;
  await safeRun(env, `UPDATE partners SET receive_requests = 0, updated_at = datetime('now') WHERE id = ?`, [loaded.partner.id]);
  if (loaded.partner.email) {
    await safeRun(env, `UPDATE providers SET receive_requests = 0 WHERE LOWER(email) = LOWER(?)`, [loaded.partner.email]);
  }
  return { ok: true, partner: loaded.partner };
}

export async function loadGatePage(env, token) {
  const loaded = await loadMatchByToken(env, token, TOKEN_PURPOSES.GATE);
  if (!loaded.ok) return loaded;
  const deal = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [loaded.payload.deal_id]);
  const partner = await findPartnerRecord(env, loaded.payload.partner_id);
  if (!deal.row || !partner.row) return { ok: false, status: 404 };
  return { ok: true, deal: deal.row, partner: partner.row, stripe_url: stripeLinkFor(partner.row) };
}

export async function evaluateRequestDeadlines(env, request, { notify = true, now = Date.now() } = {}) {
  if (!request || !isNewFlowRequest(request)) return { ok: true, skipped: true };
  const status = asTrimmedString(request.status).toLowerCase();
  if (status === 'accepted' || status === 'closed' || status === 'completed') return { ok: true, skipped: true };

  const commissionDeal = await safeFirst(
    env,
    `SELECT * FROM deals WHERE request_id = ? AND status = 'awaiting_commission' LIMIT 1`,
    [request.id]
  );
  if (commissionDeal.ok && commissionDeal.row) {
    const { expireCommissionDeals, lazyVerifyDealSessions } = await import('./commission.js');
    await lazyVerifyDealSessions(env, commissionDeal.row);
    await expireCommissionDeals(env, { now });
    return { ok: true, gated: true };
  }

  const pendingDeal = await safeFirst(
    env,
    `SELECT * FROM deals WHERE request_id = ? AND status = 'awaiting_subscription' LIMIT 1`,
    [request.id]
  );
  if (pendingDeal.ok && pendingDeal.row) {
    const deadline = Date.parse(String(pendingDeal.row.subscription_deadline || '').replace(' ', 'T') + 'Z');
    if (Number.isFinite(deadline) && deadline < now) {
      await safeRun(env, `UPDATE deals SET status = 'lapsed' WHERE id = ? AND status = 'awaiting_subscription'`, [pendingDeal.row.id]);
      await safeRun(env, `UPDATE offers SET status = 'submitted' WHERE id = ? AND status = 'selected'`, [pendingDeal.row.offer_id || 0]);
      await safeRun(env, `UPDATE matches SET status = 'pending' WHERE request_id = ? AND partner_id = ? AND status = 'accepted'`, [request.id, pendingDeal.row.partner_id]);
      await safeRun(env, `UPDATE requests SET status = 'matching' WHERE id = ?`, [request.id]);
    }
    return { ok: true, gated: true };
  }

  const responded = requestMode(request) === MATCHING_MODES.OFFERTEN
    ? await safeFirst(env, `SELECT id FROM offers WHERE request_id = ? LIMIT 1`, [request.id])
    : await safeFirst(env, `SELECT id FROM matches WHERE request_id = ? AND status = 'accepted' LIMIT 1`, [request.id]);
  const hasResponse = Boolean(responded.ok && responded.row);

  if (!hasResponse && !request.match_widened_at && minutesSince(request.created_at, now) >= WIDEN_AFTER_MINUTES) {
    await nominateRound(env, request, { widen: true, notify });
  }

  if (!hasResponse && hoursSince(request.created_at, now) >= STILL_SEARCHING_HOURS && !request.still_searching_notified_at) {
    if (notify) {
      const copy = matchingCopy(matchingLang(request));
      await sendMail(env, {
        to: request.customer_email,
        name: request.customer_name,
        subject: `ROVGO. · ${copy.t.summary} · ${request.tracking_id}`,
        text: copy.t.stillSearching,
        html: `<p>${escapeHtml(copy.t.stillSearching)}</p>`
      });
    }
    await safeRun(env, `UPDATE requests SET still_searching_notified_at = datetime('now') WHERE id = ? AND still_searching_notified_at IS NULL`, [request.id]);
  }

  if (!hasResponse && hoursSince(request.created_at, now) >= SEARCH_CLOSE_HOURS && !request.search_closed_at) {
    if (notify) {
      const copy = matchingCopy(matchingLang(request));
      await sendMail(env, {
        to: request.customer_email,
        name: request.customer_name,
        subject: `ROVGO. · ${copy.t.summary} · ${request.tracking_id}`,
        text: copy.t.closed,
        html: `<p>${escapeHtml(copy.t.closed)}</p>`
      });
    }
    await safeRun(
      env,
      `UPDATE requests SET status = 'closed', search_closed_at = datetime('now') WHERE id = ? AND search_closed_at IS NULL`,
      [request.id]
    );
  }

  return { ok: true };
}

export async function runMatchingTimers(env, { dryRun = false, now = Date.now() } = {}) {
  const open = await safeAll(
    env,
    `SELECT * FROM requests
     WHERE matching_mode IN ('offerten', 'sofortauftrag')
       AND status IN ('received', 'open', 'matching', 'awaiting_subscription', 'awaiting_commission')
     ORDER BY created_at ASC
     LIMIT 50`
  );
  const results = [];
  if (!dryRun) {
    const { expireCommissionDeals } = await import('./commission.js');
    await expireCommissionDeals(env, { now });
  }
  for (const request of open.rows || []) {
    if (!dryRun) await evaluateRequestDeadlines(env, request, { notify: true, now });
    results.push({ request_id: request.id, tracking_id: request.tracking_id });
  }
  return { ok: true, task: 'matching_timers', processed: results.length, results, dry_run: dryRun };
}

export { DEFAULT_MATCHING_MODE };
