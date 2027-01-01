const INDEXNOW_KEY = 'cacfd2a5091778bde712875d6f581230';
const INDEXNOW_HOST = 'rovgo.ch';
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;
const SITEMAP_FILES = ['sitemap-core.xml', 'sitemap-cities.xml', 'sitemap-local.xml'];
const DEFAULT_URL_LIMIT = 100;
const BATCH_URL_LIMIT = 10000;

function decodeXmlEntities(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function isRovgoHttpsUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname === INDEXNOW_HOST;
  } catch {
    return false;
  }
}

function normalizeUrls(urls, limit = DEFAULT_URL_LIMIT) {
  const list = Array.isArray(urls) ? urls : [urls];
  const unique = [];
  const seen = new Set();
  const max = Math.max(1, Number(limit) || DEFAULT_URL_LIMIT);
  for (const item of list) {
    const value = decodeXmlEntities(String(item || '').trim());
    if (!isRovgoHttpsUrl(value)) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    unique.push(value);
    if (unique.length >= max) break;
  }
  return unique;
}

function parseSitemapLocs(xml) {
  const locs = [];
  const pattern = /<loc>\s*([^<]+)\s*<\/loc>/gi;
  let match = pattern.exec(String(xml || ''));
  while (match) {
    locs.push(decodeXmlEntities(match[1].trim()));
    match = pattern.exec(String(xml || ''));
  }
  return locs;
}

function indexNowKey(env) {
  return (env && env.INDEXNOW_KEY && String(env.INDEXNOW_KEY).trim()) || INDEXNOW_KEY;
}

function buildIndexNowPayload(urls, env, limit = BATCH_URL_LIMIT) {
  const urlList = normalizeUrls(urls, limit);
  return {
    host: INDEXNOW_HOST,
    key: indexNowKey(env),
    keyLocation: KEY_LOCATION,
    urlList
  };
}

async function readSitemapXml(filename, env, fetchImpl) {
  const href = `https://${INDEXNOW_HOST}/${filename}`;
  if (env && env.ASSETS && typeof env.ASSETS.fetch === 'function') {
    try {
      const assetResponse = await env.ASSETS.fetch(new Request(href));
      if (assetResponse && assetResponse.ok) {
        return { ok: true, xml: await assetResponse.text() };
      }
    } catch {
      // Fall through to a public HTTPS fetch of the live sitemap.
    }
  }

  const fetcher = typeof fetchImpl === 'function' ? fetchImpl : fetch;
  try {
    const response = await fetcher(href, { method: 'GET' });
    if (!response || !response.ok) {
      return { ok: false, status: response ? response.status : 0, xml: '' };
    }
    return { ok: true, xml: await response.text() };
  } catch {
    return { ok: false, status: 0, xml: '' };
  }
}

export async function collectSitemapUrls(env, fetchImpl) {
  const collected = [];
  const sources = [];
  for (const filename of SITEMAP_FILES) {
    const loaded = await readSitemapXml(filename, env, fetchImpl);
    if (!loaded.ok) {
      return {
        ok: false,
        urls: [],
        sources,
        error: `sitemap_unavailable:${filename}`
      };
    }
    const locs = parseSitemapLocs(loaded.xml);
    sources.push({ file: filename, loc_count: locs.length });
    collected.push(...locs);
  }

  const urls = normalizeUrls(collected, BATCH_URL_LIMIT);
  return {
    ok: true,
    urls,
    sources,
    collected: urls.length
  };
}

export const REGISTRATION_INDEXNOW_URLS = [
  'https://rovgo.ch/partner-werden',
  'https://rovgo.ch/sitemap-partners.xml'
];

export function publicPartnerIndexUrl(partner) {
  const params = new URLSearchParams();
  const sector = partner && (partner.sector || partner.category);
  const country = partner && partner.country;
  const ref = partner && (partner.referral_code || partner.slug);
  if (sector) params.set('sector', String(sector));
  if (country) params.set('country', String(country));
  if (ref) params.set('ref', String(ref).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64));
  const query = params.toString();
  return query ? `https://rovgo.ch/?${query}` : 'https://rovgo.ch/';
}

export async function notifyRegistrationIndexNow(env) {
  return notifyIndexNow(REGISTRATION_INDEXNOW_URLS, env);
}

export async function notifyActivatedPartnerIndexNow(partner, env) {
  const urls = ['https://rovgo.ch/sitemap-partners.xml'];
  if (partner && String(partner.status || '').toLowerCase() === 'active') {
    urls.push(publicPartnerIndexUrl(partner));
  }
  return notifyIndexNow(urls, env);
}

export async function notifyIndexNow(urls, env, limit = DEFAULT_URL_LIMIT) {
  const payload = buildIndexNowPayload(urls, env, limit);
  if (!payload.urlList.length) {
    return { ok: false, skipped: true, reason: 'no valid rovgo.ch urls' };
  }

  try {
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      },
      body: JSON.stringify(payload)
    });

    return {
      ok: response.ok || response.status === 202,
      skipped: false,
      status: response.status,
      submitted: payload.urlList.length
    };
  } catch (error) {
    return {
      ok: false,
      skipped: false,
      status: 0,
      error: 'indexnow_unreachable'
    };
  }
}

export async function submitSitemapUrlsToIndexNow(env, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const fetchImpl = options.fetchImpl;
  const collected = await collectSitemapUrls(env, fetchImpl);
  if (!collected.ok) {
    return {
      ok: false,
      dry_run: dryRun,
      collected: 0,
      submitted: 0,
      indexnow_status: null,
      error: collected.error
    };
  }

  const payload = buildIndexNowPayload(collected.urls, env, BATCH_URL_LIMIT);
  if (dryRun) {
    return {
      ok: true,
      dry_run: true,
      collected: collected.urls.length,
      submitted: 0,
      indexnow_status: null,
      sources: collected.sources,
      payload
    };
  }

  if (!payload.urlList.length) {
    return {
      ok: false,
      dry_run: false,
      collected: 0,
      submitted: 0,
      indexnow_status: null,
      error: 'no valid rovgo.ch urls'
    };
  }

  const fetcher = typeof fetchImpl === 'function' ? fetchImpl : fetch;
  try {
    const response = await fetcher(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      },
      body: JSON.stringify(payload)
    });
    const status = response ? response.status : 0;
    return {
      ok: Boolean(response && (response.ok || status === 202)),
      dry_run: false,
      collected: collected.urls.length,
      submitted: payload.urlList.length,
      indexnow_status: status,
      sources: collected.sources
    };
  } catch {
    return {
      ok: false,
      dry_run: false,
      collected: collected.urls.length,
      submitted: 0,
      indexnow_status: 0,
      error: 'indexnow_unreachable'
    };
  }
}

export {
  INDEXNOW_KEY,
  INDEXNOW_HOST,
  INDEXNOW_ENDPOINT,
  KEY_LOCATION,
  SITEMAP_FILES,
  BATCH_URL_LIMIT,
  normalizeUrls,
  parseSitemapLocs,
  buildIndexNowPayload
};
