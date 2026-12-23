import { authorizeCronRequest, cronJson } from '../../../../_lib/cron-auth.js';
import { runLeadsNudge } from '../../../../_lib/cron-jobs.js';
import { ensureSchemaForEnv } from '../../../../_lib/db.js';
import { readJsonBody } from '../../../../_lib/platform.js';
import { privateOptions } from '../../../../_lib/private-response.js';

export async function onRequestOptions() {
  return privateOptions();
}

export async function onRequestPost(context) {
  const auth = await authorizeCronRequest(context);
  if (!auth.ok) return auth.response;
  await ensureSchemaForEnv(context.env);
  const body = (await readJsonBody(context.request)) || {};
  const result = await runLeadsNudge(context.env, { dryRun: Boolean(body.dry_run) });
  return cronJson(result);
}
