import { safeAll, safeFirst, safeRun } from './db.js';
import { TRACKING_START, asTrimmedString, buildRepeatRequestUrl, isValidEmail, sanitizeLimited } from './platform.js';
import { hmacSha256Hex, constantTimeEqual } from './crypto.js';
import { partnerSessionSecret } from './partner-auth.js';

const COMMENT_MAX = 1000;

export function sanitizeReviewComment(value) {
  return sanitizeLimited(value, COMMENT_MAX, '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

export async function mintReviewToken(env, trackingId, email) {
  const secret = partnerSessionSecret(env);
  if (!secret) return '';
  return hmacSha256Hex(secret, `review:${trackingId}:${asTrimmedString(email).toLowerCase()}`);
}

async function reviewTokenValid(env, trackingId, email, token) {
  if (!token) return false;
  const expected = await mintReviewToken(env, trackingId, email);
  if (!expected) return false;
  return constantTimeEqual(expected, token);
}

export async function partnerReviewStats(env, partnerSlug) {
  const slug = asTrimmedString(partnerSlug);
  if (!slug) {
    return { average_rating: null, review_count: 0, badge: null, reviews: [] };
  }
  const totals = await safeFirst(
    env,
    `SELECT COUNT(*) AS review_count, AVG(rating) AS average_rating
     FROM verified_reviews
     WHERE partner_slug = ? AND verified = 1`,
    [slug]
  );
  const listed = await safeAll(
    env,
    `SELECT rating, comment, reviewer_display_name, order_tracking_id, created_at, verified
     FROM verified_reviews
     WHERE partner_slug = ? AND verified = 1
     ORDER BY created_at DESC
     LIMIT 50`,
    [slug]
  );
  const publicListed = await safeAll(
    env,
    `SELECT rating, comment, author_initials, request_number, created_at, approved
     FROM reviews
     WHERE partner_slug = ? AND approved = 1
     ORDER BY created_at DESC
     LIMIT 50`,
    [slug]
  );
  const seen = new Set();
  const reviews = [];
  for (const row of listed.ok ? listed.rows : []) {
    const key = String(row.order_tracking_id || '');
    if (key) seen.add(key);
    reviews.push({
      rating: Number(row.rating),
      comment: row.comment || '',
      reviewer_display_name: row.reviewer_display_name || '',
      created_at: row.created_at,
      badge: 'Verifizierter Abschluss'
    });
  }
  for (const row of publicListed.ok ? publicListed.rows : []) {
    const key = String(row.request_number || '');
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    reviews.push({
      rating: Number(row.rating),
      comment: row.comment || '',
      reviewer_display_name: row.author_initials || '',
      created_at: row.created_at,
      badge: 'Verifizierter Abschluss'
    });
  }
  const verifiedCount = totals.ok && totals.row ? Number(totals.row.review_count || 0) : (listed.ok ? listed.rows.length : 0);
  const publicCount = publicListed.ok ? publicListed.rows.length : 0;
  const count = Math.max(reviews.length, verifiedCount, publicCount);
  const ratingSum = reviews.reduce((sum, row) => sum + (Number(row.rating) || 0), 0);
  const rawAverage = count && reviews.length
    ? ratingSum / reviews.length
    : (totals.ok && totals.row && totals.row.average_rating != null ? Number(totals.row.average_rating) : null);
  const average = count && Number.isFinite(rawAverage)
    ? Math.round(rawAverage * 10) / 10
    : null;
  return {
    average_rating: average,
    review_count: count,
    ratingValue: average,
    reviewCount: count,
    badge: count ? 'Verifizierter Abschluss' : null,
    reviews
  };
}

export function aggregateRatingJsonLd(partner, stats) {
  if (!stats.review_count) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: partner.company_name || partner.slug,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: stats.average_rating,
      reviewCount: stats.review_count,
      bestRating: 5,
      worstRating: 1
    }
  };
}

export async function attachReviewStats(env, partners) {
  const rows = Array.isArray(partners) ? partners : [];
  const out = [];
  for (const partner of rows) {
    const stats = await partnerReviewStats(env, partner.slug);
    out.push({
      ...partner,
      verified_rating: stats.average_rating,
      review_count: stats.review_count,
      badge: stats.badge
    });
  }
  return out;
}

export async function createVerifiedReview(env, body) {
  const trackingId = sanitizeLimited(body.order_tracking_id || body.auftragsnummer, 32, '');
  const partnerSlug = sanitizeLimited(body.partner_slug, 80, '');
  const rating = Number(body.rating);
  const comment = sanitizeReviewComment(body.comment);
  const displayName = sanitizeLimited(body.reviewer_display_name || body.customer_name, 80, 'Kunde');
  const customerEmail = asTrimmedString(body.customer_email).toLowerCase();
  const reviewToken = asTrimmedString(body.review_token);

  if (!trackingId) return { ok: false, status: 400, error: 'Auftragsnummer is required' };
  if (!partnerSlug) return { ok: false, status: 400, error: 'partner_slug is required' };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, status: 400, error: 'rating must be an integer from 1 to 5' };
  }
  if (comment.length > COMMENT_MAX) {
    return { ok: false, status: 400, error: 'comment is too long' };
  }

  const request = await safeFirst(
    env,
    `SELECT * FROM requests WHERE tracking_id = ? LIMIT 1`,
    [trackingId]
  );
  if (!request.ok || !request.row) {
    return { ok: false, status: 404, error: 'Auftragsnummer not found' };
  }

  const requestEmail = asTrimmedString(request.row.customer_email).toLowerCase();
  const emailMatches = isValidEmail(customerEmail) && customerEmail === requestEmail;
  const tokenMatches = await reviewTokenValid(env, trackingId, requestEmail, reviewToken);
  if (!emailMatches && !tokenMatches) {
    return { ok: false, status: 403, error: 'Review caller does not match this order' };
  }

  const partner = await safeFirst(
    env,
    `SELECT id, slug, email, company_name FROM partners WHERE slug = ? LIMIT 1`,
    [partnerSlug]
  );
  if (!partner.ok || !partner.row) {
    return { ok: false, status: 404, error: 'Partner not found' };
  }

  const inserted = await safeRun(
    env,
    `INSERT INTO verified_reviews (
      order_tracking_id, partner_email, partner_slug, rating, comment, reviewer_display_name, verified
    ) VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [trackingId, partner.row.email, partner.row.slug, rating, comment, displayName]
  );
  if (!inserted.ok) {
    return { ok: false, status: 409, error: 'A verified review already exists for this order and partner' };
  }

  const stats = await partnerReviewStats(env, partner.row.slug);
  return {
    ok: true,
    status: 201,
    review: {
      order_tracking_id: trackingId,
      partner_slug: partner.row.slug,
      rating,
      comment,
      reviewer_display_name: displayName,
      verified: 1,
      badge: 'Verifizierter Abschluss'
    },
    stats,
    repeat_request_url: buildRepeatRequestUrl({
      sector: request.row.sector || request.row.category,
      city: request.row.city,
      lang: request.row.lang || request.row.language
    })
  };
}

export async function createPublicVerifiedReview(env, body) {
  const requestNumber = sanitizeLimited(body.requestNumber || body.request_number || body.order_tracking_id, 32, '');
  const partnerSlug = sanitizeLimited(body.partnerSlug || body.partner_slug || body.partner, 80, '');
  const rating = Number(body.rating);
  const comment = sanitizeReviewComment(body.comment);
  const authorInitials = sanitizeLimited(body.authorInitials || body.author_initials, 8, '')
    .replace(/[^A-Za-zÀ-ÿ.\s-]/g, '')
    .slice(0, 8);
  const numeric = Number(requestNumber);

  if (!requestNumber || !Number.isInteger(numeric) || numeric < TRACKING_START) {
    return { ok: false, status: 400, error: 'requestNumber must be a sequential order number of 10001 or higher' };
  }
  if (!partnerSlug) return { ok: false, status: 400, error: 'partnerSlug is required' };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, status: 400, error: 'rating must be an integer from 1 to 5' };
  }

  const request = await safeFirst(
    env,
    `SELECT tracking_id, sector, category, city, lang, language FROM requests WHERE tracking_id = ? LIMIT 1`,
    [String(numeric)]
  );
  if (!request.ok) {
    return { ok: false, status: 503, error: 'Reviews store is unavailable' };
  }
  if (!request.row) {
    return { ok: false, status: 404, error: 'Auftragsnummer not found' };
  }

  const partner = await safeFirst(
    env,
    `SELECT id, slug, email, company_name FROM partners WHERE slug = ? LIMIT 1`,
    [partnerSlug]
  );
  if (!partner.ok || !partner.row) {
    return { ok: false, status: 404, error: 'Partner not found' };
  }

  const inserted = await safeRun(
    env,
    `INSERT INTO reviews (
      request_number, partner_slug, rating, comment, author_initials, approved
    ) VALUES (?, ?, ?, ?, ?, 1)`,
    [String(numeric), partner.row.slug, rating, comment, authorInitials]
  );
  if (!inserted.ok) {
    return { ok: false, status: 409, error: 'A verified review already exists for this order and partner' };
  }

  await safeRun(
    env,
    `INSERT OR IGNORE INTO verified_reviews (
      order_tracking_id, partner_email, partner_slug, rating, comment, reviewer_display_name, verified
    ) VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [String(numeric), partner.row.email, partner.row.slug, rating, comment, authorInitials || 'Kunde']
  );

  const stats = await partnerReviewStats(env, partner.row.slug);
  return {
    ok: true,
    status: 201,
    review: {
      requestNumber: String(numeric),
      partnerSlug: partner.row.slug,
      rating,
      comment,
      authorInitials,
      approved: 1
    },
    ratingValue: stats.ratingValue,
    reviewCount: stats.reviewCount,
    stats
  };
}

export async function listVerifiedReviews(env, partnerSlug) {
  const slug = asTrimmedString(partnerSlug);
  if (!slug) return { ok: false, status: 400, error: 'partner is required' };
  const partner = await safeFirst(
    env,
    `SELECT slug, company_name, city, sector FROM partners WHERE slug = ? LIMIT 1`,
    [slug]
  );
  const stats = await partnerReviewStats(env, slug);
  return {
    ok: true,
    status: 200,
    partner: slug,
    partner_slug: slug,
    company_name: partner.ok && partner.row ? partner.row.company_name : '',
    badge: stats.badge,
    average_rating: stats.average_rating,
    review_count: stats.review_count,
    ratingValue: stats.ratingValue,
    reviewCount: stats.reviewCount,
    reviews: stats.reviews,
    json_ld: aggregateRatingJsonLd((partner.ok && partner.row) || { slug, company_name: slug }, stats)
  };
}
