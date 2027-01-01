import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import {
  expireLeadUnlock,
  getLeadForPartner,
  startLeadOtp,
  startLeadUnlockCheckout,
  startVip499Checkout,
  verifyLeadOtp
} from '../functions/_lib/paid-leads.js';
import { processStripeEvent } from '../functions/_lib/billing.js';
import { ensureSchemaForEnv } from '../functions/_lib/db.js';
import { affiliateStats } from '../functions/_lib/affiliate.js';
import { lookupRequestStatus } from '../functions/_lib/request-status.js';
import { onRequestPost as sendEmailPost } from '../functions/api/send-email.js';
import { onRequestPost as matchPost } from '../functions/api/v1/match.js';
import { createEnv } from './d1-mock.js';

let env;
let emails;
let checkoutNumber;
let originalFetch;

beforeEach(async () => {
  emails = [];
  checkoutNumber = 0;
  originalFetch = globalThis.fetch;
  env = createEnv({
    LEAD_ENCRYPTION_KEY: '11'.repeat(32),
    LEAD_OTP_SECRET: 'test-lead-otp-secret',
    LEAD_UNLOCK_PRICE_CHF: '19',
    STRIPE_SECRET_KEY: 'sk_test_leads'
  });
  await ensureSchemaForEnv(env);
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('api.brevo.com')) {
      emails.push(JSON.parse(options.body || '{}'));
      return new Response(JSON.stringify({ messageId: `email_${emails.length}` }), { status: 201 });
    }
    if (String(url).includes('api.stripe.com/v1/checkout/sessions')) {
      checkoutNumber += 1;
      return new Response(JSON.stringify({
        id: `cs_test_${checkoutNumber}`,
        url: `https://checkout.stripe.test/${checkoutNumber}`
      }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  };
});

afterEach(() => {
  if (originalFetch) globalThis.fetch = originalFetch;
  else delete globalThis.fetch;
});

async function seedPartner(id, options = {}) {
  await env.DB.prepare(
    `INSERT INTO partners (
      id, slug, company_name, contact_name, email, phone, sector, city, country,
      tier, status, subscription_status, banned
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CH', 'tier1_29chf', 'active', 'tier1_29chf', 0)`
  ).bind(
    id,
    `partner-${id}`,
    options.company_name || `Company ${id}`,
    `Contact ${id}`,
    options.email || `company${id}@example.com`,
    '',
    options.sector || 'IT',
    options.city || 'Zurich'
  ).run();
  return {
    id,
    slug: `partner-${id}`,
    company_name: options.company_name || `Company ${id}`,
    email: options.email || `company${id}@example.com`,
    sector: options.sector || 'IT',
    city: options.city || 'Zurich',
    country: 'CH',
    tier: 'tier1_29chf',
    subscription_status: 'tier1_29chf',
    status: 'active',
    banned: 0
  };
}

async function createVerifiedLead(partners = []) {
  for (const partner of partners) await seedPartner(partner.id, partner);
  const started = await startLeadOtp(env, {
    description: 'Please contact Sam Example at sam@example.com about IT consulting. Call +41 79 123 45 67.',
    sector: 'IT',
    city: 'Zurich',
    postal_code: '8001',
    customer_name: 'Sam Example',
    customer_email: 'sam@example.com',
    customer_phone: '+41 79 123 45 67',
    language: 'en',
    budget_range: 'CHF 1,000–2,000'
  });
  assert.equal(started.ok, true);
  const otpEmail = emails.find((email) => email.to && email.to[0].email === 'sam@example.com');
  assert.ok(otpEmail);
  const code = otpEmail.textContent.match(/code is (\d{6})/)[1];
  const verified = await verifyLeadOtp(env, started.challenge_id, code);
  assert.equal(verified.ok, true);
  return { verified, challengeId: started.challenge_id, code };
}

describe('paid lead requests', () => {
  it('attributes only OTP-verified requests to the referring partner', async () => {
    const partner = await seedPartner(1);
    await env.DB.prepare("UPDATE partners SET referral_code = 'PARTNER1' WHERE id = 1").run();
    partner.referral_code = 'PARTNER1';
    const started = await startLeadOtp(env, {
      description: 'IT support in Zurich', sector: 'IT', city: 'Zurich',
      customer_name: 'Sam Example', customer_email: 'sam@example.com', referred_by: 'PARTNER1', language: 'en'
    });
    assert.equal(started.ok, true);
    assert.equal((await affiliateStats(env, partner)).verified_requests, 0);
    const code = emails[0].textContent.match(/code is (\d{6})/)[1];
    const verified = await verifyLeadOtp(env, started.challenge_id, code);
    assert.equal(verified.ok, true);
    assert.equal((await affiliateStats(env, partner)).verified_requests, 1);
    assert.equal((await verifyLeadOtp(env, started.challenge_id, code)).ok, true);
    assert.equal((await affiliateStats(env, partner)).verified_requests, 1);
  });

  it('gates legacy request intake through OTP and rate-limits verification attempts', async () => {
    const response = await sendEmailPost({
      request: new Request('https://rovgo.ch/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          form_type: 'booking',
          description: 'Need a local IT support company in Zurich.',
          sector: 'IT',
          city: 'Zurich',
          customer_name: 'Sam Example',
          customer_email: 'sam@example.com',
          customer_phone: '+41 79 123 45 67'
        })
      }),
      env
    });
    const started = await response.json();
    assert.equal(response.status, 200);
    assert.equal(started.status, 'OTP_SENT');
    assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS count FROM requests`).first()).count, 0);
    assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS count FROM paid_leads`).first()).count, 0);

    const otpEmail = emails.find((email) => email.to && email.to[0].email === 'sam@example.com');
    const code = otpEmail.textContent.match(/code is (\d{6})/)[1];
    const wrongCode = code === '000000' ? '000001' : '000000';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const rejected = await verifyLeadOtp(env, started.challenge_id, wrongCode);
      assert.equal(rejected.ok, false);
    }
    const locked = await verifyLeadOtp(env, started.challenge_id, code);
    assert.equal(locked.ok, false);
  });

  it('does not let the direct matching endpoint bypass OTP', async () => {
    const response = await matchPost({
      request: new Request('https://rovgo.ch/api/v1/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Need a local IT support company in Zurich.',
          sector: 'IT',
          city: 'Zurich',
          customer_name: 'Sam Example',
          customer_email: 'sam@example.com'
        })
      }),
      env
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.status, 'OTP_SENT');
    assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS count FROM requests`).first()).count, 0);
    assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS count FROM paid_leads`).first()).count, 0);
  });

  it('keeps requests hidden until OTP verification and stores customer identity encrypted', async () => {
    const partner = await seedPartner(1);
    const started = await startLeadOtp(env, {
      description: 'Please contact Sam Example at sam@example.com about IT consulting. Call +41 79 123 45 67.',
      sector: 'IT',
      city: 'Zurich',
      postal_code: '8001',
      customer_name: 'Sam Example',
      customer_email: 'sam@example.com',
      customer_phone: '+41 79 123 45 67',
      language: 'en',
      budget_range: 'CHF 1,000–2,000'
    });
    assert.equal(started.ok, true);
    assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS count FROM paid_leads`).first()).count, 0);
    assert.equal(emails.some((email) => email.to && email.to[0].email === partner.email), false);

    const otpEmail = emails.find((email) => email.to && email.to[0].email === 'sam@example.com');
    const code = otpEmail.textContent.match(/code is (\d{6})/)[1];
    const rejected = await verifyLeadOtp(env, started.challenge_id, '000000');
    assert.equal(rejected.ok, false);
    const verified = await verifyLeadOtp(env, started.challenge_id, code);
    assert.equal(verified.ok, true);
    assert.equal(verified.status, 'VERIFIED');
    assert.ok(emails.some((email) => email.to && email.to[0].email === partner.email));

    const lead = await env.DB.prepare(`SELECT * FROM paid_leads WHERE id = ?`).bind(verified.lead_id).first();
    assert.equal(lead.identity_enc.includes('sam@example.com'), false);
    assert.equal(lead.identity_enc.includes('Sam Example'), false);
    assert.equal(lead.public_summary.includes('sam@example.com'), false);
    assert.equal(lead.public_summary.includes('Sam Example'), false);
    assert.equal(lead.public_summary.includes('+41 79 123 45 67'), false);
    assert.equal((await env.DB.prepare(`SELECT customer_email FROM requests LIMIT 1`).first()), null);
    const preview = await getLeadForPartner(env, verified.lead_id, partner);
    assert.equal(preview.ok, true);
    assert.equal(preview.lead.contact, undefined);

    const duplicate = await verifyLeadOtp(env, started.challenge_id, code);
    assert.equal(duplicate.lead_id, verified.lead_id);
    const tracked = await lookupRequestStatus({
      tracking_number: verified.tracking_id,
      customer_email: 'sam@example.com'
    }, env);
    assert.equal(tracked.ok, true);
    assert.equal(tracked.status, 'matching');
  });

  it('atomically caps paid unlocks at three, releases expired reservations, and sends missed notices', async () => {
    const partners = [
      await seedPartner(1),
      await seedPartner(2),
      await seedPartner(3),
      await seedPartner(4)
    ];
    const { verified } = await createVerifiedLead();
    const checkoutResults = await Promise.all(partners.map(async (partner) => ({
      partner,
      result: await startLeadUnlockCheckout(env, verified.lead_id, partner)
    })));
    const accepted = checkoutResults.filter(({ result }) => result.ok);
    assert.equal(accepted.length, 3);
    assert.equal(checkoutResults.filter(({ result }) => result.status === 409).length, 1);
    assert.equal((await env.DB.prepare(`SELECT unlock_count FROM paid_leads WHERE id = ?`).bind(verified.lead_id).first()).unlock_count, 3);

    const expired = accepted[0];
    const released = await expireLeadUnlock(env, expired.result.stripe_session_id);
    assert.equal(released.released, true);
    const retry = await startLeadUnlockCheckout(env, verified.lead_id, checkoutResults.find(({ result }) => !result.ok).partner);
    assert.equal(retry.ok, true);

    const toComplete = accepted.slice(1).concat([{
      partner: checkoutResults.find(({ result }) => !result.ok).partner,
      result: retry
    }]);
    for (const item of toComplete) {
      const result = await processStripeEvent(env, {
        id: `evt_${item.partner.id}`,
        type: 'checkout.session.completed',
        data: {
          object: {
            id: item.result.stripe_session_id,
            amount_total: 1900,
            currency: 'chf',
            payment_status: 'paid',
            metadata: {
              rovgo_kind: 'lead_unlock',
              lead_id: verified.lead_id,
              partner_id: String(item.partner.id),
              expected_amount_minor: '1900'
            }
          }
        }
      });
      assert.equal(result.ok, true);
    }
    const unlocked = await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM lead_unlocks WHERE lead_id = ? AND status = 'unlocked'`
    ).bind(verified.lead_id).first();
    assert.equal(unlocked.count, 3);
    assert.ok(emails.some((email) => email.subject === 'ROVGO · This lead has been claimed'));
    const contact = await getLeadForPartner(env, verified.lead_id, toComplete[0].partner);
    assert.equal(contact.ok, true);
    assert.equal(contact.lead.contact.customer_email, 'sam@example.com');
  });

  it('limits VIP seats to three and promotes the first waitlisted company when a subscription ends', async () => {
    const partners = [];
    for (let id = 1; id <= 4; id += 1) {
      partners.push(await seedPartner(id, { sector: `sector-${id}` }));
    }
    const checkouts = await Promise.all(partners.map((partner) => startVip499Checkout(env, partner)));
    assert.equal(checkouts.filter((result) => result.ok && result.checkout_url).length, 3);
    assert.equal(checkouts[3].error, 'VIP_SLOTS_FULL_ADDED_TO_WAITLIST');
    assert.equal((await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM vip_city_slots WHERE status IN ('reserved', 'active')`
    ).first()).count, 3);

    const slots = await env.DB.prepare(`SELECT * FROM vip_city_slots ORDER BY partner_id`).all();
    for (const slot of slots.results) {
      const result = await processStripeEvent(env, {
        id: `evt_vip_${slot.partner_id}`,
        type: 'invoice.paid',
        data: {
          object: {
            id: `in_${slot.partner_id}`,
            status: 'paid',
            amount_paid: 49900,
            currency: 'chf',
            subscription: `sub_${slot.partner_id}`,
            parent: {
              subscription_details: {
                metadata: {
                  rovgo_kind: 'vip_499',
                  partner_id: String(slot.partner_id),
                  city_slug: slot.city_slug,
                  profession_id: slot.profession_id
                }
              }
            }
          }
        }
      });
      assert.equal(result.ok, true);
    }
    const released = await processStripeEvent(env, {
      id: 'evt_vip_cancel_1',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_1',
          metadata: {
            rovgo_kind: 'vip_499',
            partner_id: '1',
            city_slug: 'zurich',
            profession_id: 'IT'
          }
        }
      }
    });
    assert.equal(released.released, true);
    const promoted = await env.DB.prepare(
      `SELECT status FROM vip_city_slots WHERE partner_id = 4 AND city_slug = 'zurich' AND profession_id = 'sector-4'`
    ).first();
    assert.equal(promoted.status, 'reserved');
    assert.equal((await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM subscriptions WHERE tier = 'VIP_499' AND status = 'active'`
    ).first()).count, 2);
    assert.equal((await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM subscriptions WHERE stripe_subscription_id = 'sub_1' AND status = 'cancelled'`
    ).first()).count, 1);
    assert.equal((await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM vip_waitlist`
    ).first()).count, 0);
  });
});
