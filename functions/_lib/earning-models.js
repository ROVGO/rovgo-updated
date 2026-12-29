import { resolveSector, asTrimmedString } from './platform.js';

export const COMMISSION_PERCENT = 2.5;
export const COMMISSION_MIN_MINOR = 200;
export const COMMISSION_MAX_MINOR = 9900;
export const MODEL_LOCK_DAYS = 30;
export const COMMISSION_PAY_HOURS = 1;
export const DEFAULT_CURRENCY = 'CHF';

// Health, finance/insurance, public administration, extraterritorial.
export const SUBSCRIPTION_ONLY_SECTORS = new Set(['R', 'L', 'P', 'V']);

export const ACTIVE_DEAL_STATUSES = ['completed', 'awaiting_subscription', 'awaiting_commission'];
export const ACTIVE_DEAL_STATUS_SQL = `'completed', 'awaiting_subscription', 'awaiting_commission'`;

export function stripeSecret(env) {
  return env && env.STRIPE_SECRET_KEY ? String(env.STRIPE_SECRET_KEY).trim() : '';
}

export function normalizeEarningModel(value) {
  const raw = asTrimmedString(value).toLowerCase();
  if (raw === 'commission' || raw === 'provision') return 'commission';
  return 'subscription';
}

export function sectorKeyOf(value) {
  const resolved = resolveSector(value);
  return resolved ? resolved.key : asTrimmedString(value).toUpperCase();
}

export function isSubscriptionOnlySector(value) {
  return SUBSCRIPTION_ONLY_SECTORS.has(sectorKeyOf(value));
}

export function modelLockActive(until, now = Date.now()) {
  const parsed = until ? Date.parse(String(until).includes('T') ? until : `${String(until).replace(' ', 'T')}Z`) : NaN;
  return Number.isFinite(parsed) && parsed > now;
}

export function lockUntilIso(fromMs = Date.now()) {
  return new Date(fromMs + MODEL_LOCK_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function majorToMinor(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.round(numeric * 100);
}

export function minorToMajor(minor) {
  return (Number(minor) || 0) / 100;
}

export function commissionMinorFromBasis(basisMinor, ratePercent = COMMISSION_PERCENT) {
  const basis = Math.max(0, Math.round(Number(basisMinor) || 0));
  const rate = Number(ratePercent);
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : COMMISSION_PERCENT;
  const raw = Math.round(basis * safeRate / 100);
  return Math.min(COMMISSION_MAX_MINOR, Math.max(COMMISSION_MIN_MINOR, raw));
}

export function partnerRatePercent(partner) {
  const custom = Number(partner && partner.commission_rate_percent);
  if (Number.isFinite(custom) && custom > 0 && custom <= 20) return custom;
  return COMMISSION_PERCENT;
}

export function dealBasis(offer, request, extras = {}) {
  const basis = asTrimmedString((offer && offer.price_basis) || (request && request.recurrence) || 'once').toLowerCase();
  const unit = Number((offer && offer.price_chf) != null ? offer.price_chf : extras.price_chf);
  const hours = Number(extras.estimated_hours || (offer && offer.estimated_hours) || 0);
  if (basis === 'hourly') {
    if (!Number.isFinite(unit) || unit <= 0 || !Number.isFinite(hours) || hours <= 0) {
      return { ok: false, reason: 'hours' };
    }
    return {
      ok: true,
      basis: 'hourly',
      unit_chf: unit,
      hours,
      amount_chf: Math.round(unit * hours * 100) / 100,
      note: `${hours} h × CHF ${unit}`
    };
  }
  if (!Number.isFinite(unit) || unit <= 0) return { ok: false, reason: 'price' };
  if (basis === 'weekly' || basis === 'monthly') {
    return {
      ok: true,
      basis,
      unit_chf: unit,
      hours: null,
      amount_chf: unit,
      note: basis === 'weekly' ? '1 week' : '1 month'
    };
  }
  return {
    ok: true,
    basis: 'once',
    unit_chf: unit,
    hours: null,
    amount_chf: unit,
    note: 'once'
  };
}

export function formatFee(minor, currency = DEFAULT_CURRENCY) {
  return `${currency} ${minorToMajor(minor).toFixed(2)}`;
}
