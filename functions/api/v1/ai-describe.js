import {
  describeRequest,
  enforceAiDescribeRateLimit,
  validateDescribeInput
} from '../../_lib/ai-describe.js';
import { jsonResponse, optionsResponse, readJsonBody } from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/ai-describe',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'Structure a ROVGO request description and suggest one of 23 NOGA 2025 sectors.',
    required_fields: ['text'],
    optional_fields: ['lang', 'country', 'plz', 'currentSector']
  });
}

export async function onRequestPost(context) {
  const limited = enforceAiDescribeRateLimit(context.request);
  if (!limited.allowed) {
    return jsonResponse({
      ok: false,
      error: 'Too Many Requests',
      retry_after: limited.retry_after
    }, 429, {
      'Retry-After': String(limited.retry_after),
      'Cache-Control': 'no-store'
    });
  }

  const contentType = String(context.request.headers.get('Content-Type') || '').toLowerCase();
  if (contentType && !contentType.includes('application/json') && !contentType.includes('+json')) {
    return jsonResponse({ ok: false, error: 'Content-Type must be application/json' }, 415, {
      'Cache-Control': 'no-store'
    });
  }

  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400, { 'Cache-Control': 'no-store' });
  }

  const validation = validateDescribeInput(body);
  if (!validation.ok) {
    return jsonResponse({ ok: false, error: validation.error }, 400, { 'Cache-Control': 'no-store' });
  }

  const result = await describeRequest(context.env || {}, body, context.request);
  if (!result.ok) {
    return jsonResponse({ ok: false, error: result.error }, 400, { 'Cache-Control': 'no-store' });
  }

  return jsonResponse({
    ok: true,
    text: result.text,
    original: result.original,
    lang: result.lang,
    source: result.source,
    suggestedSector: result.suggestedSector,
    suggestedSectorName: result.suggestedSectorName,
    sectorConfidence: result.sectorConfidence,
    suggestedProfession: result.suggestedProfession || '',
    suggestedProfessionId: result.suggestedProfessionId || ''
  }, 200, { 'Cache-Control': 'no-store' });
}
