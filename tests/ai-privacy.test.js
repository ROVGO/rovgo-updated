import assert from 'node:assert/strict';
import { it } from 'node:test';
import { maskAiText, requestAiDescription, restoreAiText } from '../public/rovgo-ai-privacy.js';
import { describeRequest } from '../functions/_lib/ai-describe.js';

it('masks common email, telephone, and payment-card patterns', () => {
  const text = 'Repair: test@example.com, +41 79 123 45 67, 4111 1111 1111 1111.';
  const masked = maskAiText(text);
  assert.equal(masked, 'Repair: [redacted], [redacted], [redacted].');
  assert.equal(maskAiText('Repair in 3011 tomorrow'), 'Repair in 3011 tomorrow');
  assert.equal(maskAiText('اتصل ٠١٢٣٤٥٦٧٨٩'), 'اتصل [redacted]');
  assert.equal(maskAiText('Card 4111\u00a01111\u202f1111 1111'), 'Card [redacted]');
  assert.equal(restoreAiText('Scope: repair [redacted]', 'repair test@example.com'), 'Scope: repair test@example.com');
  assert.equal(restoreAiText('No matching scope', 'repair test@example.com'), 'repair test@example.com');
});

it('sends only masked text and service fields to the description API', async () => {
  const originalFetch = globalThis.fetch;
  let body;
  globalThis.fetch = async (_, options) => {
    body = JSON.parse(options.body);
    return new Response(JSON.stringify({ ok: true, source: 'workers-ai' }));
  };
  try {
    await requestAiDescription({
      text: 'Repair test@example.com +41 79 123 45 67',
      lang: 'en', currentSector: 'F', name: 'Example', phone: '123456789', email: 'test@example.com'
    });
    assert.deepEqual(body, { text: 'Repair [redacted] [redacted]', lang: 'en', currentSector: 'F' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

it('masks direct API and MCP descriptions before passing them to a model', async () => {
  let modelText = '';
  const env = {
    AI: {
      run: async (_, payload) => {
        modelText = payload.messages[1].content;
        return { response: 'elektroinstallateur-efz|F|-|-' };
      }
    }
  };
  const result = await describeRequest(env, {
    text: 'Electrician test@example.com 4111 1111 1111 1111',
    name: 'Example', email: 'test@example.com', phone: '123456789', lang: 'en'
  });
  assert.equal(result.source, 'workers-ai');
  assert.equal(modelText, 'Electrician [redacted] [redacted]');
});

it('surfaces rate-limited requests instead of presenting them as success', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('', { status: 429 });
  try {
    await assert.rejects(requestAiDescription({ text: 'repair', lang: 'en' }), /rate_limit/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
