import {
  createProviderSubscriptionCheckout,
  looksLikeReferralCode,
  uniqueReferralCode
} from './billing.js';
import { startVip499Checkout } from './paid-leads.js';
import {
  ensureSchemaForEnv,
  hasDb,
  safeFirst,
  safeRun
} from './db.js';
import { providerSubscriptionPrice } from './pricing.js';
import {
  SITE_ORIGIN,
  SWISS_QR_BILL,
  asTrimmedString,
  isValidEmail,
  isValidPhone,
  resolveSector,
  sanitizeLang,
  sanitizeLimited
} from './platform.js';
import { randomToken } from './crypto.js';
import { claimLeadAfterRegistration } from './outreach.js';
import { isIdentityBanned } from './bans.js';
import { serializeProfessions } from './matching-standard.js';

const GENERIC_DUPLICATE_MESSAGE =
  'Thank you. If this registration can be completed, you will receive the next steps. If you already registered with ROVGO, please use your existing access.';

function slugify(value) {
  const slug = asTrimmedString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'partner';
}

function honeypotFilled(body) {
  const traps = [body.website, body.company_website, body.hp, body.fax, body.homepage];
  return traps.some((value) => asTrimmedString(value));
}

function consentGiven(body) {
  const value = body.consent ?? body.privacy_consent ?? body.accept_terms ?? body.agb;
  if (value === true || value === 1) return true;
  const text = asTrimmedString(value).toLowerCase();
  return text === 'true' || text === '1' || text === 'yes' || text === 'on';
}

export function validateProviderRegistration(body) {
  const errors = [];
  const company_name = sanitizeLimited(body.company_name || body.company || body.name, 160, '');
  const email = sanitizeLimited(body.email, 254, '').toLowerCase();
  const phone = sanitizeLimited(body.phone, 32, '');
  const sectorRaw = sanitizeLimited(body.sector || body.category, 80, '');
  const sector = sectorRaw ? resolveSector(sectorRaw) : null;
  const postal_code = sanitizeLimited(body.postal_code || body.plz || body.zip, 16, '');
  const city = sanitizeLimited(body.city || body.ort, 80, '');
  const country = sanitizeLimited(body.country, 8, 'CH').toUpperCase() || 'CH';
  const referred_by = looksLikeReferralCode(body.referred_by || body.ref || body.referral_code);
  const language = sanitizeLang(body.language || body.lang);
  const contact_name = sanitizeLimited(body.contact_name, 120, '');
  const professions = serializeProfessions(body.professions || body.profession || body.beruf || '');
  const rawEntityType = sanitizeLimited(body.entity_type || body.account_type, 24, 'business').toLowerCase();
  const entityTypeAliases = {
    private: 'human',
    human: 'human',
    company: 'business',
    business: 'business',
    ai_agent: 'ai_agent',
    bot: 'ai_agent',
    other: 'other'
  };
  const entity_type = entityTypeAliases[rawEntityType] || '';
  const custom_entity_type = entity_type === 'other'
    ? sanitizeLimited(body.custom_entity_type || body.account_type_custom, 80, '')
    : '';
  const receiveRaw = body.receive_requests ?? body.receiveRequests ?? body.opt_in_requests;
  const legacyEarningModel = String(body.earning_model || body.earningModel || 'subscription').toLowerCase();
  const requestedBillingMethod = String(
    body.requested_billing_method || body.billing_method || legacyEarningModel
  ).toLowerCase();
  const billingMethods = new Set(['subscription', 'commission', 'payg', 'custom']);
  const requested_billing_method = billingMethods.has(requestedBillingMethod) ? requestedBillingMethod : '';
  const subscriptionPlan = String(body.subscription_plan || body.plan || 'basic').toLowerCase();
  const subscription_plan = ['basic', 'pro', 'vip'].includes(subscriptionPlan) ? subscriptionPlan : '';
  const custom_billing_offer = requested_billing_method === 'custom'
    ? sanitizeLimited(body.custom_billing_offer || body.billing_offer, 1000, '')
    : '';
  const billing_review_status = requested_billing_method === 'payg' || requested_billing_method === 'custom'
    ? 'pending'
    : 'not_required';
  const earning_model = requested_billing_method === 'commission' || (
    !requested_billing_method && legacyEarningModel === 'commission'
  ) ? 'commission' : 'subscription';
  const billingInterval = String(body.billing_interval || body.billingInterval || 'monthly').toLowerCase();
  const receive_requests = earning_model === 'commission' || receiveRaw === true || receiveRaw === 1 || receiveRaw === '1' || receiveRaw === 'true' || receiveRaw === 'on' ? 1 : 0;

  if (!company_name) errors.push('company_name');
  if (!isValidEmail(email)) errors.push('email');
  if (!phone || !isValidPhone(phone)) errors.push('phone');
  if (!sector) errors.push('sector');
  if (!city && !postal_code) errors.push('location');
  if (!consentGiven(body)) errors.push('consent');
  if (!entity_type) errors.push('entity_type');
  if (entity_type === 'other' && !custom_entity_type) errors.push('custom_entity_type');
  if (!requested_billing_method) errors.push('billing_method');
  if (requested_billing_method === 'subscription' && !subscription_plan) errors.push('subscription_plan');
  if (requested_billing_method === 'subscription' && billingInterval === 'yearly' && entity_type !== 'human') {
    errors.push('billing_interval');
  }
  if (requested_billing_method === 'subscription' && entity_type === 'human' && subscription_plan !== 'basic') {
    errors.push('subscription_plan');
  }
  if (requested_billing_method === 'subscription' && subscription_plan === 'vip' && entity_type !== 'business') {
    errors.push('subscription_plan');
  }
  if (requested_billing_method === 'custom' && !custom_billing_offer) errors.push('custom_billing_offer');
  if (earning_model === 'commission' && sector && ['R', 'L', 'P', 'V'].includes(sector.key)) {
    errors.push('earning_model');
  }

  return {
    ok: errors.length === 0,
    errors,
    honeypot: honeypotFilled(body),
    record: {
      company_name,
      email,
      phone,
      category: sector ? sector.key : '',
      sector: sector ? sector.key : '',
      postal_code,
      city: city || postal_code,
      country,
      referred_by,
      language,
      contact_name,
      professions,
      receive_requests,
      earning_model,
      entity_type,
      custom_entity_type,
      requested_billing_method,
      custom_billing_offer,
      billing_review_status,
      billing_interval: billingInterval === 'yearly' ? 'yearly' : 'monthly',
      subscription_plan: subscription_plan || 'basic'
    }
  };
}

async function findExistingByEmail(env, email) {
  const provider = await safeFirst(
    env,
    `SELECT id, email FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [email]
  );
  if (provider.ok && provider.row) return { ok: true, exists: true };
  const partner = await safeFirst(
    env,
    `SELECT id, email FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [email]
  );
  if (partner.ok && partner.row) return { ok: true, exists: true };
  if (!provider.ok && !partner.ok) return { ok: false, exists: false };
  return { ok: true, exists: false };
}

async function uniqueSlug(env, base) {
  let slug = slugify(base);
  for (let i = 0; i < 8; i += 1) {
    const candidate = i === 0 ? slug : `${slug}-${randomToken(2)}`;
    const partner = await safeFirst(env, `SELECT id FROM partners WHERE slug = ? LIMIT 1`, [candidate]);
    const provider = await safeFirst(env, `SELECT id FROM providers WHERE slug = ? LIMIT 1`, [candidate]);
    const partnerFree = partner.ok && !partner.row;
    const providerFree = !provider.ok || !provider.row;
    if (partnerFree && providerFree) return candidate;
  }
  return `${slug}-${randomToken(4)}`;
}

async function findReferrer(env, code) {
  const referral = looksLikeReferralCode(code);
  if (!referral) return null;
  const partner = await safeFirst(
    env,
    `SELECT * FROM partners WHERE referral_code = ? OR slug = ? LIMIT 1`,
    [referral, referral]
  );
  if (partner.ok && partner.row) return partner.row;
  const provider = await safeFirst(
    env,
    `SELECT * FROM providers WHERE referral_code = ? OR slug = ? LIMIT 1`,
    [referral, referral]
  );
  if (!(provider.ok && provider.row)) return null;
  const email = asTrimmedString(provider.row.email).toLowerCase();
  if (!email) return null;
  const linked = await safeFirst(
    env,
    `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [email]
  );
  return linked.ok && linked.row ? linked.row : null;
}

async function recordPendingReferral(env, referrer, referredPartner) {
  if (!referrer || !referredPartner) return { recorded: false };
  if (Number(referrer.id) === Number(referredPartner.id)) return { recorded: false };
  if (asTrimmedString(referrer.email).toLowerCase() === asTrimmedString(referredPartner.email).toLowerCase()) {
    return { recorded: false };
  }

  const existing = await safeFirst(
    env,
    `SELECT id FROM referrals WHERE referrer_partner_id = ? AND referred_partner_id = ? LIMIT 1`,
    [referrer.id, referredPartner.id]
  );
  if (existing.ok && existing.row) return { recorded: true, duplicate: true };

  const inserted = await safeRun(
    env,
    `INSERT INTO referrals (referrer_partner_id, referred_partner_id, status, rewarded, bonus_months)
     VALUES (?, ?, 'pending', 0, 1)`,
    [referrer.id, referredPartner.id]
  );
  if (!inserted.ok) {
    const fallback = await safeRun(
      env,
      `INSERT INTO referrals (referrer_partner_id, referred_partner_id, status, rewarded)
       VALUES (?, ?, 'pending', 0)`,
      [referrer.id, referredPartner.id]
    );
    return { recorded: Boolean(fallback.ok), bonus_months: fallback.ok ? 1 : 0 };
  }
  return { recorded: true, bonus_months: 1 };
}

function successPayload(record, extras = {}) {
  const referralCode = extras.referral_code;
  return {
    ok: true,
    created: true,
    company_name: record.company_name,
    country: record.country,
    subscription_status: 'free',
    tier: 'free',
    referral_code: referralCode,
    referral_url: `${SITE_ORIGIN}/partner-werden?ref=${encodeURIComponent(referralCode)}`,
    referred: Boolean(extras.referred),
    payment_link: extras.payment_link || '',
    payment_price: extras.payment_amount == null ? null : {
      amount: extras.payment_amount,
      currency: extras.payment_currency || 'CHF',
      interval: extras.payment_interval || 'monthly'
    },
    payment_error: extras.payment_error || '',
    earning_model: record.earning_model || 'subscription',
    entity_type: record.entity_type || 'business',
    custom_entity_type: record.custom_entity_type || '',
    requested_billing_method: record.requested_billing_method || record.earning_model || 'subscription',
    billing_interval: record.billing_interval || 'monthly',
    billing_review_required: record.billing_review_status === 'pending',
    qr_bill: {
      iban: SWISS_QR_BILL.iban,
      creditor: SWISS_QR_BILL.creditor
    }
  };
}

export function genericDuplicateResponse() {
  return {
    ok: true,
    created: false,
    message: GENERIC_DUPLICATE_MESSAGE
  };
}

export function genericHoneypotResponse() {
  return {
    ok: true,
    created: false,
    message: GENERIC_DUPLICATE_MESSAGE
  };
}

export async function registerProvider(env, body) {
  const schema = await ensureSchemaForEnv(env);
  if (!hasDb(env) || !schema.ok) {
    return { ok: false, status: 503, error: 'D1 is not available' };
  }

  const validation = validateProviderRegistration(body || {});
  if (validation.honeypot) {
    return { ok: true, status: 200, body: genericHoneypotResponse() };
  }
  if (!validation.ok) {
    return {
      ok: false,
      status: 400,
      error: 'Validation failed',
      fields: validation.errors
    };
  }

  const record = validation.record;
  if (await isIdentityBanned(env, { email: record.email, phone: record.phone })) {
    return { ok: true, status: 200, body: genericDuplicateResponse() };
  }

  const existing = await findExistingByEmail(env, record.email);
  if (!existing.ok) {
    return { ok: false, status: 503, error: 'D1 is not available' };
  }
  if (existing.exists) {
    return { ok: true, status: 200, body: genericDuplicateResponse() };
  }

  const slug = await uniqueSlug(env, record.company_name || record.email);
  const referralCode = await uniqueReferralCode(env);
  const pricingAccountType = record.entity_type === 'human' ? 'private' : 'business';
  const locked = await providerSubscriptionPrice(
    env,
    record.country,
    record.billing_interval,
    pricingAccountType,
    record.subscription_plan
  );

  const providerInsert = await safeRun(
    env,
    `INSERT INTO providers (
      company_name, email, phone, category, city, country, is_founding_member,
      slug, contact_name, sector, postal_code, tier, status, subscription_status,
      referral_code, referred_by, source_platform, partner_role, locked_price, locked_currency, updated_at
      , entity_type, custom_entity_type, requested_billing_method, billing_interval, custom_billing_offer, billing_review_status
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'free', 'pending', 'free', ?, ?, 'rovgo', 'provider', ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?)`,
    [
      record.company_name,
      record.email,
      record.phone,
      record.category,
      record.city,
      record.country,
      slug,
      record.contact_name,
      record.sector,
      record.postal_code,
      referralCode,
      record.referred_by,
      locked.amount,
      locked.currency,
      record.entity_type,
      record.custom_entity_type,
      record.requested_billing_method,
      record.billing_interval,
      record.custom_billing_offer,
      record.billing_review_status
    ]
  );

  if (!providerInsert.ok) {
    const raced = await findExistingByEmail(env, record.email);
    if (raced.ok && raced.exists) {
      return { ok: true, status: 200, body: genericDuplicateResponse() };
    }
    return { ok: false, status: 500, error: 'Registration could not be stored' };
  }

  const partnerInsert = await safeRun(
    env,
    `INSERT INTO partners (
      slug, company_name, contact_name, email, phone, sector, postal_code, city, canton, country,
      tier, status, referral_code, referred_by, source_platform, subscription_status,
      partner_role, locked_price, locked_currency, entity_type, custom_entity_type,
      requested_billing_method, billing_interval, custom_billing_offer, billing_review_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'free', 'pending', ?, ?, 'rovgo', 'free', 'provider', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slug,
      record.company_name,
      record.contact_name || record.company_name,
      record.email,
      record.phone,
      record.sector,
      record.postal_code,
      record.city,
      record.country,
      referralCode,
      record.referred_by,
      locked.amount,
      locked.currency,
      record.entity_type,
      record.custom_entity_type,
      record.requested_billing_method,
      record.billing_interval,
      record.custom_billing_offer,
      record.billing_review_status
    ]
  );

  let referred = false;
  const createdPartner = await safeFirst(
    env,
    `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
    [record.email]
  );
  if (createdPartner.ok && createdPartner.row) {
    try {
      await safeRun(
        env,
        `UPDATE partners SET professions = ?, receive_requests = ?, earning_model = ?, earning_model_until = ?
         WHERE id = ? AND (earning_model_until IS NULL OR earning_model_until = '')`,
        [record.professions || '', record.receive_requests ? 1 : 0, record.earning_model || 'subscription', new Date(Date.now() + 30 * 86400000).toISOString(), createdPartner.row.id]
      );
      await safeRun(
        env,
        `UPDATE providers SET professions = ?, receive_requests = ?, earning_model = ?, earning_model_until = ?
         WHERE LOWER(email) = LOWER(?) AND (earning_model_until IS NULL OR earning_model_until = '')`,
        [record.professions || '', record.receive_requests ? 1 : 0, record.earning_model || 'subscription', new Date(Date.now() + 30 * 86400000).toISOString(), record.email]
      );
    } catch {
      // Additive columns arrive through ensureSchema.
    }
  }

  if (partnerInsert.ok && record.referred_by) {
    const referrer = await findReferrer(env, record.referred_by);
    if (createdPartner.ok && createdPartner.row && referrer) {
      const captured = await recordPendingReferral(env, referrer, createdPartner.row);
      referred = Boolean(captured.recorded);
    }
  }

  let leadClaim = null;
  const leadId = asTrimmedString(body && (body.lead_id || body.leadId));
  if (leadId && createdPartner.ok && createdPartner.row) {
    try {
      leadClaim = await claimLeadAfterRegistration(env, {
        token: leadId,
        email: record.email,
        partnerId: createdPartner.row.id
      });
    } catch {
      leadClaim = null;
    }
  }

  const isSubscription = record.requested_billing_method === 'subscription';
  const isVip = isSubscription && record.subscription_plan === 'vip';
  const checkout = isVip
    ? await startVip499Checkout(env, createdPartner.row, { allowPending: true })
    : isSubscription
    ? await createProviderSubscriptionCheckout(env, {
      ...record,
      account_type: pricingAccountType
    }, locked)
    : null;
  const payload = successPayload(record, {
    referral_code: referralCode,
    referred,
    payment_amount: isSubscription ? locked.amount : null,
    payment_currency: locked.currency,
    payment_interval: locked.interval,
    payment_link: checkout && checkout.ok ? (checkout.url || checkout.checkout_url || '') : '',
    payment_error: checkout && !checkout.ok ? checkout.error : ''
  });
  if (record.billing_review_status === 'pending') {
    payload.admin_notification = {
      email: record.email,
      company_name: record.company_name,
      entity_type: record.entity_type,
      custom_entity_type: record.custom_entity_type,
      requested_billing_method: record.requested_billing_method,
      custom_billing_offer: record.custom_billing_offer
    };
  }
  if (leadClaim && leadClaim.ok && leadClaim.request) {
    payload.lead_claimed = true;
    payload.lead_request = leadClaim.request;
  }

  return {
    ok: true,
    status: 201,
    body: payload
  };
}

export { GENERIC_DUPLICATE_MESSAGE };
