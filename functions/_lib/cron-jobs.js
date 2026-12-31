import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { randomToken, sha256Hex } from './crypto.js';
import { ensureSchemaForEnv, hasDb, safeAll, safeFirst, safeRun } from './db.js';
import { partnerReviewStats } from './reviews.js';
import { runSlowRequestEscalation } from './escalate.js';
import { MATCHING_TIMER_TASK } from './matching-config.js';
import { runMatchingTimers } from './matching-standard.js';
import { runStripeFreeCredits } from './stripe-credits.js';
import { CONTACT_EMAIL, SITE_ORIGIN, asTrimmedString, isValidEmail } from './platform.js';

const ALL_TASKS = [
  'appointment_reminders',
  'renewal_hook',
  'weekly_digest',
  'leads_nudge',
  'trial_reminder',
  'owner_weekly_digest',
  'escalate_slow_requests',
  'stripe_free_credits'
];
const KNOWN_TASKS = ALL_TASKS.concat([MATCHING_TIMER_TASK]);
const LAWFUL_BASES = new Set(['opt_in', 'existing_relationship']);

function isoWeek(date = new Date()) {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function hoursUntil(iso, now = Date.now()) {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  return (parsed - now) / 36e5;
}

function mailConfigured(env) {
  const brevo = env && env.BREVO_API_KEY ? String(env.BREVO_API_KEY).trim() : '';
  const resend = env && env.RESEND_API_KEY ? String(env.RESEND_API_KEY).trim() : '';
  return Boolean(brevo || resend);
}

async function sendResendEmail(env, { to, subject, text, html }) {
  const apiKey = env && env.RESEND_API_KEY ? String(env.RESEND_API_KEY).trim() : '';
  if (!apiKey) return { ok: false, skipped: true, reason: 'RESEND_API_KEY missing' };
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'ROVGO <info@rovgo.ch>',
        to: [to],
        subject,
        html: html || `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`,
        text
      })
    });
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false };
  }
}

async function sendMail(env, { to, name, subject, text, html, dryRun }) {
  if (dryRun) return { ok: true, dry_run: true };
  if (!isValidEmail(to)) return { ok: false, skipped: true };
  if (!mailConfigured(env)) return { ok: false, skipped: true, reason: 'mail_key_missing' };
  try {
    if (env && env.BREVO_API_KEY) {
      const brevo = await sendBrevoEmail(env, {
        sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
        to: [{ email: to, name: name || undefined }],
        replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
        subject,
        textContent: text,
        htmlContent: html || `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`
      });
      if (brevo && brevo.ok) return brevo;
    }
    return await sendResendEmail(env, { to, subject, text, html });
  } catch {
    return { ok: false };
  }
}

function zurichClock(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zurich',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const weekday = (parts.find((part) => part.type === 'weekday') || {}).value || '';
  const hour = Number((parts.find((part) => part.type === 'hour') || {}).value);
  return { weekday, hour };
}

function formatSlot(iso) {
  try {
    return new Date(iso).toLocaleString('de-CH', { timeZone: 'Europe/Zurich' });
  } catch {
    return iso;
  }
}

export async function runAppointmentReminders(env, { dryRun = false, now = Date.now() } = {}) {
  const listed = await safeAll(
    env,
    `SELECT * FROM appointments WHERE status = 'confirmed' AND confirmed_slot IS NOT NULL`
  );
  const results = [];
  for (const row of listed.rows || []) {
    const hours = hoursUntil(row.confirmed_slot, now);
    if (hours == null || hours < 0) continue;
    const when = formatSlot(row.confirmed_slot);
    const details = [
      `Auftrag: ${row.order_tracking_id}`,
      `Termin: ${when}`,
      row.customer_address ? `Adresse: ${row.customer_address}` : '',
      row.customer_phone ? `Telefon: ${row.customer_phone}` : ''
    ].filter(Boolean).join('\n');

    if (hours <= 24 && !row.reminder_24h_sent_at) {
      const text = `Erinnerung: Ihr ROVGO Termin findet in weniger als 24 Stunden statt.\n\n${details}`;
      if (!dryRun) {
        await sendMail(env, { to: row.customer_email, name: row.customer_name, subject: `ROVGO.CH · Terminerinnerung 24h · ${row.order_tracking_id}`, text, dryRun });
        await sendMail(env, { to: row.partner_email, subject: `ROVGO.CH · Terminerinnerung 24h · ${row.order_tracking_id}`, text, dryRun });
        await safeRun(
          env,
          `UPDATE appointments SET reminder_24h_sent_at = datetime('now'), updated_at = datetime('now')
           WHERE id = ? AND reminder_24h_sent_at IS NULL`,
          [row.id]
        );
      }
      results.push({ id: row.id, kind: '24h', dry_run: dryRun });
    }

    if (hours <= 12 && !row.reminder_12h_sent_at) {
      const text = `Letzte Erinnerung: Ihr ROVGO Termin findet in weniger als 12 Stunden statt.\n\n${details}\n\nDie Zahlung ist einfach per TWINT, Karte oder Swiss QR-Rechnung möglich.`;
      if (!dryRun) {
        await sendMail(env, { to: row.customer_email, name: row.customer_name, subject: `ROVGO.CH · Terminerinnerung 12h · ${row.order_tracking_id}`, text, dryRun });
        await sendMail(env, { to: row.partner_email, subject: `ROVGO.CH · Terminerinnerung 12h · ${row.order_tracking_id}`, text, dryRun });
        await safeRun(
          env,
          `UPDATE appointments SET reminder_12h_sent_at = datetime('now'), updated_at = datetime('now')
           WHERE id = ? AND reminder_12h_sent_at IS NULL`,
          [row.id]
        );
      }
      results.push({ id: row.id, kind: '12h', dry_run: dryRun });
    }
  }
  return { ok: true, task: 'appointment_reminders', processed: results.length, results };
}

export async function runRenewalHook(env, { dryRun = false, now = Date.now() } = {}) {
  const listed = await safeAll(
    env,
    `SELECT * FROM partners WHERE status = 'active' AND subscription_free_until IS NOT NULL AND subscription_free_until != ''`
  );
  const results = [];
  const horizon = now + 7 * 24 * 60 * 60 * 1000;
  for (const partner of listed.rows || []) {
    const until = Date.parse(partner.subscription_free_until);
    if (!Number.isFinite(until) || until < now || until > horizon) continue;
    const periodKey = String(partner.subscription_free_until).slice(0, 10);
    const existing = await safeFirst(
      env,
      `SELECT id FROM retention_notices WHERE partner_id = ? AND notice_type = 'renewal_7d' AND period_key = ? LIMIT 1`,
      [partner.id, periodKey]
    );
    if (existing.ok && existing.row) continue;

    const matches = await safeFirst(
      env,
      `SELECT COUNT(*) AS total FROM matches WHERE partner_id = ?`,
      [partner.id]
    );
    const matchCount = matches.ok && matches.row ? Number(matches.row.total || 0) : 0;
    const text = [
      `Guten Tag ${partner.contact_name || partner.company_name},`,
      '',
      `Ihre kostenlose ROVGO Periode endet am ${periodKey}.`,
      `Sie haben bisher ${matchCount} Anfragen / Matches auf ROVGO erhalten.`,
      'Sie können nahtlos weiterarbeiten: https://rovgo.ch/partner/portal',
      '',
      'Freundliche Grüsse',
      'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
    ].join('\n');
    if (!dryRun) {
      await sendMail(env, {
        to: partner.email,
        name: partner.company_name,
        subject: 'ROVGO.CH · Ihre kostenlose Periode endet in 7 Tagen',
        text,
        dryRun
      });
      await safeRun(
        env,
        `INSERT OR IGNORE INTO retention_notices (partner_id, notice_type, period_key) VALUES (?, 'renewal_7d', ?)`,
        [partner.id, periodKey]
      );
    }
    results.push({ partner_id: partner.id, matches: matchCount, dry_run: dryRun });
  }
  return { ok: true, task: 'renewal_hook', processed: results.length, results };
}

export async function runWeeklyDigest(env, { dryRun = false, force = false, now = new Date() } = {}) {
  const monday = now.getUTCDay() === 1;
  if (!monday && !force) {
    return { ok: true, task: 'weekly_digest', skipped: true, reason: 'not_monday', processed: 0, results: [] };
  }
  const week = isoWeek(now);
  const listed = await safeAll(env, `SELECT * FROM partners WHERE status = 'active'`);
  const results = [];
  for (const partner of listed.rows || []) {
    const existing = await safeFirst(
      env,
      `SELECT id FROM partner_weekly_digests WHERE partner_id = ? AND iso_week = ? LIMIT 1`,
      [partner.id, week]
    );
    if (existing.ok && existing.row) continue;
    const matches = await safeFirst(env, `SELECT COUNT(*) AS total FROM matches WHERE partner_id = ?`, [partner.id]);
    const stats = await partnerReviewStats(env, partner.slug);
    const matchCount = matches.ok && matches.row ? Number(matches.row.total || 0) : 0;
    const text = [
      `Guten Tag ${partner.contact_name || partner.company_name},`,
      '',
      `Ihre ROVGO Wochenübersicht (${week}):`,
      `Matches / Anfragen: ${matchCount}`,
      `Verifizierte Bewertungen: ${stats.review_count || 0}`,
      partner.city ? `Region: ${partner.city}` : '',
      '',
      'Freundliche Grüsse',
      'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
    ].filter(Boolean).join('\n');
    if (!dryRun) {
      await sendMail(env, {
        to: partner.email,
        name: partner.company_name,
        subject: `ROVGO.CH · Wochenübersicht ${week}`,
        text,
        dryRun
      });
      await safeRun(
        env,
        `INSERT OR IGNORE INTO partner_weekly_digests (partner_id, iso_week) VALUES (?, ?)`,
        [partner.id, week]
      );
    }
    results.push({ partner_id: partner.id, iso_week: week, dry_run: dryRun });
  }
  return { ok: true, task: 'weekly_digest', processed: results.length, results };
}

async function mintNudgeTokens(env, lead) {
  const leadToken = randomToken(24);
  const leadHash = await sha256Hex(leadToken);
  await safeRun(
    env,
    `UPDATE outreach_leads SET nudge_token_hash = ?, updated_at = datetime('now') WHERE id = ?`,
    [leadHash, lead.id]
  );
  const unsub = randomToken(24);
  const unsubHash = await sha256Hex(unsub);
  await safeRun(
    env,
    `INSERT INTO outreach_unsubscribe_tokens (token_hash, outreach_lead_id) VALUES (?, ?)`,
    [unsubHash, lead.id]
  );
  return { leadToken, unsub };
}

export async function runLeadsNudge(env, { dryRun = false, now = Date.now() } = {}) {
  const listed = await safeAll(
    env,
    `SELECT * FROM outreach_leads
     WHERE unsubscribed = 0
       AND nudge_sent_at IS NULL
       AND lawful_basis IN ('opt_in', 'existing_relationship')`
  );
  const results = [];
  for (const lead of listed.rows || []) {
    const email = asTrimmedString(lead.email).toLowerCase();
    const basis = asTrimmedString(lead.lawful_basis).toLowerCase();
    if (!LAWFUL_BASES.has(basis) || Number(lead.unsubscribed) === 1) continue;
    const suppressed = await safeFirst(env, `SELECT email FROM outreach_suppressions WHERE email = ? LIMIT 1`, [email]);
    if (suppressed.ok && suppressed.row) continue;
    const registered = await safeFirst(
      env,
      `SELECT id FROM partners WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [email]
    );
    if (registered.ok && registered.row) continue;

    const invited = await safeFirst(
      env,
      `SELECT MIN(created_at) AS first_invited FROM outreach_deliveries
       WHERE outreach_lead_id = ? AND status IN ('sent', 'pending', 'claimed')`,
      [lead.id]
    );
    const invitedAt = invited.ok && invited.row && invited.row.first_invited
      ? Date.parse(String(invited.row.first_invited).replace(' ', 'T') + 'Z')
      : Date.parse(lead.created_at);
    if (!Number.isFinite(invitedAt) || now - invitedAt < 24 * 60 * 60 * 1000) continue;

    const city = asTrimmedString(lead.city);
    const countRow = city
      ? await safeFirst(
        env,
        `SELECT COUNT(*) AS total FROM requests WHERE LOWER(city) = LOWER(?) AND created_at >= datetime('now', '-1 day')`,
        [city]
      )
      : { ok: true, row: { total: 0 } };
    const requestCount = countRow.ok && countRow.row ? Number(countRow.row.total || 0) : 0;
    if (requestCount === 0) continue;

    if (!dryRun) {
      const tokens = await mintNudgeTokens(env, lead);
      const registerUrl = `${SITE_ORIGIN}/partner-werden?lead_id=${encodeURIComponent(tokens.leadToken)}`;
      const unsubscribeHref = `${SITE_ORIGIN}/unsubscribe?token=${encodeURIComponent(tokens.unsub)}`;
      const text = [
        `Guten Tag ${lead.company_name || 'Unternehmen'},`,
        '',
        `in ${city || 'Ihrer Region'} gab es in den letzten 24 Stunden ${requestCount} Anfragen auf ROVGO.CH.`,
        'Registrieren und die Anfragen öffnen:',
        registerUrl,
        '',
        `Abmelden: ${unsubscribeHref}`,
        '',
        'Freundliche Grüsse',
        'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
      ].join('\n');
      await sendMail(env, {
        to: email,
        name: lead.company_name,
        subject: `ROVGO.CH · ${requestCount} Anfragen in ${city || 'Ihrer Region'}`,
        text,
        html: `<p>Guten Tag ${escapeHtml(lead.company_name || 'Unternehmen')},</p>
          <p>in ${escapeHtml(city || 'Ihrer Region')} gab es in den letzten 24 Stunden <strong>${requestCount}</strong> Anfragen auf ROVGO.CH.</p>
          <p><a href="${escapeHtml(registerUrl)}">Jetzt registrieren</a></p>
          <p><a href="${escapeHtml(unsubscribeHref)}">Abmelden / Unsubscribe</a></p>`,
        dryRun
      });
      await safeRun(
        env,
        `UPDATE outreach_leads SET nudge_sent_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ? AND nudge_sent_at IS NULL`,
        [lead.id]
      );
    }
    results.push({ lead_id: lead.id, request_count: requestCount, dry_run: dryRun });
  }
  return { ok: true, task: 'leads_nudge', processed: results.length, results };
}

export async function runTrialReminder(env, { dryRun = false, now = Date.now() } = {}) {
  const listed = await safeAll(
    env,
    `SELECT * FROM partners
     WHERE status = 'active'
       AND subscription_free_until IS NOT NULL
       AND subscription_free_until != ''`
  );
  const results = [];
  const windowStart = now + 25 * 24 * 60 * 60 * 1000;
  const windowEnd = now + 35 * 24 * 60 * 60 * 1000;
  for (const partner of listed.rows || []) {
    const until = Date.parse(partner.subscription_free_until);
    if (!Number.isFinite(until) || until < windowStart || until > windowEnd) continue;
    const created = Date.parse(partner.created_at);
    if (Number.isFinite(created) && until - created < 80 * 24 * 60 * 60 * 1000) continue;
    const periodKey = String(partner.subscription_free_until).slice(0, 10);
    const existing = await safeFirst(
      env,
      `SELECT id FROM retention_notices WHERE partner_id = ? AND notice_type = 'trial_reminder_30d' AND period_key = ? LIMIT 1`,
      [partner.id, periodKey]
    );
    if (existing.ok && existing.row) continue;

    const matches = await safeFirst(
      env,
      `SELECT COUNT(*) AS total FROM matches WHERE partner_id = ?`,
      [partner.id]
    );
    const matchCount = matches.ok && matches.row ? Number(matches.row.total || 0) : 0;
    const text = [
      `Guten Tag ${partner.contact_name || partner.company_name},`,
      '',
      `Ihre 90-tägige ROVGO Gründer-Testphase endet am ${periodKey}, in rund 30 Tagen.`,
      `Sie haben bisher ${matchCount} Anfragen auf ROVGO erhalten.`,
      'ROVGO verrechnet 0% Provision im Abo oder 5% pro Auftrag ohne Abo. Der volle Auftragswert bleibt bei Ihnen.',
      'Verlängerung per Stripe, TWINT oder Swiss QR-Rechnung:',
      'https://rovgo.ch/partner/portal',
      '',
      'Freundliche Grüsse',
      'ROVGO.CH Team · Koppigenstrasse 13, 3427 Utzenstorf'
    ].join('\n');

    if (!dryRun && mailConfigured(env)) {
      await sendMail(env, {
        to: partner.email,
        name: partner.company_name,
        subject: 'ROVGO.CH · Ihre Gründer-Testphase endet in rund 30 Tagen',
        text,
        dryRun
      });
      await safeRun(
        env,
        `INSERT OR IGNORE INTO retention_notices (partner_id, notice_type, period_key) VALUES (?, 'trial_reminder_30d', ?)`,
        [partner.id, periodKey]
      );
    } else if (!dryRun && !mailConfigured(env)) {
      console.log(JSON.stringify({
        event: 'trial_reminder_skipped',
        reason: 'mail_key_missing',
        partner_id: partner.id
      }));
    }
    results.push({
      partner_id: partner.id,
      requests: matchCount,
      commission: '0%',
      dry_run: dryRun || !mailConfigured(env)
    });
  }
  if (!results.length) {
    console.log(JSON.stringify({ event: 'trial_reminder', dry_run: true, eligible: 0 }));
  }
  return { ok: true, task: 'trial_reminder', processed: results.length, results };
}

async function countRows(env, sql, params = []) {
  const row = await safeFirst(env, sql, params);
  return row.ok && row.row ? Number(row.row.total || 0) : 0;
}

export async function runOwnerWeeklyDigest(env, { dryRun = false, force = false, now = new Date() } = {}) {
  const clock = zurichClock(now);
  if (!force && (clock.weekday !== 'Mon' || clock.hour !== 8)) {
    return { ok: true, task: 'owner_weekly_digest', skipped: true, reason: 'not_monday_0800_cet', processed: 0, results: [] };
  }
  const week = isoWeek(now);
  const existing = await safeFirst(
    env,
    `SELECT iso_week FROM owner_weekly_digests WHERE iso_week = ? LIMIT 1`,
    [week]
  );
  if (existing.ok && existing.row && !force) {
    return { ok: true, task: 'owner_weekly_digest', skipped: true, reason: 'already_sent', processed: 0, results: [] };
  }

  const requestsBySector = await safeAll(
    env,
    `SELECT COALESCE(NULLIF(sector, ''), category, 'general') AS sector, COUNT(*) AS total
     FROM requests GROUP BY 1 ORDER BY total DESC LIMIT 23`
  );
  const requestsByCanton = await safeAll(
    env,
    `SELECT COALESCE(NULLIF(canton, ''), 'unbekannt') AS canton, COUNT(*) AS total
     FROM requests GROUP BY 1 ORDER BY total DESC LIMIT 26`
  );
  const newPartners = await countRows(env, `SELECT COUNT(*) AS total FROM partners WHERE created_at >= datetime('now', '-7 day')`);
  const referrals = await countRows(env, `SELECT COUNT(*) AS total FROM referrals WHERE created_at >= datetime('now', '-7 day')`);
  const reviews = await countRows(env, `SELECT COUNT(*) AS total FROM verified_reviews WHERE created_at >= datetime('now', '-7 day')`);
  const publicReviews = await countRows(env, `SELECT COUNT(*) AS total FROM reviews WHERE created_at >= datetime('now', '-7 day')`);
  const requestTotal = await countRows(env, `SELECT COUNT(*) AS total FROM requests WHERE created_at >= datetime('now', '-7 day')`);

  const sectorLines = (requestsBySector.ok ? requestsBySector.rows : [])
    .map((row) => `${row.sector}: ${row.total}`);
  const cantonLines = (requestsByCanton.ok ? requestsByCanton.rows : [])
    .map((row) => `${row.canton}: ${row.total}`);
  const text = [
    `ROVGO Wochenübersicht ${week}`,
    '',
    `Anfragen letzte 7 Tage: ${requestTotal}`,
    `Neue Partner: ${newPartners}`,
    `Empfehlungen: ${referrals}`,
    `Verifizierte Bewertungen: ${reviews + publicReviews}`,
    '',
    'Anfragen nach Sektor:',
    ...(sectorLines.length ? sectorLines : ['keine']),
    '',
    'Anfragen nach Kanton:',
    ...(cantonLines.length ? cantonLines : ['keine']),
    '',
    'ROVGO.CH · Koppigenstrasse 13, 3427 Utzenstorf'
  ].join('\n');

  const metrics = {
    iso_week: week,
    requests_7d: requestTotal,
    new_partners_7d: newPartners,
    referrals_7d: referrals,
    verified_reviews_7d: reviews + publicReviews,
    by_sector: requestsBySector.ok ? requestsBySector.rows : [],
    by_canton: requestsByCanton.ok ? requestsByCanton.rows : []
  };

  if (!dryRun && mailConfigured(env)) {
    await sendMail(env, {
      to: CONTACT_EMAIL,
      name: 'ROVGO.CH',
      subject: `ROVGO.CH · Wochenübersicht ${week}`,
      text,
      dryRun
    });
    await safeRun(env, `INSERT OR IGNORE INTO owner_weekly_digests (iso_week) VALUES (?)`, [week]);
  } else if (!mailConfigured(env)) {
    console.log(JSON.stringify({ event: 'owner_weekly_digest', skipped: true, reason: 'mail_key_missing', iso_week: week }));
  }

  return { ok: true, task: 'owner_weekly_digest', processed: 1, metrics, dry_run: dryRun || !mailConfigured(env) };
}

export async function runCronTasks(env, body = {}) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };
  const dryRun = Boolean(body && body.dry_run);
  const requested = Array.isArray(body && body.tasks) && body.tasks.length
    ? body.tasks.map((item) => asTrimmedString(item)).filter((item) => KNOWN_TASKS.includes(item))
    : ALL_TASKS.slice();
  const forceWeekly = Array.isArray(body && body.tasks) && body.tasks.includes('weekly_digest');
  const forceOwnerDigest = Array.isArray(body && body.tasks) && body.tasks.includes('owner_weekly_digest');
  const output = { ok: true, dry_run: dryRun, tasks: {} };
  if (requested.includes('appointment_reminders')) {
    output.tasks.appointment_reminders = await runAppointmentReminders(env, { dryRun });
  }
  if (requested.includes('renewal_hook')) {
    output.tasks.renewal_hook = await runRenewalHook(env, { dryRun });
  }
  if (requested.includes('weekly_digest')) {
    output.tasks.weekly_digest = await runWeeklyDigest(env, { dryRun, force: forceWeekly });
  }
  if (requested.includes('leads_nudge')) {
    output.tasks.leads_nudge = await runLeadsNudge(env, { dryRun });
  }
  if (requested.includes('trial_reminder')) {
    output.tasks.trial_reminder = await runTrialReminder(env, { dryRun });
  }
  if (requested.includes('owner_weekly_digest')) {
    output.tasks.owner_weekly_digest = await runOwnerWeeklyDigest(env, { dryRun, force: forceOwnerDigest });
  }
  if (requested.includes('stripe_free_credits')) {
    output.tasks.stripe_free_credits = await runStripeFreeCredits(env, { dryRun });
  }
  if (requested.includes('escalate_slow_requests')) {
    output.tasks.escalate_slow_requests = await runSlowRequestEscalation(env, { dryRun });
  }
  if (requested.includes(MATCHING_TIMER_TASK)) {
    output.tasks[MATCHING_TIMER_TASK] = await runMatchingTimers(env, { dryRun });
  }
  return output;
}

export { ALL_TASKS, isoWeek };
