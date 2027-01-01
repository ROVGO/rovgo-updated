import { consentGiven } from './_lib/agent-write.js';
import { startLeadOtp } from './_lib/paid-leads.js';
import { describeRequest, enforceAiDescribeRateLimit } from './_lib/ai-describe.js';
import { ensureSchemaForEnv, searchActivePartners } from './_lib/db.js';
import { buildInstantEstimate } from './_lib/estimates.js';
import { searchProfessions } from './_lib/professions.js';
import { lookupRequestStatus, REQUEST_STATUS_ERROR } from './_lib/request-status.js';
import { universalSearch } from './_lib/universal-search.js';
import { SECTORS } from './_lib/platform.js';
import {
  jsonResponse,
  optionsResponse,
  platformInfo,
  resolveSector,
  sanitizeLimited
} from './_lib/platform.js';

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = {
  name: 'rovgo-mcp',
  title: 'ROVGO.CH MCP Server',
  version: '1.0.0'
};

const TOOLS = [
  {
    name: 'universal_search',
    description: 'Search the Swiss ROVGO directory or live global web results. Travel results are not confirmed bookings.',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string' },
        lang: { type: 'string' },
        country: { type: 'string' },
        city: { type: 'string' },
        sector: { type: 'string' },
        officialCode: { type: 'string' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_platform_info',
    description: 'Return ROVGO.CH platform facts: 23 sectors, 20 languages, country-tiered business subscriptions, 0% commission with subscription or 5% without (minimum CHF 8), individual pricing, payment methods, headquarters, and machine endpoints.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'search_catalog',
    description: 'Search the 23 NOGA sectors and official Swiss EFZ/EBA professions. Profession titles are never invented.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        sector: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 25 }
      },
      additionalProperties: false
    }
  },
  {
    name: 'suggest_request',
    description: 'Turn free text into a NOGA sector, an official EFZ/EBA profession when one matches exactly, and a clear description.',
    inputSchema: {
      type: 'object',
      required: ['text'],
      properties: {
        text: { type: 'string' },
        lang: { type: 'string' },
        country: { type: 'string' },
        postal_code: { type: 'string' }
      },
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
    description: 'Start a ROVGO customer request. An email OTP must be verified before businesses are notified.',
    inputSchema: {
      type: 'object',
      required: ['sector', 'city', 'customer_name', 'customer_email', 'description', 'consent'],
      properties: {
        sector: { type: 'string' },
        postal_code: { type: 'string' },
        city: { type: 'string' },
        customer_name: { type: 'string' },
        customer_email: { type: 'string' },
        customer_phone: { type: 'string' },
        description: { type: 'string' },
        language: { type: 'string' },
        profession: { type: 'string', description: 'Official EFZ or EBA title only.' },
        matching_mode: { type: 'string', description: 'offerten (default) or sofortauftrag.' },
        remote_service: { type: 'boolean' },
        consent: { type: 'boolean', description: 'Must be true. The human authorised sharing contact data.' },
        idempotency_key: { type: 'string' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'create_instant_request',
    description: 'Start an instant ROVGO request. Requires email OTP verification before matching or business notification.',
    inputSchema: {
      type: 'object',
      required: ['description', 'customer_name', 'customer_email', 'city', 'sector', 'consent'],
      properties: {
        description: { type: 'string' },
        customer_name: { type: 'string' },
        customer_email: { type: 'string' },
        customer_phone: { type: 'string' },
        city: { type: 'string' },
        postal_code: { type: 'string' },
        sector: { type: 'string' },
        language: { type: 'string' },
        consent: { type: 'boolean', description: 'Must be true. The human authorized contact data sharing.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_instant_estimate',
    description: 'Return a clearly non-binding Swiss market scope and estimate range for a service, with the ROVGO 0% Provision im Abo oder 5% pro Auftrag ohne Abo guarantee.',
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

function statusToolError(message) {
  return {
    isError: true,
    ...toolText({ ok: false, error: message })
  };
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

  if (name === 'universal_search') {
    const result = await universalSearch(env, input, runtime.request);
    return result.ok ? toolText(result) : { isError: true, ...toolText(result) };
  }

  if (name === 'get_platform_info') {
    return toolText(platformInfo());
  }

  if (name === 'search_catalog') {
    const query = sanitizeLimited(input.query || input.q, 80, '');
    const sector = resolveSector(input.sector);
    const sectorKey = sector && SECTORS.some((item) => item.key === sector.key) ? sector.key : '';
    const q = query.toLowerCase();
    return toolText({
      ok: true,
      sectors: SECTORS.filter((item) => {
        if (!q) return true;
        return [item.key, item.name, ...(item.aliases || [])].join(' ').toLowerCase().includes(q);
      }).map((item) => ({ key: item.key, name: item.name })),
      professions: searchProfessions(query, sectorKey, input.limit).map((job) => ({
        id: job.id,
        title: job.title,
        noga: job.noga,
        cert: job.cert
      }))
    });
  }

  if (name === 'suggest_request') {
    const limited = enforceAiDescribeRateLimit(runtime.request || { headers: { get: () => '' } });
    if (!limited.allowed) return statusToolError('Too Many Requests');
    const result = await describeRequest(env, {
      text: input.text,
      lang: input.lang || input.language,
      country: input.country,
      plz: input.postal_code || input.plz
    }, runtime.request);
    if (!result.ok) return statusToolError(result.error);
    return toolText({
      ok: true,
      text: result.text,
      lang: result.lang,
      source: result.source,
      suggestedSector: result.suggestedSector,
      suggestedSectorName: result.suggestedSectorName,
      suggestedProfession: result.suggestedProfession || '',
      suggestedProfessionId: result.suggestedProfessionId || ''
    });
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
    await ensureSchemaForEnv(env);
    const created = await startLeadOtp(env, { ...input, source: 'mcp' }, runtime);
    if (!created.ok) {
      return {
        isError: true,
        ...toolText(created)
      };
    }
    return toolText({
      ok: true,
      challenge_id: created.challenge_id,
      status: created.status,
      expires_in_seconds: created.expires_in_seconds,
      verification: 'The customer must submit the email OTP to /api/v1/leads/verify before matching or notification.'
    });
  }

  if (name === 'create_instant_request') {
    if (!consentGiven(input)) {
      return statusToolError('consent is required: the human must authorise sharing contact data');
    }
    await ensureSchemaForEnv(env);
    const created = await startLeadOtp(env, { ...input, source: 'mcp-instant' }, runtime);
    if (!created.ok) {
      return {
        isError: true,
        ...toolText(created)
      };
    }
    return toolText({
      ok: true,
      challenge_id: created.challenge_id,
      status: created.status,
      expires_in_seconds: created.expires_in_seconds,
      verification: 'Businesses are not notified until the customer verifies the email OTP.'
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
    const result = await lookupRequestStatus(input, env);
    if (!result.ok) return statusToolError(result.error || REQUEST_STATUS_ERROR);
    return toolText(result);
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
