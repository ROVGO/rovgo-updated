const BING_SITE_AUTH_XML = `<?xml version="1.0"?>
<users>
	<user>E70EDAEB3451B4EA06D6282F6A20554E</user>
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
