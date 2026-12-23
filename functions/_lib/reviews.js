import { safeAll, safeFirst, safeRun } from './db.js';
import { asTrimmedString, buildRepeatRequestUrl, isValidEmail, sanitizeLimited } from './platform.js';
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
  const reviews = listed.ok ? listed.rows : [];
  const count = totals.ok && totals.row ? Number(totals.row.review_count || 0) : reviews.length;
  const rawAverage = totals.ok && totals.row && totals.row.average_rating != null
    ? Number(totals.row.average_rating)
    : null;
  const average = count && Number.isFinite(rawAverage)
    ? Math.round(rawAverage * 10) / 10
    : null;
  return {
    average_rating: average,
    review_count: count,
    badge: count ? 'Verifizierter Abschluss' : null,
    reviews: reviews.map((row) => ({
      rating: Number(row.rating),
      comment: row.comment || '',
      reviewer_display_name: row.reviewer_display_name || '',
      created_at: row.created_at,
      badge: 'Verifizierter Abschluss'
    }))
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

export async function listVerifiedReviews(env, partnerSlug) {
  const slug = asTrimmedString(partnerSlug);
  if (!slug) return { ok: false, status: 400, error: 'partner_slug is required' };
  const partner = await safeFirst(
    env,
    `SELECT slug, company_name, city, sector FROM partners WHERE slug = ? LIMIT 1`,
    [slug]
  );
  const stats = await partnerReviewStats(env, slug);
  return {
    ok: true,
    status: 200,
    partner_slug: slug,
    company_name: partner.row ? partner.row.company_name : '',
    badge: stats.badge,
    average_rating: stats.average_rating,
    review_count: stats.review_count,
    reviews: stats.reviews,
    json_ld: aggregateRatingJsonLd(partner.row || { slug, company_name: slug }, stats)
  };
}
