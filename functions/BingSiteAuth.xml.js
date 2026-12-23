const BING_SITE_AUTH_XML = `<?xml version="1.0"?>
<users>
	<user>2A8FB52AA7870012BFCED92888304288</user>
</users>
`;

export async function onRequestGet() {
  return new Response(BING_SITE_AUTH_XML, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400'
    }
  });
}
