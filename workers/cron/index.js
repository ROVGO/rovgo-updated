const HOURLY_TASKS = [
  'appointment_reminders',
  'renewal_hook',
  'weekly_digest',
  'leads_nudge',
  'trial_reminder',
  'owner_weekly_digest',
  'escalate_slow_requests',
  'matching_timers'
];

export default {
  async scheduled(event, env, ctx) {
    const secret = env && env.CRON_SECRET ? String(env.CRON_SECRET).trim() : '';
    if (!secret) {
      console.log(JSON.stringify({ event: 'cron_skip', reason: 'CRON_SECRET missing' }));
      return;
    }
    const cron = String((event && event.cron) || '');
    const matchingOnly = cron === '*/5 * * * *';
    const response = await fetch('https://rovgo.ch/api/v1/cron/run', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        dry_run: false,
        tasks: matchingOnly ? ['matching_timers'] : HOURLY_TASKS
      })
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
