import assert from 'node:assert/strict';
import { beforeEach, it } from 'node:test';
import { mintPartnerSession } from '../functions/_lib/partner-auth.js';
import { ensureSchemaForEnv, resetSchemaCache } from '../functions/_lib/db.js';
import { onRequestGet, onRequestPost, onRequestDelete } from '../functions/api/v1/partner/affiliate.js';
import { onRequestGet as dashboard } from '../functions/dashboard/affiliate.js';
import { Script } from 'node:vm';
import { createEnv } from './d1-mock.js';

let env;
let session;
function request(method = 'GET', token = session, origin = 'https://rovgo.ch') {
  return new Request('https://rovgo.ch/api/v1/partner/affiliate', {
    method,
    headers: { Authorization: `Bearer ${token}`, Origin: origin }
  });
}

beforeEach(async () => {
  env = createEnv();
  await ensureSchemaForEnv(env);
  env.DB.sqlite.prepare(`INSERT INTO partners (id, slug, company_name, email, sector, referral_code)
    VALUES (1, 'one', 'One', 'one@example.com', 'IT', 'ONE'),
           (2, 'two', 'Two', 'two@example.com', 'IT', 'TWO'),
           (3, 'three', 'Three', 'three@example.com', 'IT', 'THREE')`).run();
  env.DB.sqlite.prepare(`INSERT INTO referrals (referrer_partner_id, referred_partner_id) VALUES (1, 3)`).run();
  session = await mintPartnerSession(env.MATCH_TOKEN_SECRET, {
    partner_id: 1, slug: 'one', email: 'one@example.com', exp: Math.floor(Date.now() / 1000) + 3600
  });
});

it('scopes stats and API keys to their partner and supports rotation and revocation', async () => {
  const stats = await (await onRequestGet({ env, request: request() })).json();
  assert.equal(stats.referral_url, 'https://rovgo.ch/?ref=ONE');
  assert.equal(stats.companies, 1);
  assert.equal(stats.verified_requests, 0);

  const created = await (await onRequestPost({ env, request: request('POST') })).json();
  assert.match(created.api_key, /^rvga_[a-f0-9]{64}$/);
  assert.notEqual(env.DB.sqlite.prepare('SELECT key_hash FROM affiliate_api_keys').get().key_hash, created.api_key);
  const apiStats = await (await onRequestGet({ env, request: request('GET', created.api_key) })).json();
  assert.equal(apiStats.referral_code, 'ONE');
  assert.equal((await onRequestPost({ env, request: request('POST', created.api_key) })).status, 403);
  assert.equal((await onRequestPost({ env, request: request('POST', session, 'https://evil.example') })).status, 403);
  const next = await (await onRequestPost({ env, request: request('POST') })).json();
  assert.equal((await onRequestGet({ env, request: request('GET', created.api_key) })).status, 401);
  assert.equal((await onRequestGet({ env, request: request('GET', next.api_key) })).status, 200);
  assert.equal((await onRequestDelete({ env, request: request('DELETE') })).status, 200);
  assert.equal((await onRequestGet({ env, request: request('GET', next.api_key) })).status, 401);
});

it('does not expose another partner’s statistics or allow unauthenticated access', async () => {
  const secondSession = await mintPartnerSession(env.MATCH_TOKEN_SECRET, {
    partner_id: 2, slug: 'two', email: 'two@example.com', exp: Math.floor(Date.now() / 1000) + 3600
  });
  const data = await (await onRequestGet({ env, request: request('GET', secondSession) })).json();
  assert.equal(data.referral_code, 'TWO');
  assert.equal(data.companies, 0);
  assert.equal((await onRequestGet({ env, request: request('GET', 'invalid') })).status, 401);
});

it('generates a valid referral code for existing accounts and serves the dashboard', async () => {
  env.DB.sqlite.prepare('UPDATE partners SET referral_code = NULL WHERE id = 1').run();
  const data = await (await onRequestGet({ env, request: request() })).json();
  assert.match(data.referral_code, /^R[a-f0-9]{32}$/);
  const page = await dashboard();
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  const html = await page.text();
  assert.match(html, /Affiliate-Dashboard/);
  assert.doesNotThrow(() => new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]));
});

it('migrates existing version 16 databases without losing partner data', async () => {
  env.DB.sqlite.exec(`DROP INDEX idx_paid_leads_referrer;
    ALTER TABLE paid_leads DROP COLUMN referrer_partner_id;
    DROP TABLE affiliate_api_keys;
    DROP TABLE live_search_rate_events;
    UPDATE schema_meta SET value = '16' WHERE key = 'schema_version';`);
  resetSchemaCache(env.DB);
  assert.equal((await ensureSchemaForEnv(env)).ok, true);
  assert.ok(env.DB.sqlite.prepare('PRAGMA table_info(paid_leads)').all().some((column) => column.name === 'referrer_partner_id'));
  const data = await (await onRequestGet({ env, request: request() })).json();
  assert.equal(data.referral_code, 'ONE');
  assert.equal(data.companies, 1);
});
