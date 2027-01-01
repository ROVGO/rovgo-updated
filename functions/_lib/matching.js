import { maybeSendPartnerProReminder } from './billing.js';
import {
  sendMatchAcceptedNotifications,
  sendPartnerMatchEmail
} from './brevo.js';
import { constantTimeEqual, randomToken } from './crypto.js';
import {
  ensureSchemaForEnv,
  findPartnerRecord,
  hasDb,
  insertRequest,
  listDirectoryPartners,
  safeAll,
  safeFirst,
  safeRun
} from './db.js';
import { anonymizeDescription, enrichRequestRegion, isActivatedCompany, rankPartnersByProximity, sameServiceRegion } from './geo.js';
import { attachReviewStats } from './reviews.js';
import { validateIntake } from './intake.js';
import { scheduleInstantAlerts } from './instant-alerts.js';
import { isPartnerSuspendedOrBanned } from './bans.js';
import {
  MATCH_TOKEN_TTL_SECONDS,
  hashMatchToken,
  matchAcceptUrl,
  mintMatchToken,
  requireMatchTokenSecret,
  verifyMatchToken
} from './match-token.js';
import {
  asTrimmedString,
  resolveSector,
  sanitizeLimited
} from './platform.js';
import { matchingCopy } from './matching-copy.js';

const MATCH_LIMIT = 5;

function sqliteExpiry(fromMs = Date.now()) {
  return new Date(fromMs + MATCH_TOKEN_TTL_SECONDS * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

function lastInsertId(result) {
  const meta = result && result.result && result.result.meta ? result.result.meta : {};
  return Number(meta.last_row_id || meta.lastInsertRowid || 0);
}

function changesCount(result) {
  const meta = result && result.result && result.result.meta ? result.result.meta : {};
  return Number(meta.changes || 0);
}

export async function loadRequestForMatch(env, body) {
  const trackingId = sanitizeLimited(body.tracking_id || body.trackingId, 32, '');
  const requestId = Number(body.request_id || body.requestId || 0);

  if (trackingId) {
    const found = await safeFirst(
      env,
      `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`,
      [trackingId]
    );
    if (found.ok && found.row) return { ok: true, request: found.row, created: false };
    return { ok: false, status: 404, error: 'request not found' };
  }

  if (requestId > 0) {
    const found = await safeFirst(
      env,
      `SELECT * FROM requests WHERE id = ? LIMIT 1`,
      [requestId]
    );
    if (found.ok && found.row) return { ok: true, request: found.row, created: false };
    return { ok: false, status: 404, error: 'request not found' };
  }

  const validation = validateIntake(body, {
    source: sanitizeLimited(body.source, 40, 'match'),
    requireSector: true,
    requireLocation: true,
    requireDescription: true
  });
  if (!validation.ok) {
    return { ok: false, status: 400, errors: validation.errors };
  }

  const stored = await insertRequest(env, validation.record);
  if (!stored.stored) {
    return { ok: false, status: 503, error: 'D1 is not available' };
  }
  const created = await safeFirst(
    env,
    `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`,
    [stored.tracking_id]
  );
  if (!created.ok || !created.row) {
    return { ok: false, status: 500, error: 'request could not be loaded' };
  }
  return { ok: true, request: created.row, created: true };
}

export async function findNearestActivePartners(env, request, limit = MATCH_LIMIT) {
  const sector = resolveSector(request.sector);
  const sectorKey = sector ? sector.key : asTrimmedString(request.sector);
  const aliases = new Set(
    [sectorKey, sector && sector.name, asTrimmedString(request.sector)]
      .concat(sector && Array.isArray(sector.aliases) ? sector.aliases : [])
      .map((value) => asTrimmedString(value).toLowerCase())
      .filter(Boolean)
  );
  const aliasList = Array.from(aliases);
  const listed = await listDirectoryPartners(env, { limit: 500 });
  if (!listed.ok) return [];
  const matched = listed.rows.filter((row) => {
    const sector = asTrimmedString(row.sector || row.category).toLowerCase();
    return aliasList.includes(sector);
  });
  const resolved = [];
  const regionRequest = enrichRequestRegion(request);
  for (const row of matched) {
    if (row.source_table === 'partners' && row.id) {
      if (isActivatedCompany(row) && !isPartnerSuspendedOrBanned(row) && sameServiceRegion(row, regionRequest)) resolved.push(row);
      continue;
    }
    const email = asTrimmedString(row.email).toLowerCase();
    if (email) {
      const linked = await safeFirst(
        env,
        `SELECT id, slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country, tier, status,
                telegram_chat_id, whatsapp_webhook_url, instant_alerts_enabled, banned, suspended_until, strikes_count
         FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
        [email]
      );
      if (linked.ok && linked.row) {
        const partnerRow = { ...row, ...linked.row, source_table: 'partners' };
        if (isActivatedCompany(partnerRow) && !isPartnerSuspendedOrBanned(partnerRow) && sameServiceRegion(partnerRow, regionRequest)) {
          resolved.push(partnerRow);
        }
        continue;
      }
    }
    if (isActivatedCompany(row) && !isPartnerSuspendedOrBanned(row) && sameServiceRegion(row, regionRequest)) resolved.push(row);
  }
  const withRatings = await attachReviewStats(env, resolved);
  return rankPartnersByProximity(withRatings, regionRequest, limit);
}

async function existingMatch(env, requestId, partnerId) {
  return safeFirst(
    env,
    `SELECT id, status, token_hash FROM matches WHERE request_id = ? AND partner_id = ? LIMIT 1`,
    [requestId, partnerId]
  );
}

async function createSignedMatch(env, secret, request, partner) {
  const existing = await existingMatch(env, request.id, partner.id);
  if (existing.ok && existing.row) {
    return { ok: true, skipped: true, match_id: existing.row.id, status: existing.row.status };
  }

  const placeholder = `pending:${randomToken(16)}`;
  const expiresAt = sqliteExpiry();
  const inserted = await safeRun(
    env,
    `INSERT INTO matches (request_id, partner_id, token_hash, status, expires_at)
     VALUES (?, ?, ?, 'pending', ?)`,
    [request.id, partner.id, placeholder, expiresAt]
  );
  if (!inserted.ok) {
    return { ok: false, error: 'match insert failed' };
  }

  let matchId = lastInsertId(inserted);
  if (!matchId) {
    const lookup = await safeFirst(
      env,
      `SELECT id FROM matches WHERE token_hash = ? LIMIT 1`,
      [placeholder]
    );
    matchId = lookup.row ? Number(lookup.row.id) : 0;
  }
  if (!matchId) return { ok: false, error: 'match id missing' };

  const exp = Math.floor(Date.now() / 1000) + MATCH_TOKEN_TTL_SECONDS;
  const token = await mintMatchToken(secret, {
    match_id: matchId,
    request_id: Number(request.id),
    partner_id: Number(partner.id),
    exp
  });
  const tokenHash = await hashMatchToken(token);
  const updated = await safeRun(
    env,
    `UPDATE matches SET token_hash = ? WHERE id = ?`,
    [tokenHash, matchId]
  );
  if (!updated.ok) return { ok: false, error: 'token hash update failed' };

  return {
    ok: true,
    skipped: false,
    match_id: matchId,
    token,
    accept_url: matchAcceptUrl(token),
    expires_at: expiresAt
  };
}

export async function runGeoMatch(env, request, options = {}) {
  const schema = await ensureSchemaForEnv(env);
  if (!hasDb(env) || !schema.ok) {
    return { ok: false, status: 503, error: 'D1 is not available', matched: 0, partners: [] };
  }

  const { isNewFlowRequest, runStandardMatch, evaluateRequestDeadlines } = await import('./matching-standard.js');
  if (isNewFlowRequest(request)) {
    await evaluateRequestDeadlines(env, request, { notify: options.notify !== false });
    const fresh = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [request.id]);
    return runStandardMatch(env, fresh.row || request, options);
  }

  const secretCheck = requireMatchTokenSecret(env);
  if (!secretCheck.ok) {
    return { ok: false, status: 503, error: secretCheck.error, matched: 0, partners: [] };
  }

  const accepted = await safeFirst(
    env,
    `SELECT id FROM matches WHERE request_id = ? AND status = 'accepted' LIMIT 1`,
    [request.id]
  );
  if (accepted.ok && accepted.row) {
    return {
      ok: true,
      status: 200,
      already_accepted: true,
      tracking_id: request.tracking_id,
      matched: 0,
      partners: []
    };
  }

  const partners = await findNearestActivePartners(env, request, MATCH_LIMIT);
  const summary = anonymizeDescription(request.description);
  const results = [];

  for (const partner of partners) {
    const created = await createSignedMatch(env, secretCheck.secret, request, partner);
    if (!created.ok || created.skipped) {
      results.push({
        partner_id: partner.id,
        company_name: partner.company_name,
        notified: false,
        skipped: Boolean(created.skipped)
      });
      continue;
    }

    let notified = false;
    if (options.notify !== false) {
      try {
        const mail = await sendPartnerMatchEmail(env, {
          partner,
          request,
          acceptUrl: created.accept_url,
          summary
        });
        notified = Boolean(mail.ok);
      } catch {
        notified = false;
      }
      scheduleInstantAlerts(env, {
        partner,
        request,
        acceptUrl: created.accept_url
      }, options);
    }

    results.push({
      partner_id: partner.id,
      company_name: partner.company_name,
      postal_code: partner.postal_code,
      city: partner.city,
      match_id: created.match_id,
      notified
    });
  }

  if (results.length) {
    await safeRun(
      env,
      `UPDATE requests SET status = 'matching' WHERE id = ? AND status = 'received'`,
      [request.id]
    );
  }

  return {
    ok: true,
    status: 200,
    tracking_id: request.tracking_id,
    request_id: request.id,
    matched: results.filter((item) => item.match_id).length,
    partners: results.map((item) => ({
      partner_id: item.partner_id,
      company_name: item.company_name,
      postal_code: item.postal_code || '',
      city: item.city || '',
      notified: Boolean(item.notified)
    }))
  };
}

export async function maybeAutoMatch(env, record, runtime = {}) {
  if (!hasDb(env) || !requireMatchTokenSecret(env).ok) {
    return { ok: false, skipped: true };
  }
  if (!record || !record.tracking_id) return { ok: false, skipped: true };
  if (record.form_type === 'partner_anmeldung') return { ok: false, skipped: true };

  try {
    const loaded = await safeFirst(
      env,
      `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`,
      [record.tracking_id]
    );
    if (!loaded.ok || !loaded.row) return { ok: false, skipped: true };
    return await runGeoMatch(env, loaded.row, { notify: true, waitUntil: runtime && runtime.waitUntil });
  } catch {
    return { ok: false, skipped: true };
  }
}

function htmlPage({ title, heading, body, lang = 'de' }) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; background: #f7f7f7; color: #1a1a1a; margin: 0; }
    main { max-width: 640px; margin: 48px auto; background: #fff; padding: 28px; border-top: 6px solid #D52B1E; }
    h1 { font-size: 24px; margin-top: 0; }
    .muted { color: #555; }
    a { color: #D52B1E; }
  </style>
</head>
<body>
  <main>
    <p class="muted">ROVGO.CH · 3427 Utzenstorf, Bern</p>
    <h1>${heading}</h1>
    ${body}
  </main>
</body>
</html>`;
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function matchHtmlResponse(html, status = 200, redirect = '') {
  if (redirect) {
    return new Response(null, {
      status: 303,
      headers: {
        Location: redirect,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow'
      }
    });
  }
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow'
    }
  });
}

function confirmationHtml({ request, partner, lang }) {
  const de = lang !== 'en';
  const heading = de ? 'Auftrag angenommen' : 'Request accepted';
  const intro = de
    ? 'Sie haben diesen ROVGO-Auftrag angenommen. Die Kundendaten sind unten aufgeführt.'
    : 'You accepted this ROVGO request. Customer details are listed below.';
  const body = `
    <p>${escapeHtml(intro)}</p>
    <p><strong>${de ? 'Auftragsnummer' : 'Tracking ID'}:</strong> ${escapeHtml(request.tracking_id)}</p>
    <p><strong>${de ? 'Partner' : 'Partner'}:</strong> ${escapeHtml(partner.company_name || '')}</p>
    <p><strong>${de ? 'Kunde' : 'Customer'}:</strong> ${escapeHtml(request.customer_name || '')}<br>
       <strong>E-Mail:</strong> ${escapeHtml(request.customer_email || '')}<br>
       <strong>${de ? 'Telefon' : 'Phone'}:</strong> ${escapeHtml(request.customer_phone || '-')}</p>
    <p><strong>${de ? 'Ort' : 'Location'}:</strong> ${escapeHtml([request.postal_code, request.city].filter(Boolean).join(' ') || '-')}</p>
    <p><strong>${de ? 'Beschreibung' : 'Description'}:</strong><br>${escapeHtml(request.description || '-')}</p>
    <p class="muted">${de
      ? 'Firmen zahlen 0% Provision im Abo oder 5% ohne Abo (mindestens CHF 8.–). Einzelpersonen behalten ihre bisherigen Preise. Datenbearbeitung nach Schweizer nDSG / FADP.'
      : 'Business plans have 0% commission with a subscription or 5% without one (minimum CHF 8). Individual pricing remains unchanged. Data is processed under Swiss nDSG / FADP.'}</p>
    <p><a href="https://rovgo.ch/">rovgo.ch</a> · <a href="mailto:info@rovgo.ch">info@rovgo.ch</a></p>
  `;
  return htmlPage({
    title: `ROVGO.CH · ${heading}`,
    heading,
    body,
    lang: de ? 'de' : 'en'
  });
}

function statusHtml({ heading, message, lang = 'de', statusTitle }) {
  return htmlPage({
    title: `ROVGO.CH · ${statusTitle || heading}`,
    heading,
    lang,
    body: `<p>${escapeHtml(message)}</p><p><a href="https://rovgo.ch/">rovgo.ch</a> · <a href="mailto:info@rovgo.ch">info@rovgo.ch</a></p>`
  });
}

export async function previewMatchToken(env, token) {
  const secretCheck = requireMatchTokenSecret(env);
  if (!secretCheck.ok) {
    return {
      status: 503,
      html: statusHtml({
        heading: 'Dienst nicht verfügbar',
        message: 'Die Auftragsannahme ist derzeit nicht konfiguriert.',
        statusTitle: 'Nicht verfügbar'
      })
    };
  }
  await ensureSchemaForEnv(env);
  const verified = await verifyMatchToken(secretCheck.secret, token);
  if (!verified.ok) {
    const expired = verified.reason === 'expired';
    return {
      status: expired ? 410 : 401,
      html: statusHtml({
        heading: expired ? 'Link abgelaufen' : 'Ungültiger Link',
        message: expired
          ? 'Dieser Annahmelink ist abgelaufen. Bitte kontaktieren Sie info@rovgo.ch.'
          : 'Dieser Annahmelink ist ungültig.'
      })
    };
  }
  const requestLookup = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [verified.payload.request_id]);
  if (!requestLookup.row) {
    return {
      status: 404,
      html: statusHtml({ heading: 'Auftrag nicht gefunden', message: 'Dieser Auftrag wurde nicht gefunden.' })
    };
  }
  const { evaluateRequestDeadlines } = await import('./matching-standard.js');
  await evaluateRequestDeadlines(env, requestLookup.row);
  const { confirmAcceptPage } = await import('./matching-pages.js');
  return { status: 200, html: confirmAcceptPage(requestLookup.row, token) };
}

export async function acceptMatchToken(env, token, extras = {}) {
  const secretCheck = requireMatchTokenSecret(env);
  if (!secretCheck.ok) {
    return {
      status: 503,
      html: statusHtml({
        heading: 'Dienst nicht verfügbar',
        message: 'Die Auftragsannahme ist derzeit nicht konfiguriert.',
        statusTitle: 'Nicht verfügbar'
      })
    };
  }

  await ensureSchemaForEnv(env);
  if (!hasDb(env)) {
    return {
      status: 503,
      html: statusHtml({
        heading: 'Dienst nicht verfügbar',
        message: 'Die Partnerdatenbank ist derzeit nicht verfügbar.'
      })
    };
  }

  const verified = await verifyMatchToken(secretCheck.secret, token);
  if (!verified.ok) {
    const expired = verified.reason === 'expired';
    return {
      status: expired ? 410 : 401,
      html: statusHtml({
        heading: expired ? 'Link abgelaufen' : 'Ungültiger Link',
        message: expired
          ? 'Dieser Annahmelink ist abgelaufen. Bitte kontaktieren Sie info@rovgo.ch.'
          : 'Dieser Annahmelink ist ungültig.'
      })
    };
  }

  const tokenHash = await hashMatchToken(token);
  const matchRow = await safeFirst(
    env,
    `SELECT * FROM matches WHERE id = ? LIMIT 1`,
    [verified.payload.match_id]
  );
  if (!matchRow.ok || !matchRow.row) {
    return {
      status: 404,
      html: statusHtml({ heading: 'Auftrag nicht gefunden', message: 'Dieser Auftrag wurde nicht gefunden.' })
    };
  }

  const match = matchRow.row;
  const hashMatches = await constantTimeEqual(String(match.token_hash), tokenHash);
  if (!hashMatches) {
    return {
      status: 401,
      html: statusHtml({ heading: 'Ungültiger Link', message: 'Dieser Annahmelink ist ungültig.' })
    };
  }
  if (Number(match.request_id) !== verified.payload.request_id || Number(match.partner_id) !== verified.payload.partner_id) {
    return {
      status: 401,
      html: statusHtml({ heading: 'Ungültiger Link', message: 'Dieser Annahmelink ist ungültig.' })
    };
  }

  const requestLookup = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [match.request_id]);
  const partnerLookup = await findPartnerRecord(env, match.partner_id);
  if (!requestLookup.row || !partnerLookup.row) {
    return {
      status: 404,
      html: statusHtml({ heading: 'Auftrag nicht gefunden', message: 'Dieser Auftrag wurde nicht gefunden.' })
    };
  }

  const request = requestLookup.row;
  const partner = partnerLookup.row;
  const lang = request.language || request.lang || 'de';

  const { isNewFlowRequest, acceptSofortMatch, requestMode } = await import('./matching-standard.js');
  if (isNewFlowRequest(request)) {
    if (requestMode(request) !== 'sofortauftrag') {
      return {
        status: 409,
        html: statusHtml({
          heading: 'Offerte senden',
          message: 'Bitte senden Sie eine persönliche Offerte über den Link in Ihrer E-Mail.',
          lang
        })
      };
    }
    if (verified.payload.purpose && verified.payload.purpose !== 'provider_accept') {
      return {
        status: 401,
        html: statusHtml({ heading: 'Ungültiger Link', message: 'Dieser Annahmelink ist ungültig.' })
      };
    }
    const accepted = await acceptSofortMatch(env, token, extras);
    if (!accepted.ok) {
      return {
        status: accepted.status || 409,
        html: statusHtml({
          heading: accepted.status === 409 ? 'Bereits vergeben' : 'Ungültiger Link',
          message: accepted.reason === 'suspended'
            ? matchingCopy(lang).t.suspended
            : accepted.reason === 'price' || accepted.reason === 'hours'
            ? matchingCopy(lang).t.priceRequired
            : accepted.reason === 'stripe_key'
            ? matchingCopy(lang).t.stripeUnavailable
            : accepted.status === 409
            ? matchingCopy(lang).t.alreadyAssigned
            : matchingCopy(lang).t.invalid,
          lang
        })
      };
    }
    if (accepted.gated) {
      const { gatePage } = await import('./matching-pages.js');
      return {
        status: 200,
        html: gatePage(accepted.partner, accepted.stripe_url, request.language || request.lang)
      };
    }
    if (accepted.commission) {
      const { mintMatchToken, TOKEN_PURPOSES, matchingPageUrl } = await import('./match-token.js');
      const secretCheck = requireMatchTokenSecret(env);
      if (secretCheck.ok && accepted.deal) {
        const payToken = await mintMatchToken(secretCheck.secret, {
          purpose: TOKEN_PURPOSES.COMMISSION,
          request_id: Number(request.id),
          partner_id: Number(accepted.partner.id),
          deal_id: Number(accepted.deal.id),
          match_id: 2,
          exp: Math.floor(Date.now() / 1000) + 48 * 3600
        });
        return {
          status: 303,
          html: '',
          redirect: matchingPageUrl('/anfrage/gebuehr', payToken)
        };
      }
      const { statusPage } = await import('./matching-pages.js');
      const copy = matchingCopy(request.language || request.lang);
      return {
        status: 200,
        html: statusPage(request, copy.t.feeTitle, copy.t.feeWait)
      };
    }
    const { confirmationPage } = await import('./matching-pages.js');
    return {
      status: 200,
      html: confirmationPage({
        request: accepted.request,
        partner: accepted.partner,
        deal: accepted.deal || { reference: request.tracking_id },
        showContacts: Boolean(accepted.completed)
      }),
      accepted: true,
      tracking_id: request.tracking_id
    };
  }

  if (verified.payload.purpose && verified.payload.purpose !== 'provider_accept') {
    return {
      status: 401,
      html: statusHtml({ heading: 'Ungültiger Link', message: 'Dieser Annahmelink ist ungültig.' })
    };
  }

  if (match.status === 'accepted') {
    return {
      status: 200,
      html: confirmationHtml({ request, partner, lang })
    };
  }

  const alreadyAccepted = await safeFirst(
    env,
    `SELECT id, partner_id FROM matches WHERE request_id = ? AND status = 'accepted' LIMIT 1`,
    [match.request_id]
  );
  if (alreadyAccepted.ok && alreadyAccepted.row) {
    return {
      status: 409,
      html: statusHtml({
        heading: lang === 'en' ? 'Already accepted' : 'Bereits vergeben',
        message: lang === 'en'
          ? 'This request has already been accepted by another ROVGO partner.'
          : 'Dieser Auftrag wurde bereits von einem anderen ROVGO-Partner angenommen.',
        lang
      })
    };
  }

  const updated = await safeRun(
    env,
    `UPDATE matches
     SET status = 'accepted', responded_at = datetime('now')
     WHERE id = ?
       AND token_hash = ?
       AND status = 'pending'
       AND (expires_at IS NULL OR expires_at >= datetime('now'))
       AND NOT EXISTS (
         SELECT 1 FROM matches AS claimed
         WHERE claimed.request_id = matches.request_id
           AND claimed.status = 'accepted'
       )`,
    [match.id, tokenHash]
  );

  if (!updated.ok || changesCount(updated) < 1) {
    const raced = await safeFirst(
      env,
      `SELECT status, partner_id FROM matches WHERE request_id = ? AND status = 'accepted' LIMIT 1`,
      [match.request_id]
    );
    if (raced.ok && raced.row && Number(raced.row.partner_id) === Number(partner.id)) {
      return { status: 200, html: confirmationHtml({ request, partner, lang }) };
    }
    return {
      status: 409,
      html: statusHtml({
        heading: lang === 'en' ? 'Already accepted' : 'Bereits vergeben',
        message: lang === 'en'
          ? 'This request has already been accepted by another ROVGO partner.'
          : 'Dieser Auftrag wurde bereits von einem anderen ROVGO-Partner angenommen.',
        lang
      })
    };
  }

  await safeRun(
    env,
    `UPDATE matches SET status = 'closed', responded_at = datetime('now')
     WHERE request_id = ? AND id != ? AND status = 'pending'`,
    [match.request_id, match.id]
  );
  await safeRun(
    env,
    `UPDATE requests SET status = 'accepted' WHERE id = ?`,
    [request.id]
  );

  try {
    await sendMatchAcceptedNotifications(env, { request, partner });
  } catch {
    // Confirmation page still succeeds if mail is delayed.
  }

  try {
    await maybeSendPartnerProReminder(env, partner);
  } catch {
    // Upgrade reminder must never block acceptance.
  }

  return {
    status: 200,
    html: confirmationHtml({ request, partner, lang }),
    accepted: true,
    tracking_id: request.tracking_id
  };
}
