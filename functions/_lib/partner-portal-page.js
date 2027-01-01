export const PARTNER_PORTAL_HTML = `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="/i18n.js?v=20261230c" defer></script>
  <script type="module" src="/rovgo-ai-widget.js"></script>
  <meta name="robots" content="noindex, nofollow" />
  <title>Partner-Portal · ROVGO</title>
  <style>
    :root { --red: #E05A50; --text: #111111; --muted: #646c73; --bg: #f6f6f4; --border: #dfe3e8; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: var(--bg); color: var(--text); }
    header, main { max-width: 980px; margin: 0 auto; padding: 20px; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .brand { display: inline-flex; align-items: baseline; gap: 3px; font-weight: 900; color: var(--red); text-decoration: none; font-size: 26px; }
    .brand span { display: inline-block; width: 7px; height: 7px; background: var(--red); border-radius: 1.5px; }
    .lang-bar { display: flex; gap: 6px; background: #fff; padding: 6px; border-radius: 30px; border: 1px solid var(--border); }
    .lang-bar button { background: none; border: none; cursor: pointer; color: var(--muted); font-weight: 700; padding: 6px 10px; border-radius: 12px; }
    .lang-bar button.active { background: var(--red); color: #fff; }
    h1 { color: #111111; }
    .card { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px; margin: 16px 0; }
    label { display: block; font-weight: 700; margin: 10px 0 6px; }
    input, textarea, select { width: 100%; min-height: 44px; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 15px; }
    textarea { min-height: 90px; }
    button { background: var(--red); color: #fff; border: 0; border-radius: 8px; min-height: 44px; padding: 0 16px; font-weight: 800; cursor: pointer; }
    button.secondary { background: #fff; color: var(--red); border: 1px solid var(--red); }
    .tabs { display: flex; gap: 8px; flex-wrap: wrap; }
    .tabs button { background: #fff; color: var(--text); border: 1px solid var(--border); }
    .tabs button.active { background: var(--red); color: #fff; border-color: var(--red); }
    .muted { color: var(--muted); }
    .error { color: #9a3412; }
    .ok { color: #166534; }
    .hidden { display: none; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .review { border-top: 1px solid var(--border); padding: 10px 0; }
    @media (max-width: 720px) { .row { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">ROVGO<span></span></a>
    <div class="lang-bar" role="navigation" aria-label="Language">
      <button type="button" data-lang="de">DE</button>
      <button type="button" data-lang="fr">FR</button>
      <button type="button" data-lang="it">IT</button>
      <button type="button" data-lang="en">EN</button>
    </div>
  </header>
  <main>
    <h1 id="pageTitle">Partner-Portal</h1>
    <p class="muted" id="pageLead">Sicherer Zugang für registrierte ROVGO Partner.</p>
    <p><a href="/dashboard/affiliate">Affiliate-Dashboard</a></p>

    <section class="card" id="loginCard">
      <form id="loginForm">
        <label for="emailInput" id="emailLabel">E-Mail</label>
        <input id="emailInput" name="email" type="email" autocomplete="email" required />
        <p><button type="submit" id="loginBtn">Anmeldelink senden</button></p>
        <p class="ok hidden" id="loginOk"></p>
        <p class="error hidden" id="loginError"></p>
      </form>
    </section>

    <section class="hidden" id="app">
      <div class="card">
        <p id="welcomeLine"></p>
        <p class="muted" id="reviewSummary"></p>
        <button type="button" class="secondary" id="logoutBtn">Abmelden</button>
      </div>

      <section class="card" aria-labelledby="plansTitle">
        <h2 id="plansTitle">Abos für Unternehmen</h2>
        <p>Basic: CHF 29.– / Monat · <a href="/partner-werden">Registrierung</a></p>
        <p>Pro: CHF 149.– / Monat · derzeit nicht buchbar</p>
        <p>VIP: CHF 499.– / Monat</p>
        <p class="muted" id="vipSeats" role="status">VIP-Plätze werden geladen …</p>
      </section>

      <div class="tabs" id="tabs">
        <button type="button" data-tab="profile" class="active">Profil</button>
        <button type="button" data-tab="leads">Kundenanfragen</button>
        <button type="button" data-tab="invoice">QR-Rechnung</button>
        <button type="button" data-tab="flyer">QR Flyer</button>
        <button type="button" data-tab="certificate">Leistungsnachweis</button>
        <button type="button" data-tab="appointments">Termine</button>
        <button type="button" data-tab="alerts">Sofort-Alarme</button>
      </div>

      <section class="card" id="tab-profile">
        <form id="profileForm">
          <div class="row">
            <div><label for="companyName">Firma</label><input id="companyName" /></div>
            <div><label for="contactName">Kontakt</label><input id="contactName" /></div>
          </div>
          <div class="row">
            <div><label for="phone">Telefon</label><input id="phone" /></div>
            <div><label for="iban">Schweizer IBAN</label><input id="iban" /></div>
          </div>
          <div class="row">
            <div><label for="street">Strasse</label><input id="street" /></div>
            <div><label for="city">Ort</label><input id="city" /></div>
          </div>
          <label for="postal">PLZ</label>
          <input id="postal" />
          <label for="professions">Berufe (EFZ / EBA)</label>
          <input id="professions" placeholder="z. B. Elektroinstallateur/in EFZ" />
          <label class="consent"><input id="receiveRequests" type="checkbox" /> Anfragen erhalten, auch ohne aktives Abonnement</label>
          <label for="earningModel">Vergütungsmodell</label>
          <select id="earningModel">
            <option value="subscription">Abo ohne Provision</option>
            <option value="commission">5% Provision pro Auftrag</option>
          </select>
          <p><button type="submit">Profil speichern</button></p>
          <p class="ok hidden" id="profileOk"></p>
          <p class="error hidden" id="profileError"></p>
        </form>
        <div id="reviewsList"></div>
      </section>

      <section class="card hidden" id="tab-leads">
        <h2>Verifizierte Kundenanfragen</h2>
        <p class="muted">Vorschauen verbergen Kundendaten. Die Kontaktfreigabe erfolgt nach bestätigter Zahlung und ist auf drei Unternehmen pro Anfrage begrenzt.</p>
        <p><button type="button" id="vipCheckoutBtn">VIP 499 · Monatsabo</button></p>
        <p class="ok hidden" id="vipCheckoutOk"></p>
        <p class="error hidden" id="vipCheckoutError"></p>
        <div id="leadList"></div>
        <p class="error hidden" id="leadLoadError"></p>
      </section>

      <section class="card hidden" id="tab-invoice">
        <form id="invoiceForm">
          <label for="amount">Betrag CHF</label>
          <input id="amount" type="number" min="0.01" step="0.01" required />
          <label for="invoiceMode">Modus</label>
          <select id="invoiceMode">
            <option value="single">Gesamtrechnung</option>
            <option value="milestone_30_70">Anzahlung 30% / Schlussrechnung 70%</option>
          </select>
          <label for="debtorName">Kunde</label>
          <input id="debtorName" required />
          <label for="debtorStreet">Kundenadresse</label>
          <input id="debtorStreet" />
          <div class="row">
            <div><label for="debtorPostal">PLZ</label><input id="debtorPostal" /></div>
            <div><label for="debtorCity">Ort</label><input id="debtorCity" /></div>
          </div>
          <label for="orderId">Auftragsnummer</label>
          <input id="orderId" />
          <label for="invoiceMessage">Mitteilung</label>
          <input id="invoiceMessage" />
          <p><button type="submit">QR-Rechnung erzeugen</button></p>
          <p class="error hidden" id="invoiceError"></p>
        </form>
      </section>

      <section class="card hidden" id="tab-flyer">
        <p>Druckbarer QR-Flyer mit Direktlink zu Ihrem ROVGO Profil.</p>
        <p><button type="button" id="flyerBtn">QR Flyer öffnen</button></p>
      </section>

      <section class="card hidden" id="tab-certificate">
        <form id="certForm">
          <label for="certOrder">Auftragsnummer</label>
          <input id="certOrder" required />
          <label for="certCustomer">Kunde</label>
          <input id="certCustomer" required />
          <label for="certDesc">Leistung</label>
          <textarea id="certDesc" required></textarea>
          <label for="certDate">Abschlussdatum</label>
          <input id="certDate" type="date" />
          <label for="certWarranty">Garantie (Monate)</label>
          <input id="certWarranty" type="number" min="1" max="120" value="24" />
          <p><button type="submit">Leistungsnachweis erstellen</button></p>
          <p class="ok hidden" id="certOk"></p>
          <p class="error hidden" id="certError"></p>
        </form>
      </section>

      <section class="card hidden" id="tab-appointments">
        <form id="appointmentForm">
          <label for="apptOrder">Auftragsnummer</label>
          <input id="apptOrder" required />
          <label for="apptAddress">Adresse / Hinweise</label>
          <input id="apptAddress" />
          <label for="apptSlot0">Termin 1</label>
          <input id="apptSlot0" type="datetime-local" required />
          <label for="apptSlot1">Termin 2</label>
          <input id="apptSlot1" type="datetime-local" required />
          <label for="apptSlot2">Termin 3</label>
          <input id="apptSlot2" type="datetime-local" required />
          <p><button type="submit">3 Termine vorschlagen</button></p>
          <p class="ok hidden" id="apptOk"></p>
          <p class="error hidden" id="apptError"></p>
        </form>
        <div id="appointmentsList"></div>
      </section>

      <section class="card hidden" id="tab-alerts">
        <form id="alertsForm">
          <label for="telegramChat">Telegram Chat-ID</label>
          <input id="telegramChat" />
          <label for="whatsappHook">WhatsApp Webhook URL (https)</label>
          <input id="whatsappHook" />
          <label><input id="alertsEnabled" type="checkbox" /> Sofort-Alarme aktivieren</label>
          <p><button type="submit">Alarme speichern</button></p>
          <p class="ok hidden" id="alertsOk"></p>
          <p class="error hidden" id="alertsError"></p>
        </form>
        <form id="translateForm">
          <label for="translateText">Text übersetzen</label>
          <textarea id="translateText"></textarea>
          <div class="row">
            <div><label for="translateSource">Quelle</label><input id="translateSource" value="de" /></div>
            <div><label for="translateTarget">Ziel</label><input id="translateTarget" value="fr" /></div>
          </div>
          <p><button type="submit">Übersetzen</button></p>
          <p id="translateResult" class="muted"></p>
        </form>
      </section>
    </section>
  </main>
  <script>
    const I18N = {
      de: { title: "Partner-Portal", lead: "Sicherer Zugang für registrierte ROVGO Partner.", email: "E-Mail", send: "Anmeldelink senden", sent: "If an account exists for this email, a sign-in link has been sent.", logout: "Abmelden" },
      fr: { title: "Portail partenaire", lead: "Accès sécurisé pour les partenaires ROVGO enregistrés.", email: "E-mail", send: "Envoyer le lien", sent: "If an account exists for this email, a sign-in link has been sent.", logout: "Déconnexion" },
      it: { title: "Portale partner", lead: "Accesso sicuro per i partner ROVGO registrati.", email: "E-mail", send: "Invia il link", sent: "If an account exists for this email, a sign-in link has been sent.", logout: "Esci" },
      en: { title: "Partner portal", lead: "Secure access for registered ROVGO partners.", email: "Email", send: "Send sign-in link", sent: "If an account exists for this email, a sign-in link has been sent.", logout: "Log out" }
    };
    let lang = "de";
    const loginCard = document.getElementById("loginCard");
    const app = document.getElementById("app");

    function t(key) { return (I18N[lang] || I18N.de)[key]; }
    function show(node, message, cls) {
      node.textContent = message || "";
      node.classList.toggle("hidden", !message);
      if (cls) node.className = cls + (message ? "" : " hidden");
    }
    function applyLang(next) {
      lang = I18N[next] ? next : "de";
      document.documentElement.lang = lang;
      document.getElementById("pageTitle").textContent = t("title");
      document.getElementById("pageLead").textContent = t("lead");
      document.getElementById("emailLabel").textContent = t("email");
      document.getElementById("loginBtn").textContent = t("send");
      document.getElementById("logoutBtn").textContent = t("logout");
      document.querySelectorAll(".lang-bar button").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-lang") === lang);
      });
    }
    async function api(path, options) {
      const response = await fetch(path, Object.assign({ credentials: "same-origin" }, options || {}));
      const type = response.headers.get("Content-Type") || "";
      const body = type.includes("application/json") ? await response.json() : await response.text();
      return { response, body };
    }
    function fillProfile(partner) {
      document.getElementById("companyName").value = partner.company_name || "";
      document.getElementById("contactName").value = partner.contact_name || "";
      document.getElementById("phone").value = partner.phone || "";
      document.getElementById("iban").value = partner.iban || "";
      document.getElementById("street").value = partner.street || partner.address || "";
      document.getElementById("city").value = partner.city || "";
      document.getElementById("postal").value = partner.postal_code || "";
      document.getElementById("welcomeLine").textContent = partner.company_name || partner.email || "";
      document.getElementById("telegramChat").value = partner.telegram_chat_id || "";
      document.getElementById("whatsappHook").value = partner.whatsapp_webhook_url || "";
      document.getElementById("alertsEnabled").checked = Boolean(partner.instant_alerts_enabled);
      if (document.getElementById("professions")) document.getElementById("professions").value = partner.professions || "";
      if (document.getElementById("receiveRequests")) document.getElementById("receiveRequests").checked = Boolean(partner.receive_requests);
      if (document.getElementById("earningModel")) document.getElementById("earningModel").value = partner.earning_model === "commission" ? "commission" : "subscription";
    }
    function toIso(value) {
      if (!value) return "";
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
    }
    function renderAppointments(rows) {
      const list = document.getElementById("appointmentsList");
      list.replaceChildren();
      (rows || []).forEach((row) => {
        const item = document.createElement("article");
        item.className = "review";
        const title = document.createElement("strong");
        title.textContent = (row.order_tracking_id || "") + " · " + (row.status || "");
        const detail = document.createElement("p");
        detail.textContent = (row.confirmed_slot || (row.proposed_slots || []).join(" · ") || "");
        item.appendChild(title);
        item.appendChild(detail);
        list.appendChild(item);
      });
    }
    async function loadAppointments() {
      const { response, body } = await api("/api/v1/partner/appointments");
      if (response.ok) renderAppointments(body.appointments || []);
    }
    function renderReviews(stats) {
      const summary = document.getElementById("reviewSummary");
      const list = document.getElementById("reviewsList");
      list.replaceChildren();
      if (!stats || !stats.review_count) {
        summary.textContent = "Noch keine verifizierten Bewertungen.";
        return;
      }
      summary.textContent = stats.badge + " · " + stats.average_rating + " / 5 · " + stats.review_count;
      (stats.reviews || []).forEach((review) => {
        const item = document.createElement("article");
        item.className = "review";
        const title = document.createElement("strong");
        title.textContent = review.rating + " / 5 · " + (review.reviewer_display_name || "");
        const comment = document.createElement("p");
        comment.textContent = review.comment || "";
        item.appendChild(title);
        item.appendChild(comment);
        list.appendChild(item);
      });
    }
    async function loadMe() {
      const { response, body } = await api("/api/v1/partner/me");
      if (!response.ok) return false;
      loginCard.classList.add("hidden");
      app.classList.remove("hidden");
      fillProfile(body.partner || {});
      renderReviews(body.reviews || {});
      loadAppointments();
      loadLeads();
      loadVipSeats();
      return true;
    }
    async function consumeToken() {
      const params = new URLSearchParams(window.location.search);
      const token = params.get("token");
      if (!token) return;
      await api("/api/v1/partner/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token })
      });
      params.delete("token");
      const next = window.location.pathname + (params.toString() ? "?" + params.toString() : "");
      history.replaceState({}, "", next);
    }
    document.querySelectorAll(".lang-bar button").forEach((btn) => {
      btn.addEventListener("click", () => applyLang(btn.getAttribute("data-lang")));
    });
    document.getElementById("loginForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = document.getElementById("emailInput").value;
      const { body } = await api("/api/v1/partner/auth/request-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      show(document.getElementById("loginOk"), (body && body.message) || t("sent"), "ok");
      show(document.getElementById("loginError"), "", "error");
    });
    document.getElementById("logoutBtn").addEventListener("click", async () => {
      await api("/api/v1/partner/auth/logout", { method: "POST" });
      window.location.reload();
    });
    document.getElementById("profileForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const { response, body } = await api("/api/v1/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_name: document.getElementById("companyName").value,
          contact_name: document.getElementById("contactName").value,
          phone: document.getElementById("phone").value,
          iban: document.getElementById("iban").value,
          street: document.getElementById("street").value,
          city: document.getElementById("city").value,
          postal_code: document.getElementById("postal").value,
          professions: document.getElementById("professions").value,
          receive_requests: document.getElementById("receiveRequests").checked,
          earning_model: document.getElementById("earningModel") ? document.getElementById("earningModel").value : "subscription"
        })
      });
      if (!response.ok) {
        show(document.getElementById("profileError"), (body && body.error) || "Fehler", "error");
        return;
      }
      fillProfile(body.partner || {});
      show(document.getElementById("profileOk"), "Gespeichert", "ok");
    });
    document.querySelectorAll("#tabs button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#tabs button").forEach((other) => other.classList.toggle("active", other === btn));
        ["profile", "leads", "invoice", "flyer", "certificate", "appointments", "alerts"].forEach((name) => {
          document.getElementById("tab-" + name).classList.toggle("hidden", name !== btn.getAttribute("data-tab"));
        });
      });
    });
    function renderLeads(rows) {
      const list = document.getElementById("leadList");
      list.replaceChildren();
      (rows || []).forEach((lead) => {
        const item = document.createElement("article");
        item.className = "review";
        const title = document.createElement("strong");
        title.textContent = [lead.sector, lead.city, lead.postal_code].filter(Boolean).join(" · ");
        const summary = document.createElement("p");
        summary.textContent = lead.public_summary || "";
        const budget = document.createElement("p");
        budget.textContent = "Budget: " + (lead.budget_range || "Not specified") + " · " + lead.unlock_count + "/3";
        const action = document.createElement("button");
        action.type = "button";
        action.textContent = lead.unlock_status === "unlocked" ? "Kontaktdaten anzeigen" : "Kontaktdaten freischalten";
        action.addEventListener("click", async () => {
          action.disabled = true;
          if (lead.unlock_status === "unlocked") {
            const { response, body } = await api("/api/v1/leads/" + encodeURIComponent(lead.id));
            if (response.ok && body.lead && body.lead.contact) {
              const contact = document.createElement("p");
              contact.textContent = [
                body.lead.contact.customer_name,
                body.lead.contact.customer_email,
                body.lead.contact.customer_phone,
                body.lead.contact.description
              ].filter(Boolean).join(" · ");
              item.appendChild(contact);
            } else {
              action.disabled = false;
            }
            return;
          }
          const { response, body } = await api("/api/v1/leads/" + encodeURIComponent(lead.id) + "/checkout", { method: "POST" });
          if (response.ok && body.checkout_url) {
            window.location.assign(body.checkout_url);
            return;
          }
          action.disabled = false;
          show(document.getElementById("leadLoadError"), body.error || "Freigabe nicht verfügbar", "error");
        });
        item.append(title, summary, budget, action);
        list.appendChild(item);
      });
    }
    async function loadLeads() {
      const { response, body } = await api("/api/v1/leads");
      if (response.ok) renderLeads(body.leads || []);
      else show(document.getElementById("leadLoadError"), (body && body.error) || "Anfragen konnten nicht geladen werden", "error");
    }
    async function loadVipSeats() {
      const target = document.getElementById("vipSeats");
      try {
        const { response, body } = await api("/api/v1/partner/vip-seats");
        target.textContent = response.ok
          ? "VIP-Plätze frei: " + body.remaining + " / " + body.total + " (reservierte Plätze eingeschlossen)"
          : "VIP-Plätze konnten nicht geladen werden: " + (body.error || "Bitte Ort und Beruf prüfen.");
      } catch (error) {
        target.textContent = "VIP-Plätze konnten nicht geladen werden.";
      }
    }
    document.getElementById("vipCheckoutBtn").addEventListener("click", async () => {
      show(document.getElementById("vipCheckoutError"), "", "error");
      show(document.getElementById("vipCheckoutOk"), "", "ok");
      const { response, body } = await api("/api/v1/partner/vip-checkout", { method: "POST" });
      if (response.ok && body.checkout_url) {
        window.location.assign(body.checkout_url);
        return;
      }
      if (response.ok && body.active) {
        show(document.getElementById("vipCheckoutOk"), "Ihr VIP 499-Abo ist aktiv.", "ok");
        return;
      }
      const message = body.error === "VIP_SLOTS_FULL_ADDED_TO_WAITLIST"
        ? "Alle drei Plätze sind belegt. Ihr Unternehmen wurde automatisch auf die Warteliste gesetzt."
        : body.error === "VIP_UPGRADE_REQUIRES_CURRENT_SUBSCRIPTION_CHANGE"
          ? "Bitte lassen Sie Ihr aktuelles Abo anpassen, bevor Sie VIP 499 aktivieren, um eine Doppelbelastung zu vermeiden."
          : (body.error || "VIP-Checkout ist nicht verfügbar.");
      show(document.getElementById("vipCheckoutError"), message, "error");
    });
    document.getElementById("invoiceForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const response = await fetch("/api/v1/invoices/generate-qr", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(document.getElementById("amount").value),
          mode: document.getElementById("invoiceMode").value,
          order_tracking_id: document.getElementById("orderId").value,
          message: document.getElementById("invoiceMessage").value,
          debtor: {
            name: document.getElementById("debtorName").value,
            street: document.getElementById("debtorStreet").value,
            postal_code: document.getElementById("debtorPostal").value,
            city: document.getElementById("debtorCity").value,
            country: "CH"
          }
        })
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        show(document.getElementById("invoiceError"), body.error || "Fehler", "error");
        return;
      }
      const html = await response.text();
      const popup = window.open("", "_blank");
      if (popup) {
        popup.document.open();
        popup.document.write(html);
        popup.document.close();
      }
    });
    document.getElementById("flyerBtn").addEventListener("click", () => {
      window.open("/api/v1/partner/qr-flyer", "_blank");
    });
    document.getElementById("certForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const { response, body } = await api("/api/v1/partner/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_tracking_id: document.getElementById("certOrder").value,
          customer_name: document.getElementById("certCustomer").value,
          service_description: document.getElementById("certDesc").value,
          completion_date: document.getElementById("certDate").value,
          warranty_months: Number(document.getElementById("certWarranty").value || 24)
        })
      });
      if (!response.ok) {
        show(document.getElementById("certError"), (body && body.error) || "Fehler", "error");
        return;
      }
      const code = body.certificate && body.certificate.verification_code;
      show(document.getElementById("certOk"), code ? ("Code: " + code) : "Erstellt", "ok");
      if (code) window.open("/api/v1/certificates?code=" + encodeURIComponent(code), "_blank");
    });
    document.getElementById("appointmentForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const { response, body } = await api("/api/v1/partner/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_tracking_id: document.getElementById("apptOrder").value,
          customer_address: document.getElementById("apptAddress").value,
          slots: [
            toIso(document.getElementById("apptSlot0").value),
            toIso(document.getElementById("apptSlot1").value),
            toIso(document.getElementById("apptSlot2").value)
          ]
        })
      });
      if (!response.ok) {
        show(document.getElementById("apptError"), (body && body.error) || "Fehler", "error");
        return;
      }
      show(document.getElementById("apptOk"), "Terminvorschläge gesendet", "ok");
      loadAppointments();
    });
    document.getElementById("alertsForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const { response, body } = await api("/api/v1/partner/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegram_chat_id: document.getElementById("telegramChat").value,
          whatsapp_webhook_url: document.getElementById("whatsappHook").value,
          instant_alerts_enabled: document.getElementById("alertsEnabled").checked
        })
      });
      if (!response.ok) {
        show(document.getElementById("alertsError"), (body && body.error) || "Fehler", "error");
        return;
      }
      fillProfile(body.partner || {});
      show(document.getElementById("alertsOk"), "Gespeichert", "ok");
    });
    document.getElementById("translateForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const { response, body } = await api("/api/v1/partner/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: document.getElementById("translateText").value,
          source_lang: document.getElementById("translateSource").value,
          target_lang: document.getElementById("translateTarget").value
        })
      });
      const node = document.getElementById("translateResult");
      node.textContent = response.ok
        ? (body.translatedText || body.originalText || "")
        : ((body && body.error) || "Fehler");
    });
    applyLang("de");
    consumeToken().then(loadMe);
  </script>
</body>
</html>`;
