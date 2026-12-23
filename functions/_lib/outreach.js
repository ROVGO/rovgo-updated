import { sendBrevoEmail, escapeHtml } from './brevo.js';
import { randomToken, sha256Hex } from './crypto.js';
import {
  ensureSchemaForEnv,
  hasDb,
  listDirectoryPartners,
  safeAll,
  safeFirst,
  safeRun
} from './db.js';
import {
  CONTACT_EMAIL,
  SITE_ORIGIN,
  asTrimmedString,
  isValidEmail,
  resolveSector
} from './platform.js';

const REGISTERED_REGION_THRESHOLD = 5;
const OUTREACH_LIMIT = 8;
const LAWFUL_BASES = new Set(['opt_in', 'existing_relationship']);

function logSkip(reason, details = {}) {
  const safe = {
    reason,
    outreach_lead_id: details.outreach_lead_id || null,
    request_id: details.request_id || null
  };
  console.log(JSON.stringify({ event: 'outreach_skip', ...safe }));
}

function sectorAliases(sectorValue) {
  const sector = resolveSector(sectorValue);
  const aliases = new Set(
    [sector && sector.key, sector && sector.name, asTrimmedString(sectorValue)]
      .concat(sector && Array.isArray(sector.aliases) ? sector.aliases : [])
      .map((value) => asTrimmedString(value).toLowerCase())
      .filter(Boolean)
  );
  return aliases;
}

function sameRegion(row, request) {
  const postal = asTrimmedString(request.postal_code);
  const city = asTrimmedString(request.city).toLowerCase();
  const canton = asTrimmedString(request.canton).toLowerCase();
  const rowPostal = asTrimmedString(row.postal_code);
  const rowCity = asTrimmedString(row.city).toLowerCase();
  const rowCanton = asTrimmedString(row.canton).toLowerCase();
  if (postal && rowPostal && postal === rowPostal) return true;
  if (city && city !== 'switzerland' && rowCity && rowCity === city) return true;
  if (canton && rowCanton && rowCanton === canton) return true;
  return false;
}

export async function countRegisteredCompaniesInRegion(env, request) {
  const listed = await listDirectoryPartners(env, { limit: 500 });
  if (!listed.ok) return 0;
  const aliases = sectorAliases(request.sector);
  const emails = new Set();
  for (const row of listed.rows) {
    const status = asTrimmedString(row.status).toLowerCase();
    if (status && status !== 'active') continue;
    const sector = asTrimmedString(row.sector || row.category).toLowerCase();
    if (aliases.size && sector && !aliases.has(sector)) continue;
    if (!sameRegion(row, request) && (request.city || request.postal_code || request.canton)) {
      continue;
    }
    const email = asTrimmedString(row.email).toLowerCase();
    emails.add(email || `${row.source_table}:${row.id}`);
  }
  return emails.size;
}

async function isSuppressed(env, email) {
  const normalized = asTrimmedString(email).toLowerCase();
  if (!normalized) return true;
  const suppressed = await safeFirst(
    env,
    `SELECT email FROM outreach_suppressions WHERE email = ? LIMIT 1`,
    [normalized]
  );
  return Boolean(suppressed.ok && suppressed.row);
}

async function findOutreachLeads(env, request) {
  const postal = asTrimmedString(request.postal_code);
  const canton = asTrimmedString(request.canton);
  if (!postal && !canton) return [];
  const clauses = [];
  const params = [];
  if (postal) {
    clauses.push('postal_code = ?');
    params.push(postal);
  }
  if (canton) {
    clauses.push('UPPER(canton) = UPPER(?)');
    params.push(canton);
  }
  const listed = await safeAll(
    env,
    `SELECT * FROM outreach_leads
     WHERE (${clauses.join(' OR ')})
     ORDER BY id ASC
     LIMIT ?`,
    params.concat([OUTREACH_LIMIT])
  );
  return listed.ok ? listed.rows : [];
}

function outreachRegisterUrl(token) {
  return `${SITE_ORIGIN}/partner-werden?lead_id=${encodeURIComponent(token)}`;
}

function unsubscribeUrl(token) {
  return `${SITE_ORIGIN}/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function buildOutreachEmail({ lead, request, registerUrl, unsubscribeHref }) {
  const company = asTrimmedString(lead.company_name) || 'Unternehmen';
  const service = asTrimmedString(request.sector) || 'Dienstleistung';
  const city = asTrimmedString(request.city) || 'Schweiz';
  const subject = `ROVGO.CH · ${service} in ${city} · erster Abschluss gratis`;
  const text = [
    `Guten Tag ${company},`,
    '',
    `auf ROVGO.CH gibt es eine neue Anfrage: ${service} in ${city}.`,
    'Die Kundendaten bleiben geschützt, bis Ihr Unternehmen registriert ist.',
    'Der erste Abschluss ist 100% gratis. Es gilt 0% Provision.',
    '',
    'Jetzt registrieren und die Anfrage öffnen:',
    registerUrl,
    '',
    'Sie erhalten diese Nachricht, weil eine Rechtsgrundlage für die Kontaktaufnahme hinterlegt ist.',
    `Abmelden: ${unsubscribeHref}`,
    '',
    'Freundliche Grüsse',
    'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="de">
<body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#1a1a1a;">
  <p>Guten Tag ${escapeHtml(company)},</p>
  <p>auf ROVGO.CH gibt es eine neue Anfrage: <strong>${escapeHtml(service)}</strong> in <strong>${escapeHtml(city)}</strong>.</p>
  <p>Die Kundendaten bleiben geschützt, bis Ihr Unternehmen registriert ist. Der erste Abschluss ist 100% gratis. Es gilt 0% Provision.</p>
  <p><a href="${escapeHtml(registerUrl)}" style="display:inline-block;background:#D52B1E;color:#fff;padding:10px 16px;text-decoration:none;border-radius:4px;">Jetzt registrieren</a></p>
  <p>Sie erhalten diese Nachricht, weil eine Rechtsgrundlage für die Kontaktaufnahme hinterlegt ist.</p>
  <p><a href="${escapeHtml(unsubscribeHref)}">Abmelden / Unsubscribe</a></p>
  <p>Freundliche Grüsse<br>ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland</p>
</body>
</html>`;
  return { subject, text, html };
}

async function mintLeadToken() {
  return randomToken(24);
}

async function ensureUnsubscribeToken(env, lead) {
  if (lead.unsubscribe_token_hash) {
    return null;
  }
  const token = await mintLeadToken();
  const hash = await sha256Hex(token);
  await safeRun(
    env,
    `UPDATE outreach_leads SET unsubscribe_token_hash = ?, updated_at = datetime('now') WHERE id = ?`,
    [hash, lead.id]
  );
  return token;
}

async function recordDelivery(env, { requestId, leadId, tokenHash, status, skipReason }) {
  return safeRun(
    env,
    `INSERT INTO outreach_deliveries (
      request_id, outreach_lead_id, token_hash, status, skip_reason
    ) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(request_id, outreach_lead_id) DO NOTHING`,
    [requestId, leadId, tokenHash, status, skipReason || '']
  );
}

async function existingDelivery(env, requestId, leadId) {
  return safeFirst(
    env,
    `SELECT * FROM outreach_deliveries WHERE request_id = ? AND outreach_lead_id = ? LIMIT 1`,
    [requestId, leadId]
  );
}

export async function routeOutreachForRequest(env, request) {
  const schema = await ensureSchemaForEnv(env);
  if (!hasDb(env) || !schema.ok || !request || !request.id) {
    return { ok: false, skipped: true, reason: 'db unavailable' };
  }

  const registered = await countRegisteredCompaniesInRegion(env, request);
  if (registered >= REGISTERED_REGION_THRESHOLD) {
    return { ok: true, skipped: true, reason: 'enough_registered', registered };
  }

  const leads = await findOutreachLeads(env, request);
  const results = [];

  for (const lead of leads) {
    const email = asTrimmedString(lead.email).toLowerCase();
    const prior = await existingDelivery(env, request.id, lead.id);
    if (prior.ok && prior.row && prior.row.status !== 'pending') {
      results.push({ outreach_lead_id: lead.id, status: prior.row.status, duplicate: true });
      continue;
    }

    if (!isValidEmail(email)) {
      await recordDelivery(env, {
        requestId: request.id,
        leadId: lead.id,
        tokenHash: `invalid:${lead.id}:${request.id}`,
        status: 'skipped',
        skipReason: 'invalid_email'
      });
      logSkip('invalid_email', { outreach_lead_id: lead.id, request_id: request.id });
      results.push({ outreach_lead_id: lead.id, status: 'skipped', reason: 'invalid_email' });
      continue;
    }

    if (Number(lead.unsubscribed) === 1 || await isSuppressed(env, email)) {
      await recordDelivery(env, {
        requestId: request.id,
        leadId: lead.id,
        tokenHash: `unsub:${lead.id}:${request.id}`,
        status: 'skipped',
        skipReason: 'unsubscribed'
      });
      logSkip('unsubscribed', { outreach_lead_id: lead.id, request_id: request.id });
      results.push({ outreach_lead_id: lead.id, status: 'skipped', reason: 'unsubscribed' });
      continue;
    }

    const basis = asTrimmedString(lead.lawful_basis).toLowerCase();
    if (!LAWFUL_BASES.has(basis)) {
      await recordDelivery(env, {
        requestId: request.id,
        leadId: lead.id,
        tokenHash: `nolaw:${lead.id}:${request.id}`,
        status: 'skipped',
        skipReason: 'missing_lawful_basis'
      });
      logSkip('missing_lawful_basis', { outreach_lead_id: lead.id, request_id: request.id });
      results.push({ outreach_lead_id: lead.id, status: 'skipped', reason: 'missing_lawful_basis' });
      continue;
    }

    const leadToken = await mintLeadToken();
    const tokenHash = await sha256Hex(leadToken);
    const inserted = await recordDelivery(env, {
      requestId: request.id,
      leadId: lead.id,
      tokenHash,
      status: 'pending',
      skipReason: ''
    });
    if (!inserted.ok) {
      results.push({ outreach_lead_id: lead.id, status: 'skipped', reason: 'delivery_insert_failed' });
      continue;
    }

    const stored = await existingDelivery(env, request.id, lead.id);
    if (!stored.ok || !stored.row || stored.row.token_hash !== tokenHash) {
      results.push({ outreach_lead_id: lead.id, status: stored.row ? stored.row.status : 'skipped', duplicate: true });
      continue;
    }

    let unsubscribeToken = await ensureUnsubscribeToken(env, lead);
    if (!unsubscribeToken) {
      unsubscribeToken = await mintLeadToken();
      await safeRun(
        env,
        `UPDATE outreach_leads SET unsubscribe_token_hash = ?, updated_at = datetime('now') WHERE id = ?`,
        [await sha256Hex(unsubscribeToken), lead.id]
      );
    }

    const registerUrl = outreachRegisterUrl(leadToken);
    const unsubscribeHref = unsubscribeUrl(unsubscribeToken);
    const message = buildOutreachEmail({ lead, request, registerUrl, unsubscribeHref });

    let sent = false;
    try {
      const mail = await sendBrevoEmail(env, {
        sender: { name: 'ROVGO.CH', email: CONTACT_EMAIL },
        to: [{ email, name: lead.company_name || undefined }],
        replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        headers: {
          'List-Unsubscribe': `<${unsubscribeHref}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
        }
      });
      sent = Boolean(mail.ok);
    } catch {
      sent = false;
    }

    await safeRun(
      env,
      `UPDATE outreach_deliveries SET status = ? WHERE request_id = ? AND outreach_lead_id = ?`,
      [sent ? 'sent' : 'pending', request.id, lead.id]
    );
    results.push({ outreach_lead_id: lead.id, status: sent ? 'sent' : 'pending', emailed: sent });
  }

  return { ok: true, registered, leads: results };
}

export async function findDeliveryByLeadToken(env, token) {
  const hash = await sha256Hex(asTrimmedString(token));
  return safeFirst(
    env,
    `SELECT d.*, l.email AS lead_email, l.company_name, l.unsubscribed, l.lawful_basis
     FROM outreach_deliveries d
     JOIN outreach_leads l ON l.id = d.outreach_lead_id
     WHERE d.token_hash = ?
     LIMIT 1`,
    [hash]
  );
}

export async function publicLeadPreview(env, token) {
  await ensureSchemaForEnv(env);
  const found = await findDeliveryByLeadToken(env, token);
  if (!found.ok || !found.row) {
    return { ok: false, status: 404, error: 'lead not found' };
  }
  const request = await safeFirst(env, `SELECT sector, city, postal_code FROM requests WHERE id = ? LIMIT 1`, [found.row.request_id]);
  if (!request.ok || !request.row) {
    return { ok: false, status: 404, error: 'request not found' };
  }
  return {
    ok: true,
    status: 200,
    preview: {
      service: request.row.sector || '',
      city: request.row.city || '',
      first_deal_free: true,
      commission: '0%',
      customer_details_available: false
    }
  };
}

export async function claimLeadAfterRegistration(env, { token, email, partnerId }) {
  await ensureSchemaForEnv(env);
  const found = await findDeliveryByLeadToken(env, token);
  if (!found.ok || !found.row) {
    return { ok: false, status: 404, error: 'lead not found' };
  }
  const leadEmail = asTrimmedString(found.row.lead_email).toLowerCase();
  const registeredEmail = asTrimmedString(email).toLowerCase();
  if (!leadEmail || leadEmail !== registeredEmail) {
    return { ok: false, status: 403, error: 'lead is bound to a different company' };
  }
  if (found.row.partner_id && Number(found.row.partner_id) !== Number(partnerId)) {
    return { ok: false, status: 403, error: 'lead already claimed' };
  }

  await safeRun(
    env,
    `UPDATE outreach_deliveries
     SET status = 'claimed', partner_id = ?, claimed_at = datetime('now')
     WHERE id = ?`,
    [partnerId, found.row.id]
  );

  const request = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [found.row.request_id]);
  if (!request.ok || !request.row) {
    return { ok: false, status: 404, error: 'request not found' };
  }

  return {
    ok: true,
    status: 200,
    request: {
      tracking_id: request.row.tracking_id,
      sector: request.row.sector,
      city: request.row.city,
      postal_code: request.row.postal_code,
      customer_name: request.row.customer_name,
      customer_email: request.row.customer_email,
      customer_phone: request.row.customer_phone,
      description: request.row.description
    }
  };
}

export async function claimedLeadDetails(env, { token, email }) {
  await ensureSchemaForEnv(env);
  const found = await findDeliveryByLeadToken(env, token);
  if (!found.ok || !found.row) {
    return { ok: false, status: 404, error: 'lead not found' };
  }
  if (found.row.status !== 'claimed') {
    return publicLeadPreview(env, token);
  }
  const leadEmail = asTrimmedString(found.row.lead_email).toLowerCase();
  if (!email || asTrimmedString(email).toLowerCase() !== leadEmail) {
    return { ok: false, status: 403, error: 'customer details are released only to the invited company' };
  }
  const request = await safeFirst(env, `SELECT * FROM requests WHERE id = ? LIMIT 1`, [found.row.request_id]);
  if (!request.ok || !request.row) {
    return { ok: false, status: 404, error: 'request not found' };
  }
  return {
    ok: true,
    status: 200,
    preview: {
      service: request.row.sector || '',
      city: request.row.city || '',
      customer_details_available: true
    },
    request: {
      tracking_id: request.row.tracking_id,
      sector: request.row.sector,
      city: request.row.city,
      customer_name: request.row.customer_name,
      customer_email: request.row.customer_email,
      customer_phone: request.row.customer_phone,
      description: request.row.description
    }
  };
}

export async function unsubscribeByToken(env, token) {
  await ensureSchemaForEnv(env);
  const hash = await sha256Hex(asTrimmedString(token));
  const lead = await safeFirst(
    env,
    `SELECT * FROM outreach_leads WHERE unsubscribe_token_hash = ? LIMIT 1`,
    [hash]
  );
  if (!lead.ok || !lead.row) {
    return { ok: false, status: 404, error: 'unsubscribe token not found' };
  }
  const email = asTrimmedString(lead.row.email).toLowerCase();
  await safeRun(
    env,
    `UPDATE outreach_leads SET unsubscribed = 1, unsubscribed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
    [lead.row.id]
  );
  await safeRun(
    env,
    `INSERT INTO outreach_suppressions (email, reason) VALUES (?, 'unsubscribe')
     ON CONFLICT(email) DO UPDATE SET reason = 'unsubscribe'`,
    [email]
  );
  return { ok: true, status: 200, email_suppressed: true };
}

export { REGISTERED_REGION_THRESHOLD, LAWFUL_BASES };
