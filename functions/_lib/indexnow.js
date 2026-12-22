const INDEXNOW_KEY = 'cacfd2a5091778bde712875d6f581230';
const INDEXNOW_HOST = 'rovgo.ch';
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;

function normalizeUrls(urls) {
  const list = Array.isArray(urls) ? urls : [urls];
  const unique = [];
  const seen = new Set();
  for (const item of list) {
    const value = String(item || '').trim();
    if (!value.startsWith('https://rovgo.ch')) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    unique.push(value);
    if (unique.length >= 100) break;
  }
  return unique;
}

export async function notifyIndexNow(urls, env) {
  const urlList = normalizeUrls(urls);
  if (!urlList.length) {
    return { ok: false, skipped: true, reason: 'no valid rovgo.ch urls' };
  }

  const key = (env && env.INDEXNOW_KEY && String(env.INDEXNOW_KEY).trim()) || INDEXNOW_KEY;

  try {
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      },
      body: JSON.stringify({
        host: INDEXNOW_HOST,
        key,
        keyLocation: KEY_LOCATION,
        urlList
      })
    });

    return {
      ok: response.ok || response.status === 202,
      skipped: false,
      status: response.status,
      submitted: urlList.length
    };
  } catch (error) {
    return {
      ok: false,
      skipped: false,
      status: 0,
      error: 'indexnow_unreachable'
    };
  }
}

export { INDEXNOW_KEY, INDEXNOW_HOST, KEY_LOCATION };
