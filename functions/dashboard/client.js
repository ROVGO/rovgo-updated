import { privateHtml } from '../_lib/private-response.js';

const HTML = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>Kunden-Dashboard · ROVGO</title>
<style>
body{font:16px system-ui,sans-serif;background:#f6f6f4;color:#111;max-width:760px;margin:auto;padding:24px}
section{background:#fff;border:1px solid #dfe3e8;border-radius:16px;padding:20px;margin:16px 0}
label{display:block;font-weight:700;margin:12px 0 6px} input{width:100%;box-sizing:border-box;padding:12px}
button{background:#e05a50;color:#fff;border:0;border-radius:8px;padding:12px;cursor:pointer;margin-top:16px}
.error{color:#9a3412} a{color:#9a3412} dt{font-weight:700;margin-top:12px} dd{margin-left:0}
</style></head><body>
<a href="/">ROVGO</a><h1>Kunden-Dashboard</h1>
<p>Verfolgen Sie eine Anfrage mit ihrer Auftragsnummer und der verwendeten E-Mail-Adresse.</p>
<section><form id="trackForm">
<label for="tracking">Auftragsnummer</label><input id="tracking" name="tracking" required autocomplete="off">
<label for="email">E-Mail-Adresse</label><input id="email" name="email" type="email" required autocomplete="email">
<button id="submit" type="submit">Anfrage prüfen</button>
</form><p id="message" role="status" class="error"></p>
<dl id="result" hidden><dt>Auftragsnummer</dt><dd id="number"></dd>
<dt>Status</dt><dd id="status"></dd><dt>Bereich</dt><dd id="sector"></dd>
<dt>Ort</dt><dd id="city"></dd><dt id="appointmentLabel" hidden>Terminstatus</dt><dd id="appointment" hidden></dd>
<dt id="certificateLabel" hidden>Leistungsnachweis</dt><dd id="certificate" hidden></dd></dl>
</section>
<script>
const form=document.getElementById("trackForm"), message=document.getElementById("message");
const result=document.getElementById("result"), submit=document.getElementById("submit");
const labels={received:"Eingegangen",matching:"Anbietersuche",accepted:"Angenommen",completed:"Abgeschlossen"};
form.addEventListener("submit",async function(event){
  event.preventDefault(); result.hidden=true; message.textContent=""; submit.disabled=true;
  try {
    const response=await fetch("/api/v1/track",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({tracking_number:document.getElementById("tracking").value,customer_email:document.getElementById("email").value})});
    const data=await response.json();
    if(!response.ok||!data.ok) {
      message.textContent=response.status===404 ? "Auftragsnummer oder E-Mail-Adresse stimmt nicht überein." : "Die Anfrage konnte nicht geprüft werden. Bitte versuchen Sie es erneut.";
      return;
    }
    document.getElementById("number").textContent=data.tracking_number;
    document.getElementById("status").textContent=labels[data.status]||data.status;
    document.getElementById("sector").textContent=data.sector||"–";
    document.getElementById("city").textContent=data.city||"–";
    for(const entry of [["appointment","appointment_status"],["certificate","certificate_code"]]) {
      const value=data[entry[1]], visible=Boolean(value&&value!=="none");
      document.getElementById(entry[0]).hidden=!visible;
      document.getElementById(entry[0]+"Label").hidden=!visible;
      document.getElementById(entry[0]).textContent=visible?value:"";
    }
    result.hidden=false;
  } catch(error) { message.textContent="Die Anfrage konnte nicht geprüft werden. Bitte versuchen Sie es erneut."; }
  finally { submit.disabled=false; }
});
</script></body></html>`;

export function onRequestGet() {
  return privateHtml(HTML);
}
