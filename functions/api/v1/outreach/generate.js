const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

const ALLOWED_LANGS = new Set(['de', 'en', 'ar']);
const SIGNATURE = 'ROVGO.CH Team – Human & AI Operations | 3427 Utzenstorf, Bern, Switzerland';

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS
  });
}

function asTrimmedString(value) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

function sanitizeLimited(value, maxChars, fallback) {
  const text = asTrimmedString(value).slice(0, maxChars);
  return text || fallback;
}

function sanitizeCampaign(value) {
  const cleaned = asTrimmedString(value).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || 'ch-b2b';
}

function sanitizeLang(value) {
  const lang = asTrimmedString(value).toLowerCase();
  return ALLOWED_LANGS.has(lang) ? lang : 'de';
}

function extractBearerToken(headerValue) {
  const header = asTrimmedString(headerValue);
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

async function constantTimeEqual(left, right) {
  const encoder = new TextEncoder();
  const keyMaterial = encoder.encode('rovgo-outreach-compare');
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const [leftSig, rightSig] = await Promise.all([
    crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(String(left))),
    crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(String(right)))
  ]);
  const a = new Uint8Array(leftSig);
  const b = new Uint8Array(rightSig);
  let diff = a.length === b.length ? 0 : 1;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    diff |= (a[i] || 0) ^ (b[i] || 0);
  }
  return diff === 0;
}

function buildTrackingUrl({ sector, country, campaign }) {
  return (
    'https://rovgo.ch/?sector=' + encodeURIComponent(sector) +
    '&country=' + encodeURIComponent(country) +
    '&ref=' + encodeURIComponent(campaign)
  );
}

function greetingName(company) {
  return company || 'Team';
}

function buildEmail({ lang, company, city, country, sector, trackingUrl }) {
  const name = greetingName(company);
  const place = city ? `${city}, ${country}` : country;

  if (lang === 'en') {
    return {
      subject: `ROVGO.CH for ${name}: 0% commission for subscribers, or 5% per job without a subscription, first deal 100% free`,
      body: [
        `Hello ${name},`,
        '',
        `I am writing to you personally from ROVGO in Utzenstorf, Canton Bern. We built ROVGO so people and AI can find the right service across 23 sectors and 20 languages, with a fair model that stays simple.`,
        '',
        `For ${name} in ${place}, this is what ROVGO offers in ${sector}:`,
        '- 0% commission for subscribers, or 5% per job without a subscription',
        '- First deal 100% free',
        '- 23 sectors: Swiss NOGA A–V plus individual projects',
        '- 20 languages, including right-to-left support',
        '- Swiss nDSG / FADP compliance',
        '- Payment with TWINT, Stripe, and Swiss QR-Bill',
        '',
        'If you would like to see matching requests on ROVGO, open this link:',
        trackingUrl,
        '',
        'Warm regards,',
        SIGNATURE
      ].join('\n')
    };
  }

  if (lang === 'ar') {
    return {
      subject: `ROVGO.CH لـ ${name}: عمولة 0% مدى الحياة وأول صفقة مجانية 100%`,
      body: [
        `مرحباً ${name}،`,
        '',
        'أكتب إليكم شخصياً من ROVGO في أوتزنشتورف، كانتون برن. أنشأنا ROVGO حتى يجد الناس والذكاء الاصطناعي الخدمة المناسبة عبر 23 قطاعاً و20 لغة، بنموذج عادل وواضح.',
        '',
        `بالنسبة إلى ${name} في ${place}، هذا ما تقدمه ROVGO في قطاع ${sector}:`,
        '- عمولة 0% مدى الحياة',
        '- أول صفقة مجانية 100%',
        '- 23 قطاعاً وفق التصنيف السويسري NOGA من A إلى V إضافة إلى المشاريع الفردية',
        '- 20 لغة مع دعم الكتابة من اليمين إلى اليسار',
        '- الامتثال لقانون حماية البيانات السويسري nDSG / FADP',
        '- الدفع عبر TWINT وStripe وفاتورة QR السويسرية',
        '',
        'إذا رغبتم في رؤية الطلبات المناسبة على ROVGO، افتحوا هذا الرابط:',
        trackingUrl,
        '',
        'مع أطيب التحيات،',
        SIGNATURE
      ].join('\n')
    };
  }

  return {
    subject: `ROVGO.CH für ${name}: 0% Provision im Abo oder 5% pro Auftrag ohne Abo lebenslang, erster Abschluss 100% gratis`,
    body: [
      `Guten Tag ${name},`,
      '',
      'ich schreibe Ihnen persönlich von ROVGO aus Utzenstorf im Kanton Bern. Wir haben ROVGO gebaut, damit Menschen und KI in 23 Branchen und 20 Sprachen die passende Leistung finden – mit einem fairen Modell, das einfach bleibt.',
      '',
      `Für ${name} in ${place} bietet ROVGO im Bereich ${sector}:`,
      '- 0% Provision im Abo oder 5% pro Auftrag ohne Abo, lebenslang',
      '- Erster Abschluss 100% gratis',
      '- 23 Branchen: Schweizer NOGA A–V plus individuelle Projekte',
      '- 20 Sprachen, inklusive Rechts-nach-links-Unterstützung',
      '- Schweizer Datenschutz nach nDSG / FADP',
      '- Zahlung mit TWINT, Stripe und Swiss QR-Rechnung',
      '',
      'Wenn Sie passende Anfragen auf ROVGO sehen möchten, öffnen Sie diesen Link:',
      trackingUrl,
      '',
      'Freundliche Grüsse',
      SIGNATURE
    ].join('\n')
  };
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS
  });
}

export async function onRequestPost(context) {
  const adminKey = context && context.env ? String(context.env.OUTREACH_ADMIN_KEY || '').trim() : '';
  if (!adminKey) {
    return jsonResponse({ error: 'Outreach generator not configured' }, 503);
  }

  const provided = extractBearerToken(context.request && context.request.headers
    ? context.request.headers.get('Authorization')
    : '');
  const authorized = provided ? await constantTimeEqual(provided, adminKey) : false;
  if (!authorized) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    body = {};
  }

  const company = sanitizeLimited(body.company, 120, '');
  const city = sanitizeLimited(body.city, 80, '');
  const country = sanitizeLimited(body.country, 30, 'CH');
  const sector = sanitizeLimited(body.sector, 80, 'IT');
  const lang = sanitizeLang(body.lang);
  const campaign = sanitizeCampaign(body.campaign);
  const tracking_url = buildTrackingUrl({ sector, country, campaign });
  const email = buildEmail({ lang, company, city, country, sector, trackingUrl: tracking_url });

  return jsonResponse({
    status: 'ready',
    lang,
    company,
    city,
    country,
    sector,
    campaign,
    tracking_url,
    subject: email.subject,
    body: email.body,
    timestamp: new Date().toISOString()
  }, 200);
}
