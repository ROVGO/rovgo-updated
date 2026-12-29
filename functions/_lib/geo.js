import { asTrimmedString } from './platform.js';
import { findCityByPostalCode, resolveSwissPlace, SWISS_CITIES } from './swiss-places.js';
import { treuhaenderNeedsStandardRenewal } from './treuhaender.js';

function normalizePlace(value) {
  return asTrimmedString(value).toLowerCase();
}

function numericPostal(value) {
  const raw = asTrimmedString(value);
  if (!/^\d{3,6}$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function rankPartnersByProximity(partners, target, limit = 5) {
  const targetPostal = asTrimmedString(target && target.postal_code);
  const targetPlz = numericPostal(targetPostal);
  const targetCity = normalizePlace(target && target.city);
  const targetCanton = normalizePlace(target && target.canton);
  const targetCountry = asTrimmedString(target && target.country).toUpperCase() || 'CH';
  const max = Math.min(Math.max(Number(limit) || 5, 1), 25);

  const scored = (Array.isArray(partners) ? partners : []).map((partner) => {
    const postal = asTrimmedString(partner.postal_code);
    const partnerPlz = numericPostal(postal);
    const exactPostal = Boolean(targetPostal && postal && postal === targetPostal);
    let plzDistance = 1_000_000;
    if (targetPlz != null && partnerPlz != null) {
      plzDistance = Math.abs(partnerPlz - targetPlz);
    }
    const sameCity = Boolean(targetCity && normalizePlace(partner.city) === targetCity);
    const sameCanton = Boolean(targetCanton && normalizePlace(partner.canton) === targetCanton);
    const sameCountry = asTrimmedString(partner.country).toUpperCase() === targetCountry;
    const rating = Number(partner.verified_rating);
    const reviewCount = Number(partner.review_count) || 0;

    return {
      partner,
      exactPostal: exactPostal ? 0 : 1,
      plzDistance,
      sameCity: sameCity ? 0 : 1,
      sameCanton: sameCanton ? 0 : 1,
      sameCountry: sameCountry ? 0 : 1,
      rating: Number.isFinite(rating) ? rating : 0,
      reviewCount,
      id: Number(partner.id) || 0
    };
  });

  scored.sort((left, right) => {
    if (left.exactPostal !== right.exactPostal) return left.exactPostal - right.exactPostal;
    if (left.plzDistance !== right.plzDistance) return left.plzDistance - right.plzDistance;
    if (left.sameCity !== right.sameCity) return left.sameCity - right.sameCity;
    if (left.sameCanton !== right.sameCanton) return left.sameCanton - right.sameCanton;
    if (left.sameCountry !== right.sameCountry) return left.sameCountry - right.sameCountry;
    if (left.rating !== right.rating) return right.rating - left.rating;
    if (left.reviewCount !== right.reviewCount) return right.reviewCount - left.reviewCount;
    return left.id - right.id;
  });

  return scored.slice(0, max).map((entry) => entry.partner);
}

export function enrichRequestRegion(request = {}) {
  const place = resolveSwissPlace({
    city: request.city,
    postal_code: request.postal_code,
    text: [request.city, request.postal_code, request.canton].filter(Boolean).join(' ')
  });
  return {
    ...request,
    city: asTrimmedString(request.city) || place.city,
    postal_code: asTrimmedString(request.postal_code) || place.postal_code,
    canton: asTrimmedString(request.canton) || place.canton
  };
}

export function isActivatedCompany(row) {
  if (!row) return false;
  if (Number(row.banned) === 1) return false;
  const suspendedUntil = asTrimmedString(row.suspended_until);
  if (suspendedUntil) {
    const parsed = Date.parse(suspendedUntil);
    if (Number.isFinite(parsed) && parsed > Date.now()) return false;
  }
  if (treuhaenderNeedsStandardRenewal(row)) return false;
  const status = asTrimmedString(row.status).toLowerCase();
  if (status === 'pending' || status === 'inactive' || status === 'disabled' || status === 'rejected') {
    return false;
  }
  if (row.source_table === 'partners') {
    return status === 'active';
  }
  // Legacy providers predate the status column. NULL/empty is treated as an
  // activated legacy company; newly registered providers are stored as pending.
  return !status || status === 'active';
}

export function sameServiceRegion(row, request) {
  const target = enrichRequestRegion(request || {});
  const postal = asTrimmedString(target.postal_code);
  const city = normalizePlace(target.city);
  const canton = normalizePlace(target.canton);
  if (!postal && (!city || city === 'switzerland') && !canton) return false;
  const rowCountry = asTrimmedString(row && row.country).toUpperCase() || 'CH';
  const targetCountry = asTrimmedString(target.country).toUpperCase() || 'CH';
  if (rowCountry !== targetCountry) return false;
  const rowPostal = asTrimmedString(row && row.postal_code);
  const rowCity = normalizePlace(row && row.city);
  const rowCanton = normalizePlace(row && row.canton);
  if (postal && rowPostal && postal === rowPostal) return true;
  if (city && city !== 'switzerland' && rowCity && rowCity === city) return true;
  if (canton && rowCanton && rowCanton === canton) return true;
  if (!rowCanton && (rowCity || rowPostal)) {
    const rowPlace = resolveSwissPlace({ city: row.city, postal_code: row.postal_code });
    if (canton && normalizePlace(rowPlace.canton) === canton) return true;
  }
  return false;
}

export function placeCoordinates(row = {}) {
  const place = resolveSwissPlace({
    city: row.city,
    postal_code: row.postal_code,
    text: [row.city, row.postal_code, row.canton].filter(Boolean).join(' ')
  });
  const byPostal = findCityByPostalCode(row.postal_code) || findCityByPostalCode(place.postal_code);
  const city = byPostal || SWISS_CITIES.find((item) => item.slug === place.slug) || null;
  if (!city || city.lat == null || city.lng == null) return null;
  return { lat: Number(city.lat), lng: Number(city.lng) };
}

export function distanceKm(from, to) {
  const a = placeCoordinates(from);
  const b = placeCoordinates(to);
  if (!a || !b) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function anonymizeDescription(value, maxChars = 280) {
  let text = asTrimmedString(value).slice(0, maxChars);
  text = text.replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '[email]');
  text = text.replace(/\+?\d[\d\s()./-]{6,}\d/g, '[phone]');
  return text;
}
