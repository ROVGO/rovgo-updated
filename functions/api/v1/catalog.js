import { searchProfessions, PROFESSIONS } from '../../_lib/professions.js';
import {
  SECTORS,
  asTrimmedString,
  jsonResponse,
  optionsResponse,
  resolveSector
} from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

function searchSectors(query) {
  const q = asTrimmedString(query).toLowerCase();
  if (!q) return SECTORS;
  return SECTORS.filter((sector) => {
    const hay = [sector.key, sector.name, ...(sector.aliases || [])].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const query = asTrimmedString(url.searchParams.get('q') || url.searchParams.get('query')).slice(0, 80);
  const sectorRaw = asTrimmedString(url.searchParams.get('sector')).slice(0, 80);
  const resolved = sectorRaw ? resolveSector(sectorRaw) : null;
  const sectorKey = resolved && SECTORS.some((item) => item.key === resolved.key) ? resolved.key : '';
  const limit = url.searchParams.get('limit');
  return jsonResponse({
    ok: true,
    query,
    sector: sectorKey,
    sectors: searchSectors(query).map((sector) => ({
      key: sector.key,
      name: sector.name,
      aliases: sector.aliases
    })),
    professions: searchProfessions(query, sectorKey, limit).map((job) => ({
      id: job.id,
      title: job.title,
      noga: job.noga,
      cert: job.cert
    })),
    profession_count: PROFESSIONS.length
  }, 200, { 'Cache-Control': 'no-store' });
}
