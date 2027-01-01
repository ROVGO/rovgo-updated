import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { processStripeEvent } from '../functions/_lib/billing.js';
import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import {
  collectSitemapUrls,
  parseSitemapLocs
} from '../functions/_lib/indexnow.js';
import { enforceRateLimit, MAX_REQUESTS } from '../functions/_lib/rate-limit.js';
import { subscriptionPriceForCountry } from '../functions/_lib/pricing.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestPost as indexNowPost } from '../functions/api/v1/seo/index-now.js';
import { onRequestPost as registerPost } from '../functions/api/v1/providers/register.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ADMIN_KEY = 'test-outreach-admin-key';
const originalFetch = globalThis.fetch;
const sitemapCore = readFileSync(join(ROOT, 'sitemap-core.xml'), 'utf8');
const sitemapCities = readFileSync(join(ROOT, 'sitemap-cities.xml'), 'utf8');
const sitemapLocal = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  '  <url><loc>https://rovgo.ch/reinigung-bern</loc></url>',
  '</urlset>'
].join('\n');

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

function sitemapFetchMock(options = {}) {
  const calls = [];
  const impl = async (url, init = {}) => {
    const href = String(url);
    calls.push({ href, init });
    if (href.includes('sitemap-core.xml')) {
      return new Response(sitemapCore, { status: 200, headers: { 'Content-Type': 'application/xml' } });
    }
    if (href.includes('sitemap-cities.xml')) {
      return new Response(sitemapCities, { status: 200, headers: { 'Content-Type': 'application/xml' } });
    }
    if (href.includes('sitemap-local.xml')) {
      return new Response(sitemapLocal, { status: 200, headers: { 'Content-Type': 'application/xml' } });
    }
    if (href.includes('api.indexnow.org')) {
      if (options.failIndexNow) throw new Error('blocked live indexnow');
      return new Response('{}', { status: options.indexNowStatus || 200 });
    }
    throw new Error(`unexpected fetch ${href}`);
  };
  impl.calls = calls;
  return impl;
}

function validRegistration(overrides = {}) {
  return {
    company_name: 'Utzenstorf Partner GmbH',
    email: 'New.Partner@Example.com',
    phone: '+41 79 111 22 33',
    sector: 'K',
    city: 'Utzenstorf',
    postal_code: '3427',
    consent: true,
    language: 'de',
    ...overrides
  };
}

beforeEach(() => {
  globalThis.__rovgoRateLimitStore = new Map();
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href.includes('api.brevo.com')) {
      return new Response(JSON.stringify({ messageId: 'msg_growth' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (href.includes('api.indexnow.org')) {
      return new Response('{}', { status: 200 });
    }
    if (href.includes('sitemap-core.xml')) {
      return new Response(sitemapCore, { status: 200 });
    }
    if (href.includes('sitemap-cities.xml')) {
      return new Response(sitemapCities, { status: 200 });
    }
    if (href.includes('sitemap-local.xml')) {
      return new Response(sitemapLocal, { status: 200 });
    }
    return originalFetch(url, options);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('IndexNow admin endpoint', () => {
  it('fails closed when OUTREACH_ADMIN_KEY is unset', async () => {
    const response = await indexNowPost({
      env: { OUTREACH_ADMIN_KEY: '' },
      request: jsonRequest('https://rovgo.ch/api/v1/seo/index-now', { dry_run: true }, {
        Authorization: `Bearer ${ADMIN_KEY}`
      })
    });
    assert.equal(response.status, 503);
  });

  it('rejects a missing or wrong admin key', async () => {
    const env = { OUTREACH_ADMIN_KEY: ADMIN_KEY };
    const missing = await indexNowPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/seo/index-now', { dry_run: true })
    });
    assert.equal(missing.status, 401);

    const wrong = await indexNowPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/seo/index-now', { dry_run: true }, {
        Authorization: 'Bearer wrong-key'
      })
    });
    assert.equal(wrong.status, 401);
  });

  it('never accepts the admin key in the query string', async () => {
    const response = await indexNowPost({
      env: { OUTREACH_ADMIN_KEY: ADMIN_KEY },
      request: jsonRequest(
        `https://rovgo.ch/api/v1/seo/index-now?key=${ADMIN_KEY}`,
        { dry_run: true },
        { Authorization: `Bearer ${ADMIN_KEY}` }
      )
    });
    assert.equal(response.status, 400);
  });

  it('builds the IndexNow payload from both sitemaps and supports dry-run', async () => {
    const fetchMock = sitemapFetchMock({ failIndexNow: true });
    globalThis.fetch = fetchMock;

    const collected = await collectSitemapUrls({}, fetchMock);
    const expected = [...new Set(
      parseSitemapLocs(sitemapCore).concat(parseSitemapLocs(sitemapCities)).concat(parseSitemapLocs(sitemapLocal))
        .filter((url) => url.startsWith('https://rovgo.ch'))
    )];
    assert.equal(collected.ok, true);
    assert.equal(collected.urls.length, expected.length);
    assert.equal(collected.urls.includes('https://rovgo.ch/partner-werden'), true);
    assert.equal(collected.urls.every((url) => url.startsWith('https://rovgo.ch')), true);

    const response = await indexNowPost({
      env: { OUTREACH_ADMIN_KEY: ADMIN_KEY },
      request: jsonRequest(
        'https://rovgo.ch/api/v1/seo/index-now',
        { dry_run: true },
        { Authorization: `Bearer ${ADMIN_KEY}` }
      )
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.dry_run, true);
    assert.equal(body.collected, expected.length);
    assert.equal(body.submitted, 0);
    assert.equal(body.indexnow_status, null);
    assert.equal(body.payload.host, 'rovgo.ch');
    assert.equal(body.payload.key, 'cacfd2a5091778bde712875d6f581230');
    assert.equal(body.payload.urlList.length, expected.length);
    assert.equal(fetchMock.calls.some((call) => call.href.includes('api.indexnow.org')), false);
  });

  it('submits the collected sitemap URLs in one mocked IndexNow batch', async () => {
    const fetchMock = sitemapFetchMock({ indexNowStatus: 200 });
    globalThis.fetch = fetchMock;

    const response = await indexNowPost({
      env: { OUTREACH_ADMIN_KEY: ADMIN_KEY },
      request: jsonRequest(
        'https://rovgo.ch/api/v1/seo/index-now',
        {},
        { Authorization: `Bearer ${ADMIN_KEY}` }
      )
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.dry_run, false);
    assert.ok(body.collected >= 439);
    assert.equal(body.submitted, body.collected);
    assert.equal(body.indexnow_status, 200);

    const indexNowCalls = fetchMock.calls.filter((call) => call.href.includes('api.indexnow.org'));
    assert.equal(indexNowCalls.length, 1);
    const payload = JSON.parse(indexNowCalls[0].init.body);
    assert.equal(payload.urlList.length, body.submitted);
    assert.equal(payload.keyLocation, 'https://rovgo.ch/cacfd2a5091778bde712875d6f581230.txt');
  });
});

describe('provider registration', () => {
  it('prices business plans by country group while preserving individual annual pricing', () => {
    assert.deepEqual(
      ['CH', 'DE', 'TR', 'IN'].map((country) => {
        const price = subscriptionPriceForCountry(country, 'business', 'monthly', 'pro');
        return [price.currency, price.amount];
      }),
      [['CHF', 149], ['EUR', 74.5], ['USD', 39.5], ['USD', 19.5]]
    );
    assert.equal(subscriptionPriceForCountry('CH', 'private', 'yearly').amount, 99);
  });

  it('starts Stripe checkout for the selected business plan price', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'test-stripe-key' });
    let params;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('api.stripe.com/v1/checkout/sessions')) {
        params = new URLSearchParams(options.body);
        return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_pro' });
      }
      return originalFetch(url, options);
    };
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        subscription_plan: 'pro'
      }))
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.payment_price.amount, 149);
    assert.equal(body.payment_price.currency, 'CHF');
    assert.equal(params.get('line_items[0][price_data][unit_amount]'), '14900');
    assert.equal(params.get('subscription_data[metadata][subscription_plan]'), 'pro');
  });

  it('stores a free pending provider, generates a GOLD PARTNER code, and captures a referral', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO partners (
        slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
        tier, status, referral_code, referred_by, subscription_status
      ) VALUES ('gold-host', 'Gold Host', 'Gold Host', 'gold-host@example.com', '', 'K', '3427', 'Utzenstorf', 'BE', 'CH', 'free', 'active', 'RVGHOST1', '', 'free')`
    ).run();

    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        referred_by: 'RVGHOST1'
      }))
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.ok, true);
    assert.equal(body.created, true);
    assert.match(body.referral_code, /^RVG[A-F0-9]+$/);
    assert.equal(body.referral_url, `https://rovgo.ch/partner-werden?ref=${body.referral_code}`);
    assert.equal(body.subscription_status, 'free');
    assert.equal(body.payment_link, '');
    assert.equal(body.payment_error, 'stripe_not_configured');
    assert.equal(body.qr_bill.iban, 'CH11 8080 8006 7340 0966 3');
    assert.equal(body.referred, true);

    const provider = env.DB.sqlite.prepare(
      `SELECT * FROM providers WHERE email = ?`
    ).get('new.partner@example.com');
    assert.equal(provider.company_name, 'Utzenstorf Partner GmbH');
    assert.equal(provider.category, 'K');
    assert.equal(provider.city, 'Utzenstorf');
    assert.equal(provider.postal_code, '3427');
    assert.equal(provider.referral_code, body.referral_code);
    assert.equal(provider.referred_by, 'RVGHOST1');
    assert.equal(provider.subscription_status, 'free');
    assert.equal(provider.tier, 'free');
    assert.equal(provider.status, 'pending');
    assert.notEqual(provider.subscription_status, 'active');

    const partner = env.DB.sqlite.prepare(
      `SELECT * FROM partners WHERE email = ?`
    ).get('new.partner@example.com');
    assert.equal(partner.status, 'pending');
    assert.equal(partner.subscription_status, 'free');
    assert.equal(partner.referral_code, body.referral_code);

    const referral = env.DB.sqlite.prepare(
      `SELECT status, rewarded FROM referrals WHERE referred_partner_id = ?`
    ).get(partner.id);
    assert.equal(referral.status, 'pending');
    assert.equal(Number(referral.rewarded), 0);
    resetSchemaCache(env.DB);
  });

  it('uses the country-tier EUR price and never substitutes a CHF Payment Link', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);

    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        company_name: 'Milano Service SRL',
        email: 'milano@example.com',
        city: 'Milano',
        postal_code: '20100',
        country: 'IT'
      }))
    });
    const body = await response.json();

    assert.equal(response.status, 201);
    assert.equal(body.payment_price.amount, 14.90);
    assert.equal(body.payment_price.currency, 'EUR');
    assert.equal(body.payment_price.interval, 'monthly');
    assert.equal(body.payment_link, '');
  });

  it('creates an exact EUR 14.90 monthly Stripe Checkout for an Italian business', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'sk_test_rovgo_country_pricing' });
    await ensureSchema(env.DB);
    let stripeRequest = null;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('api.stripe.com/v1/checkout/sessions')) {
        stripeRequest = { url: String(url), options };
        return new Response(JSON.stringify({
          id: 'cs_test_country',
          url: 'https://checkout.stripe.com/c/pay/cs_test_country'
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return originalFetch(url, options);
    };

    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        company_name: 'Milano Service SRL',
        email: 'milano-checkout@example.com',
        city: 'Milano',
        postal_code: '20100',
        country: 'IT'
      }))
    });
    const body = await response.json();
    const params = new URLSearchParams(stripeRequest.options.body);

    assert.equal(response.status, 201);
    assert.equal(params.get('mode'), 'subscription');
    assert.equal(params.get('line_items[0][price_data][currency]'), 'eur');
    assert.equal(params.get('line_items[0][price_data][unit_amount]'), '1490');
    assert.equal(params.get('line_items[0][price_data][recurring][interval]'), 'month');
    assert.equal(body.payment_link, 'https://checkout.stripe.com/c/pay/cs_test_country');
  });

  it('uses the private regional price for a human account', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'test-stripe-key' });
    let params;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('api.stripe.com/v1/checkout/sessions')) {
        params = new URLSearchParams(options.body);
        return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_private' });
      }
      return originalFetch(url, options);
    };
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        country: 'IT',
        entity_type: 'human'
      }))
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.payment_price.amount, 7.9);
    assert.equal(params.get('line_items[0][price_data][unit_amount]'), '790');
    assert.equal(params.get('subscription_data[metadata][account_type]'), 'private');
    assert.equal(env.DB.sqlite.prepare('SELECT entity_type, locked_price FROM partners WHERE email = ?')
      .get('new.partner@example.com').locked_price, 7.9);
  });

  it('keeps yearly billing available at the existing individual price', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'test-stripe-key' });
    let params;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('api.stripe.com/v1/checkout/sessions')) {
        params = new URLSearchParams(options.body);
        return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_private_yearly' });
      }
      return originalFetch(url, options);
    };
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        entity_type: 'human',
        billing_interval: 'yearly'
      }))
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.payment_price.amount, 99);
    assert.equal(body.payment_price.interval, 'yearly');
    assert.equal(params.get('line_items[0][price_data][recurring][interval]'), 'year');
    assert.equal(params.get('subscription_data[metadata][account_type]'), 'private');
  });

  it('uses the locked configured price for both the registration and Stripe checkout', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'test-stripe-key', PRICE_TIER_1_CHF: '31' });
    let params;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('api.stripe.com/v1/checkout/sessions')) {
        params = new URLSearchParams(options.body);
        return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_configured' });
      }
      return originalFetch(url, options);
    };
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration())
    });
    const body = await response.json();
    assert.equal(body.payment_price.amount, 31);
    assert.equal(body.payment_price.currency, 'CHF');
    assert.equal(params.get('line_items[0][price_data][unit_amount]'), '3100');
    assert.equal(params.get('subscription_data[metadata][subscription_amount_minor]'), '3100');
    assert.equal(env.DB.sqlite.prepare('SELECT locked_price FROM partners WHERE email = ?')
      .get('new.partner@example.com').locked_price, 31);
  });

  it('rejects new yearly subscriptions without starting checkout', async () => {
    const env = createEnv({ STRIPE_SECRET_KEY: 'test-stripe-key' });
    let params;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('api.stripe.com/v1/checkout/sessions')) {
        params = new URLSearchParams(options.body);
        return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_yearly' });
      }
      return originalFetch(url, options);
    };
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        country: 'IT',
        billing_interval: 'yearly'
      }))
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.ok(body.fields.includes('billing_interval'));
    assert.equal(params, undefined);
    assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS count FROM partners WHERE email = ?')
      .get('new.partner@example.com').count, 0);
  });

  it('emails admin when a custom billing offer is submitted and never charges before review', async () => {
    const env = createEnv({ BREVO_API_KEY: 'test-brevo-key' });
    const pending = [];
    let brevoPayload;
    const priorFetch = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes('api.brevo.com/v3/smtp/email')) {
        brevoPayload = JSON.parse(options.body);
        return Response.json({ messageId: 'billing-review-test' }, { status: 201 });
      }
      return priorFetch(url, options);
    };
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        email: 'custom-billing@example.com',
        entity_type: 'other',
        custom_entity_type: 'Autonomous task agent',
        requested_billing_method: 'custom',
        custom_billing_offer: '<img src=x> per completed task'
      })),
      waitUntil(promise) {
        pending.push(promise);
      }
    });
    await Promise.all(pending);
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.billing_review_required, true);
    assert.equal(body.payment_link, '');
    assert.equal(Object.hasOwn(body, 'admin_notification'), false);
    assert.equal(brevoPayload.to[0].email, 'info@rovgo.ch');
    assert.match(brevoPayload.textContent, /<img src=x> per completed task/);
    assert.match(brevoPayload.htmlContent, /&lt;img src=x&gt; per completed task/);
  });

  it('does not return a subscription payment link for commission registrations', async () => {
    const env = createEnv();
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        earning_model: 'commission'
      }))
    });
    const body = await response.json();
    assert.equal(body.earning_model, 'commission');
    assert.equal(body.payment_link, '');
    assert.equal(body.payment_price, null);
  });

  it('preserves the selected country rather than overriding it with the visitor location', async () => {
    const env = createEnv();
    const request = jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
      country: 'IT'
    }));
    request.cf = { country: 'CH' };
    const response = await registerPost({ env, request });
    const body = await response.json();
    assert.equal(body.country, 'IT');
    assert.equal(body.payment_price.currency, 'EUR');
  });

  it('activates a regional subscription only after a matching paid invoice', async () => {
    const env = createEnv();
    const metadata = {
      rovgo_kind: 'subscription',
      subscription_plan_id: 'TIER_2_EU_GULF_US',
      subscription_amount_minor: '1490',
      subscription_currency: 'EUR',
      country: 'IT',
      email: 'invoice@example.com'
    };
    const checkout = await processStripeEvent(env, {
      id: 'evt_regional_checkout',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_regional', payment_status: 'unpaid', metadata } }
    });
    assert.equal(checkout.awaiting_invoice, true);
    assert.equal(env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM partners').get().n, 0);

    const invoice = {
      id: 'in_regional_1',
      status: 'paid',
      amount_paid: 1490,
      currency: 'eur',
      customer: 'cus_regional',
      customer_email: 'other@example.com',
      subscription_details: { metadata }
    };
    const bad = await processStripeEvent(env, {
      id: 'evt_regional_bad', type: 'invoice.paid',
      data: { object: { ...invoice, amount_paid: 100 } }
    });
    assert.equal(bad.ok, false);
    assert.equal(env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM partners').get().n, 0);

    const paid = await processStripeEvent(env, {
      id: 'evt_regional_paid', type: 'invoice.paid', data: { object: invoice }
    });
    assert.equal(paid.activated, true);
    const partner = env.DB.sqlite.prepare('SELECT status, tier FROM partners WHERE email = ?')
      .get('invoice@example.com');
    assert.equal(partner.status, 'active');
    assert.equal(partner.tier, 'partner-pro');
    assert.equal(env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM partners WHERE email = ?')
      .get('other@example.com').n, 0);

    const renewal = await processStripeEvent(env, {
      id: 'evt_regional_renewal', type: 'invoice.paid',
      data: { object: { ...invoice, id: 'in_regional_2', parent: { subscription_details: { metadata } }, subscription_details: undefined } }
    });
    assert.equal(renewal.activated, true);
    assert.equal(env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM payments WHERE status = 'paid'").get().n, 2);
  });

  it('returns validation errors for incomplete or unsanitary input', async () => {
    const env = createEnv();
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', {
        company_name: '',
        email: 'not-an-email',
        phone: 'abc',
        sector: '',
        consent: false
      })
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.ok, false);
    assert.ok(body.fields.includes('company_name'));
    assert.ok(body.fields.includes('email'));
    assert.ok(body.fields.includes('phone'));
    assert.ok(body.fields.includes('sector'));
    assert.ok(body.fields.includes('location'));
    assert.ok(body.fields.includes('consent'));
  });

  it('does not overwrite a duplicate email or leak the existing referral code', async () => {
    const env = createEnv();
    const first = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration())
    });
    const created = await first.json();
    assert.equal(first.status, 201);

    const second = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        company_name: 'Overwrite Attempt GmbH',
        email: 'NEW.PARTNER@example.com'
      }))
    });
    const duplicate = await second.json();
    assert.equal(second.status, 200);
    assert.equal(duplicate.created, false);
    assert.equal(duplicate.referral_code, undefined);
    assert.equal(JSON.stringify(duplicate).includes(created.referral_code), false);

    const provider = env.DB.sqlite.prepare(
      `SELECT company_name, referral_code FROM providers WHERE email = ?`
    ).get('new.partner@example.com');
    assert.equal(provider.company_name, 'Utzenstorf Partner GmbH');
    assert.equal(provider.referral_code, created.referral_code);
    const count = env.DB.sqlite.prepare(`SELECT COUNT(*) AS total FROM providers WHERE email = ?`).get('new.partner@example.com');
    assert.equal(Number(count.total), 1);
    resetSchemaCache(env.DB);
  });

  it('treats a filled honeypot as a generic success without storing a provider', async () => {
    const env = createEnv();
    const response = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        email: 'bot@example.com',
        website: 'https://spam.example'
      }))
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.created, false);
    assert.equal(body.referral_code, undefined);
    await ensureSchema(env.DB);
    const row = env.DB.sqlite.prepare(`SELECT id FROM providers WHERE email = ?`).get('bot@example.com');
    assert.equal(row, undefined);
    resetSchemaCache(env.DB);
  });

  it('rate-limits the registration endpoint after 5 posts', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    let blocked = null;
    for (let i = 0; i < MAX_REQUESTS + 1; i += 1) {
      blocked = await enforceRateLimit({
        env,
        request: new Request('https://rovgo.ch/api/v1/providers/register', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': '203.0.113.77' }
        })
      });
    }
    assert.ok(blocked);
    assert.equal(blocked.status, 429);

    const viaMiddleware = await middleware({
      env,
      request: new Request('https://rovgo.ch/api/v1/providers/register', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': '203.0.113.77' }
      }),
      next: async () => new Response('should-not-run', { status: 200 })
    });
    assert.equal(viaMiddleware.status, 429);
    resetSchemaCache(env.DB);
  });

  it('activates a captured referral only after the referred partner pays', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO partners (
        slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
        tier, status, referral_code, referred_by, subscription_status
      ) VALUES ('gold-host-2', 'Gold Host 2', 'Gold Host 2', 'gold-host-2@example.com', '', 'K', '3427', 'Utzenstorf', 'BE', 'CH', 'tier1_29chf', 'active', 'RVGHOST2', '', 'tier1_29chf')`
    ).run();

    const registered = await registerPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/providers/register', validRegistration({
        email: 'paid-ref@example.com',
        referred_by: 'RVGHOST2'
      }))
    });
    assert.equal(registered.status, 201);

    const pending = env.DB.sqlite.prepare(
      `SELECT status FROM referrals WHERE referred_partner_id = (
        SELECT id FROM partners WHERE email = 'paid-ref@example.com'
      )`
    ).get();
    assert.equal(pending.status, 'pending');

    const paid = await processStripeEvent(env, {
      id: 'evt_partner_werden_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_partner_werden_1',
          customer: 'cus_partner_werden_1',
          customer_email: 'paid-ref@example.com',
          amount_total: 2900,
          currency: 'chf',
          payment_method_types: ['card'],
          customer_details: { email: 'paid-ref@example.com', name: 'Utzenstorf Partner GmbH' },
          metadata: { referred_by: 'RVGHOST2', sector: 'K' }
        }
      }
    });
    assert.equal(paid.ok, true);

    const active = env.DB.sqlite.prepare(
      `SELECT status FROM referrals WHERE referred_partner_id = (
        SELECT id FROM partners WHERE email = 'paid-ref@example.com'
      )`
    ).get();
    assert.equal(active.status, 'active');
    resetSchemaCache(env.DB);
  });
});

describe('partner-werden page', () => {
  it('ships DE/FR/IT/EN copy, hreflang, consent links, and ROVGO-only value claims', () => {
    const html = readFileSync(join(ROOT, 'partner-werden.html'), 'utf8');
    assert.match(html, /rel="canonical" href="https:\/\/rovgo.ch\/partner-werden"/);
    assert.match(html, /hreflang="de"/);
    assert.match(html, /hreflang="fr"/);
    assert.match(html, /hreflang="it"/);
    assert.match(html, /hreflang="en"/);
    assert.match(html, /application\/ld\+json/);
    assert.match(html, /0%/);
    assert.match(html, /0%/);
    assert.match(html, /29 CHF/);
    assert.match(html, /href="\/datenschutz"/);
    assert.match(html, /href="\/agb"/);
    assert.match(html, /\/api\/v1\/providers\/register/);
    assert.match(html, /buy\.stripe\.com\/00w7sKdmP117eaB5HJ9R601/);
    assert.match(html, /CH11 8080 8006 7340 0966 3/);
    assert.equal(html.includes('public/partner-werden.html'), false);
    const forbidden = html.match(/\b(competitor|vergleich mit|compared with)\b/i);
    assert.equal(forbidden, null);

    const redirects = readFileSync(join(ROOT, '_redirects'), 'utf8');
    assert.equal(redirects, readFileSync(join(ROOT, 'public/_redirects'), 'utf8'));
    assert.equal(/\/partner-werden(?:\.html)?\s+\/partner-werden\.html\s+200/.test(redirects), false);
    assert.equal(/\/datenschutz\s+\/datenschutz\.html\s+200/.test(redirects), false);
    assert.equal(/\/agb\s+\/agb\.html\s+200/.test(redirects), false);
  });
});
