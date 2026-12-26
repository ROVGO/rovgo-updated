import { ensureSchemaForEnv } from '../../_lib/db.js';
import { FOUNDER_OFFER, SERVICE_COUNTRY_TIERS, readPricingConfig } from '../../_lib/pricing.js';
import { jsonResponse, optionsResponse } from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  await ensureSchemaForEnv(context.env);
  const config = await readPricingConfig(context.env);
  return jsonResponse({
    ok: true,
    currency: config.currency,
    source: config.source,
    tiers: {
      tier1: { price_chf: config.prices.tier1, label: 'Tier 1' },
      tier2: { price_chf: config.prices.tier2, label: 'Tier 2' },
      tier3: { price_chf: config.prices.tier3, label: 'Tier 3' }
    },
    prices_chf: [config.prices.tier1, config.prices.tier2, config.prices.tier3],
    founder_offer: FOUNDER_OFFER,
    service_country_tiers: SERVICE_COUNTRY_TIERS,
    locked_price_note: 'Existing subscribers keep the locked_price stored at registration. This endpoint returns the current list prices only.'
  });
}
