import { ADMIN_NO_STORE_HEADERS } from '../_lib/admin-auth.js';

const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>ROVGO Admin</title>
  <style>
    :root { --red: #E05A50; --text: #111111; --muted: #646c73; --bg: #f6f6f4; --border: #dfe3e8; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: var(--bg); color: var(--text); }
    main { max-width: 980px; margin: 0 auto; padding: 28px 20px 48px; }
    h1 { margin: 0 0 8px; color: #111111; }
    .brand { color: var(--red); font-weight: 900; letter-spacing: 0.3px; }
    .card { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 22px; margin-top: 18px; }
    label { display: block; font-weight: 700; margin-bottom: 8px; }
    input { width: 100%; min-height: 44px; border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 15px; }
    button { background: var(--red); color: #fff; border: 0; border-radius: 8px; min-height: 44px; padding: 0 16px; font-weight: 800; cursor: pointer; }
    button.secondary { background: #fff; color: var(--red); border: 1px solid var(--red); }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .metric { background: #fff7f6; border: 1px solid rgba(224,90,80,0.2); border-radius: 12px; padding: 14px; }
    .metric strong { display: block; color: var(--red); font-size: 24px; }
    .muted { color: var(--muted); }
    .error { color: #9a3412; margin-top: 10px; }
    .hidden { display: none; }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 16px; }
    @media (max-width: 760px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <main>
    <div class="brand">ROVGO</div>
    <h1>Live Analytics</h1>
    <p class="muted">Geschützter Owner-Bereich. Der Admin-Schlüssel bleibt nur im Speicher dieser Sitzung.</p>

    <section class="card" id="loginCard">
      <form id="loginForm">
        <label for="adminKey">Admin-Schlüssel</label>
        <input id="adminKey" name="adminKey" type="password" autocomplete="current-password" required />
        <div class="actions">
          <button type="submit">Anmelden</button>
        </div>
        <p class="error hidden" id="loginError"></p>
      </form>
    </section>

    <section class="card hidden" id="dashCard">
      <div class="grid" id="metrics"></div>
      <div id="series"></div>
      <div class="actions">
        <button type="button" id="refreshBtn">Aktualisieren</button>
        <button type="button" class="secondary" id="exportBtn">Export D1 Backup (JSON)</button>
        <button type="button" class="secondary" id="indexNowBtn">IndexNow senden</button>
        <button type="button" class="secondary" id="indexNowDryBtn">IndexNow prüfen (Dry Run)</button>
        <button type="button" class="secondary" id="logoutBtn">Abmelden</button>
      </div>
      <p class="muted hidden" id="indexNowResult"></p>
      <p class="error hidden" id="dashError"></p>
    </section>

    <section class="card hidden" id="strikesCard">
      <h2>No-Show Strikes / Moderation</h2>
      <p class="muted">Meldungen bleiben ausstehend, bis der Owner sie freigibt oder ablehnt.</p>
      <div id="strikesList"></div>
      <p class="error hidden" id="strikesError"></p>
    </section>
  </main>
  <script>
    const KEY_NAME = "rovgo_admin_session";
    const loginCard = document.getElementById("loginCard");
    const dashCard = document.getElementById("dashCard");
    const strikesCard = document.getElementById("strikesCard");
    const loginError = document.getElementById("loginError");
    const dashError = document.getElementById("dashError");

    function readKey() {
      try { return sessionStorage.getItem(KEY_NAME) || ""; } catch { return ""; }
    }
    function writeKey(value) {
      try { sessionStorage.setItem(KEY_NAME, value); } catch {}
    }
    function clearKey() {
      try { sessionStorage.removeItem(KEY_NAME); } catch {}
    }
    function showError(node, message) {
      node.textContent = message || "";
      node.classList.toggle("hidden", !message);
    }
    function metric(label, value) {
      const article = document.createElement("article");
      article.className = "metric";
      const strong = document.createElement("strong");
      strong.textContent = value == null ? "0" : String(value);
      const span = document.createElement("span");
      span.className = "muted";
      span.textContent = label;
      article.appendChild(strong);
      article.appendChild(span);
      return article;
    }
    function formatCurrencyTotals(rows, key) {
      const values = (rows || []).filter((row) => Number(row[key]) !== 0).map((row) => {
        const currency = /^[A-Z]{3}$/.test(String(row.currency || "")) ? row.currency : "???";
        const amount = new Intl.NumberFormat("de-CH", { maximumFractionDigits: 2 }).format(Number(row[key]));
        return currency + " " + amount;
      });
      return values.length ? values.join(" · ") : "—";
    }
    async function loadAnalytics(key) {
      const response = await fetch("/api/v1/admin/analytics", {
        headers: { Authorization: "Bearer " + key }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error || "Anmeldung fehlgeschlagen");
        error.status = response.status;
        throw error;
      }
      return data;
    }
    function renderStrikes(reports) {
      const root = document.getElementById("strikesList");
      root.replaceChildren();
      if (!reports || !reports.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "Keine ausstehenden Meldungen.";
        root.appendChild(empty);
        return;
      }
      reports.forEach((report) => {
        const article = document.createElement("article");
        article.className = "metric";
        const title = document.createElement("strong");
        title.textContent = "#" + report.id + " · " + (report.target_type || "") + " · " + (report.order_tracking_id || "");
        const detail = document.createElement("p");
        detail.textContent = (report.target_label || "") + " · " + (report.reason || "");
        const actions = document.createElement("div");
        actions.className = "actions";
        const approve = document.createElement("button");
        approve.type = "button";
        approve.textContent = "Freigeben";
        approve.addEventListener("click", () => reviewStrike(report.id, "approved"));
        const reject = document.createElement("button");
        reject.type = "button";
        reject.className = "secondary";
        reject.textContent = "Ablehnen";
        reject.addEventListener("click", () => reviewStrike(report.id, "rejected"));
        actions.appendChild(approve);
        actions.appendChild(reject);
        article.appendChild(title);
        article.appendChild(detail);
        article.appendChild(actions);
        root.appendChild(article);
      });
    }
    async function loadStrikes(key) {
      const response = await fetch("/api/v1/admin/strikes?status=pending", {
        headers: { Authorization: "Bearer " + key }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "strikes failed");
      renderStrikes(data.reports || []);
    }
    async function reviewStrike(id, decision) {
      const errorNode = document.getElementById("strikesError");
      showError(errorNode, "");
      try {
        const response = await fetch("/api/v1/admin/strikes/review", {
          method: "POST",
          headers: { Authorization: "Bearer " + readKey(), "Content-Type": "application/json" },
          body: JSON.stringify({ id, decision })
        });
        if (!response.ok) throw new Error("review failed");
        await loadStrikes(readKey());
      } catch {
        showError(errorNode, "Moderation fehlgeschlagen.");
      }
    }
    function render(data) {
      const root = document.getElementById("metrics");
      root.replaceChildren(
        metric("Anfragen heute", data.requests && data.requests.today),
        metric("Anfragen total", data.requests && data.requests.total),
        metric("Aktive Firmen", data.companies && data.companies.active),
        metric("Zahlende Partner", data.companies && data.companies.paid),
        metric("Pending Firmen", data.companies && data.companies.pending),
        metric("Treuhänder", data.companies && data.companies.treuhaender),
        metric("Anfragen Web", data.requests && data.requests.web),
        metric("Anfragen Agent", data.requests && data.requests.agent),
        metric("Outreach Leads", data.outreach && data.outreach.leads),
        metric("Outreach gesendet", data.outreach && data.outreach.deliveries_sent),
        metric("Geschätztes MRR CHF", data.revenue && data.revenue.mrr_chf),
        metric("Erfasst bezahlt (30 T.)", formatCurrencyTotals(data.revenue && data.revenue.recorded_30d, "gross_collected")),
        metric("Rückerstattung offen", formatCurrencyTotals(data.revenue && data.revenue.recorded_30d, "refund_pending")),
        metric("Abgelaufene Checkouts (30 T.)", data.revenue && data.revenue.expired_checkouts_30d)
      );
      const series = document.getElementById("series");
      if (series) {
        series.replaceChildren();
        (data.series || []).forEach((row) => {
          const line = document.createElement("p");
          line.className = "muted";
          line.textContent = String(row.day || "") + " · " + String(row.channel || "") + " · " + String(row.total || 0);
          series.appendChild(line);
        });
      }
    }
    async function enter(key) {
      const data = await loadAnalytics(key);
      writeKey(key);
      loginCard.classList.add("hidden");
      dashCard.classList.remove("hidden");
      strikesCard.classList.remove("hidden");
      render(data);
      await loadStrikes(key);
    }

    document.getElementById("loginForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      showError(loginError, "");
      const key = document.getElementById("adminKey").value.trim();
      try {
        await enter(key);
      } catch (error) {
        showError(loginError, error.status === 503 ? "Admin-Zugang ist nicht konfiguriert." : "Schlüssel ungültig.");
      }
    });
    document.getElementById("refreshBtn").addEventListener("click", async () => {
      showError(dashError, "");
      try {
        render(await loadAnalytics(readKey()));
        await loadStrikes(readKey());
      } catch { showError(dashError, "Aktualisierung fehlgeschlagen."); }
    });
    document.getElementById("exportBtn").addEventListener("click", async () => {
      showError(dashError, "");
      try {
        const response = await fetch("/api/v1/admin/db/export", {
          headers: { Authorization: "Bearer " + readKey() }
        });
        if (!response.ok) throw new Error("export failed");
        const blob = await response.blob();
        const stamp = new Date().toISOString().slice(0, 10);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "rovgo-db-backup-" + stamp + ".json";
        link.click();
        URL.revokeObjectURL(link.href);
      } catch {
        showError(dashError, "Export fehlgeschlagen.");
      }
    });
    function setIndexNowBusy(busy) {
      document.getElementById("indexNowBtn").disabled = busy;
      document.getElementById("indexNowDryBtn").disabled = busy;
    }
    function renderIndexNowResult(data, httpStatus) {
      const node = document.getElementById("indexNowResult");
      const submitted = data && data.submitted != null ? String(data.submitted) : "0";
      const collected = data && data.collected != null ? String(data.collected) : "0";
      const status = data && data.indexnow_status != null ? String(data.indexnow_status) : String(httpStatus || "");
      const error = data && data.error ? String(data.error) : "";
      const dry = data && data.dry_run ? "Dry Run · " : "";
      node.textContent = error
        ? ("IndexNow: " + dry + "Fehler · " + error + " · submitted " + submitted + " · status " + status)
        : ("IndexNow: " + dry + "submitted " + submitted + " · collected " + collected + " · status " + status);
      node.classList.remove("hidden");
    }
    async function sendIndexNow(dryRun) {
      showError(dashError, "");
      setIndexNowBusy(true);
      try {
        const response = await fetch("/api/v1/seo/index-now", {
          method: "POST",
          headers: { Authorization: "Bearer " + readKey(), "Content-Type": "application/json" },
          body: JSON.stringify({ dry_run: Boolean(dryRun) })
        });
        const data = await response.json().catch(() => ({}));
        renderIndexNowResult(data, response.status);
        if (!response.ok) showError(dashError, data.error ? String(data.error) : "IndexNow fehlgeschlagen.");
      } catch {
        renderIndexNowResult({ error: "IndexNow fehlgeschlagen." }, 0);
        showError(dashError, "IndexNow fehlgeschlagen.");
      } finally {
        setIndexNowBusy(false);
      }
    }
    document.getElementById("indexNowBtn").addEventListener("click", () => sendIndexNow(false));
    document.getElementById("indexNowDryBtn").addEventListener("click", () => sendIndexNow(true));
    document.getElementById("logoutBtn").addEventListener("click", () => {
      clearKey();
      dashCard.classList.add("hidden");
      strikesCard.classList.add("hidden");
      loginCard.classList.remove("hidden");
      document.getElementById("adminKey").value = "";
      const indexNowResult = document.getElementById("indexNowResult");
      indexNowResult.textContent = "";
      indexNowResult.classList.add("hidden");
    });

    const existing = readKey();
    if (existing) {
      enter(existing).catch(() => clearKey());
    }
  </script>
</body>
</html>`;

export async function onRequestGet() {
  return new Response(DASHBOARD_HTML, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...ADMIN_NO_STORE_HEADERS
    }
  });
}
