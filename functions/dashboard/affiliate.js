import { privateHtml } from '../_lib/private-response.js';

const HTML = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Affiliate · ROVGO</title>
<style>
body{font:16px system-ui,sans-serif;background:#f6f6f4;color:#111;max-width:760px;margin:auto;padding:24px}
section{background:white;border:1px solid #dfe3e8;border-radius:16px;padding:20px;margin:16px 0}
button{background:#e05a50;color:white;border:0;border-radius:8px;padding:12px;cursor:pointer;margin:4px}
input{width:100%;box-sizing:border-box;padding:10px} .error{color:#9a3412} a{color:#9a3412}
</style></head><body>
<a href="/">ROVGO</a><h1>Affiliate-Dashboard</h1>
<p id="message" role="status">Laden…</p>
<section id="dashboard" hidden>
<label for="link">Ihr Empfehlungslink</label><input id="link" readonly>
<p>Registrierte Unternehmen: <strong id="companies"></strong></p>
<p>Verifizierte Kundenanfragen: <strong id="requests"></strong></p>
<p>Es werden nur neue, per OTP bestätigte Anfragen gezählt.</p>
<h2>API-Schlüssel für Ihre Statistik</h2>
<p>Der Schlüssel wird nur bei der Erstellung angezeigt. Ein neuer Schlüssel ersetzt den alten.</p>
<button id="create" type="button">Schlüssel erstellen / erneuern</button>
<button id="revoke" type="button">Schlüssel widerrufen</button>
<input id="key" readonly hidden aria-label="API-Schlüssel">
</section>
<script>
const message=document.getElementById('message'), dashboard=document.getElementById('dashboard'), key=document.getElementById('key');
async function api(method) {
  const response=await fetch('/api/v1/partner/affiliate',{method,credentials:'same-origin'});
  const data=await response.json();
  if(!response.ok) throw new Error(response.status===401 ? 'Bitte im Partner-Portal anmelden.' : (data.error || 'Fehler'));
  return data;
}
async function load(){
  try { const data=await api('GET'); document.getElementById('link').value=data.referral_url;
    document.getElementById('companies').textContent=data.companies;
    document.getElementById('requests').textContent=data.verified_requests; dashboard.hidden=false; message.textContent='';
  } catch(e){ message.textContent=e.message+' '; const link=document.createElement('a'); link.href='/partner/portal'; link.textContent='Partner-Portal'; message.append(link); }
}
document.getElementById('create').onclick=async()=>{try{const data=await api('POST');key.value=data.api_key;key.hidden=false;message.textContent='Schlüssel sicher kopieren.';}catch(e){message.textContent=e.message;}};
document.getElementById('revoke').onclick=async()=>{try{await api('DELETE');key.value='';key.hidden=true;message.textContent='Schlüssel widerrufen.';}catch(e){message.textContent=e.message;}};
load();
</script></body></html>`;

export function onRequestGet() {
  return privateHtml(HTML);
}
