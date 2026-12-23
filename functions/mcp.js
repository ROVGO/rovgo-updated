import { persistAndNotify, validateIntake } from './_lib/intake.js';
import { ensureSchemaForEnv, hasDb, safeFirst, searchActivePartners } from './_lib/db.js';
import { buildInstantEstimate } from './_lib/estimates.js';
import { submitInstantRequest } from './_lib/instant-request.js';
import { applySpamShield } from './_lib/spam-shield.js';
import { constantTimeEqual } from './_lib/crypto.js';
import {
  asTrimmedString,
  buildRepeatRequestUrl,
  isValidEmail,
  jsonResponse,
  optionsResponse,
  platformInfo,
  resolveSector,
  sanitizeLang,
  sanitizeLimited
} from './_lib/platform.js';

const REQUEST_STATUS_ERROR = 'Request not found or verification email does not match';
const DUMMY_STATUS_EMAIL = 'missing-request@invalid.invalid';
const APPOINTMENT_STATUSES = new Set(['proposed', 'confirmed', 'completed']);

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = {
  name: 'rovgo-mcp',
  title: 'ROVGO.CH MCP Server',
  version: '1.0.0'
};

const TOOLS = [
  {
    name: 'get_platform_info',
    description: 'Return ROVGO.CH platform facts: 23 sectors, 20 languages, 0% commission, first deal 100% free, geo-pricing 29/14/7 CHF, payment methods, headquarters, and machine endpoints.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'search_services',
    description: 'Search active ROVGO partners by sector, postal code, city, and country. Returns structured metadata and guidance if the partner directory is not initialized yet.',
    inputSchema: {
      type: 'object',
      properties: {
        sector: { type: 'string', description: 'Sector key or alias, for example IT, Handwerk, or K.' },
        postal_code: { type: 'string' },
        city: { type: 'string' },
        country: { type: 'string', description: 'ISO-2 country code, default CH.' },
        limit: { type: 'integer', minimum: 1, maximum: 25 }
      },
      additionalProperties: false
    }
  },
  {
    name: 'create_booking_request',
    description: 'Create a ROVGO customer request, allocate a tracking ID starting at 10001, and send confirmation emails when Brevo is configured.',
    inputSchema: {
      type: 'object',
      required: ['sector', 'customer_name', 'customer_email', 'description'],
      properties: {
        sector: { type: 'string' },
        postal_code: { type: 'string' },
        city: { type: 'string' },
        customer_name: { type: 'string' },
        customer_email: { type: 'string' },
        customer_phone: { type: 'string' },
        description: { type: 'string' },
        language: { type: 'string' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'create_instant_request',
    description: 'Create an instant ROVGO request with automatic sector and Swiss city classification. Returns a sequential order_tracking_id starting at 10001.',
    inputSchema: {
      type: 'object',
      required: ['description', 'customer_name'],
      properties: {
        description: { type: 'string' },
        customer_name: { type: 'string' },
        customer_email: { type: 'string' },
        customer_phone: { type: 'string' },
        city: { type: 'string' },
        postal_code: { type: 'string' },
        sector: { type: 'string' },
        language: { type: 'string' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_instant_estimate',
    description: 'Return a clearly non-binding Swiss market scope and estimate range for a service, with the ROVGO 0% Provision guarantee.',
    inputSchema: {
      type: 'object',
      required: ['description'],
      properties: {
        description: { type: 'string' },
        service: { type: 'string' },
        city: { type: 'string' },
        canton: { type: 'string' },
        postal_code: { type: 'string' },
        sector: { type: 'string' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_request_status',
    description: 'Look up a ROVGO request with tracking_number and the matching customer_email. Returns a minimal non-PII status payload. Any mismatch returns the same generic verification error.',
    inputSchema: {
      type: 'object',
      required: ['tracking_number', 'customer_email'],
      properties: {
        tracking_number: {
          type: 'string',
          description: 'Tracking number such as 10001 or ROV-10001.'
        },
        customer_email: {
          type: 'string',
          description: 'Customer email used when the request was submitted.'
        }
      },
      additionalProperties: false
    }
  }
];

function normalizeTrackingNumber(value) {
  const raw = asTrimmedString(value).toUpperCase().replace(/\s+/g, '');
  if (!raw) return '';
  const stripped = raw.replace(/^ROVGO-/, '').replace(/^ROV-/, '');
  if (/^[0-9]{4,12}$/.test(stripped)) return stripped;
  return '';
}

function requestStageLabel(status) {
  const value = asTrimmedString(status).toLowerCase();
  if (value === 'received' || value === 'open') return 'received';
  if (value === 'matching') return 'matching';
  if (value === 'accepted') return 'accepted';
  if (value === 'completed') return 'completed';
  return value || 'received';
}

function appointmentStage(status) {
  const value = asTrimmedString(status).toLowerCase();
  return APPOINTMENT_STATUSES.has(value) ? value : 'none';
}

function statusToolError(message) {
  return {
    isError: true,
    ...toolText({ ok: false, error: message })
  };
}

async function lookupRequestStatus(input, env) {
  const trackingNumber = normalizeTrackingNumber(input.tracking_number);
  const customerEmail = asTrimmedString(input.customer_email).toLowerCase();
  if (!trackingNumber || !isValidEmail(customerEmail)) {
    return statusToolError('tracking_number and a valid customer_email are required');
  }
  if (!hasDb(env)) {
    return statusToolError('Database is unavailable');
  }

  await ensureSchemaForEnv(env);
  const found = await safeFirst(
    env,
    `SELECT id, tracking_id, customer_email, status, sector, category, city, created_at, lang, language
     FROM requests
     WHERE tracking_id = ? OR tracking_id = ?
     LIMIT 1`,
    [trackingNumber, `ROV-${trackingNumber}`]
  );
  if (!found.ok) {
    return statusToolError('Database is unavailable');
  }

  const storedEmail = found.row
    ? asTrimmedString(found.row.customer_email).toLowerCase()
    : DUMMY_STATUS_EMAIL;
  const emailMatches = await constantTimeEqual(customerEmail, storedEmail || DUMMY_STATUS_EMAIL);
  if (!found.row || !emailMatches) {
    return statusToolError(REQUEST_STATUS_ERROR);
  }

  const requestId = Number(found.row.id);
  const trackingId = asTrimmedString(found.row.tracking_id) || trackingNumber;
  const sector = asTrimmedString(found.row.sector || found.row.category);
  const city = asTrimmedString(found.row.city);
  const lang = sanitizeLang(found.row.lang || found.row.language);

  const matchCount = await safeFirst(
    env,
    `SELECT COUNT(*) AS total FROM matches WHERE request_id = ?`,
    [requestId]
  );
  const appointment = await safeFirst(
    env,
    `SELECT status FROM appointments
     WHERE order_tracking_id = ? OR order_tracking_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [trackingId, trackingNumber]
  );
  const certificate = await safeFirst(
    env,
    `SELECT verification_code FROM work_certificates
     WHERE order_tracking_id = ? OR order_tracking_id = ?
     ORDER BY id DESC
     LIMIT 1`,
    [trackingId, trackingNumber]
  );

  const payload = {
    ok: true,
    tracking_number: trackingId,
    status: requestStageLabel(found.row.status),
    sector,
    created_at: found.row.created_at || '',
    matched_partners_count: matchCount.ok && matchCount.row ? Number(matchCount.row.total) || 0 : 0,
    appointment_status: appointment.ok && appointment.row
      ? appointmentStage(appointment.row.status)
      : 'none',
    repeat_request_url: buildRepeatRequestUrl({ sector, city, lang })
  };
  if (city) payload.city = city;
  if (certificate.ok && certificate.row && certificate.row.verification_code) {
    payload.certificate_code = certificate.row.verification_code;
  }
  return toolText(payload);
}

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id: id === undefined ? null : id, result };
}

function rpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id: id === undefined ? null : id, error };
}

function toolText(payload) {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2)
      }
    ],
    structuredContent: payload
  };
}

async function callTool(name, args, env, runtime = {}) {
  const input = args && typeof args === 'object' && !Array.isArray(args) ? args : {};

  if (name === 'get_platform_info') {
    return toolText(platformInfo());
  }

  if (name === 'search_services') {
    await ensureSchemaForEnv(env);
    const sector = resolveSector(input.sector);
    const result = await searchActivePartners(env, {
      sector: sanitizeLimited(input.sector, 80, ''),
      sector_key: sector ? sector.key : '',
      postal_code: sanitizeLimited(input.postal_code, 16, ''),
      city: sanitizeLimited(input.city, 80, ''),
      country: sanitizeLimited(input.country, 8, ''),
      limit: input.limit
    });
    return toolText({
      platform: 'ROVGO.CH',
      query: {
        sector: sector ? sector.key : sanitizeLimited(input.sector, 80, ''),
        postal_code: sanitizeLimited(input.postal_code, 16, ''),
        city: sanitizeLimited(input.city, 80, ''),
        country: sanitizeLimited(input.country, 8, ''),
        limit: Math.min(Math.max(Number(input.limit) || 10, 1), 25)
      },
      db_ready: result.db_ready,
      count: result.partners.length,
      partners: result.partners,
      guidance: result.guidance
    });
  }

  if (name === 'create_booking_request') {
    const validation = validateIntake(input, {
      source: 'mcp',
      requireSector: true,
      requireLocation: true,
      requireDescription: true
    });
    if (!validation.ok) {
      return {
        isError: true,
        ...toolText({ ok: false, errors: validation.errors })
      };
    }
    await ensureSchemaForEnv(env);
    const shielded = await applySpamShield(env, runtime.request, validation.record);
    if (!shielded.ok) {
      return {
        isError: true,
        ...toolText({ ok: false, errors: shielded.errors, retry_after: shielded.retry_after })
      };
    }
    const created = await persistAndNotify(env, validation.record, runtime);
    if (created.ok === false) {
      return {
        isError: true,
        ...toolText({ ok: false, error: created.error || 'Request cannot be processed' })
      };
    }
    return toolText({
      ok: true,
      tracking_id: created.tracking_id,
      tracking_url: created.tracking_url,
      status: created.status,
      email_dispatched: created.email_dispatched,
      stored: created.stored,
      confirmation: `ROVGO.CH received the request. Tracking ID ${created.tracking_id}.`
    });
  }

  if (name === 'create_instant_request') {
    await ensureSchemaForEnv(env);
    const created = await submitInstantRequest(env, { ...input, source: 'mcp-instant' }, runtime);
    if (!created.ok) {
      return {
        isError: true,
        ...toolText(created.body)
      };
    }
    return toolText({
      ok: true,
      order_tracking_id: created.body.order_tracking_id,
      tracking_id: created.body.tracking_id,
      tracking_url: created.body.tracking_url,
      sector: created.body.sector,
      city: created.body.city,
      status: created.body.status,
      confirmation: created.body.confirmation
    });
  }

  if (name === 'get_instant_estimate') {
    const description = sanitizeLimited(input.description || input.service || input.query, 2000, '');
    if (description.length < 4) {
      return {
        isError: true,
        ...toolText({ ok: false, errors: ['description is required'] })
      };
    }
    return toolText(buildInstantEstimate(input));
  }

  if (name === 'get_request_status') {
    return lookupRequestStatus(input, env);
  }

  return null;
}

async function handleRpc(message, env, runtime = {}) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return rpcError(null, -32600, 'Invalid Request');
  }
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(message.id, -32600, 'Invalid Request');
  }

  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;

  if (method === 'notifications/initialized' || method === 'initialized') {
    return null;
  }

  if (method === 'initialize') {
    return rpcResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false }
      },
      serverInfo: SERVER_INFO,
      instructions: 'ROVGO.CH MCP server for platform facts, partner search, and booking requests. Headquarters: 3427 Utzenstorf, Kanton Bern, Switzerland.'
    });
  }

  if (method === 'ping') {
    return rpcResult(id, {});
  }

  if (method === 'tools/list') {
    return rpcResult(id, { tools: TOOLS });
  }

  if (method === 'tools/call') {
    const name = params && params.name;
    const args = params && (params.arguments || params.args) || {};
    if (!name) return rpcError(id, -32602, 'Invalid params: tool name is required');
    const result = await callTool(String(name), args, env, runtime);
    if (!result) return rpcError(id, -32601, `Unknown tool: ${name}`);
    return rpcResult(id, result);
  }

  if (isNotification) return null;
  return rpcError(id, -32601, `Method not found: ${method}`);
}

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  return jsonResponse({
    ok: true,
    transport: 'json-rpc-2.0-http',
    protocol: 'mcp',
    protocolVersion: PROTOCOL_VERSION,
    serverInfo: SERVER_INFO,
    capabilities: { tools: { listChanged: false } },
    endpoint: 'https://rovgo.ch/mcp',
    methods: ['initialize', 'notifications/initialized', 'ping', 'tools/list', 'tools/call'],
    tools: TOOLS.map((tool) => ({ name: tool.name, description: tool.description })),
    documentation: {
      post: 'Send a JSON-RPC 2.0 object to POST /mcp',
      cors: true
    }
  });
}

export async function onRequestPost(context) {
  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse(rpcError(null, -32700, 'Parse error'), 400);
  }

  const runtime = {
    waitUntil: typeof context.waitUntil === 'function' ? context.waitUntil.bind(context) : undefined,
    request: context.request
  };

  if (Array.isArray(body)) {
    const replies = [];
    for (const item of body) {
      const reply = await handleRpc(item, context.env, runtime);
      if (reply) replies.push(reply);
    }
    if (!replies.length) {
      return new Response(null, { status: 202, headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    return jsonResponse(replies);
  }

  const reply = await handleRpc(body, context.env, runtime);
  if (!reply) {
    return new Response(null, { status: 202, headers: { 'Access-Control-Allow-Origin': '*' } });
  }
  return jsonResponse(reply);
}
