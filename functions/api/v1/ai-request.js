import { persistAndNotify, validateIntake } from '../../_lib/intake.js';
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
    required_fields: ['sector', 'customer_name', 'customer_email', 'description'],
    location_rule: 'Provide postal_code or city.',
    optional_fields: ['postal_code', 'city', 'country', 'customer_phone', 'language', 'agent_name'],
    sectors: SECTORS.map((sector) => ({
      key: sector.key,
      name: sector.name,
      aliases: sector.aliases
    })),
    languages: info.languages,
    tracking_ids_start_at: 10001,
    tracking_url_pattern: 'https://rovgo.ch/?track=<id>',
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

  const validation = validateIntake(body, {
    source: 'ai-agent',
    requireSector: true,
    requireLocation: true,
    requireDescription: true
  });
  if (!validation.ok) {
    return jsonResponse({ ok: false, errors: validation.errors }, 400);
  }

  await ensureSchemaForEnv(context.env);
  const created = await persistAndNotify(context.env, {
    ...validation.record,
    source: validation.record.agent_name
      ? `ai-agent:${validation.record.agent_name}`
      : 'ai-agent'
  }, { waitUntil: typeof context.waitUntil === 'function' ? context.waitUntil.bind(context) : undefined });

  if (created.ok === false) {
    return jsonResponse({ ok: false, error: created.error || 'Request cannot be processed' }, created.status || 403);
  }

  return jsonResponse({
    ok: true,
    tracking_id: created.tracking_id,
    tracking_url: created.tracking_url,
    status: created.status,
    email_dispatched: created.email_dispatched
  });
}
