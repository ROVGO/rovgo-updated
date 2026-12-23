import { ensureSchemaForEnv, listActivePartnersForSitemap } from './_lib/db.js';

function xmlEscape(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function partnerLoc(partner) {
  const params = new URLSearchParams();
  if (partner.sector) params.set('sector', String(partner.sector));
  if (partner.country) params.set('country', String(partner.country));
  const ref = partner.referral_code || partner.slug;
  if (ref) params.set('ref', String(ref).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64));
  const query = params.toString();
  return query ? `https://rovgo.ch/?${query}` : 'https://rovgo.ch/';
}

function urlEntry(loc, lastmod) {
  const lastmodLine = lastmod ? `\n    <lastmod>${xmlEscape(String(lastmod).slice(0, 10))}</lastmod>` : '';
  return `  <url>\n    <loc>${xmlEscape(loc)}</loc>${lastmodLine}\n    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n  </url>`;
}

function sitemapXml(entries) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

async function buildSitemap(env) {
  await ensureSchemaForEnv(env);
  const listed = await listActivePartnersForSitemap(env);
  const entries = [];

  if (!listed.partners.length) {
    entries.push(urlEntry('https://rovgo.ch/'));
  } else {
    for (const partner of listed.partners) {
      entries.push(urlEntry(partnerLoc(partner), partner.updated_at));
    }
  }

  return sitemapXml(entries);
}

function xmlResponse(xml) {
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

export async function onRequestGet(context) {
  try {
    const xml = await buildSitemap(context.env);
    return xmlResponse(xml);
  } catch {
    return xmlResponse(sitemapXml([urlEntry('https://rovgo.ch/')]));
  }
}

export async function onRequest(context) {
  if (context.request.method === 'HEAD') {
    const response = await onRequestGet(context);
    return new Response(null, { status: response.status, headers: response.headers });
  }
  if (context.request.method !== 'GET') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
  return onRequestGet(context);
}
