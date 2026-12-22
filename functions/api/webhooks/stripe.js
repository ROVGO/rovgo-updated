import {
  processStripeEvent,
  stripeWebhookSecret,
  verifyStripeSignature
} from '../../_lib/billing.js';
import { jsonResponse } from '../../_lib/platform.js';

export async function onRequestGet() {
  return jsonResponse({
    ok: true,
    endpoint: 'https://rovgo.ch/api/webhooks/stripe',
    methods: ['POST'],
    description: 'Stripe and TWINT webhook for partner activation, Swiss invoices, and GOLD PARTNER rewards.'
  });
}

export async function onRequestPost(context) {
  const secret = stripeWebhookSecret(context.env);
  if (!secret) {
    return jsonResponse({ ok: false, error: 'STRIPE_WEBHOOK_SECRET is not configured' }, 503);
  }

  const rawBody = await context.request.text();
  const signature = context.request.headers.get('Stripe-Signature') || '';
  const verified = await verifyStripeSignature(rawBody, signature, secret);
  if (!verified.ok) {
    return jsonResponse({ ok: false, error: verified.error }, verified.status || 400);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  if (!event || typeof event !== 'object' || !event.id || !event.type) {
    return jsonResponse({ ok: false, error: 'Invalid Stripe event' }, 400);
  }

  const processed = await processStripeEvent(context.env, event);
  if (!processed.ok) {
    return jsonResponse({ ok: false, error: processed.error }, processed.status || 500);
  }

  return jsonResponse({
    ok: true,
    duplicate: Boolean(processed.duplicate),
    ignored: Boolean(processed.ignored)
  });
}
