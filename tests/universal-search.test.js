import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { onRequestPost } from '../functions/api/v1/universal-search.js';
import { onRequestPost as mcpPost } from '../functions/mcp.js';
import { resetAiDescribeRateLimit } from '../functions/_lib/ai-describe.js';
import { ensureSchemaForEnv } from '../functions/_lib/db.js';
import { createEnv } from './d1-mock.js';

const originalFetch = globalThis.fetch;
let env;
let calls;

function request(body, url = 'https://rovgo.ch/api/v1/universal-search') {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.42' },
    body: JSON.stringify(body)
  });
}

beforeEach(async () => {
  resetAiDescribeRateLimit();
  calls = [];
  env = createEnv({ SERPAPI_KEY: 'test-serp-key', TAVILY_API_KEY: 'test-tavily-key' });
  await ensureSchemaForEnv(env);
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).startsWith('https://serpapi.com/')) {
      return Response.json({ organic_results: [
        { title: 'Flight offers', link: 'https://travel.example/flights', snippet: 'Check current fares' },
        { title: 'Unsafe', link: 'javascript:alert(1)' }
      ] });
    }
    return Response.json({ results: [{ title: 'Worldwide', url: 'https://example.com/result', content: 'Current result' }] });
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('universal search', () => {
  it('routes Swiss services to the local directory without sending contact fields or making a web request', async () => {
    env.DB.sqlite.prepare(`INSERT INTO partners (slug, company_name, email, sector, city, country, status)
      VALUES ('painter-bern', 'Painter Bern', 'partner@example.com', 'F', 'Bern', 'CH', 'active')`).run();
    const response = await onRequestPost({ env, request: request({
      query: 'Maler in Bern', customer_name: 'Private Person', customer_phone: '+41 79 123 45 67'
    }) });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.mode, 'SWISS_LOCAL_SERVICE');
    assert.equal(body.providers[0].name, 'Painter Bern');
    assert.equal('email' in body.providers[0], false);
    assert.equal(calls.length, 0);
  });

  it('routes Swiss flights to SerpApi and masks email, phone and card text before sending', async () => {
    const response = await onRequestPost({ env, request: request({
      query: 'flight Zürich Paris test@example.com +41 79 123 45 67 4111 1111 1111 1111',
      customer_email: 'private@example.com'
    }) });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.mode, 'GLOBAL_TRAVEL_LIVE');
    assert.equal(body.source, 'serpapi');
    assert.equal(body.results.length, 1);
    assert.match(body.notice, /not confirmed/);
    const query = new URL(calls[0].url).searchParams.get('q');
    assert.doesNotMatch(query, /test@example\.com|123 45 67|4111/);
    assert.doesNotMatch(calls[0].url, /private@example\.com/);
    assert.equal(calls[0].options.redirect, 'manual');
  });

  it('uses Tavily for global services and falls back to SerpApi on provider failure', async () => {
    globalThis.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      if (String(url).includes('tavily')) return new Response('', { status: 503 });
      return Response.json({ organic_results: [{ title: 'Plumber', link: 'https://example.com/' }] });
    };
    const response = await onRequestPost({ env, request: request({ query: 'plumber in Paris', customer_phone: '123456789' }) });
    const body = await response.json();
    assert.equal(body.mode, 'UNIVERSAL_WEB_LIVE');
    assert.equal(body.source, 'serpapi');
    assert.equal(calls.length, 2);
    assert.doesNotMatch(calls[0].options.body, /123456789/);
  });

  it('uses official sector hints for local searches and reports upstream failure', async () => {
    env.DB.sqlite.prepare(`INSERT INTO partners (slug, company_name, email, sector, city, country, status)
      VALUES ('f-bern', 'F Company', 'f@example.com', 'F', 'Bern', 'CH', 'active')`).run();
    const local = await onRequestPost({ env, request: request({ query: 'services', country: 'CH', city: 'Bern', officialCode: 'F' }) });
    const body = await local.json();
    assert.equal(body.sector, 'F');
    assert.equal(body.providers[0].name, 'F Company');
    globalThis.fetch = async () => new Response('', { status: 503 });
    const failed = await onRequestPost({ env, request: request({ query: 'flight to Paris' }) });
    assert.equal(failed.status, 502);
    assert.equal((await failed.json()).ok, false);
  });

  it('fails explicitly without live-search credentials or D1 and rejects malformed input', async () => {
    delete env.SERPAPI_KEY;
    delete env.TAVILY_API_KEY;
    const missing = await onRequestPost({ env, request: request({ query: 'flight to Paris' }) });
    assert.equal(missing.status, 503);
    const noDb = await onRequestPost({ env: { TAVILY_API_KEY: 'test' }, request: request({ query: 'latest world news' }) });
    assert.equal(noDb.status, 503);
    const invalid = await onRequestPost({ env, request: request({ query: '' }) });
    assert.equal(invalid.status, 400);
    assert.equal(calls.length, 0);
  });

  it('exposes the same routing through MCP', async () => {
    const response = await mcpPost({ env, request: request({
      jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'universal_search', arguments: { query: 'flight Berlin London' } }
    }, 'https://rovgo.ch/mcp') });
    const body = await response.json();
    assert.equal(body.result.structuredContent.mode, 'GLOBAL_TRAVEL_LIVE');
    assert.equal(body.result.structuredContent.results[0].url, 'https://travel.example/flights');
  });

  it('shares an atomic limit of 10 live searches per IP between REST and MCP', async () => {
    const responses = await Promise.all(Array.from({ length: 11 }, () =>
      onRequestPost({ env, request: request({ query: 'flight Berlin London' }) })
    ));
    assert.equal(responses.filter((response) => response.status === 200).length, 10);
    assert.equal(responses.filter((response) => response.status === 429).length, 1);
    const response = await mcpPost({ env, request: request({
      jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'universal_search', arguments: { query: 'flight Berlin London' } }
    }, 'https://rovgo.ch/mcp') });
    const body = await response.json();
    assert.equal(body.result.structuredContent.status, 429);
    assert.equal(calls.length, 10);
    const anotherIp = new Request('https://rovgo.ch/api/v1/universal-search', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.43' },
      body: JSON.stringify({ query: 'flight Berlin London' })
    });
    assert.equal((await onRequestPost({ env, request: anotherIp })).status, 200);
    env.DB.sqlite.prepare("UPDATE live_search_rate_events SET occurred_at = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) - 60001").run();
    const next = await onRequestPost({ env, request: request({ query: 'flight Berlin London' }) });
    assert.equal(next.status, 200);
  });

  it('fails closed without a Cloudflare IP or a working rate-limit database', async () => {
    const missingIp = new Request('https://rovgo.ch/api/v1/universal-search', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.42' },
      body: JSON.stringify({ query: 'flight Berlin London' })
    });
    assert.equal((await onRequestPost({ env, request: missingIp })).status, 503);
    env.DB.sqlite.exec('DROP TABLE live_search_rate_events');
    assert.equal((await onRequestPost({ env, request: request({ query: 'flight Berlin London' }) })).status, 503);
    assert.equal(calls.length, 0);
  });

  it('keeps hero and public documentation mirrors aligned', () => {
    const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(read('index.html'), /Direkt finden[\s\S]*Sofort abschliessen/);
    assert.match(read('index.html'), /Alle Branchen, Berufe, Services &amp; Projekte — Schweiz &amp; Weltweit\./);
    assert.match(read('index.html'), /0% Provision im Abo \(ab CHF 29\.–\)/);
    assert.equal(read('i18n.js'), read('public/i18n.js'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('llms.txt'), read('public/llms.txt'));
    assert.match(read('AGENTS.md'), /Cloudflare D1/);
  });
});
