import { notifyRegistrationIndexNow } from '../../../_lib/indexnow.js';
import { sendProviderBillingReviewNotification } from '../../../_lib/brevo.js';
import { registerProvider } from '../../../_lib/providers.js';
import {
  jsonResponse,
  optionsResponse,
  readJsonBody
} from '../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

function schedule(context, promise) {
  if (context && typeof context.waitUntil === 'function') {
    context.waitUntil(promise);
    return;
  }
  promise.catch(() => {});
}

export async function onRequestPost(context) {
  const body = await readJsonBody(context.request);
  if (body === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  const edgeCountry = context.request && context.request.cf && context.request.cf.country;
  const registration = edgeCountry && !body.country ? { ...body, country: edgeCountry } : body;
  const result = await registerProvider(context.env, registration);
  if (!result.ok) {
    return jsonResponse({
      ok: false,
      error: result.error,
      fields: result.fields || undefined
    }, result.status || 500);
  }

  if (result.status === 201 && result.body && result.body.created === true) {
    schedule(
      context,
      notifyRegistrationIndexNow(context.env).catch(() => ({ ok: false }))
    );
  }

  const responseBody = { ...result.body };
  const billingReview = responseBody.admin_notification;
  delete responseBody.admin_notification;
  if (billingReview) {
    schedule(
      context,
      sendProviderBillingReviewNotification(context.env, billingReview).then((notification) => {
        if (!notification.ok) console.warn('ROVGO billing review notification was not sent');
        return notification;
      }).catch(() => {
        console.warn('ROVGO billing review notification failed');
        return { ok: false };
      })
    );
  }

  return jsonResponse(responseBody, result.status || 200);
}
