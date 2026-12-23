import { constantTimeEqual } from '../../../_lib/crypto.js';
import {
  ensureSchemaForEnv,
  hasDb,
  safeFirst
} from '../../../_lib/db.js';
import { maybeMintSsoToken } from '../../../_lib/sso-jwt.js';
import { isFreePeriodActive, treuhaenderNeedsStandardRenewal } from '../../../_lib/treuhaender.js';
import {
  asTrimmedString,
  isValidEmail,
  jsonResponse,
  optionsResponse,
  sanitizeLimited
} from '../../../_lib/platform.js';

const SUPPORTED_PLATFORMS = ['rovgo'];

function discoveryPayload() {
  return {
    ok: true,
    endpoint: 'https://rovgo.ch/api/v1/ecosystem/verify',
    methods: ['GET', 'POST', 'OPTIONS'],
    accepted_fields: ['email', 'ecosystem_user_id'],
    optional_fields: ['requesting_platform'],
    supported_platforms: SUPPORTED_PLATFORMS,
    auth: {
      header: 'Authorization',
      scheme: 'Bearer',
      env: 'ECOSYSTEM_API_KEY',
      required_when_configured: true
    },
    documentation: {
      mcp: 'https://rovgo.ch/.well-known/mcp.json',
      ecosystem: 'https://rovgo.ch/.well-known/rovgo-ecosystem.json'
    }
  };
}

function bearerToken(request) {
  const header = asTrimmedString(request.headers.get('Authorization'));
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

async function authorize(env, request) {
  const configured = env && env.ECOSYSTEM_API_KEY ? String(env.ECOSYSTEM_API_KEY).trim() : '';
  if (!configured) return { ok: true, privileged: false };
  const provided = bearerToken(request);
  if (!provided) return { ok: false, status: 401, error: 'Authorization Bearer token required' };
  const matched = await constantTimeEqual(provided, configured);
  if (!matched) return { ok: false, status: 401, error: 'Invalid ecosystem API key' };
  return { ok: true, privileged: true };
}

function emptyResult(dbReady) {
  return {
    ok: true,
    db_ready: Boolean(dbReady),
    verified: false,
    account_type: null,
    active: false,
    subscription_status: null,
    tier: null,
    is_founding_member: false,
    source_platform: 'rovgo',
    ecosystem_user_id: null,
    referral_code: null,
    gold_partner: false,
    free_months_earned: 0,
    subscription_free_until: null
  };
}

function publicAccount(row, extras = {}) {
  if (!row) return emptyResult(true);
  const status = asTrimmedString(row.status).toLowerCase();
  const subscription = asTrimmedString(row.subscription_status || extras.subscription_status || row.tier) || 'free';
  const active = !status || status === 'active' || status === 'open' || status === 'received';
  return {
    ok: true,
    db_ready: true,
    verified: true,
    account_type: extras.account_type || 'provider',
    active,
    subscription_status: subscription,
    tier: asTrimmedString(row.tier) || subscription,
    is_founding_member: Number(row.is_founding_member || 0) === 1,
    source_platform: asTrimmedString(row.source_platform) || 'rovgo',
    ecosystem_user_id: asTrimmedString(row.ecosystem_user_id) || extras.ecosystem_user_id || null,
    referral_code: asTrimmedString(row.referral_code) || null,
    gold_partner: Number(row.gold_partner || extras.gold_partner || 0) === 1,
    free_months_earned: Number(row.free_months_earned || extras.free_months_earned || 0) || 0,
    subscription_free_until: asTrimmedString(row.subscription_free_until || row.free_until || extras.subscription_free_until) || null,
    locked_price: row.locked_price == null || row.locked_price === '' ? null : Number(row.locked_price),
    locked_currency: asTrimmedString(row.locked_currency) || 'CHF',
    partner_role: asTrimmedString(row.partner_role) || extras.account_type || 'provider',
    status: status || 'active'
  };
}

async function lookupAccount(env, email, ecosystemUserId) {
  if (email) {
    const provider = await safeFirst(
      env,
      `SELECT * FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [email]
    );
    const partner = await safeFirst(
      env,
      `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [email]
    );
    const subscription = await safeFirst(
      env,
      `SELECT * FROM subscriptions WHERE LOWER(email) = LOWER(?) ORDER BY id DESC LIMIT 1`,
      [email]
    );
    const subscriptionRow = subscription.ok ? subscription.row : null;
    if (provider.ok && provider.row) {
      return {
        row: {
          ...provider.row,
          subscription_status: (subscriptionRow && subscriptionRow.status) || provider.row.subscription_status,
          subscription_free_until: (subscriptionRow && subscriptionRow.free_until) || provider.row.subscription_free_until,
          gold_partner: Number(provider.row.gold_partner || (subscriptionRow && subscriptionRow.gold_partner) || 0)
        },
        account_type: 'provider'
      };
    }
    if (partner.ok && partner.row) {
      return {
        row: {
          ...partner.row,
          subscription_status: (subscriptionRow && subscriptionRow.status) || partner.row.subscription_status,
          subscription_free_until: (subscriptionRow && subscriptionRow.free_until) || partner.row.subscription_free_until,
          gold_partner: Number(partner.row.gold_partner || (subscriptionRow && subscriptionRow.gold_partner) || 0)
        },
        account_type: 'partner'
      };
    }
    if (subscriptionRow) {
      return {
        row: {
          ...subscriptionRow,
          status: subscriptionRow.status,
          subscription_status: subscriptionRow.status,
          tier: subscriptionRow.tier,
          subscription_free_until: subscriptionRow.free_until
        },
        account_type: 'subscription'
      };
    }
    const request = await safeFirst(
      env,
      `SELECT * FROM requests WHERE LOWER(customer_email) = LOWER(?) ORDER BY id DESC LIMIT 1`,
      [email]
    );
    if (request.ok && request.row) {
      return {
        row: {
          ...request.row,
          status: request.row.status,
          source_platform: request.row.source_platform,
          ecosystem_user_id: request.row.ecosystem_user_id
        },
        account_type: 'customer'
      };
    }
  }

  if (ecosystemUserId) {
    const provider = await safeFirst(
      env,
      `SELECT * FROM providers WHERE ecosystem_user_id = ? LIMIT 1`,
      [ecosystemUserId]
    );
    if (provider.ok && provider.row) {
      return { row: provider.row, account_type: 'provider' };
    }
    const partner = await safeFirst(
      env,
      `SELECT * FROM partners WHERE ecosystem_user_id = ? LIMIT 1`,
      [ecosystemUserId]
    );
    if (partner.ok && partner.row) {
      return { row: partner.row, account_type: 'partner' };
    }
    const request = await safeFirst(
      env,
      `SELECT * FROM requests WHERE ecosystem_user_id = ? ORDER BY id DESC LIMIT 1`,
      [ecosystemUserId]
    );
    if (request.ok && request.row) {
      return { row: request.row, account_type: 'customer' };
    }
  }

  return { row: null, account_type: null };
}

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet() {
  return jsonResponse(discoveryPayload());
}

export async function onRequestPost(context) {
  const auth = await authorize(context.env, context.request);
  if (!auth.ok) {
    return jsonResponse({ ok: false, error: auth.error }, auth.status || 401);
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  const email = sanitizeLimited(body.email, 254, '').toLowerCase();
  const ecosystemUserId = sanitizeLimited(body.ecosystem_user_id, 120, '');
  const requestingPlatform = sanitizeLimited(body.requesting_platform, 40, 'rovgo') || 'rovgo';

  if (!email && !ecosystemUserId) {
    return jsonResponse({ ok: false, error: 'email or ecosystem_user_id is required' }, 400);
  }
  if (email && !isValidEmail(email)) {
    return jsonResponse({ ok: false, error: 'email must be a valid email address' }, 400);
  }

  const schema = await ensureSchemaForEnv(context.env);
  if (!hasDb(context.env) || !schema.ok) {
    return jsonResponse({
      ...emptyResult(false),
      requesting_platform: requestingPlatform
    });
  }

  const found = await lookupAccount(context.env, email, ecosystemUserId);
  const payload = found.row
    ? publicAccount(found.row, {
      account_type: found.account_type,
      ecosystem_user_id: ecosystemUserId
    })
    : emptyResult(true);

  payload.requesting_platform = requestingPlatform;
  payload.supported_platforms = SUPPORTED_PLATFORMS;

  const subscriberActive = Boolean(
    payload.verified
    && payload.active
    && (payload.account_type === 'provider' || payload.account_type === 'partner')
    && !treuhaenderNeedsStandardRenewal({
      partner_role: payload.partner_role,
      subscription_status: payload.subscription_status,
      subscription_free_until: payload.subscription_free_until,
      stripe_customer_id: found.row && found.row.stripe_customer_id,
      treuhaender_reward_granted: found.row && found.row.treuhaender_reward_granted,
      tier: payload.tier
    })
    && (
      ['active', 'paid', 'pro', 'partner-pro', 'tier1_29chf', 'tier2_14chf', 'tier3_7chf', 'trial_90d'].includes(String(payload.subscription_status || '').toLowerCase())
      || payload.gold_partner
      || isFreePeriodActive(payload.subscription_free_until)
    )
  );
  if (subscriberActive && auth.privileged) {
    const minted = await maybeMintSsoToken(context.env, {
      ...payload,
      email: found.row ? (found.row.email || found.row.customer_email || email) : email
    });
    if (minted) {
      payload.sso_token = minted.sso_token;
      payload.token_type = minted.token_type;
      payload.expires_in = minted.expires_in;
    }
  }

  return jsonResponse(payload);
}
