const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*'
};

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS
  });
}

function asTrimmedString(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

function sanitizeLimited(value, maxChars, fallback) {
  const text = asTrimmedString(value).slice(0, maxChars);
  return text || fallback;
}

function sanitizeRef(value) {
  const cleaned = asTrimmedString(value).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || 'ai-agent';
}

function buildActionUrl({ sector, language, region, query, ref }) {
  const params = [
    `sector=${encodeURIComponent(sector)}`,
    `lang=${encodeURIComponent(language)}`,
    `region=${encodeURIComponent(region)}`,
    `ref=${encodeURIComponent(ref)}`
  ];
  if (query) {
    params.push(`q=${encodeURIComponent(query)}`);
  }
  return `https://rovgo.ch/?${params.join('&')}`;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS
  });
}

export async function onRequestPost(context) {
  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    body = {};
  }

  const sector = sanitizeLimited(body.sector, 80, 'general');
  const language = sanitizeLimited(body.language, 10, 'de');
  const region = sanitizeLimited(body.region, 30, 'CH');
  const query = asTrimmedString(body.query).slice(0, 300);
  const ref = sanitizeRef(body.ref);
  const action_url = buildActionUrl({ sector, language, region, query, ref });

  return jsonResponse({
    status: 'ready',
    platform: 'ROVGO.CH',
    headquarters: '3427 Utzenstorf, Bern, Switzerland',
    commission: '0% lifetime (First deal free)',
    compliance: 'Swiss nDSG',
    payment_methods: ['TWINT', 'Stripe', 'Swiss QR-Bill'],
    matched_sector: sector,
    action_url,
    timestamp: new Date().toISOString()
  }, 200);
}
