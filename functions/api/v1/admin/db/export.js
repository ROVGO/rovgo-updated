import { authorizeAdminRequest, adminJson, ADMIN_NO_STORE_HEADERS } from '../../../../_lib/admin-auth.js';
import { exportDatabaseBackup } from '../../../../_lib/admin-data.js';
import { CORS_HEADERS, optionsResponse } from '../../../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const auth = await authorizeAdminRequest(context);
  if (!auth.ok) return auth.response;

  const exported = await exportDatabaseBackup(context.env);
  if (!exported.ok) {
    return adminJson({ ok: false, error: exported.error }, exported.status || 500);
  }

  return new Response(JSON.stringify(exported.payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${exported.filename}"`,
      ...CORS_HEADERS,
      ...ADMIN_NO_STORE_HEADERS
    }
  });
}
