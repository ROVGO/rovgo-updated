import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { processStripeEvent } from '../functions/_lib/billing.js';
import { applyCommissionSession, expireCommissionDeals } from '../functions/_lib/commission.js';
import { ensureSchema } from '../functions/_lib/db.js';
import { commissionMinorFromBasis, dealBasis, majorToMinor } from '../functions/_lib/earning-models.js';
import { runGeoMatch } from '../functions/_lib/matching.js';
import {
  acceptCustomerOffer,
  acceptSofortMatch,
  listCustomerOffers,
  submitOffer
} from '../functions/_lib/matching-standard.js';
import { mintMatchToken, TOKEN_PURPOSES } from '../functions/_lib/match-token.js';
import { onRequestPost as setCommissionRate } from '../functions/api/v1/admin/commission-rate.js';
import { createEnv } from './d1-mock.js';

const sessions = new Map();
let sessionSeq = 0;
const refunds = [];

function mockStripe() {
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href.includes('api.brevo.com')) {
      return new Response(JSON.stringify({ messageId: 'msg' }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    }
    if (href.includes('api.stripe.com/v1/checkout/sessions') && options.method === 'POST' && !href.includes('/expire')) {
      sessionSeq += 1;
      const id = `cs_test_${sessionSeq}`;
      const params = new URLSearchParams(String(options.body || ''));
      const session = {
        id,
        url: `https://checkout.stripe.com/c/pay/${id}`,
        status: 'open',
        payment_status: 'unpaid',
        amount_total: Number(params.get('line_items[0][price_data][unit_amount]') || 0),
        currency: params.get('line_items[0][price_data][currency]') || 'chf',
        client_reference_id: params.get('client_reference_id'),
        metadata: {
          rovgo_kind: params.get('metadata[rovgo_kind]'),
          deal_id: params.get('metadata[deal_id]'),
          side: params.get('metadata[side]')
        },
        payment_intent: `pi_${id}`
      };
      sessions.set(id, session);
      return new Response(JSON.stringify(session), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (href.includes('/expire')) {
      const id = decodeURIComponent(href.split('/checkout/sessions/')[1].replace('/expire', ''));
      const session = sessions.get(id);
      if (session) session.status = 'expired';
      return new Response(JSON.stringify(session || { id }), { status: 200 });
    }
    const retrieve = href.match(/checkout\/sessions\/([^/?]+)/);
    if (retrieve) {
      const session = sessions.get(decodeURIComponent(retrieve[1])) || { id: retrieve[1], payment_status: 'unpaid' };
      return new Response(JSON.stringify(session), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (href.includes('api.stripe.com/v1/refunds')) {
      refunds.push(String(options.body || ''));
      if (globalThis.__refundFail) {
        return new Response(JSON.stringify({ error: { message: 'refund failed' } }), { status: 500 });
      }
      return new Response(JSON.stringify({ id: `re_${refunds.length}`, status: 'succeeded' }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  };
}

beforeEach(() => {
  sessions.clear();
  refunds.length = 0;
  sessionSeq = 0;
  mockStripe();
});

afterEach(() => {
  delete globalThis.fetch;
});

async function seedPartner(db, partner) {
  await db.prepare(
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
      tier, status, subscription_status, professions, receive_requests, earning_model, banned
    ) VALUES (?, ?, ?, ?, '', ?, '3427', 'Utzenstorf', 'BE', 'CH', ?, ?, ?, '["elektroinstallateur-efz"]', ?, ?, 0)`
  ).bind(
    partner.slug,
    partner.company_name,
    partner.company_name,
    partner.email,
    partner.sector || 'F',
    partner.tier || 'free',
    partner.status || 'pending',
    partner.subscription_status || 'free',
    partner.receive_requests ? 1 : 0,
    partner.earning_model || 'subscription'
  ).run();
  return db.prepare(`SELECT * FROM partners WHERE email = ?`).bind(partner.email).first();
}

async function seedRequest(db, request) {
  await db.prepare(
    `INSERT INTO requests (
      tracking_id, form_type, sector, postal_code, city, canton, country, customer_name, customer_email,
      customer_phone, language, description, source, status, matching_mode, profession, recurrence, remote_service
    ) VALUES (?, 'anfrage', ?, '3427', 'Utzenstorf', 'BE', 'CH', 'Lara Muster', ?, '', 'de', 'Steckdose ersetzen', 'test', 'received', ?, 'elektroinstallateur-efz', ?, 0)`
  ).bind(
    request.tracking_id,
    request.sector || 'F',
    request.customer_email || 'kunde@example.com',
    request.matching_mode || 'offerten',
    request.recurrence || 'once'
  ).run();
  return db.prepare(`SELECT * FROM requests WHERE tracking_id = ?`).bind(request.tracking_id).first();
}

function markPaid(sessionId) {
  const session = sessions.get(sessionId);
  session.status = 'complete';
  session.payment_status = 'paid';
  session.currency = session.currency || 'chf';
  return session;
}

describe('commission fees', () => {
  it('computes 5% with an 8 CHF minimum and no maximum', () => {
    assert.equal(commissionMinorFromBasis(majorToMinor(40)), 800);
    assert.equal(commissionMinorFromBasis(majorToMinor(200)), 1000);
    assert.equal(commissionMinorFromBasis(majorToMinor(10000)), 50000);
    const weekly = dealBasis({ price_chf: 120, price_basis: 'weekly' }, { recurrence: 'weekly' });
    assert.equal(weekly.amount_chf, 120);
    assert.equal(weekly.note, '1 week');
    const hourly = dealBasis({ price_chf: 50, price_basis: 'hourly', estimated_hours: 3 }, { recurrence: 'hourly' });
    assert.equal(hourly.amount_chf, 150);
  });

  it('holds contacts until both commission sides pay, then completes', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'comm-elektro',
      company_name: 'Comm Elektro',
      email: 'comm@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const request = await seedRequest(env.DB, { tracking_id: '11001', matching_mode: 'offerten' });
    const matched = await runGeoMatch(env, request, { notify: false });
    assert.equal(matched.matched, 1);
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.OFFER,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    const submitted = await submitOffer(env, token, { price_chf: 200, price_kind: 'fixed', price_basis: 'once' });
    assert.equal(submitted.ok, true);
    const offer = await env.DB.prepare(`SELECT * FROM offers WHERE request_id = ?`).bind(request.id).first();
    const customerToken = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.CUSTOMER_OFFERS,
      request_id: request.id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    const listed = await listCustomerOffers(env, customerToken);
    assert.match(listed.offers[0].fee_preview, /CHF 10.00/);
    const accepted = await acceptCustomerOffer(env, customerToken, offer.id);
    assert.equal(accepted.ok, true);
    assert.equal(accepted.commission, true);
    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(deal.status, 'awaiting_commission');
    assert.equal(deal.customer_fee_minor, 1000);
    assert.equal(deal.partner_fee_minor, 1000);
    const requestAfter = await env.DB.prepare(`SELECT status FROM requests WHERE id = ?`).bind(request.id).first();
    assert.notEqual(requestAfter.status, 'accepted');

    const { createCommissionCheckout } = await import('../functions/_lib/commission.js');
    const customerCheckout = await createCommissionCheckout(env, deal, 'customer', 'tok');
    const partnerCheckout = await createCommissionCheckout(env, deal, 'partner', 'tok');
    const paidCustomer = markPaid(customerCheckout.session_id);
    await applyCommissionSession(env, paidCustomer, 'evt_c1');
    let fresh = await env.DB.prepare(`SELECT * FROM deals WHERE id = ?`).bind(deal.id).first();
    assert.equal(fresh.status, 'awaiting_commission');
    const paidPartner = markPaid(partnerCheckout.session_id);
    await applyCommissionSession(env, paidPartner, 'evt_p1');
    fresh = await env.DB.prepare(`SELECT * FROM deals WHERE id = ?`).bind(deal.id).first();
    assert.equal(fresh.status, 'completed');
  });

  it('charges only the non-subscriber side and honours a custom partner rate', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(env.DB);
    const partner = await seedPartner(env.DB, {
      slug: 'sub-elektro',
      company_name: 'Sub Elektro',
      email: 'sub@example.com',
      tier: 'tier1_29chf',
      status: 'active',
      subscription_status: 'tier1_29chf',
      earning_model: 'subscription'
    });
    await env.DB.prepare(`UPDATE partners SET commission_rate_percent = 5 WHERE id = ?`).bind(partner.id).run();
    const request = await seedRequest(env.DB, { tracking_id: '11002', matching_mode: 'sofortauftrag' });
    await runGeoMatch(env, request, { notify: false });
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    const accepted = await acceptSofortMatch(env, token, { price_chf: 200 });
    assert.equal(accepted.ok, true);
    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(deal.status, 'awaiting_commission');
    assert.equal(deal.partner_fee_minor, 0);
    assert.equal(deal.customer_fee_minor, 1000);
  });

  it('keeps health deals on the subscription path and refunds unpaid timeouts', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'health-comm',
      company_name: 'Health Comm',
      email: 'health@example.com',
      sector: 'R',
      earning_model: 'commission',
      receive_requests: 1,
      status: 'active',
      tier: 'tier1_29chf',
      subscription_status: 'tier1_29chf'
    });
    const request = await seedRequest(env.DB, { tracking_id: '11003', matching_mode: 'sofortauftrag', sector: 'R' });
    await runGeoMatch(env, request, { notify: false });
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    const accepted = await acceptSofortMatch(env, token, { price_chf: 200 });
    assert.equal(accepted.completed, true);
    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(deal.status, 'completed');
    assert.equal(Number(deal.customer_fee_minor || 0), 0);
  });

  it('does not activate a subscription for a CHF 29 commission payment and refunds late duplicates', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'late-elektro',
      company_name: 'Late Elektro',
      email: 'late@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const request = await seedRequest(env.DB, { tracking_id: '11004', matching_mode: 'sofortauftrag' });
    await runGeoMatch(env, request, { notify: false });
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    await acceptSofortMatch(env, token, { price_chf: 580 });
    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(deal.customer_fee_minor, 2900);
    const { createCommissionCheckout } = await import('../functions/_lib/commission.js');
    const checkout = await createCommissionCheckout(env, deal, 'customer', 'tok');
    const session = markPaid(checkout.session_id);
    const paid = await processStripeEvent(env, {
      id: 'evt_comm_29',
      type: 'checkout.session.completed',
      data: { object: session }
    });
    assert.equal(paid.ok, true);
    const partner = await env.DB.prepare(`SELECT subscription_status, tier FROM partners WHERE email = ?`).bind('kunde@example.com').first();
    assert.equal(partner, null);
    const lateDeal = await env.DB.prepare(`SELECT * FROM deals WHERE id = ?`).bind(deal.id).first();
    await env.DB.prepare(`UPDATE deals SET commission_deadline = ? WHERE id = ?`)
      .bind('2020-01-01 00:00:00', deal.id)
      .run();
    await expireCommissionDeals(env, { now: Date.now() });
    const cancelled = await env.DB.prepare(`SELECT status FROM deals WHERE id = ?`).bind(deal.id).first();
    assert.equal(cancelled.status, 'cancelled');
    const again = await applyCommissionSession(env, session, 'evt_comm_late');
    assert.equal(again.duplicate, true);
    assert.notEqual(again.refunded, true);
    assert.ok(refunds.length >= 1);
    const dup = await processStripeEvent(env, {
      id: 'evt_comm_29',
      type: 'checkout.session.completed',
      data: { object: session }
    });
    assert.equal(dup.duplicate, true);
    void lateDeal;
  });

  it('skips new commission without STRIPE_SECRET_KEY and keeps pending commission deals fail-closed', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'nokey-elektro',
      company_name: 'No Key',
      email: 'nokey@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const request = await seedRequest(env.DB, { tracking_id: '11005', matching_mode: 'sofortauftrag' });
    await runGeoMatch(env, request, { notify: false });
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    const accepted = await acceptSofortMatch(env, token, { price_chf: 200 });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.gated, true);
    const gated = await env.DB.prepare(`SELECT status FROM deals WHERE request_id = ?`).bind(request.id).first();
    assert.equal(gated.status, 'awaiting_subscription');

    const keyed = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(keyed.DB);
    await seedPartner(keyed.DB, {
      slug: 'pending-elektro',
      company_name: 'Pending Elektro',
      email: 'pending@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const pendingRequest = await seedRequest(keyed.DB, { tracking_id: '11015', matching_mode: 'sofortauftrag' });
    await runGeoMatch(keyed, pendingRequest, { notify: false });
    const pendingMatch = await keyed.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(pendingRequest.id).first();
    const pendingToken = await mintMatchToken(keyed.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: pendingMatch.id,
      request_id: pendingRequest.id,
      partner_id: pendingMatch.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await keyed.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(pendingToken), pendingMatch.id)
      .run();
    await acceptSofortMatch(keyed, pendingToken, { price_chf: 200 });
    const pendingDeal = await keyed.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(pendingRequest.id).first();
    assert.equal(pendingDeal.status, 'awaiting_commission');
    delete keyed.STRIPE_SECRET_KEY;
    const { createCommissionCheckout } = await import('../functions/_lib/commission.js');
    const checkout = await createCommissionCheckout(keyed, pendingDeal, 'customer', 'tok');
    assert.equal(checkout.ok, false);
    const stillPending = await keyed.DB.prepare(`SELECT status FROM deals WHERE id = ?`).bind(pendingDeal.id).first();
    assert.equal(stillPending.status, 'awaiting_commission');

    const adminEnv = createEnv({ OUTREACH_ADMIN_KEY: 'admin-secret', STRIPE_SECRET_KEY: 'sk_test' });
    await ensureSchema(adminEnv.DB);
    const partner = await seedPartner(adminEnv.DB, {
      slug: 'rate-elektro',
      company_name: 'Rate Elektro',
      email: 'rate@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const response = await setCommissionRate({
      env: adminEnv,
      request: new Request('https://rovgo.ch/api/v1/admin/commission-rate', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-secret', 'Content-Type': 'application/json' },
        body: JSON.stringify({ partner_id: partner.id, rate_percent: 4 })
      })
    });
    assert.equal(response.status, 200);
    const fresh = await adminEnv.DB.prepare(`SELECT commission_rate_percent FROM partners WHERE id = ?`).bind(partner.id).first();
    assert.equal(Number(fresh.commission_rate_percent), 4);
  });

  it('locks a partner model for 30 days', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const partner = await seedPartner(env.DB, {
      slug: 'lock-elektro',
      company_name: 'Lock Elektro',
      email: 'lock@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const { setPartnerEarningModel } = await import('../functions/_lib/commission.js');
    const first = await setPartnerEarningModel(env, { ...partner, earning_model: 'subscription' }, 'commission');
    assert.equal(first.ok, true);
    const locked = await env.DB.prepare(`SELECT * FROM partners WHERE id = ?`).bind(partner.id).first();
    const second = await setPartnerEarningModel(env, locked, 'subscription');
    assert.equal(second.ok, false);
    assert.equal(second.error, 'model_locked');
    const same = await setPartnerEarningModel(env, locked, 'commission');
    assert.equal(same.ok, true);
    assert.equal(same.unchanged, true);
    const after = await env.DB.prepare(`SELECT earning_model_until, receive_requests FROM partners WHERE id = ?`).bind(partner.id).first();
    assert.equal(after.earning_model_until, locked.earning_model_until);
  });

  it('does not refund an accepted session after lazy completion or webhook redelivery', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'lazy-elektro',
      company_name: 'Lazy Elektro',
      email: 'lazy@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const request = await seedRequest(env.DB, { tracking_id: '11006', matching_mode: 'sofortauftrag' });
    await runGeoMatch(env, request, { notify: false });
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    await acceptSofortMatch(env, token, { price_chf: 200 });
    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    const { createCommissionCheckout, lazyVerifyDealSessions } = await import('../functions/_lib/commission.js');
    const customerCheckout = await createCommissionCheckout(env, deal, 'customer', 'tok');
    const partnerDeal = await env.DB.prepare(`SELECT * FROM deals WHERE id = ?`).bind(deal.id).first();
    const partnerCheckout = await createCommissionCheckout(env, partnerDeal, 'partner', 'tok');
    markPaid(customerCheckout.session_id);
    markPaid(partnerCheckout.session_id);
    const fresh = await env.DB.prepare(`SELECT * FROM deals WHERE id = ?`).bind(deal.id).first();
    await lazyVerifyDealSessions(env, fresh);
    const completed = await env.DB.prepare(`SELECT status FROM deals WHERE id = ?`).bind(deal.id).first();
    assert.equal(completed.status, 'completed');
    const before = refunds.length;
    const webhook = await applyCommissionSession(env, sessions.get(customerCheckout.session_id), 'evt_after_lazy');
    assert.equal(webhook.duplicate, true);
    assert.notEqual(webhook.refunded, true);
    assert.equal(refunds.length, before);
    const still = await env.DB.prepare(`SELECT status FROM deals WHERE id = ?`).bind(deal.id).first();
    assert.equal(still.status, 'completed');
  });

  it('requires paid status, CHF currency, exact amount, and commission metadata', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'strict-elektro',
      company_name: 'Strict Elektro',
      email: 'strict@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const request = await seedRequest(env.DB, { tracking_id: '11007', matching_mode: 'sofortauftrag' });
    await runGeoMatch(env, request, { notify: false });
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    await acceptSofortMatch(env, token, { price_chf: 200 });
    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    const unpaid = await applyCommissionSession(env, {
      id: 'cs_unpaid',
      status: 'complete',
      payment_status: 'unpaid',
      amount_total: deal.customer_fee_minor,
      currency: 'chf',
      metadata: { rovgo_kind: 'commission', deal_id: String(deal.id), side: 'customer' }
    }, 'evt_unpaid');
    assert.equal(unpaid.unpaid, true);
    const ignored = await applyCommissionSession(env, {
      id: 'cs_ref',
      payment_status: 'paid',
      amount_total: deal.customer_fee_minor,
      currency: 'chf',
      client_reference_id: `commission:${deal.id}:customer`,
      metadata: {}
    }, 'evt_ref');
    assert.equal(ignored.ignored, true);
    sessions.set('cs_eur', {
      id: 'cs_eur',
      payment_status: 'paid',
      amount_total: deal.customer_fee_minor,
      currency: 'eur',
      payment_intent: 'pi_eur',
      metadata: { rovgo_kind: 'commission', deal_id: String(deal.id), side: 'customer' }
    });
    const mismatch = await applyCommissionSession(env, sessions.get('cs_eur'), 'evt_eur');
    assert.equal(mismatch.reason, 'currency');
    const after = await env.DB.prepare(`SELECT customer_paid, status FROM deals WHERE id = ?`).bind(deal.id).first();
    assert.equal(Number(after.customer_paid || 0), 0);
    assert.equal(after.status, 'awaiting_commission');
  });

  it('records a failed timeout refund and retries it later', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_commission' });
    await ensureSchema(env.DB);
    await seedPartner(env.DB, {
      slug: 'retry-elektro',
      company_name: 'Retry Elektro',
      email: 'retry@example.com',
      earning_model: 'commission',
      receive_requests: 1
    });
    const request = await seedRequest(env.DB, { tracking_id: '11008', matching_mode: 'sofortauftrag' });
    await runGeoMatch(env, request, { notify: false });
    const match = await env.DB.prepare(`SELECT * FROM matches WHERE request_id = ?`).bind(request.id).first();
    const token = await mintMatchToken(env.MATCH_TOKEN_SECRET, {
      purpose: TOKEN_PURPOSES.ACCEPT,
      match_id: match.id,
      request_id: request.id,
      partner_id: match.partner_id,
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    await env.DB.prepare(`UPDATE matches SET token_hash = ? WHERE id = ?`)
      .bind(await (await import('../functions/_lib/match-token.js')).hashMatchToken(token), match.id)
      .run();
    await acceptSofortMatch(env, token, { price_chf: 200 });
    const deal = await env.DB.prepare(`SELECT * FROM deals WHERE request_id = ?`).bind(request.id).first();
    const { createCommissionCheckout } = await import('../functions/_lib/commission.js');
    const checkout = await createCommissionCheckout(env, deal, 'customer', 'tok');
    await applyCommissionSession(env, markPaid(checkout.session_id), 'evt_retry_pay');
    await env.DB.prepare(`UPDATE deals SET commission_deadline = ? WHERE id = ?`)
      .bind('2020-01-01 00:00:00', deal.id)
      .run();
    globalThis.__refundFail = true;
    await expireCommissionDeals(env, { now: Date.now() });
    const pending = await env.DB.prepare(`SELECT status FROM commission_payments WHERE stripe_session_id = ?`).bind(checkout.session_id).first();
    assert.equal(pending.status, 'refund_pending');
    globalThis.__refundFail = false;
    await expireCommissionDeals(env, { now: Date.now() });
    const refunded = await env.DB.prepare(`SELECT status FROM commission_payments WHERE stripe_session_id = ?`).bind(checkout.session_id).first();
    assert.equal(refunded.status, 'refunded');
  });

  it('does not reset the lock when the portal saves the same model', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const partner = await seedPartner(env.DB, {
      slug: 'same-elektro',
      company_name: 'Same Elektro',
      email: 'same@example.com',
      earning_model: 'subscription',
      receive_requests: 0
    });
    const { setPartnerEarningModel } = await import('../functions/_lib/commission.js');
    await setPartnerEarningModel(env, partner, 'commission');
    const locked = await env.DB.prepare(`SELECT * FROM partners WHERE id = ?`).bind(partner.id).first();
    await env.DB.prepare(`UPDATE partners SET receive_requests = 0 WHERE id = ?`).bind(partner.id).run();
    const again = await setPartnerEarningModel(env, { ...locked, receive_requests: 0 }, 'commission');
    assert.equal(again.unchanged, true);
    const fresh = await env.DB.prepare(`SELECT earning_model_until, receive_requests FROM partners WHERE id = ?`).bind(partner.id).first();
    assert.equal(fresh.earning_model_until, locked.earning_model_until);
    assert.equal(Number(fresh.receive_requests), 0);
  });

  it('rejects commission registration in subscription-only sectors and keeps an existing model on re-register', async () => {
    const { validateProviderRegistration, registerProvider } = await import('../functions/_lib/providers.js');
    const health = validateProviderRegistration({
      company_name: 'Health AG',
      email: 'health-reg@example.com',
      phone: '+41791234567',
      sector: 'R',
      postal_code: '8000',
      city: 'Zuerich',
      consent: true,
      earning_model: 'commission'
    });
    assert.equal(health.ok, false);
    assert.ok(health.errors.includes('earning_model'));

    const env = createEnv();
    await ensureSchema(env.DB);
    const first = await registerProvider(env, {
      company_name: 'Reg Elektro',
      email: 'reg@example.com',
      phone: '+41791234567',
      sector: 'F',
      postal_code: '3427',
      city: 'Utzenstorf',
      consent: true,
      earning_model: 'commission'
    });
    assert.equal(first.status, 201);
    const created = await env.DB.prepare(`SELECT earning_model, earning_model_until FROM partners WHERE email = ?`).bind('reg@example.com').first();
    assert.equal(created.earning_model, 'commission');
    const again = await registerProvider(env, {
      company_name: 'Reg Elektro',
      email: 'reg@example.com',
      phone: '+41791234567',
      sector: 'F',
      postal_code: '3427',
      city: 'Utzenstorf',
      consent: true,
      earning_model: 'subscription'
    });
    assert.equal(again.status, 200);
    const kept = await env.DB.prepare(`SELECT earning_model, earning_model_until FROM partners WHERE email = ?`).bind('reg@example.com').first();
    assert.equal(kept.earning_model, 'commission');
    assert.equal(kept.earning_model_until, created.earning_model_until);
  });
});
