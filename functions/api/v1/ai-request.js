import { createAgentRequest } from '../../_lib/agent-write.js';
import { ensureSchemaForEnv } from '../../_lib/db.js';
import {
  SECTORS,
  jsonResponse,
  optionsResponse,
  platformInfo,
  readJsonBody
} from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  const info = platformInfo();
  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/ai-request',
    methods: ['GET', 'POST', 'OPTIONS'],
    description: 'Accept customer requests from AI agents and return a ROVGO tracking ID starting at 10001.',
    required_fields: ['sector', 'customer_name', 'customer_email', 'description', 'consent'],
    consent_rule: 'consent must be true. The human authorised sharing their contact data with matching providers.',
    location_rule: 'Provide postal_code or city.',
    optional_fields: ['postal_code', 'city', 'country', 'customer_phone', 'language', 'agent_name', 'profession', 'idempotency_key'],
    idempotency: 'Send Idempotency-Key or idempotency_key. A replay returns the original tracking ID.',
    sectors: SECTORS.map((sector) => ({
      key: sector.key,
      name: sector.name,
      aliases: sector.aliases
    })),
    languages: info.languages,
    tracking_ids_start_at: 10001,
    tracking_url_pattern: 'https://rovgo.ch/?track=<id>',
    catalog: 'https://rovgo.ch/api/v1/catalog',
    track: 'https://rovgo.ch/api/v1/track',
    response_example: {
      ok: true,
      tracking_id: '10001',
      tracking_url: 'https://rovgo.ch/?track=10001',
      status: 'received',
      email_dispatched: true
    }
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  await ensureSchemaForEnv(context.env);
  const created = await createAgentRequest(context.env, body, {
    waitUntil: typeof context.waitUntil === 'function' ? context.waitUntil.bind(context) : undefined,
    request: context.request
  }, {
    source: body && body.agent_name ? `ai-agent:${String(body.agent_name).slice(0, 80)}` : 'ai-agent'
  });

  if (!created.ok) {
    const headers = created.retry_after ? { 'Retry-After': String(created.retry_after) } : {};
    return jsonResponse({
      ok: false,
      error: created.error,
      errors: created.errors,
      retry_after: created.retry_after
    }, created.status || 400, headers);
  }

  return jsonResponse({
    ok: true,
    tracking_id: created.tracking_id,
    tracking_url: created.tracking_url,
    status: created.request_status || 'received',
    email_dispatched: created.email_dispatched,
    replayed: Boolean(created.replayed)
  });
}
