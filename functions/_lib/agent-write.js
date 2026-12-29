import { persistAndNotify, validateIntake } from './intake.js';
import { resolveProfession } from './professions.js';
import { applySpamShield, clientIpFromRequest } from './spam-shield.js';
import { sha256Hex } from './crypto.js';
import { ensureSchemaForEnv, hasDb, safeFirst, safeRun } from './db.js';
import { asTrimmedString, sanitizeLimited } from './platform.js';

export function consentGiven(body) {
  const value = body && (body.consent ?? body.human_consent ?? body.privacy_consent);
  return value === true || value === 'true' || value === 1 || value === '1';
}

export function readIdempotencyKey(request, body) {
  const header = request && request.headers ? asTrimmedString(request.headers.get('Idempotency-Key')) : '';
  const raw = header || asTrimmedString(body && (body.idempotency_key || body.idempotencyKey));
  return raw.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 80);
}

function withProfession(record, profession) {
  if (!profession) return record;
  const prefix = `Beruf: ${profession.title}`;
  const description = asTrimmedString(record.description);
  return {
    ...record,
    profession: profession.title,
    description: description.startsWith(prefix) ? description : `${prefix}\n${description}`
  };
}

export async function createAgentRequest(env, body, runtime = {}, options = {}) {
  if (!consentGiven(body)) {
    return { ok: false, status: 400, errors: ['consent is required: the human must authorise sharing contact data'] };
  }

  const professionRaw = sanitizeLimited(body && (body.profession || body.beruf), 120, '');
  let profession = null;
  if (professionRaw) {
    profession = resolveProfession(professionRaw);
    if (!profession) {
      return { ok: false, status: 400, errors: ['profession must be an official EFZ or EBA title'] };
    }
  }

  const validation = validateIntake(body, {
    source: options.source || 'ai-agent',
    requireSector: true,
    requireLocation: true,
    requireDescription: true
  });
  if (!validation.ok) {
    return { ok: false, status: 400, errors: validation.errors };
  }

  await ensureSchemaForEnv(env);
  const idempotencyKey = readIdempotencyKey(runtime.request, body);
  const scopedKey = idempotencyKey
    ? await sha256Hex([
      clientIpFromRequest(runtime.request),
      asTrimmedString(validation.record.customer_email).toLowerCase(),
      idempotencyKey
    ].join('|'))
    : '';
  if (scopedKey && hasDb(env)) {
    const existing = await safeFirst(
      env,
      `SELECT tracking_id FROM agent_idempotency WHERE idempotency_key = ? LIMIT 1`,
      [scopedKey]
    );
    if (existing.ok && existing.row && existing.row.tracking_id) {
      return {
        ok: true,
        status: 200,
        replayed: true,
        tracking_id: existing.row.tracking_id,
        tracking_url: `https://rovgo.ch/?track=${encodeURIComponent(existing.row.tracking_id)}`,
        order_tracking_id: existing.row.tracking_id,
        status_label: 'received'
      };
    }
  }

  const record = withProfession({
    ...validation.record,
    source: options.source || (validation.record.agent_name ? `ai-agent:${validation.record.agent_name}` : 'ai-agent')
  }, profession);

  const shielded = await applySpamShield(env, runtime.request, record);
  if (!shielded.ok) {
    return {
      ok: false,
      status: shielded.status || 429,
      retry_after: shielded.retry_after,
      errors: shielded.errors
    };
  }

  const created = await persistAndNotify(env, record, runtime);
  if (created.ok === false) {
    return { ok: false, status: created.status || 403, error: created.error || 'Request cannot be processed' };
  }

  if (scopedKey && hasDb(env) && created.tracking_id) {
    await safeRun(
      env,
      `INSERT OR IGNORE INTO agent_idempotency (idempotency_key, tracking_id) VALUES (?, ?)`,
      [scopedKey, created.tracking_id]
    );
  }

  return {
    ok: true,
    status: 200,
    replayed: false,
    tracking_id: created.tracking_id,
    order_tracking_id: created.tracking_id,
    tracking_url: created.tracking_url,
    request_status: created.status,
    email_dispatched: created.email_dispatched,
    stored: created.stored
  };
}
