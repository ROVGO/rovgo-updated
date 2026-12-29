import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { safeAll, safeFirst, safeRun } from './db.js';
import {
  ACTIVE_DEAL_STATUS_SQL,
  COMMISSION_PAY_HOURS,
  dealBasis,
  formatFee,
  isSubscriptionOnlySector,
  lockUntilIso,
  majorToMinor,
  commissionMinorFromBasis,
  modelLockActive,
  normalizeEarningModel,
  partnerRatePercent,
  stripeSecret
} from './earning-models.js';
import {
  TOKEN_PURPOSES,
  matchingPageUrl,
  mintMatchToken,
  requireMatchTokenSecret
} from './match-token.js';
import { sqlitePlusHours } from './matching-config.js';
import { matchingCopy, matchingLang } from './matching-copy.js';
import { CONTACT_EMAIL, SITE_ORIGIN, asTrimmedString, isValidEmail } from './platform.js';

function changesCount(result) {
  const meta = result && result.result && result.result.meta ? result.result.meta : {};
  return Number(meta.changes || 0);
}

async function stripeForm(env, path, params, idempotencyKey) {
  const secret = stripeSecret(env);
  if (!secret) return { ok: false, status: 503, error: 'STRIPE_SECRET_KEY missing' };
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === '') continue;
    body.set(key, String(value));
  }
  const headers = {
    Authorization: `Bearer ${secret}`,
    'Content-Type': 'application/x-www-form-urlencoded'
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  try {
    const response = await fetch(`https://api.stripe.com/v1/${path}`, {
      method: 'POST',
      headers,
      body
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 502, error: 'stripe_unreachable' };
  }
}

async function stripeGet(env, path) {
  const secret = stripeSecret(env);
  if (!secret) return { ok: false, status: 503 };
  try {
    const response = await fetch(`https://api.stripe.com/v1/${path}`, {
      headers: { Authorization: `Bearer ${secret}` }
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 502 };
  }
}

async function subscriberCheck(row) {
  const matching = await import('./matching-standard.js');
  return matching.isActiveSubscriber(row);
}

export async function emailHasActiveSubscription(env, email) {
  const address = asTrimmedString(email).toLowerCase();
  if (!address) return false;
  const partner = await safeFirst(env, `SELECT * FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`, [address]);
  if (partner.ok && partner.row && await subscriberCheck(partner.row)) return true;
  const provider = await safeFirst(env, `SELECT * FROM providers WHERE LOWER(email) = LOWER(?) LIMIT 1`, [address]);
  if (provider.ok && provider.row && await subscriberCheck(provider.row)) return true;
  const subscription = await safeFirst(
    env,
    `SELECT * FROM subscriptions WHERE LOWER(email) = LOWER(?) AND status = 'active' ORDER BY id DESC LIMIT 1`,
    [address]
  );
  if (subscription.ok && subscription.row) {
    if (subscription.row.free_until) {
      const until = Date.parse(subscription.row.free_until);
      if (Number.isFinite(until) && until > Date.now()) return true;
    }
    const tier = asTrimmedString(subscription.row.tier).toLowerCase();
    if (tier && tier !== 'free') return true;
  }
  return false;
}

export async function lockCustomerModel(env, email, model) {
  const address = asTrimmedString(email).toLowerCase();
  if (!address) return;
  const existing = await safeFirst(env, `SELECT * FROM customer_earning_models WHERE email = ? LIMIT 1`, [address]);
  if (existing.ok && existing.row && modelLockActive(existing.row.locked_until)) return existing.row;
  const next = normalizeEarningModel(model);
  await safeRun(
    env,
    `INSERT INTO customer_earning_models (email, earning_model, locked_until, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(email) DO UPDATE SET earning_model = excluded.earning_model, locked_until = excluded.locked_until, updated_at = datetime('now')`,
    [address, next, lockUntilIso()]
  );
  return { email: address, earning_model: next };
}

export async function customerOwesCommission(env, request, { lock = true } = {}) {
  if (!request || asTrimmedString(request.form_type || 'anfrage') !== 'anfrage') return false;
  if (isSubscriptionOnlySector(request.sector || request.category)) return false;
  if (await emailHasActiveSubscription(env, request.customer_email)) {
    if (lock) await lockCustomerModel(env, request.customer_email, 'subscription');
    return false;
  }
  if (lock) await lockCustomerModel(env, request.customer_email, 'commission');
  return true;
}

export async function partnerOnCommission(partner, request) {
  if (!partner) return false;
  if (isSubscriptionOnlySector((request && (request.sector || request.category)) || partner.sector)) return false;
  if (await subscriberCheck(partner)) return false;
  return normalizeEarningModel(partner.earning_model) === 'commission';
}

export async function setPartnerEarningModel(env, partner, model) {
  if (!partner || !partner.id) return { ok: false };
  const next = normalizeEarningModel(model);
  const current = normalizeEarningModel(partner.earning_model);
  if (isSubscriptionOnlySector(partner.sector) && next === 'commission') {
    return { ok: false, error: 'subscription_only_sector' };
  }
  if (current === next) {
    return { ok: true, unchanged: true, earning_model: current, earning_model_until: partner.earning_model_until || '' };
  }
  if (modelLockActive(partner.earning_model_until) && current !== next) {
    return { ok: false, error: 'model_locked', until: partner.earning_model_until };
  }
  const until = lockUntilIso();
  const receive = next === 'commission' ? 1 : Number(partner.receive_requests) === 1 ? 1 : 0;
  await safeRun(
    env,
    `UPDATE partners SET earning_model = ?, earning_model_until = ?, receive_requests = ?, updated_at = datetime('now') WHERE id = ?`,
    [next, until, receive, partner.id]
  );
  if (partner.email) {
    await safeRun(
      env,
      `UPDATE providers SET earning_model = ?, earning_model_until = ?, receive_requests = ? WHERE LOWER(email) = LOWER(?)`,
      [next, until, receive, partner.email]
    );
  }
  return { ok: true, earning_model: next, earning_model_until: until };
}

async function mintSideToken(env, deal, request, side) {
  const secret = requireMatchTokenSecret(env);
  if (!secret.ok) return '';
  return mintMatchToken(secret.secret, {
    purpose: TOKEN_PURPOSES.COMMISSION,
    request_id: Number(request.id),
    partner_id: Number(deal.partner_id),
    deal_id: Number(deal.id),
    match_id: side === 'customer' ? 1 : 2,
    exp: Math.floor(Date.now() / 1000) + 48 * 3600
  });
}

async function sendMail(env, { to, name, subject, text, html }) {
  if (!isValidEmail(to)) return;
  try {
    await sendBrevoEmail(env, {
      sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
      to: [{ email: to, name: name || undefined }],
      replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
      subject,
      htmlContent: html,
      textContent: text
    });
  } catch {
    // Fee notice can be retried from the payment page.
  }
}

export async function holdForCommission(env, deal, request, partner) {
  const copy = matchingCopy(matchingLang(request));
  const customerToken = await mintSideToken(env, deal, request, 'customer');
  const partnerToken = await mintSideToken(env, deal, request, 'partner');
  const customerUrl = matchingPageUrl('/anfrage/gebuehr', customerToken);
  const partnerUrl = matchingPageUrl('/anfrage/gebuehr', partnerToken);
  if (Number(deal.customer_fee_minor) > 0 && Number(deal.customer_paid) !== 1) {
    await sendMail(env, {
      to: request.customer_email,
      name: request.customer_name,
      subject: `ROVGO. · ${copy.t.feeTitle} · ${request.tracking_id}`,
      text: `${copy.t.feeLead} ${formatFee(deal.customer_fee_minor)}\n${customerUrl}`,
      html: `<p>${escapeHtml(copy.t.feeLead)} ${escapeHtml(formatFee(deal.customer_fee_minor))}</p><p><a href="${escapeHtml(customerUrl)}">${escapeHtml(copy.t.feePay)}</a></p>`
    });
  }
  if (Number(deal.partner_fee_minor) > 0 && Number(deal.partner_paid) !== 1) {
    await sendMail(env, {
      to: partner.email,
      name: partner.company_name,
      subject: `ROVGO. · ${copy.t.feeTitle} · ${request.tracking_id}`,
      text: `${copy.t.feeLead} ${formatFee(deal.partner_fee_minor)}\n${partnerUrl}`,
      html: `<p>${escapeHtml(copy.t.feeLead)} ${escapeHtml(formatFee(deal.partner_fee_minor))}</p><p><a href="${escapeHtml(partnerUrl)}">${escapeHtml(copy.t.feePay)}</a></p>`
    });
  }
  return { ok: true };
}

export async function prepareCommissionDeal(env, { request, partner, offer, extras = {} }) {
  const customerPays = await customerOwesCommission(env, request);
  const partnerPays = await partnerOnCommission(partner, request);
  if (!customerPays && !partnerPays) return { needed: false };
  if (!stripeSecret(env)) return { needed: true, ok: false, status: 503, reason: 'stripe_key' };

  const basis = dealBasis(offer, request, extras);
  if (!basis.ok) return { needed: true, ok: false, status: 400, reason: basis.reason };

  const basisMinor = majorToMinor(basis.amount_chf);
  const customerFee = customerPays ? commissionMinorFromBasis(basisMinor, COMMISSION_DEFAULT_RATE(partner)) : 0;
  const partnerFee = partnerPays ? commissionMinorFromBasis(basisMinor, partnerRatePercent(partner)) : 0;
  return {
    needed: true,
    ok: true,
    basis,
    customer_fee_minor: customerFee,
    partner_fee_minor: partnerFee,
    fee_currency: 'CHF'
  };
}

function COMMISSION_DEFAULT_RATE(partner) {
  return partnerRatePercent(partner);
}

function deadlineUnix(deal) {
  const parsed = Date.parse(String(deal && deal.commission_deadline || '').replace(' ', 'T') + 'Z');
  if (Number.isFinite(parsed)) return Math.floor(parsed / 1000);
  return Math.floor(Date.now() / 1000) + COMMISSION_PAY_HOURS * 3600;
}

export async function createCommissionCheckout(env, deal, side, token) {
  const fee = side === 'customer' ? Number(deal.customer_fee_minor) : Number(deal.partner_fee_minor);
  if (!(fee > 0)) return { ok: false, status: 409, error: 'no_fee' };
  if (side === 'customer' && Number(deal.customer_paid) === 1) return { ok: true, already: true };
  if (side === 'partner' && Number(deal.partner_paid) === 1) return { ok: true, already: true };
  const existingId = side === 'customer' ? deal.customer_session_id : deal.partner_session_id;
  if (existingId) {
    const retrieved = await stripeGet(env, `checkout/sessions/${encodeURIComponent(existingId)}`);
    if (retrieved.ok && retrieved.data) {
      const paid = asTrimmedString(retrieved.data.payment_status).toLowerCase() === 'paid';
      if (paid || asTrimmedString(retrieved.data.status) === 'complete') {
        await applyCommissionSession(env, retrieved.data, `reuse:${existingId}`);
        return { ok: true, already: true, session_id: existingId };
      }
      if (retrieved.data.url && retrieved.data.status === 'open') {
        return { ok: true, url: retrieved.data.url, session_id: existingId };
      }
    }
  }
  const email = side === 'customer' ? deal.customer_email : deal.partner_email;
  const expiresAt = Math.max(deadlineUnix(deal), Math.floor(Date.now() / 1000) + 35 * 60);
  const returnToken = token || await mintSideToken(env, deal, { id: deal.request_id }, side);
  const created = await stripeForm(env, 'checkout/sessions', {
    mode: 'payment',
    success_url: `${SITE_ORIGIN}/anfrage/gebuehr?token=${encodeURIComponent(returnToken)}&paid=1`,
    cancel_url: `${SITE_ORIGIN}/anfrage/gebuehr?token=${encodeURIComponent(returnToken)}`,
    customer_email: email || '',
    'metadata[rovgo_kind]': 'commission',
    'metadata[deal_id]': String(deal.id),
    'metadata[side]': side,
    'payment_intent_data[metadata][rovgo_kind]': 'commission',
    'payment_intent_data[metadata][deal_id]': String(deal.id),
    'payment_intent_data[metadata][side]': side,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'chf',
    'line_items[0][price_data][unit_amount]': String(fee),
    'line_items[0][price_data][product_data][name]': 'ROVGO Vermittlungsgebuehr',
    expires_at: String(expiresAt)
  });
  if (!created.ok || !created.data || !created.data.id) {
    return { ok: false, status: created.status || 502, error: 'checkout_failed' };
  }
  const column = side === 'customer' ? 'customer_session_id' : 'partner_session_id';
  await safeRun(env, `UPDATE deals SET ${column} = ? WHERE id = ?`, [created.data.id, deal.id]);
  return { ok: true, url: created.data.url, session_id: created.data.id };
}

async function expireCheckoutSession(env, sessionId) {
  if (!sessionId) return { ok: true, skipped: true };
  return stripeForm(env, `checkout/sessions/${encodeURIComponent(sessionId)}/expire`, {});
}

async function refundSession(env, sessionId, idempotencyKey) {
  if (!sessionId) return { ok: true, skipped: true };
  const retrieved = await stripeGet(env, `checkout/sessions/${encodeURIComponent(sessionId)}`);
  const paymentIntent = retrieved.data && (retrieved.data.payment_intent || retrieved.data.payment_intent_id);
  if (!paymentIntent) return { ok: false };
  const refunded = await stripeForm(env, 'refunds', {
    payment_intent: typeof paymentIntent === 'string' ? paymentIntent : paymentIntent.id,
    'metadata[rovgo_kind]': 'commission_refund'
  }, idempotencyKey);
  return { ok: Boolean(refunded.ok), data: refunded.data };
}

async function recordRefundResult(env, deal, side, sessionId, amount, refundOk) {
  await safeRun(
    env,
    `INSERT INTO commission_payments (deal_id, side, stripe_session_id, amount_minor, currency, status)
     VALUES (?, ?, ?, ?, 'CHF', ?)
     ON CONFLICT(stripe_session_id) DO UPDATE SET status = excluded.status`,
    [deal.id, side, sessionId || '', amount, refundOk ? 'refunded' : 'refund_pending']
  );
}

async function acceptedPaymentSession(env, deal, side, sessionId) {
  const stored = side === 'customer' ? deal.customer_session_id : deal.partner_session_id;
  const paid = side === 'customer' ? Number(deal.customer_paid) === 1 : Number(deal.partner_paid) === 1;
  if (paid && stored && stored === sessionId) return true;
  const row = await safeFirst(
    env,
    `SELECT status FROM commission_payments WHERE stripe_session_id = ? LIMIT 1`,
    [sessionId]
  );
  return Boolean(row.ok && row.row && row.row.status === 'paid' && stored === sessionId);
}

export async function completeCommissionDealIfPaid(env, deal) {
  const customerDue = Number(deal.customer_fee_minor) > 0;
  const partnerDue = Number(deal.partner_fee_minor) > 0;
  if (customerDue && Number(deal.customer_paid) !== 1) return { ok: true, completed: false };
  if (partnerDue && Number(deal.partner_paid) !== 1) return { ok: true, completed: false };
  const matching = await import('./matching-standard.js');
  return matching.releaseCommissionDeal(env, deal);
}

async function markSidePaid(env, deal, side, session) {
  const columnPaid = side === 'customer' ? 'customer_paid' : 'partner_paid';
  const columnSession = side === 'customer' ? 'customer_session_id' : 'partner_session_id';
  await safeRun(
    env,
    `UPDATE deals SET ${columnPaid} = 1, ${columnSession} = COALESCE(NULLIF(${columnSession}, ''), ?) WHERE id = ?`,
    [session.id || '', deal.id]
  );
  await safeRun(
    env,
    `INSERT OR IGNORE INTO commission_payments (deal_id, side, stripe_session_id, amount_minor, currency, status)
     VALUES (?, ?, ?, ?, ?, 'paid')`,
    [deal.id, side, session.id || '', side === 'customer' ? deal.customer_fee_minor : deal.partner_fee_minor, 'CHF']
  );
}

export async function applyCommissionSession(env, session, eventId) {
  const metadata = session && session.metadata && typeof session.metadata === 'object' ? session.metadata : {};
  if (asTrimmedString(metadata.rovgo_kind) !== 'commission') {
    return { ok: true, ignored: true };
  }
  const dealId = Number(metadata.deal_id || 0);
  const side = asTrimmedString(metadata.side || '');
  if (!dealId || (side !== 'customer' && side !== 'partner')) {
    return { ok: false, status: 400, error: 'invalid commission session' };
  }
  const dealLookup = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [dealId]);
  if (!dealLookup.ok || !dealLookup.row) return { ok: false, status: 404, error: 'deal missing' };
  const deal = dealLookup.row;
  if (asTrimmedString(session.payment_status).toLowerCase() !== 'paid') {
    return { ok: true, unpaid: true };
  }

  const expected = side === 'customer' ? Number(deal.customer_fee_minor) : Number(deal.partner_fee_minor);
  const amount = Number(session.amount_total);
  const currency = asTrimmedString(session.currency).toLowerCase();
  const accepted = await acceptedPaymentSession(env, deal, side, session.id);

  if (accepted) {
    if (deal.status === 'awaiting_commission') {
      const completed = await completeCommissionDealIfPaid(env, deal);
      return { ok: true, duplicate: true, completed: Boolean(completed && completed.completed), event_id: eventId || '' };
    }
    return { ok: true, duplicate: true, completed: deal.status === 'completed', event_id: eventId || '' };
  }

  if (currency !== 'chf' || !Number.isFinite(amount) || amount !== expected) {
    const refund = await refundSession(env, session.id, `commission-mismatch:${session.id}`);
    await recordRefundResult(env, deal, side, session.id, expected, refund.ok);
    return { ok: true, refunded: Boolean(refund.ok), refund_pending: !refund.ok, reason: currency !== 'chf' ? 'currency' : 'amount' };
  }

  if (deal.status === 'completed') {
    const refund = await refundSession(env, session.id, `commission-dup:${session.id}`);
    await recordRefundResult(env, deal, side, session.id, expected, refund.ok);
    return { ok: true, duplicate: true, refunded: Boolean(refund.ok), refund_pending: !refund.ok };
  }

  const deadline = Date.parse(String(deal.commission_deadline || '').replace(' ', 'T') + 'Z');
  const late = Number.isFinite(deadline) && deadline < Date.now();
  if (deal.status !== 'awaiting_commission' || late) {
    const refund = await refundSession(env, session.id, `commission-late:${session.id}`);
    await recordRefundResult(env, deal, side, session.id, expected, refund.ok);
    return { ok: true, refunded: Boolean(refund.ok), refund_pending: !refund.ok, late: true };
  }

  const already = side === 'customer' ? Number(deal.customer_paid) === 1 : Number(deal.partner_paid) === 1;
  const stored = side === 'customer' ? deal.customer_session_id : deal.partner_session_id;
  if (already && stored && stored !== session.id) {
    const refund = await refundSession(env, session.id, `commission-dup:${session.id}`);
    await recordRefundResult(env, deal, side, session.id, expected, refund.ok);
    return { ok: true, duplicate: true, refunded: Boolean(refund.ok), refund_pending: !refund.ok };
  }

  await markSidePaid(env, deal, side, session);
  const fresh = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [deal.id]);
  const completed = await completeCommissionDealIfPaid(env, fresh.row || deal);
  return { ok: true, completed: Boolean(completed && completed.completed), event_id: eventId || '' };
}

export async function lazyVerifyDealSessions(env, deal) {
  if (!deal || deal.status !== 'awaiting_commission') return deal;
  for (const side of ['customer', 'partner']) {
    const sessionId = side === 'customer' ? deal.customer_session_id : deal.partner_session_id;
    const paid = side === 'customer' ? Number(deal.customer_paid) === 1 : Number(deal.partner_paid) === 1;
    if (!sessionId || paid) continue;
    const retrieved = await stripeGet(env, `checkout/sessions/${encodeURIComponent(sessionId)}`);
    if (retrieved.ok && retrieved.data) {
      await applyCommissionSession(env, retrieved.data, `lazy:${sessionId}`);
    }
  }
  const fresh = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [deal.id]);
  return fresh.row || deal;
}

async function retryPendingRefunds(env) {
  const pending = await safeAll(
    env,
    `SELECT * FROM commission_payments WHERE status = 'refund_pending'`
  );
  for (const row of pending.rows || []) {
    const refund = await refundSession(env, row.stripe_session_id, `commission-retry:${row.stripe_session_id}`);
    if (refund.ok) {
      await safeRun(env, `UPDATE commission_payments SET status = 'refunded' WHERE id = ? AND status = 'refund_pending'`, [row.id]);
    }
  }
}

export async function expireCommissionDeals(env, { now = Date.now() } = {}) {
  await retryPendingRefunds(env);
  const pending = await safeAll(
    env,
    `SELECT * FROM deals WHERE status = 'awaiting_commission'`
  );
  let expired = 0;
  for (const deal of pending.rows || []) {
    const deadline = Date.parse(String(deal.commission_deadline || '').replace(' ', 'T') + 'Z');
    if (!Number.isFinite(deadline) || deadline >= now) {
      await lazyVerifyDealSessions(env, deal);
      continue;
    }
    await lazyVerifyDealSessions(env, deal);
    const current = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [deal.id]);
    const fresh = current.row || deal;
    if (fresh.status !== 'awaiting_commission') continue;
    const customerDue = Number(fresh.customer_fee_minor) > 0;
    const partnerDue = Number(fresh.partner_fee_minor) > 0;
    if ((!customerDue || Number(fresh.customer_paid) === 1) && (!partnerDue || Number(fresh.partner_paid) === 1)) {
      await completeCommissionDealIfPaid(env, fresh);
      continue;
    }
    const cancelled = await safeRun(
      env,
      `UPDATE deals SET status = 'cancelled'
       WHERE id = ? AND status = 'awaiting_commission'
         AND (
           (customer_fee_minor > 0 AND customer_paid != 1)
           OR (partner_fee_minor > 0 AND partner_paid != 1)
         )`,
      [fresh.id]
    );
    if (!cancelled.ok || changesCount(cancelled) < 1) continue;
    if (Number(fresh.customer_paid) === 1) {
      const refund = await refundSession(env, fresh.customer_session_id, `commission-timeout:${fresh.id}:customer`);
      await recordRefundResult(env, fresh, 'customer', fresh.customer_session_id, fresh.customer_fee_minor, refund.ok);
    } else if (fresh.customer_session_id) {
      await expireCheckoutSession(env, fresh.customer_session_id);
    }
    if (Number(fresh.partner_paid) === 1) {
      const refund = await refundSession(env, fresh.partner_session_id, `commission-timeout:${fresh.id}:partner`);
      await recordRefundResult(env, fresh, 'partner', fresh.partner_session_id, fresh.partner_fee_minor, refund.ok);
    } else if (fresh.partner_session_id) {
      await expireCheckoutSession(env, fresh.partner_session_id);
    }
    await safeRun(env, `UPDATE offers SET status = 'submitted' WHERE id = ? AND status = 'selected'`, [fresh.offer_id || 0]);
    await safeRun(env, `UPDATE matches SET status = 'pending' WHERE request_id = ? AND partner_id = ? AND status = 'accepted'`, [fresh.request_id, fresh.partner_id]);
    await safeRun(env, `UPDATE requests SET status = 'matching' WHERE id = ?`, [fresh.request_id]);
    expired += 1;
  }
  return { ok: true, expired };
}

export async function loadCommissionPage(env, token) {
  const secret = requireMatchTokenSecret(env);
  if (!secret.ok) return { ok: false, status: 503, error: secret.error };
  const { verifyMatchToken, tokenPurposeAllowed } = await import('./match-token.js');
  const verified = await verifyMatchToken(secret.secret, token);
  if (!verified.ok) return { ok: false, status: verified.reason === 'expired' ? 410 : 401, reason: verified.reason };
  if (!tokenPurposeAllowed(verified.payload, TOKEN_PURPOSES.COMMISSION)) {
    return { ok: false, status: 401, reason: 'wrong_purpose' };
  }
  const dealLookup = await safeFirst(env, `SELECT * FROM deals WHERE id = ? LIMIT 1`, [verified.payload.deal_id]);
  if (!dealLookup.row) return { ok: false, status: 404 };
  let deal = dealLookup.row;
  deal = await lazyVerifyDealSessions(env, deal);
  const request = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [deal.request_id]);
  const side = Number(verified.payload.match_id) === 1 ? 'customer' : 'partner';
  return { ok: true, deal, request: request.row, side, token };
}

export { ACTIVE_DEAL_STATUS_SQL, changesCount };
