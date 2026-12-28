import { ensureSchemaForEnv } from '../../_lib/db.js';
import { readJsonBody } from '../../_lib/platform.js';
import { privateJson, privateOptions } from '../../_lib/private-response.js';
import { createPublicVerifiedReview, createVerifiedReview, listVerifiedReviews } from '../../_lib/reviews.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const url = new URL(context.request.url);
  const result = await listVerifiedReviews(
    context.env,
    url.searchParams.get('partner') || url.searchParams.get('partner_slug')
  );
  if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
  return privateJson(result);
}

export async function onRequestPost(context) {
  await ensureSchemaForEnv(context.env);
  const body = await readJsonBody(context.request);
  if (body === null) return privateJson({ ok: false, error: 'Invalid JSON' }, 400);
  const publicShape = Boolean(body.requestNumber || body.partnerSlug || body.authorInitials);
  const result = publicShape
    ? await createPublicVerifiedReview(context.env, body)
    : await createVerifiedReview(context.env, body);
  if (!result.ok) return privateJson({ ok: false, error: result.error }, result.status || 400);
  return privateJson(result, result.status || 201);
}
