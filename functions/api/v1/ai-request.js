import { ensureSchemaForEnv } from '../../_lib/db.js';
import { resolveProfession } from '../../_lib/professions.js';
import { startLeadOtp } from '../../_lib/paid-leads.js';
import {
  SECTORS,
  asTrimmedString,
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
    description: 'Start a customer request from an AI agent. Email OTP must be verified before the request is visible to businesses.',
    required_fields: ['sector', 'customer_name', 'customer_email', 'description', 'consent'],
    consent_rule: 'consent must be true. Email OTP verification is also required before any business notification.',
    location_rule: 'Provide a specific city and sector for matching.',
    optional_fields: ['postal_code', 'city', 'country', 'customer_phone', 'language', 'agent_name', 'profession', 'idempotency_key'],
    idempotency: 'Send Idempotency-Key or idempotency_key to replay the same active OTP challenge; challenges expire after 10 minutes.',
    sectors: SECTORS.map((sector) => ({
      key: sector.key,
      name: sector.name,
      aliases: sector.aliases
    })),
    languages: info.languages,
    catalog: 'https://rovgo.ch/api/v1/catalog',
    response_example: {
      ok: true,
      challenge_id: '...',
      status: 'OTP_SENT',
      expires_in_seconds: 600
    }
  });
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  await ensureSchemaForEnv(context.env);
  const consent = body.consent === true || body.consent === 1 ||
    ['true', '1', 'yes', 'on'].includes(asTrimmedString(body.consent).toLowerCase());
  if (!consent) return jsonResponse({ ok: false, error: 'consent is required' }, 400);
  const profession = asTrimmedString(body.profession || body.beruf);
  const resolvedProfession = profession ? resolveProfession(profession) : null;
  if (profession && !resolvedProfession) {
    return jsonResponse({ ok: false, errors: ['profession must be an official EFZ or EBA title'] }, 400);
  }
  const result = await startLeadOtp(context.env, {
    ...body,
    ...(resolvedProfession ? { profession: resolvedProfession.id } : {}),
    source: body.agent_name ? `ai-agent:${String(body.agent_name).slice(0, 80)}` : 'ai-agent'
  }, { request: context.request });
  const headers = result.retry_after ? { 'Retry-After': String(result.retry_after) } : {};
  return jsonResponse(result, Number.isInteger(result.status) ? result.status : 200, headers);
}
