// All matching-standard tunables live here. docs/matching-standard.md refers to these names.

export const MATCHING_MODES = {
  SOFORT: 'sofortauftrag',
  OFFERTEN: 'offerten',
  LEGACY: ''
};

export const DEFAULT_MATCHING_MODE = MATCHING_MODES.OFFERTEN;

export const NOMINATE_LIMIT = 5;
export const MAX_OFFERS = 5;
export const MAX_PER_ROUND = 5;
export const MAX_CONTACTED = 10;

export const RADIUS_NEAR_KM = 25;
export const RADIUS_WIDE_KM = 50;

export const WIDEN_AFTER_MINUTES = 15;
export const OFFER_SUBMIT_HOURS = 1;
export const OFFER_ACCEPT_HOURS = 24;
export const STILL_SEARCHING_HOURS = 1;
export const SEARCH_CLOSE_HOURS = 24;
export const SUBSCRIPTION_GATE_HOURS = 1;
export const TOKEN_TTL_HOURS = 48;

export const RATING_PRIOR = 4.0;
export const RATING_PRIOR_WEIGHT = 3;

export const MATCHING_TIMER_TASK = 'matching_timers';
export const HOURLY_CRON = '0 * * * *';
export const MATCHING_CRON = '*/5 * * * *';

export function normalizeMatchingMode(value) {
  const raw = String(value || '').trim().toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '');
  if (!raw) return DEFAULT_MATCHING_MODE;
  if (raw === 'sofortauftrag' || raw === 'sofort' || raw === 'instant' || raw === 'fast') {
    return MATCHING_MODES.SOFORT;
  }
  if (raw === 'offerten' || raw === 'offerte' || raw === 'offers' || raw === 'quotes' || raw === 'compare') {
    return MATCHING_MODES.OFFERTEN;
  }
  return DEFAULT_MATCHING_MODE;
}

export function isNewFlowMode(mode) {
  const value = String(mode || '').trim().toLowerCase();
  return value === MATCHING_MODES.SOFORT || value === MATCHING_MODES.OFFERTEN;
}

export function sqlitePlusHours(hours, fromMs = Date.now()) {
  return new Date(fromMs + Number(hours) * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

export function sqlitePlusMinutes(minutes, fromMs = Date.now()) {
  return new Date(fromMs + Number(minutes) * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

export function parseSqliteTime(value) {
  const raw = String(value || '').trim();
  if (!raw) return NaN;
  if (raw.includes('T')) return Date.parse(raw);
  return Date.parse(`${raw.replace(' ', 'T')}Z`);
}

export function hoursSince(value, now = Date.now()) {
  const parsed = parseSqliteTime(value);
  if (!Number.isFinite(parsed)) return 0;
  return (now - parsed) / 36e5;
}

export function minutesSince(value, now = Date.now()) {
  return hoursSince(value, now) * 60;
}
