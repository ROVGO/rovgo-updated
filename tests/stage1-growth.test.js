import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { processStripeEvent } from '../functions/_lib/billing.js';
import { ensureSchema, resetSchemaCache } from '../functions/_lib/db.js';
import { isActivatedCompany } from '../functions/_lib/geo.js';
import { injectLegalOwner, renderLegalOwnerLine } from '../functions/_lib/legal-owner.js';
import { readPricingConfig } from '../functions/_lib/pricing.js';
import { validateSpamPhone } from '../functions/_lib/spam-shield.js';
import { signSsoJwt, verifySsoJwt } from '../functions/_lib/sso-jwt.js';
import { registerTreuhaender, rewardTreuhaenderIfEligible, treuhaenderNeedsStandardRenewal } from '../functions/_lib/treuhaender.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequestGet as analyticsGet } from '../functions/api/v1/admin/analytics.js';
import { onRequestGet as exportGet } from '../functions/api/v1/admin/db/export.js';
import { onRequestPost as verifyPost } from '../functions/api/v1/ecosystem/verify.js';
import { onRequestGet as pricingGet } from '../functions/api/v1/pricing.js';
import { onRequestPost as requestsPost } from '../functions/api/v1/requests.js';
import { onRequestPost as treuPost } from '../functions/api/v1/treuhaender/register.js';
import { onRequestGet as dashboardGet } from '../functions/admin/dashboard.js';
import { onRequestPost as mcpPost } from '../functions/mcp.js';
import { registerProvider } from '../functions/_lib/providers.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ADMIN_KEY = 'stage1-admin-key';
const originalFetch = globalThis.fetch;
const NOTICE_DE = 'Ihre Angaben werden gemäss dem Schweizer Datenschutzgesetz (nDSG) vertraulich verarbeitet und ausschliesslich an passende Dienstleister zur Angebotserstellung weitergeleitet. ROVGO agiert als unabhängige Vermittlungsplattform; Verträge und Leistungen kommen direkt zwischen Auftraggeber und Anbieter zustande. Für ein dauerhaft hohes Qualitäts- und Vertrauensniveau setzen wir auf verlässliche Zusammenarbeit und behalten uns vor, unsere Plattform-Funktionen, Fairness-Richtlinien sowie zukünftige Paket- und Preismodelle laufend im Sinne einer starken Partnerschaft weiterzuentwickeln.';

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

beforeEach(() => {
  globalThis.__rovgoRateLimitStore = new Map();
  globalThis.fetch = async (url) => {
    const href = String(url);
    if (href.includes('api.brevo.com')) {
      return new Response(JSON.stringify({ messageId: 'msg_stage1' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (href.includes('api.indexnow.org')) {
      return new Response('{}', { status: 200 });
    }
    return originalFetch(url);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('feature 1 diplomatic privacy notice', () => {
  it('uses the exact German fallback and 20 translated i18n strings', () => {
    const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
    assert.equal(index.includes(NOTICE_DE), true);
    assert.equal((index.match(/data-i18n="privacy"/g) || []).length, 1);
    assert.match(index, /<footer>[\s\S]*data-i18n="privacy"/);
    assert.equal(index.split('<footer>')[0].includes('data-i18n="privacy"'), false);
    assert.equal(index.includes('Kostenlos &amp; unverbindlich'), false);

    const i18n = readFileSync(join(ROOT, 'i18n.js'), 'utf8');
    assert.equal(i18n, readFileSync(join(ROOT, 'public/i18n.js'), 'utf8'));
    const matches = [...i18n.matchAll(/"privacy":\s*"([^"]+)"/g)];
    assert.equal(matches.length, 20);
    assert.equal(matches[0][1], NOTICE_DE);
    for (const match of matches) {
      assert.ok(match[1].length > 80);
      assert.equal(/competitor|vergleich mit/i.test(match[1]), false);
    }
  });
});

describe('feature 2 legal owner name', () => {
  it('escapes LEGAL_OWNER_NAME and keeps the clean fallback when unset', async () => {
    assert.equal(renderLegalOwnerLine({}), 'ROVGO Ahmed, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz');
    assert.equal(
      renderLegalOwnerLine({ LEGAL_OWNER_NAME: 'SARA AHMED' }),
      'SARA AHMED, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz'
    );
    assert.equal(
      renderLegalOwnerLine({ LEGAL_OWNER_NAME: 'Inhaberin: SARA AHMED' }),
      'SARA AHMED, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz'
    );
    const escaped = renderLegalOwnerLine({ LEGAL_OWNER_NAME: 'Ada <script>alert(1)</script> Owner' });
    assert.match(escaped, /Ada &lt;script&gt;alert\(1\)&lt;\/script&gt; Owner, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz/);
    assert.equal(escaped.includes('<script>'), false);
    assert.equal(escaped.includes('Inhaber:'), false);
    assert.equal(escaped.includes('Verantwortliche Person:'), false);

    const html = readFileSync(join(ROOT, 'impressum.html'), 'utf8');
    const injected = injectLegalOwner(html, { LEGAL_OWNER_NAME: 'Max Muster' });
    assert.match(injected, /Max Muster, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz/);
    assert.match(injected, /<!--email_off-->info@rovgo\.ch<!--\/email_off-->/);
    assert.equal(injected.includes('Inhaber: Max Muster'), false);

    const response = await middleware({
      env: { LEGAL_OWNER_NAME: 'Max Muster' },
      request: new Request('https://rovgo.ch/impressum'),
      next: async () => new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    });
    const body = await response.text();
    assert.match(body, /Max Muster, Inhaberin ROVGO, Koppigenstrasse/);
    assert.equal(response.headers.get('Cache-Control'), 'no-cache, max-age=0, must-revalidate');
    assert.equal(response.headers.get('CDN-Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains; preload');
  });

  it('strips stale length validators and inserts dollar signs literally', async () => {
    const html = readFileSync(join(ROOT, 'agb.html'), 'utf8');
    const owner = 'Pat $& Owner $1';
    const injected = injectLegalOwner(html, { LEGAL_OWNER_NAME: owner });
    assert.match(injected, /Pat \$&amp; Owner \$1, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz/);
    assert.equal(injected.includes('data-legal-owner'), true);
    assert.ok(injected.length > html.length);

    const response = await middleware({
      env: { LEGAL_OWNER_NAME: owner },
      request: new Request('https://rovgo.ch/agb'),
      next: async () => new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': String(html.length),
          ETag: '"stale-agb"'
        }
      })
    });
    const body = await response.text();
    assert.match(body, /Pat \$&amp; Owner \$1/);
    assert.equal(response.headers.get('Content-Length'), null);
    assert.equal(response.headers.get('ETag'), null);
    assert.equal(body.length > html.length, true);
    assert.match(body, /<!--email_off-->info@rovgo\.ch<!--\/email_off-->/);
  });
});

describe('feature 3 dynamic pricing and price lock', () => {
  it('reads D1/env prices, exposes GET /api/v1/pricing, and locks registration prices', async () => {
    const env = createEnv({ PRICE_TIER_1_CHF: '31' });
    await ensureSchema(env.DB);
    const config = await readPricingConfig(env);
    assert.equal(config.prices.tier1, 31);
    assert.equal(config.prices.tier2, 14);
    assert.equal(config.currency, 'CHF');

    const pricing = await pricingGet({ env, request: new Request('https://rovgo.ch/api/v1/pricing') });
    const payload = await pricing.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.tiers.tier1.price_chf, 31);
    assert.equal(payload.founder_offer.enabled, false);
    assert.equal(payload.founder_offer.total_remaining, 0);
    assert.equal(payload.service_country_tiers.TIER_1_CH.private.monthly, 14.90);
    assert.equal(payload.service_country_tiers.TIER_1_CH.business.monthly, 29);
    assert.equal(payload.service_country_tiers.TIER_2_EU_GULF_US.private.monthly, 7.90);
    assert.equal(payload.service_country_tiers.TIER_2_EU_GULF_US.business.monthly, 14.90);
    assert.equal(payload.service_country_tiers.TIER_3_EMERGING.private.monthly, 3.90);
    assert.equal(payload.service_country_tiers.TIER_3_EMERGING.business.monthly, 7.90);
    assert.equal(payload.service_country_tiers.TIER_4_DEVELOPING_DEFAULT.private.monthly, 1.90);
    assert.equal(payload.service_country_tiers.TIER_4_DEVELOPING_DEFAULT.business.monthly, 3.90);
    assert.deepEqual(payload.business_plan_prices.TIER_1_CH, {
      currency: 'CHF', basic: 29, pro: 149, vip: 499
    });
    assert.deepEqual(payload.business_plan_prices.TIER_2_EU_GULF_US, {
      currency: 'EUR', basic: 14.90, pro: 74.50, vip: 249.50
    });
    assert.deepEqual(payload.business_plan_prices.TIER_3_EMERGING, {
      currency: 'USD', basic: 7.90, pro: 39.50, vip: 129
    });
    assert.deepEqual(payload.business_plan_prices.TIER_4_DEVELOPING_DEFAULT, {
      currency: 'USD', basic: 3.90, pro: 19.50, vip: 69
    });

    const registered = await registerProvider(env, {
      company_name: 'Locked Price GmbH',
      email: 'locked@example.com',
      phone: '+41 79 111 22 33',
      sector: 'K',
      city: 'Utzenstorf',
      postal_code: '3427',
      country: 'CH',
      consent: true
    });
    assert.equal(registered.ok, true);
    const partner = env.DB.sqlite.prepare(`SELECT locked_price, locked_currency FROM partners WHERE email = ?`).get('locked@example.com');
    assert.equal(Number(partner.locked_price), 31);
    assert.equal(partner.locked_currency, 'CHF');

    env.PRICE_TIER_1_CHF = '39';
    const later = await readPricingConfig(env);
    assert.equal(later.prices.tier1, 39);
    const stillLocked = env.DB.sqlite.prepare(`SELECT locked_price FROM partners WHERE email = ?`).get('locked@example.com');
    assert.equal(Number(stillLocked.locked_price), 31);
    resetSchemaCache(env.DB);
  });
});

describe('feature 4 MCP instant tools and llms.txt', () => {
  it('creates an instant request and a non-binding estimate', async () => {
    const env = createEnv({
      LEAD_ENCRYPTION_KEY: '22'.repeat(32),
      LEAD_OTP_SECRET: 'test-lead-otp-secret'
    });
    const created = await mcpPost({
      env,
      request: jsonRequest('https://rovgo.ch/mcp', {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'create_instant_request',
          arguments: {
            description: 'Wohnungsreinigung in Bern diese Woche',
            customer_name: 'Lara Beispiel',
            customer_email: 'lara-instant@example.com',
            consent: true
          }
        }
      }),
      waitUntil() {}
    });
    const createdBody = await created.json();
    const result = createdBody.result.structuredContent;
    assert.equal(result.ok, true);
    assert.match(result.challenge_id, /^[a-f0-9]{48}$/);
    assert.equal(result.status, 'OTP_SENT');
    assert.equal(env.DB.sqlite.prepare(`SELECT COUNT(*) AS count FROM paid_leads`).get().count, 0);

    const estimate = await mcpPost({
      env,
      request: jsonRequest('https://rovgo.ch/mcp', {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'get_instant_estimate',
          arguments: { description: 'Umzug in Bern', city: 'Bern' }
        }
      }),
      waitUntil() {}
    });
    const estimateBody = await estimate.json();
    const quote = estimateBody.result.structuredContent;
    assert.equal(quote.binding, false);
    assert.equal(quote.commission, '0% Provision im Abo oder 5% pro Auftrag ohne Abo');
    assert.ok(quote.range_chf.min > 0);
    assert.equal(quote.submit.mcp_tool, 'create_instant_request');

    const llms = readFileSync(join(ROOT, 'llms.txt'), 'utf8');
    const llmsFull = readFileSync(join(ROOT, 'llms-full.txt'), 'utf8');
    const mcp = readFileSync(join(ROOT, '.well-known/mcp.json'), 'utf8');
    for (const text of [llms, llmsFull, mcp]) {
      assert.match(text, /create_instant_request/);
      assert.match(text, /get_instant_estimate/);
      assert.equal(/sister platform|VIP referral/i.test(text), false);
    }
    assert.equal(llms, readFileSync(join(ROOT, 'public/llms.txt'), 'utf8'));
    resetSchemaCache(env.DB);
  });
});

describe('feature 5 silent ecosystem JWT', () => {
  it('signs, verifies, expires, and returns a 5-minute token for active subscribers', async () => {
    const secret = 'unit-sso-secret';
    const now = Math.floor(Date.now() / 1000);
    const token = await signSsoJwt(secret, {
      sub: 'user-1',
      email: 'sub@example.com',
      status: 'active',
      tier: 'tier1_29chf',
      locked_price: 29,
      iat: now,
      exp: now + 300
    }, now);
    const verified = await verifySsoJwt(secret, token, now);
    assert.equal(verified.ok, true);
    assert.equal(verified.payload.iss, 'https://rovgo.ch');
    assert.equal(verified.payload.locked_price, 29);

    const expired = await verifySsoJwt(secret, token, now + 301);
    assert.equal(expired.ok, false);
    assert.equal(expired.reason, 'expired');

    const env = createEnv({
      ECOSYSTEM_JWT_SECRET: secret,
      ECOSYSTEM_API_KEY: 'ecosystem-api-key',
      MATCH_TOKEN_SECRET: 'test-match-token-secret-value'
    });
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO providers (company_name, email, phone, category, city, country, status, subscription_status, tier, locked_price)
       VALUES ('Active Sub', 'active-sub@example.com', '', 'K', 'Bern', 'CH', 'active', 'tier1_29chf', 'tier1_29chf', 29)`
    ).run();
    const response = await verifyPost({
      env,
      request: jsonRequest(
        'https://rovgo.ch/api/v1/ecosystem/verify',
        { email: 'active-sub@example.com' },
        { Authorization: 'Bearer ecosystem-api-key' }
      )
    });
    const body = await response.json();
    assert.equal(body.verified, true);
    assert.equal(body.token_type, 'Bearer');
    assert.equal(body.expires_in, 300);
    assert.ok(body.sso_token);
    const checked = await verifySsoJwt(secret, body.sso_token);
    assert.equal(checked.ok, true);

    const publicHtml = readFileSync(join(ROOT, 'index.html'), 'utf8') + readFileSync(join(ROOT, 'llms.txt'), 'utf8');
    assert.equal(/sso_token|Silent Ecosystem SSO/i.test(publicHtml), false);
    resetSchemaCache(env.DB);
  });

  it('never mints sso_token for unauthenticated verify calls', async () => {
    const env = createEnv({
      ECOSYSTEM_API_KEY: '',
      MATCH_TOKEN_SECRET: 'test-match-token-secret-value',
      ECOSYSTEM_JWT_SECRET: ''
    });
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO providers (company_name, email, phone, category, city, country, status, subscription_status, tier, locked_price)
       VALUES ('Active Sub', 'open-sub@example.com', '', 'K', 'Bern', 'CH', 'active', 'tier1_29chf', 'tier1_29chf', 29)`
    ).run();
    const response = await verifyPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/ecosystem/verify', { email: 'open-sub@example.com' })
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.verified, true);
    assert.equal('sso_token' in body, false);
    assert.equal('token_type' in body, false);
    resetSchemaCache(env.DB);
  });
});

describe('feature 6 Treuhaender 90 free days', () => {
  it('registers a TH- code and grants 90 days once after 3 activations', async () => {
    const env = createEnv();
    const registered = await treuPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/treuhaender/register', {
        company_name: 'Treuhand Utzenstorf',
        contact_name: 'Pat Treu',
        email: 'treu@example.com',
        phone: '+41 79 222 33 44',
        city: 'Utzenstorf',
        postal_code: '3427',
        consent: true
      })
    });
    const body = await registered.json();
    assert.equal(registered.status, 201);
    assert.match(body.referral_code, /^TH-/);

    const treu = env.DB.sqlite.prepare(`SELECT * FROM partners WHERE email = ?`).get('treu@example.com');
    assert.equal(treu.partner_role, 'treuhaender');
    env.DB.sqlite.prepare(`UPDATE partners SET status = 'active' WHERE id = ?`).run(treu.id);

    for (let i = 1; i <= 3; i += 1) {
      await registerProvider(env, {
        company_name: `Mandant ${i} GmbH`,
        email: `mandant${i}@example.com`,
        phone: '+41 79 111 22 33',
        sector: 'K',
        city: 'Bern',
        postal_code: '3000',
        referred_by: body.referral_code,
        consent: true
      });
      const pendingReward = await rewardTreuhaenderIfEligible(env, treu);
      assert.equal(pendingReward.rewarded, false);

      const paid = await processStripeEvent(env, {
        id: `evt_treu_${i}`,
        type: 'checkout.session.completed',
        data: {
          object: {
            id: `cs_treu_${i}`,
            customer: `cus_treu_${i}`,
            customer_email: `mandant${i}@example.com`,
            amount_total: 2900,
            currency: 'chf',
            customer_details: { email: `mandant${i}@example.com`, name: `Mandant ${i} GmbH` },
            metadata: { referred_by: body.referral_code, sector: 'K' }
          }
        }
      });
      assert.equal(paid.ok, true);
    }

    const rewarded = env.DB.sqlite.prepare(`SELECT status, subscription_status, treuhaender_reward_granted, subscription_free_until, partner_role, locked_price FROM partners WHERE id = ?`).get(treu.id);
    assert.equal(Number(rewarded.treuhaender_reward_granted), 1);
    assert.equal(rewarded.status, 'active');
    assert.equal(rewarded.subscription_status, 'trial_90d');
    assert.ok(rewarded.subscription_free_until);
    assert.equal(treuhaenderNeedsStandardRenewal(rewarded), false);
    assert.equal(isActivatedCompany({ ...rewarded, source_table: 'partners' }), true);

    const expired = {
      ...rewarded,
      subscription_free_until: new Date(Date.now() - 1000).toISOString(),
      stripe_customer_id: ''
    };
    assert.equal(treuhaenderNeedsStandardRenewal(expired), true);
    assert.equal(isActivatedCompany({ ...expired, source_table: 'partners' }), false);

    const again = await rewardTreuhaenderIfEligible(env, treu);
    assert.equal(again.already_granted, true);
    const rewards = env.DB.sqlite.prepare(`SELECT COUNT(*) AS total FROM treuhaender_rewards WHERE partner_id = ?`).get(treu.id);
    assert.equal(Number(rewards.total), 1);

    const page = readFileSync(join(ROOT, 'partner-werden.html'), 'utf8');
    assert.match(page, /id="treuhaenderSection"/);
    assert.match(page, /\/api\/v1\/treuhaender\/register/);
    resetSchemaCache(env.DB);
  });
});

describe('feature 7 partner ROI calculator', () => {
  it('ships localized sliders and ROVGO-only copy', () => {
    const html = readFileSync(join(ROOT, 'partner-werden.html'), 'utf8');
    assert.equal(html, readFileSync(join(ROOT, 'public/partner-werden.html'), 'utf8'));
    assert.match(html, /id="dealValue"[^>]*type="range"[^>]*min="200"[^>]*max="10000"/);
    assert.match(html, /id="dealsPerMonth"[^>]*type="range"[^>]*min="1"[^>]*max="40"/);
    assert.match(html, /0% Provision im Abo oder 5% pro Seite und Auftrag/);
    assert.match(html, /calcYear/);
    assert.equal(/\b(competitor|vergleich mit|compared with)\b/i.test(html), false);
    for (const lang of ['de', 'fr', 'it', 'en']) {
      assert.match(html, new RegExp(`${lang}:\\s*\\{[\\s\\S]*calcTitle`));
    }
  });
});

describe('feature 8 AI spam shield', () => {
  it('rejects junk phones and duplicate IP submissions', async () => {
    assert.equal(validateSpamPhone('+41 79 111 22 33').ok, true);
    assert.equal(validateSpamPhone('+41 (0)79 123 45 67').ok, true);
    assert.equal(validateSpamPhone('079 123 45 67').ok, true);
    assert.equal(validateSpamPhone('123456789').ok, false);
    assert.equal(validateSpamPhone('0000000000').ok, false);
    assert.equal(validateSpamPhone('12').ok, false);

    const env = createEnv({
      LEAD_ENCRYPTION_KEY: '22'.repeat(32),
      LEAD_OTP_SECRET: 'test-lead-otp-secret'
    });
    const first = await requestsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/requests', {
        description: 'Sanitär Notfall in Bern bitte heute',
        customer_name: 'Nina Beispiel',
        customer_email: 'nina@example.com',
        customer_phone: '+41 79 111 22 33'
      }, { 'CF-Connecting-IP': '203.0.113.77' }),
      waitUntil() {}
    });
    assert.equal(first.status, 200);
    const firstBody = await first.json();
    assert.match(firstBody.challenge_id, /^[a-f0-9]{48}$/);

    const junk = await requestsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/requests', {
        description: 'Sanitär Notfall in Thun bitte heute',
        customer_name: 'Nina Beispiel',
        customer_email: 'nina2@example.com',
        customer_phone: '123456789'
      }, { 'CF-Connecting-IP': '203.0.113.78' }),
      waitUntil() {}
    });
    assert.equal(junk.status, 400);

    const duplicate = await requestsPost({
      env,
      request: jsonRequest('https://rovgo.ch/api/v1/requests', {
        description: 'Sanitär Notfall in Bern bitte heute',
        customer_name: 'Nina Beispiel',
        customer_email: 'nina@example.com',
        customer_phone: '+41 79 111 22 33'
      }, { 'CF-Connecting-IP': '203.0.113.77' }),
      waitUntil() {}
    });
    assert.equal(duplicate.status, 429);
    assert.ok(Number(duplicate.headers.get('Retry-After')) >= 1);
    resetSchemaCache(env.DB);
  });
});

describe('feature 9 admin dashboard and export', () => {
  it('fails closed, rejects query secrets, and serves no-store analytics/export', async () => {
    const unset = await analyticsGet({
      env: { OUTREACH_ADMIN_KEY: '' },
      request: new Request('https://rovgo.ch/api/v1/admin/analytics', {
        headers: { Authorization: `Bearer ${ADMIN_KEY}` }
      })
    });
    assert.equal(unset.status, 503);
    assert.equal(unset.headers.get('Cache-Control'), 'no-store');

    const env = createEnv({ OUTREACH_ADMIN_KEY: ADMIN_KEY });
    await ensureSchema(env.DB);
    env.DB.sqlite.prepare(
      `INSERT INTO partners (
        slug, company_name, email, sector, country, tier, status, subscription_status,
        locked_price, locked_currency, billing_interval
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('mrr-chf-yearly', 'Yearly CH', 'yearly-ch@example.com', 'K', 'CH', 'partner-pro', 'active', 'active', 120, 'CHF', 'yearly');
    env.DB.sqlite.prepare(
      `INSERT INTO partners (
        slug, company_name, email, sector, country, tier, status, subscription_status,
        locked_price, locked_currency, billing_interval
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('mrr-eur-monthly', 'Monthly EU', 'monthly-eu@example.com', 'K', 'DE', 'partner-pro', 'active', 'active', 18, 'EUR', 'monthly');
    env.DB.sqlite.prepare(
      `INSERT INTO payments (stripe_event_id, amount_chf, currency, status) VALUES (?, ?, ?, ?)`
    ).run('evt-paid-chf', 29, 'CHF', 'paid');
    env.DB.sqlite.prepare(
      `INSERT INTO payments (stripe_event_id, amount_chf, currency, status) VALUES (?, ?, ?, ?)`
    ).run('evt-commission-eur', 8, 'EUR', 'commission_paid');
    env.DB.sqlite.prepare(
      `INSERT INTO payments (stripe_event_id, amount_chf, currency, status) VALUES (?, ?, ?, ?)`
    ).run('evt-refund-pending-eur', 5, 'EUR', 'refund_pending');
    env.DB.sqlite.prepare(
      `INSERT INTO payments (stripe_event_id, amount_chf, currency, status) VALUES (?, ?, ?, ?)`
    ).run('evt-expired-usd', 7, 'USD', 'expired');

    const missing = await analyticsGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/admin/analytics')
    });
    assert.equal(missing.status, 401);

    const query = await analyticsGet({
      env,
      request: new Request(`https://rovgo.ch/api/v1/admin/analytics?key=${ADMIN_KEY}`, {
        headers: { Authorization: `Bearer ${ADMIN_KEY}` }
      })
    });
    assert.equal(query.status, 400);

    const ok = await analyticsGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/admin/analytics', {
        headers: { Authorization: `Bearer ${ADMIN_KEY}` }
      })
    });
    const analytics = await ok.json();
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('Cache-Control'), 'no-store');
    assert.equal(ok.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(typeof analytics.requests.total, 'number');
    assert.equal(typeof analytics.revenue.estimated_monthly_chf, 'number');
    assert.equal(analytics.revenue.estimated_mrr_by_currency.CHF, 10);
    assert.equal(analytics.revenue.estimated_mrr_by_currency.EUR, 18);
    assert.deepEqual(analytics.revenue.recorded_30d, [
      {
        currency: 'CHF',
        gross_collected: 29,
        refunded: 0,
        refund_pending: 0,
        successful_payments: 1,
        expired_checkouts: 0
      },
      {
        currency: 'EUR',
        gross_collected: 8,
        refunded: 0,
        refund_pending: 5,
        successful_payments: 1,
        expired_checkouts: 0
      },
      {
        currency: 'USD',
        gross_collected: 0,
        refunded: 0,
        refund_pending: 0,
        successful_payments: 0,
        expired_checkouts: 1
      }
    ]);
    assert.equal(analytics.revenue.expired_checkouts_30d, 1);

    const exported = await exportGet({
      env,
      request: new Request('https://rovgo.ch/api/v1/admin/db/export', {
        headers: { Authorization: `Bearer ${ADMIN_KEY}` }
      })
    });
    assert.equal(exported.status, 200);
    assert.match(exported.headers.get('Content-Disposition'), /rovgo-db-backup-\d{4}-\d{2}-\d{2}\.json/);
    const backup = await exported.json();
    assert.ok(backup.tables.providers);
    assert.ok(backup.tables.pricing_config);
    assert.equal('rate_limits' in backup.tables, false);
    const dumped = JSON.stringify(backup);
    assert.equal(dumped.includes('token_hash'), false);

    const dash = await dashboardGet();
    const dashHtml = await dash.text();
    assert.equal(dash.headers.get('Cache-Control'), 'no-store');
    assert.equal(dash.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.match(dashHtml, /type="password"/);
    assert.match(dashHtml, /Export D1 Backup \(JSON\)/);
    assert.match(dashHtml, /Erfasst bezahlt \(30 T\.\)/);
    assert.match(dashHtml, /Geschätztes MRR CHF/);
    assert.match(dashHtml, /textContent/);
    assert.equal(dashHtml.includes('innerHTML'), false);
    assert.equal(dashHtml.includes(ADMIN_KEY), false);
    resetSchemaCache(env.DB);
  });
});
