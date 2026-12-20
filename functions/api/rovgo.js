export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const url = ['https:', '', 'api.resend.com', 'emails'].join('/');
    
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': ⁠ Bearer ${context.env.RESEND_API_KEY} ⁠,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'ROVGO <noreply@rovgo.ch>',
        to: body.to,
        subject: body.subject || 'Neue Anfrage bei ROVGO',
        html: body.html
      })
    });

    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
