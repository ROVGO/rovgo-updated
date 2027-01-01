export default {
  async scheduled(event, env, ctx) {
    const secret = env && env.CRON_SECRET ? String(env.CRON_SECRET).trim() : '';
    if (!secret) {
      console.log(JSON.stringify({ event: 'cron_skip', reason: 'CRON_SECRET missing' }));
      return;
    }
    const cron = String((event && event.cron) || '');
    const matchingOnly = cron === '1-59/5 * * * *';
    const response = await fetch('https://rovgo.ch/api/v1/cron/run', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(matchingOnly ? { dry_run: false, tasks: ['matching_timers'] } : { dry_run: false })
    });
    const text = await response.text();
    console.log(JSON.stringify({
      event: 'cron_run',
      cron,
      status: response.status,
      ok: response.ok,
      body: text.slice(0, 500)
    }));
  },

  async fetch() {
    return new Response('ROVGO cron worker', {
      status: 200,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }
    });
  }
};
