import { handleUnsubscribe } from './_lib/unsubscribe-page.js';

export async function onRequestGet(context) {
  return handleUnsubscribe(context);
}

export async function onRequestPost(context) {
  return handleUnsubscribe(context);
}
