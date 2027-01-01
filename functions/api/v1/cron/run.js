import { authorizeCronRequest, cronJson } from '../../../_lib/cron-auth.js';
import { runCronTasks } from '../../../_lib/cron-jobs.js';
import { readJsonBody } from '../../../_lib/platform.js';
import { privateOptions } from '../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost(context) {
  const auth = await authorizeCronRequest(context);
  if (!auth.ok) return auth.response;
  const body = (await readJsonBody(context.request)) || {};
  const result = await runCronTasks(context.env, body);
  if (!result.ok) return cronJson({ ok: false, error: result.error }, result.status || 500);
  return cronJson(result);
}
