import { FOUNDER_SPOTS_CACHE_CONTROL, readFounderSpots } from '../../_lib/founder-spots.js';
import { jsonResponse, optionsResponse } from '../../_lib/platform.js';

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  try {
    const spots = await readFounderSpots(context.env || {});
    return jsonResponse(spots, 200, { 'Cache-Control': FOUNDER_SPOTS_CACHE_CONTROL });
  } catch {
    return jsonResponse({
      total_limit: 199,
      business_limit: 100,
      private_limit: 99,
      business_claimed: 0,
      private_claimed: 0,
      business_remaining: 100,
      private_remaining: 99,
      total_remaining: 199,
      live: true
    }, 200, { 'Cache-Control': FOUNDER_SPOTS_CACHE_CONTROL });
  }
}
