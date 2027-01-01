import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { ensureSchema } from '../functions/_lib/db.js';
import { persistAndNotify, validateIntake } from '../functions/_lib/intake.js';
import { validateInstantRequest } from '../functions/_lib/instant-request.js';
import { withinRadius } from '../functions/_lib/matching-standard.js';
import { runCronTasks } from '../functions/_lib/cron-jobs.js';
import { readFileSync } from 'node:fs';
import {
  TOKEN_PURPOSES,
  mintMatchToken,
  verifyMatchToken
} from '../functions/_lib/match-token.js';
import { acceptMatchToken, previewMatchToken, runGeoMatch } from '../functions/_lib/matching.js';
import {
  acceptCustomerOffer,
  acceptSofortMatch,
  completePendingDealsForPartner,
  evaluateRequestDeadlines,
  listCustomerOffers,
  runMatchingTimers,
  submitOffer
} from '../functions/_lib/matching-standard.js';
import { createEnv, createMemoryD1 } from './d1-mock.js';

const sentMail = [];

beforeEach(() => {
  sentMail.length = 0;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('api.brevo.com')) {
      sentMail.push(JSON.parse(options.body || '{}'));
      return new Response(JSON.stringify({ messageId: `msg_${sentMail.length}` }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response('{}', { status: 200 });
  };
});

afterEach(() => {
  delete globalThis.fetch;
});

async function seedPartner(db, partner) {
  await db.prepare(
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
      tier, status, subscription_status, professions, receive_requests, banned
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CH', ?, ?, ?, ?, ?, ?)`
  ).bind(
    partner.slug,
    partner.company_name,
    partner.company_name,
    partner.email,
    partner.phone || '',
    partner.sector || 'F',
    partner.postal_code,
    partner.city,
    partner.canton || 'BE',
    partner.tier || 'tier1_29chf',
    partner.status || 'active',
    partner.subscription_status || 'tier1_29chf',
    partner.professions || '',
    partner.receive_requests ? 1 : 0,
    partner.banned ? 1 : 0
  ).run();
  return db.prepare(`SELECT * FROM partners WHERE email = ?`).bind(partner.email).first();
}

async function seedRequest(db, request) {
  await db.prepare(
    `INSERT INTO requests (
      tracking_id, form_type, sector, postal_code, city, canton, country, customer_name, customer_email,
      customer_phone, language, description, source, status, matching_mode, profession, recurrence, remote_service, created_at
    ) VALUES (?, 'anfrage', ?, ?, ?, 'BE', 'CH', ?, ?, '', 'de', ?, 'test', 'received', ?, ?, ?, ?, ?)`
  ).bind(
    request.tracking_id,
    request.sector || 'F',
    request.postal_code || '3427',
    request.city || 'Utzenstorf',
    request.customer_name || 'Lara Muster',
    request.customer_email || 'lara@example.com',
    request.description || 'Elektroinstallation im Einfamilienhaus',
    request.matching_mode || 'offerten',
    request.profession || '',
    request.recurrence || 'once',
    request.remote_service ? 1 : 0,
    request.created_at || new Date().toISOString().slice(0, 19).replace('T', ' ')
  ).run();
  if (request.subscribe_customer !== false) {
    await db.prepare(
      `INSERT OR IGNORE INTO partners (
        slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
        tier, status, subscription_status, professions, receive_requests, banned
      ) VALUES (?, ?, ?, ?, '', 'customer', '3427', 'Utzenstorf', 'BE', 'CH', 'tier2_14chf', 'active', 'tier2_14chf', '', 0, 0)`
    ).bind(
      `customer-${request.tracking_id}`,
      request.customer_name || 'Lara Muster',
      request.customer_name || 'Lara Muster',
      request.customer_email || 'lara@example.com'
    ).run();
  }
  return db.prepare(`SELECT * FROM requests WHERE tracking_id = ?`).bind(request.tracking_id).first();
}

function tokenFromMail(index = 0) {
  const mail = sentMail[index];
  const blob = `${mail && mail.textContent || ''} ${mail && mail.htmlContent || ''}`;
  const match = blob.match(/token=([^"&\s]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

describe('matching standard', () => {
  it('defaults missing mode to Offerten and stores profession', () => {
    const validation = validateIntake({
      sector: 'F',
      postal_code: '3427',
      city: 'Utzenstorf',
      customer_name: 'Lara Muster',
      customer_email: 'lara@example.com',
      description: 'Steckdose in der Küche ersetzen',
      profession: 'Elektroinstallateur/in EFZ'
    });
    assert.equal(validation.ok, true);
    assert.equal(validation.record.matching_mode, 'offerten');
    assert.equal(validation.record.profession, 'elektroinstallateur-efz');
  });

  it('nominates nearby subscribers, hides contacts, and accepts the first Sofortauftrag atomically', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'near-elektro',
      company_name: 'Utzenstorf Elektro',
      email: 'near@example.com',
      postal_code: '3427',
      city: 'Utzenstorf',
      professions: '["elektroinstallateur-efz"]'
    });
    await seedPartner(env.DB, {
      slug: 'burgdorf-elektro',
      company_name: 'Burgdorf Elektro',
      email: 'burgdorf@example.com',
      postal_code: '3400',
      city: 'Burgdorf',
      professions: '["elektroinstallateur-efz"]'
    });
    await seedPartner(env.DB, {
      slug: 'other-job',
      company_name: 'Utzenstorf Maler',
      email: 'maler@example.com',
      postal_code: '3427',
      city: 'Utzenstorf',
      professions: '["maler-efz"]'
    });
    const request = await seedRequest(env.DB, {
      tracking_id: '10021',
      matching_mode: 'sofortauftrag',
      profession: 'elektroinstallateur-efz'
    });
    const matched = await runGeoMatch(env, request, { notify: true });
    assert.equal(matched.ok, true);
    assert.equal(matched.matched, 2);
    assert.equal(matched.partners[0].company_name, 'Utzenstorf Elektro');
    assert.equal(JSON.stringify(sentMail).includes('lara@example.com'), false);

    const token = tokenFromMail(0);
    const otherToken = tokenFromMail(1);
    const preview = await previewMatchToken(env, token);
    assert.equal(preview.status, 200);
    const pending = await env.DB.prepare(`SELECT status FROM matches WHERE request_id = ? AND status = 'pending'`).bind(request.id).all();
    assert.equal(pending.results.length, 2);

    const first = await acceptSofortMatch(env, token);
    assert.equal(first.ok, true);
    assert.equal(first.completed, true);
    const second = await acceptSofortMatch(env, otherToken);
    assert.equal(second.status, 409);

    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(deal.reference, '10021');
    assert.equal(deal.status, 'completed');
    assert.equal(deal.settlement, 'direct');
  });

  it('widens after 15 minutes and can include opted-in non-subscribers', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'optin-pending',
      company_name: 'Pending Optin',
      email: 'optin@example.com',
      postal_code: '3427',
      city: 'Utzenstorf',
      status: 'pending',
      tier: 'free',
      subscription_status: 'free',
      receive_requests: 1
    });
    await seedPartner(env.DB, {
      slug: 'silent-pending',
      company_name: 'Pending Silent',
      email: 'silent@example.com',
      postal_code: '3427',
      city: 'Utzenstorf',
      status: 'pending',
      tier: 'free',
      subscription_status: 'free',
      receive_requests: 0
    });
    const createdAt = new Date(Date.now() - 16 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const request = await seedRequest(env.DB, {
      tracking_id: '10022',
      matching_mode: 'offerten',
      created_at: createdAt
    });
    await runGeoMatch(env, request, { notify: true });
    const matches = await env.DB.prepare(`SELECT partner_id FROM matches WHERE request_id = ?`).bind(request.id).all();
    assert.equal(matches.results.length, 1);
    const partner = await env.DB.prepare(`SELECT email FROM partners WHERE id = ?`).bind(matches.results[0].partner_id).first();
    assert.equal(partner.email, 'optin@example.com');
  });

  it('widens to 50 km after 15 minutes without a response', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'near-sub',
      company_name: 'Near Sub',
      email: 'near-sub@example.com',
      postal_code: '3427',
      city: 'Utzenstorf'
    });
    await seedPartner(env.DB, {
      slug: 'bern-sub',
      company_name: 'Bern Sub',
      email: 'bern-sub@example.com',
      postal_code: '3000',
      city: 'Bern'
    });
    const request = await seedRequest(env.DB, { tracking_id: '10026', matching_mode: 'sofortauftrag' });
    const first = await runGeoMatch(env, request, { notify: false });
    assert.equal(first.matched >= 1, true);
    await env.DB.prepare(`UPDATE requests SET created_at = ? WHERE id = ?`)
      .bind(new Date(Date.now() - 16 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' '), request.id)
      .run();
    const aged = await env.DB.prepare(`SELECT * FROM requests WHERE id = ?`).bind(request.id).first();
    await evaluateRequestDeadlines(env, aged, { notify: false });
    const widened = await env.DB.prepare(`SELECT match_widened_at FROM requests WHERE id = ?`).bind(request.id).first();
    assert.ok(widened.match_widened_at);
  });

  it('lets a non-subscriber offer, then holds contacts until subscription activates', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const partner = await seedPartner(env.DB, {
      slug: 'optin-offer',
      company_name: 'Optin Offer',
      email: 'offer@example.com',
      postal_code: '3427',
      city: 'Utzenstorf',
      status: 'pending',
      tier: 'free',
      subscription_status: 'free',
      receive_requests: 1
    });
    const request = await seedRequest(env.DB, { tracking_id: '10023', matching_mode: 'offerten' });
    await runGeoMatch(env, request, { notify: true });
    const token = tokenFromMail(0);
    const submitted = await submitOffer(env, token, {
      price_chf: 480,
      price_kind: 'fixed',
      earliest_date: '2027-01-12',
      note: 'Gerne. Kontakt hidden@example.com oder +41 79 111 22 33'
    });
    assert.equal(submitted.ok, true);
    const offer = await env.DB.prepare(`SELECT * FROM offers WHERE request_id = ?`).bind(request.id).first();
    assert.equal(offer.note.includes('hidden@example.com'), false);
    assert.equal(offer.note.includes('111'), false);

    const customerToken = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.CUSTOMER_OFFERS,
      request_id: request.id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    const listed = await listCustomerOffers(env, customerToken);
    assert.equal(listed.offers.length, 1);

    const accepted = await acceptCustomerOffer(env, customerToken, offer.id);
    assert.equal(accepted.ok, true);
    assert.equal(accepted.gated, true);
    const held = await env.DB.prepare(`SELECT status FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(held.status, 'awaiting_subscription');
    const req = await env.DB.prepare(`SELECT status FROM requests WHERE id = ?`).bind(request.id).first();
    assert.notEqual(req.status, 'accepted');

    await env.DB.prepare(`UPDATE partners SET status = 'active', subscription_status = 'tier1_29chf' WHERE id = ?`).bind(partner.id).run();
    const fresh = await env.DB.prepare(`SELECT * FROM partners WHERE id = ?`).bind(partner.id).first();
    const completed = await completePendingDealsForPartner(env, fresh);
    assert.equal(completed.completed, 1);
    const deal = await env.DB.prepare(`SELECT status FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(deal.status, 'completed');
  });

  it('notifies after 1 hour, closes after 24 hours, and ignores the old 6h escalation', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const hourAgo = new Date(Date.now() - 61 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const request = await seedRequest(env.DB, {
      tracking_id: '10024',
      matching_mode: 'offerten',
      created_at: hourAgo
    });
    await evaluateRequestDeadlines(env, request, { notify: true });
    const afterHour = await env.DB.prepare(`SELECT still_searching_notified_at, status FROM requests WHERE id = ?`).bind(request.id).first();
    assert.ok(afterHour.still_searching_notified_at);

    await env.DB.prepare(`UPDATE requests SET created_at = ? WHERE id = ?`)
      .bind(new Date(Date.now() - 25 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), request.id)
      .run();
    const aged = await env.DB.prepare(`SELECT * FROM requests WHERE id = ?`).bind(request.id).first();
    await runMatchingTimers(env, { now: Date.now() });
    const closed = await env.DB.prepare(`SELECT status, search_closed_at FROM requests WHERE id = ?`).bind(aged.id).first();
    assert.equal(closed.status, 'closed');
    assert.ok(closed.search_closed_at);
  });

  it('rejects a token with the wrong purpose and keeps legacy accept tokens working', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'legacy-partner',
      company_name: 'Legacy Partner',
      email: 'legacy@example.com',
      postal_code: '3427',
      city: 'Utzenstorf',
      sector: 'K'
    });
    const legacy = await seedRequest(env.DB, {
      tracking_id: '10025',
      matching_mode: '',
      sector: 'K',
      description: 'Need a website for the workshop'
    });
    await env.DB.prepare(`UPDATE requests SET matching_mode = NULL WHERE id = ?`).bind(legacy.id).run();
    const loaded = await env.DB.prepare(`SELECT * FROM requests WHERE id = ?`).bind(legacy.id).first();
    const matched = await runGeoMatch(env, loaded, { notify: true });
    assert.equal(matched.matched, 1);
    const legacyToken = tokenFromMail(0);
    const verified = await verifyMatchToken(env.MATCH_TOKEN_SECRET, legacyToken);
    assert.equal(verified.ok, true);
    assert.equal(verified.payload.purpose, '');
    const accepted = await acceptMatchToken(env, legacyToken);
    assert.equal(accepted.status, 200);

    const offerToken = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.OFFER,
      match_id: 1,
      request_id: legacy.id,
      partner_id: 1,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    const wrong = await acceptMatchToken(env, offerToken);
    assert.equal(wrong.status, 401);
    const offerWrong = await submitOffer(env, legacyToken, { price_chf: 100 });
    assert.equal(offerWrong.ok, false);
  });

  it('keeps hourly cron on the old body and offsets matching timers', () => {
    const worker = readFileSync(new URL('../workers/cron/index.js', import.meta.url), 'utf8');
    const wrangler = readFileSync(new URL('../workers/cron/wrangler.toml', import.meta.url), 'utf8');
    assert.match(worker, /\{ dry_run: false \}/);
    assert.equal(worker.includes('weekly_digest'), false);
    assert.match(wrangler, /1-59\/5 \* \* \* \*/);
  });

  it('does not force weekly digests when the hourly body has no tasks', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const result = await runCronTasks(env, { dry_run: true });
    assert.equal(result.tasks.weekly_digest.skipped, true);
    assert.equal(Boolean(result.tasks.matching_timers), false);
  });

  it('returns 409 to the losing Sofortauftrag caller and hides winner contacts', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'winner-elektro',
      company_name: 'Winner Elektro',
      email: 'winner@example.com',
      postal_code: '3427',
      city: 'Utzenstorf',
      professions: '["elektroinstallateur-efz"]'
    });
    await seedPartner(env.DB, {
      slug: 'loser-elektro',
      company_name: 'Loser Elektro',
      email: 'loser@example.com',
      postal_code: '3400',
      city: 'Burgdorf',
      professions: '["elektroinstallateur-efz"]'
    });
    const request = await seedRequest(env.DB, {
      tracking_id: '10031',
      matching_mode: 'sofortauftrag',
      profession: 'elektroinstallateur-efz'
    });
    await runGeoMatch(env, request, { notify: true });
    const first = await acceptSofortMatch(env, tokenFromMail(0));
    const second = await acceptSofortMatch(env, tokenFromMail(1));
    assert.equal(first.ok, true);
    assert.equal(second.ok, false);
    assert.equal(second.status, 409);
    assert.equal(JSON.stringify(second).includes('lara@example.com'), false);
    const deals = await env.DB.prepare(`SELECT COUNT(*) AS total FROM deals WHERE request_id = ? AND status IN ('completed','awaiting_subscription','awaiting_commission')`).bind(request.id).first();
    assert.equal(Number(deals.total), 1);
  });

  it('rejects acceptance from a suspended partner', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const partner = await seedPartner(env.DB, {
      slug: 'suspended-elektro',
      company_name: 'Suspended Elektro',
      email: 'suspended@example.com',
      postal_code: '3427',
      city: 'Utzenstorf'
    });
    const request = await seedRequest(env.DB, { tracking_id: '10032', matching_mode: 'sofortauftrag' });
    await runGeoMatch(env, request, { notify: true });
    await env.DB.prepare(`UPDATE partners SET suspended_until = ? WHERE id = ?`)
      .bind(new Date(Date.now() + 86400000).toISOString(), partner.id)
      .run();
    const accepted = await acceptSofortMatch(env, tokenFromMail(0));
    assert.equal(accepted.ok, false);
    assert.equal(accepted.status, 403);
  });

  it('does not treat empty city or canton as a match and falls back to sameServiceRegion', () => {
    const request = { postal_code: '3427', city: 'Utzenstorf', canton: 'BE', country: 'CH' };
    assert.equal(withinRadius({ city: '', canton: '', postal_code: '', country: 'CH' }, request, 25), false);
    assert.equal(withinRadius({ city: 'Utzenstorf', canton: 'BE', postal_code: '3427', country: 'DE' }, request, 25), false);
    assert.equal(withinRadius({ city: 'Lyssach', canton: 'BE', postal_code: '3421', country: 'CH' }, request, 50), true);
  });

  it('defaults instant requests to Sofortauftrag and keeps herzensprojekt on the legacy path', () => {
    const instant = validateInstantRequest({
      customer_name: 'Lara Muster',
      customer_email: 'lara@example.com',
      description: 'Sofortige Hilfe bei tropfendem Wasserhahn'
    });
    assert.equal(instant.ok, true);
    assert.equal(instant.record.matching_mode, 'sofortauftrag');
    const heart = validateIntake({
      form_type: 'herzensprojekt',
      customer_name: 'Lara Muster',
      customer_email: 'lara@example.com',
      description: 'Familienhilfe in Utzenstorf bitte'
    }, { requireSector: false, requireLocation: false });
    assert.equal(heart.ok, true);
    assert.equal(heart.record.form_type, 'herzensprojekt');
    assert.equal(heart.record.matching_mode, '');
    const homepage = validateIntake({
      form_type: 'anfrage',
      type: 'request',
      sector: 'F',
      postal_code: '3427',
      city: 'Utzenstorf',
      customer_name: 'Lara Muster',
      customer_email: 'lara@example.com',
      description: 'Steckdose in der Küche ersetzen'
    });
    assert.equal(homepage.record.form_type, 'anfrage');
    assert.equal(homepage.record.matching_mode, 'offerten');
  });
});
