import assert from 'node:assert/strict';
import { beforeEach, it } from 'node:test';
import vm from 'node:vm';
import { onRequestGet as clientDashboard } from '../functions/dashboard/client.js';
import { onRequestGet as partnerDashboard } from '../functions/dashboard/partner.js';
import { onRequestGet as vipSeats } from '../functions/api/v1/partner/vip-seats.js';
import { onRequestPost as track } from '../functions/api/v1/track.js';
import { mintPartnerSession } from '../functions/_lib/partner-auth.js';
import { ensureSchemaForEnv } from '../functions/_lib/db.js';
import { isEdgeCacheableRequest } from '../functions/_lib/edge-cache.js';
import { createEnv } from './d1-mock.js';

let env;
let token;
beforeEach(async () => {
  env = createEnv();
  await ensureSchemaForEnv(env);
  env.DB.sqlite.exec(`INSERT INTO partners (id, slug, company_name, email, sector, city, status)
    VALUES (1, 'one', 'One', 'one@example.com', 'F', 'Zürich', 'active'),
           (2, 'two', 'Two', 'two@example.com', 'F', 'Zürich', 'active'),
           (3, 'three', 'Three', 'three@example.com', 'F', 'Bern', 'active');
    INSERT INTO vip_city_slots (partner_id, city_slug, profession_id, status)
    VALUES (1, 'zurich', 'F', 'active'), (2, 'zurich', 'F', 'reserved'), (3, 'bern', 'F', 'active');
    INSERT INTO requests (customer_name, customer_email, category, city, description, tracking_id, status)
    VALUES ('Customer', 'customer@example.com', 'F', 'Bern', 'Help', '12345', 'completed');`);
  token = await mintPartnerSession(env.MATCH_TOKEN_SECRET, {
    partner_id: 1, slug: 'one', email: 'one@example.com', exp: Math.floor(Date.now() / 1000) + 3600
  });
});

it('serves the partner dashboard and counts only occupied seats in its area', async () => {
  const page = partnerDashboard();
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  const html = await page.text();
  assert.match(html, /CHF 29/);
  assert.match(html, /CHF 149/);
  assert.match(html, /CHF 499/);
  assert.match(html, /lead\.public_summary/);
  const url = 'https://rovgo.ch/api/v1/partner/vip-seats';
  const unauth = await vipSeats({ env, request: new Request(url) });
  assert.equal(unauth.status, 401);
  const response = await vipSeats({ env, request: new Request(url, { headers: { Authorization: `Bearer ${token}` } }) });
  assert.deepEqual(await response.json(), { ok: true, occupied: 2, remaining: 1, total: 3 });
});

it('tracks a request with the matching email without exposing it through the URL', async () => {
  const page = clientDashboard();
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  assert.equal(isEdgeCacheableRequest(new Request('https://rovgo.ch/dashboard/client')), false);
  const html = await page.text();
  const nodes = {};
  const ids = ['trackForm', 'message', 'result', 'submit', 'tracking', 'email', 'number', 'status', 'sector', 'city', 'appointment', 'appointmentLabel', 'certificate', 'certificateLabel'];
  for (const id of ids) nodes[id] = { hidden: true, textContent: '', value: '', addEventListener(_name, fn) { this.handler = fn; } };
  nodes.tracking.value = '12345';
  nodes.email.value = 'wrong@example.com';
  const urls = [];
  const sandbox = {
    document: { getElementById: (id) => nodes[id] },
    fetch: async (url, options) => {
      urls.push(url);
      return track({ env, request: new Request('https://rovgo.ch' + url, options) });
    }
  };
  vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], sandbox);
  await nodes.trackForm.handler({ preventDefault() {} });
  assert.equal(nodes.result.hidden, true);
  assert.match(nodes.message.textContent, /stimmt nicht/);
  nodes.email.value = 'customer@example.com';
  await nodes.trackForm.handler({ preventDefault() {} });
  assert.equal(nodes.result.hidden, false);
  assert.equal(nodes.number.textContent, '12345');
  assert.equal(nodes.status.textContent, 'Abgeschlossen');
  assert.ok(urls.every((url) => url === '/api/v1/track'));
});
