const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const CORE_PILLARS = [
  'multi_sector_23',
  'multilingual_20_rtl',
  'zero_commission_model',
  'smart_geo_pricing',
  'stripe_twint_live',
  'swiss_qr_bill',
  'web3forms_notifications',
  'order_tracking_10001',
  'ai_discovery_llms_openapi',
  'programmatic_city_seo',
  'edge_attribution_ndsg'
];

const CLOUD_PILLARS = [
  'whatsapp_cloud_api',
  'stripe_connect_escrow',
  'webrtc_voice',
  'visual_ai'
];

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS
  });
}

export async function onRequestGet(context) {
  const hasSwissUid = Boolean(context.env && String(context.env.SWISS_UID_NUMBER || '').trim());
  const cloudStatus = hasSwissUid ? 'ready_to_activate' : 'awaiting_swiss_uid';

  return jsonResponse({
    status: 'operational',
    platform: 'ROVGO.CH',
    headquarters: '3427 Utzenstorf, Bern, Switzerland',
    swiss_uid_configured: hasSwissUid,
    core_pillars_live: CORE_PILLARS.map((name) => ({ name, status: 'live' })),
    cloud_pillars: CLOUD_PILLARS.map((name) => ({
      name,
      status: cloudStatus,
      auto_activate_trigger: 'SWISS_UID_NUMBER'
    })),
    timestamp: new Date().toISOString()
  }, 200);
}
