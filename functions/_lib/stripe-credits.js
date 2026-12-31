import { safeAll, safeFirst, safeRun } from './db.js';
import { asTrimmedString } from './platform.js';

// Reward months are stored in D1; Stripe keeps charging unless the next
// billing date is moved as well. Each reward is queued once and retried by cron.

async function stripeApi(secret, path, { form, idempotencyKey } = {}) {
  const headers = { Authorization: `Bearer ${secret}` };
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? 'POST' : 'GET',
    headers,
    body: form ? form.toString() : undefined
  });
  if (!response.ok) throw new Error(`stripe ${response.status}`);
  return response.json();
}

async function setStatus(env, rewardKey, status) {
  await safeRun(env, `UPDATE stripe_free_credits SET status = ? WHERE reward_key = ?`, [status, rewardKey]);
}

async function applyCredit(env, credit) {
  const secret = asTrimmedString(env && env.STRIPE_SECRET_KEY);
  if (!secret) return 'pending';

  const partner = await safeFirst(env, `SELECT stripe_customer_id FROM partners WHERE id = ? LIMIT 1`, [credit.partner_id]);
  if (!partner.ok) return 'pending';
  const customer = asTrimmedString(partner.row && partner.row.stripe_customer_id);
  if (!customer) return 'no_subscription';

  const list = await stripeApi(secret, `subscriptions?customer=${encodeURIComponent(customer)}&status=all&limit=10`);
  const subscription = (list.data || []).find((item) => item.status === 'active' || item.status === 'trialing');
  if (!subscription) return 'no_subscription';

  const marker = `rovgo_${credit.reward_key.replace(/:/g, '_')}`;
  if (subscription.metadata && subscription.metadata[marker]) return 'applied';

  // Extend from the end of the already-paid period so no paid days are lost.
  const item = subscription.items && subscription.items.data && subscription.items.data[0];
  const periodEnd = Number(subscription.current_period_end || (item && item.current_period_end));
  if (!periodEnd) return 'pending';
  const trialEnd = periodEnd + Number(credit.days) * 86400;

  await stripeApi(secret, `subscriptions/${encodeURIComponent(subscription.id)}`, {
    form: new URLSearchParams({
      trial_end: String(trialEnd),
      proration_behavior: 'none',
      [`metadata[${marker}]`]: '1'
    }),
    idempotencyKey: `${marker}_${trialEnd}`
  });
  return 'applied';
}

async function settleCredit(env, credit) {
  let status = 'pending';
  try {
    status = await applyCredit(env, credit);
  } catch {
    // Stays pending for the next cron run.
  }
  if (status !== 'pending') await setStatus(env, credit.reward_key, status);
  return status;
}

export async function creditStripeFreeDays(env, { partnerId, rewardKey, days }) {
  await safeRun(
    env,
    `INSERT OR IGNORE INTO stripe_free_credits (reward_key, partner_id, days) VALUES (?, ?, ?)`,
    [rewardKey, partnerId, days]
  );
  const credit = await safeFirst(env, `SELECT * FROM stripe_free_credits WHERE reward_key = ? LIMIT 1`, [rewardKey]);
  if (!credit.row || credit.row.status !== 'pending') return credit.row ? credit.row.status : 'pending';
  return settleCredit(env, credit.row);
}

export async function runStripeFreeCredits(env, { dryRun = false } = {}) {
  const queued = await safeAll(env, `SELECT * FROM stripe_free_credits WHERE status = 'pending' ORDER BY created_at LIMIT 25`);
  const rows = queued.rows || [];
  const results = [];
  for (const credit of rows) {
    results.push({
      reward_key: credit.reward_key,
      status: dryRun ? 'pending' : await settleCredit(env, credit)
    });
  }
  return { ok: true, task: 'stripe_free_credits', processed: results.length, results };
}
