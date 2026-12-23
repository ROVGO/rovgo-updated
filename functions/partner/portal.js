import { PARTNER_PORTAL_HTML } from '../_lib/partner-portal-page.js';
import { privateHtml } from '../_lib/private-response.js';

export async function onRequestGet() {
  return privateHtml(PARTNER_PORTAL_HTML);
}
