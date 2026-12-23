import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { hashIdentity, recordBannedIdentity } from './bans.js';
import { ensureSchemaForEnv, hasDb, safeAll, safeFirst, safeRun } from './db.js';
import { CONTACT_EMAIL, asTrimmedString, isValidEmail, sanitizeLimited } from './platform.js';

function publicStrike(row) {
  return {
    id: Number(row.id),
    order_tracking_id: row.order_tracking_id,
    target_type: row.target_type,
    target_label: row.target_label || '',
    reporter_type: row.reporter_type || '',
    reason: row.reason || '',
    status: row.status,
    resulting_strike_level: row.resulting_strike_level == null ? null : Number(row.resulting_strike_level),
    created_at: row.created_at,
    reviewed_at: row.reviewed_at || null
  };
}

async function sendStrikeEmail(env, to, name, subject, text) {
  if (!isValidEmail(to)) return;
  try {
    await sendBrevoEmail(env, {
      sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
      to: [{ email: to, name: name || undefined }],
      replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
      subject,
      textContent: text,
      htmlContent: `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`
    });
  } catch {
    // Review outcome is stored even if mail is delayed.
  }
}

async function loadPartnerByEmailHashTarget(env, report) {
  const partners = await safeAll(env, `SELECT * FROM partners`);
  for (const row of partners.rows || []) {
    const emailHash = await hashIdentity(row.email, 'email');
    const phoneHash = row.phone ? await hashIdentity(row.phone, 'phone') : '';
    if (emailHash && emailHash === report.target_email_hash) return row;
    if (phoneHash && phoneHash === report.target_phone_hash) return row;
  }
  return null;
}

export async function submitStrikeReport(env, { reporterType, reporter, body }) {
  await ensureSchemaForEnv(env);
  if (!hasDb(env)) return { ok: false, status: 503, error: 'D1 is not available' };

  const trackingId = sanitizeLimited(body.order_tracking_id || body.tracking_id, 32, '');
  const reason = sanitizeLimited(body.reason, 500, 'No-Show');
  if (!trackingId) return { ok: false, status: 400, error: 'order_tracking_id is required' };

  const request = await safeFirst(env, `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`, [trackingId]);
  if (!request.ok || !request.row) return { ok: false, status: 404, error: 'Auftragsnummer not found' };

  let targetType = asTrimmedString(body.target_type).toLowerCase();
  if (reporterType === 'partner') targetType = targetType === 'partner' ? 'partner' : 'customer';
  if (reporterType === 'customer') targetType = 'partner';
  if (targetType !== 'partner' && targetType !== 'customer') {
    return { ok: false, status: 400, error: 'target_type must be partner or customer' };
  }

  let targetEmail = '';
  let targetPhone = '';
  let targetLabel = '';
  if (targetType === 'customer') {
    targetEmail = request.row.customer_email;
    targetPhone = request.row.customer_phone;
    targetLabel = request.row.customer_name || 'Kunde';
  } else {
    const partnerId = Number(body.partner_id || (reporter && reporter.id) || 0);
    const partner = partnerId
      ? await safeFirst(env, `SELECT * FROM partners WHERE id = ? LIMIT 1`, [partnerId])
      : await safeFirst(
        env,
        `SELECT p.* FROM partners p
         JOIN matches m ON m.partner_id = p.id
         WHERE m.request_id = ? AND m.status = 'accepted' LIMIT 1`,
        [request.row.id]
      );
    if (!partner.ok || !partner.row) return { ok: false, status: 404, error: 'Partner not found' };
    targetEmail = partner.row.email;
    targetPhone = partner.row.phone;
    targetLabel = partner.row.company_name || 'Partner';
  }

  const inserted = await safeRun(
    env,
    `INSERT INTO strike_reports (
      order_tracking_id, target_type, target_email_hash, target_phone_hash, target_label,
      reporter_type, reason, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      trackingId,
      targetType,
      targetEmail ? await hashIdentity(targetEmail, 'email') : '',
      targetPhone ? await hashIdentity(targetPhone, 'phone') : '',
      targetLabel,
      reporterType,
      reason
    ]
  );
  if (!inserted.ok) return { ok: false, status: 500, error: 'Strike report could not be stored' };

  const meta = inserted.result && inserted.result.meta ? inserted.result.meta : {};
  const reportId = Number(meta.last_row_id || meta.lastInsertRowid || 0);
  const stored = reportId
    ? await safeFirst(env, `SELECT * FROM strike_reports WHERE id = ? LIMIT 1`, [reportId])
    : { ok: false, row: null };
  if (!stored.ok || !stored.row) return { ok: false, status: 500, error: 'Strike report could not be stored' };
  return { ok: true, status: 201, report: publicStrike(stored.row) };
}

export async function listStrikeReports(env, status = 'pending') {
  await ensureSchemaForEnv(env);
  const listed = status
    ? await safeAll(env, `SELECT * FROM strike_reports WHERE status = ? ORDER BY id DESC LIMIT 100`, [status])
    : await safeAll(env, `SELECT * FROM strike_reports ORDER BY id DESC LIMIT 100`);
  return { ok: true, reports: (listed.rows || []).map(publicStrike) };
}

async function applyPartnerStrike(env, partner, level) {
  if (level <= 1) {
    await safeRun(env, `UPDATE partners SET strikes_count = 1, updated_at = datetime('now') WHERE id = ?`, [partner.id]);
    await sendStrikeEmail(
      env,
      partner.email,
      partner.company_name,
      'ROVGO.CH · Offizielle Verwarnung',
      `Guten Tag ${partner.contact_name || partner.company_name},\n\nfür Ihr Konto wurde eine erste No-Show-Verwarnung erfasst. Bitte halten Sie bestätigte Termine ein.\n\nROVGO.CH Team`
    );
    return { strikes_count: 1, suspended_until: null, banned: 0 };
  }
  if (level === 2) {
    const until = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    await safeRun(
      env,
      `UPDATE partners SET strikes_count = 2, suspended_until = ?, updated_at = datetime('now') WHERE id = ?`,
      [until, partner.id]
    );
    await sendStrikeEmail(
      env,
      partner.email,
      partner.company_name,
      'ROVGO.CH · 14 Tage Sperre',
      `Guten Tag ${partner.contact_name || partner.company_name},\n\nIhr Konto ist nach der zweiten bestätigten Meldung für 14 Tage gesperrt.\n\nROVGO.CH Team`
    );
    return { strikes_count: 2, suspended_until: until, banned: 0 };
  }

  await recordBannedIdentity(env, { value: partner.email, type: 'email', reason: 'third_strike' });
  if (partner.phone) await recordBannedIdentity(env, { value: partner.phone, type: 'phone', reason: 'third_strike' });
  await safeRun(
    env,
    `UPDATE partners
     SET strikes_count = 3, banned = 1, status = 'disabled',
         email = ?, phone = '', contact_name = '', iban = '', street = '', address = '',
         telegram_chat_id = '', whatsapp_webhook_url = '', updated_at = datetime('now')
     WHERE id = ?`,
    [`banned-${partner.id}@invalid.rovgo.ch`, partner.id]
  );
  await safeRun(
    env,
    `UPDATE providers SET banned = 1, status = 'disabled', email = ?, phone = '', contact_name = '' WHERE LOWER(email) = LOWER(?)`,
    [`banned-${partner.id}@invalid.rovgo.ch`, partner.email]
  );
  return { strikes_count: 3, suspended_until: null, banned: 1 };
}

async function countApprovedStrikes(env, emailHash) {
  if (!emailHash) return 0;
  const found = await safeFirst(
    env,
    `SELECT COUNT(*) AS total FROM strike_reports WHERE target_email_hash = ? AND status = 'approved'`,
    [emailHash]
  );
  return found.ok && found.row ? Number(found.row.total || 0) : 0;
}

async function applyCustomerStrike(env, report, request, level) {
  const email = request && request.customer_email;
  const phone = request && request.customer_phone;
  if (level <= 1) {
    if (email) {
      await sendStrikeEmail(
        env,
        email,
        request && request.customer_name,
        'ROVGO.CH · Offizielle Verwarnung',
        'Guten Tag,\n\nfür Ihren ROVGO Auftrag wurde eine erste No-Show-Verwarnung erfasst.\n\nROVGO.CH Team'
      );
    }
    return { strikes_count: 1, banned: 0 };
  }
  if (level === 2) {
    if (email) {
      await sendStrikeEmail(
        env,
        email,
        request && request.customer_name,
        'ROVGO.CH · Vorübergehende Einschränkung',
        'Guten Tag,\n\nnach der zweiten bestätigten Meldung sind neue Anfragen für 14 Tage eingeschränkt.\n\nROVGO.CH Team'
      );
    }
    return { strikes_count: 2, banned: 0 };
  }
  if (email) await recordBannedIdentity(env, { value: email, type: 'email', reason: 'third_strike' });
  if (phone) await recordBannedIdentity(env, { value: phone, type: 'phone', reason: 'third_strike' });
  if (request) {
    await safeRun(
      env,
      `UPDATE requests SET customer_name = 'anonymisiert', customer_email = ?, customer_phone = '' WHERE LOWER(customer_email) = LOWER(?)`,
      [`banned-request-${request.id}@invalid.rovgo.ch`, email]
    );
  }
  return { strikes_count: 3, banned: 1 };
}

export async function reviewStrikeReport(env, body) {
  await ensureSchemaForEnv(env);
  const id = Number(body && body.id);
  const decision = asTrimmedString(body && (body.decision || body.status)).toLowerCase();
  if (!id) return { ok: false, status: 400, error: 'id is required' };
  if (decision !== 'approved' && decision !== 'rejected' && decision !== 'approve' && decision !== 'reject') {
    return { ok: false, status: 400, error: 'decision must be approved or rejected' };
  }
  const approved = decision === 'approved' || decision === 'approve';

  const found = await safeFirst(env, `SELECT * FROM strike_reports WHERE id = ? LIMIT 1`, [id]);
  if (!found.ok || !found.row) return { ok: false, status: 404, error: 'Strike report not found' };
  if (found.row.status !== 'pending') return { ok: false, status: 409, error: 'Strike report already reviewed' };

  if (!approved) {
    await safeRun(
      env,
      `UPDATE strike_reports SET status = 'rejected', reviewed_at = datetime('now') WHERE id = ? AND status = 'pending'`,
      [id]
    );
    return { ok: true, status: 200, report: publicStrike({ ...found.row, status: 'rejected' }) };
  }

  const request = await safeFirst(
    env,
    `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`,
    [found.row.order_tracking_id]
  );

  let resulting = 1;
  if (found.row.target_type === 'partner') {
    const partner = await loadPartnerByEmailHashTarget(env, found.row);
    if (!partner) return { ok: false, status: 404, error: 'Target partner not found' };
    resulting = Math.min(3, Number(partner.strikes_count || 0) + 1);
    await applyPartnerStrike(env, partner, resulting);
  } else {
    resulting = Math.min(3, (await countApprovedStrikes(env, found.row.target_email_hash)) + 1);
    await applyCustomerStrike(env, found.row, request.row, resulting);
  }

  await safeRun(
    env,
    `UPDATE strike_reports
     SET status = 'approved', resulting_strike_level = ?, reviewed_at = datetime('now'),
         target_label = CASE WHEN ? >= 3 THEN '' ELSE target_label END
     WHERE id = ? AND status = 'pending'`,
    [resulting, resulting, id]
  );

  const fresh = await safeFirst(env, `SELECT * FROM strike_reports WHERE id = ? LIMIT 1`, [id]);
  return { ok: true, status: 200, report: publicStrike(fresh.row), resulting_strike_level: resulting };
}
