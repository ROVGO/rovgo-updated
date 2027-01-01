import { requestAiDescription } from '/rovgo-ai-privacy.js';

const root = document.createElement('div');
root.className = 'rovgo-ai-widget';
root.innerHTML = `
  <section class="rovgo-ai-widget-panel" id="rovgoAiPanel" hidden>
    <h2 class="rovgo-ai-widget-brand" dir="ltr">ROVGO Ai</h2>
    <label for="rovgoAiWidgetInput"></label>
    <textarea id="rovgoAiWidgetInput" rows="3" maxlength="2000"></textarea>
    <p class="rovgo-ai-widget-notice"></p>
    <button class="rovgo-ai-button rovgo-ai-widget-send" type="button" dir="ltr">ROVGO Ai</button>
    <p class="rovgo-ai-widget-status" role="status" aria-live="polite"></p>
    <p class="rovgo-ai-widget-result" aria-live="polite"></p>
    <button class="rovgo-ai-button rovgo-ai-widget-apply" type="button" hidden></button>
  </section>
  <button class="rovgo-ai-button rovgo-ai-widget-toggle" type="button" dir="ltr" aria-controls="rovgoAiPanel" aria-expanded="false">ROVGO Ai</button>`;
document.body.appendChild(root);

if (!document.querySelector('link[href="/rovgo-ai-widget.css"]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/rovgo-ai-widget.css';
  document.head.appendChild(link);
}

const panel = root.querySelector('.rovgo-ai-widget-panel');
const toggle = root.querySelector('.rovgo-ai-widget-toggle');
const input = root.querySelector('textarea');
const send = root.querySelector('.rovgo-ai-widget-send');
const status = root.querySelector('.rovgo-ai-widget-status');
const result = root.querySelector('.rovgo-ai-widget-result');
const apply = root.querySelector('.rovgo-ai-widget-apply');
let suggestion = null;
let target = '';

function language() {
  return (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
}

function copy(key, fallback) {
  const pack = window.ROVGO_I18N && window.ROVGO_I18N[language()];
  return (pack && pack[key]) || fallback;
}

function localize() {
  root.querySelector('label').textContent = copy('chatLabel', 'Describe your project');
  root.querySelector('.rovgo-ai-widget-notice').textContent = copy('aiPrivacyNotice', 'Please do not enter sensitive personal information.');
  apply.textContent = copy('aiApply', 'Apply');
  panel.dir = document.documentElement.dir || 'ltr';
}
localize();
new MutationObserver(localize).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });

toggle.addEventListener('click', () => {
  panel.hidden = !panel.hidden;
  toggle.setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) input.focus();
});
document.querySelectorAll('[data-rovgo-ai-open]').forEach((button) => {
  button.addEventListener('click', () => {
    target = button.dataset.aiTarget || '';
    const source = button.dataset.aiSource && document.querySelector(button.dataset.aiSource);
    if (source && source.value.trim()) input.value = source.value;
    suggestion = null;
    apply.hidden = true;
    result.textContent = '';
    status.textContent = '';
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    input.focus();
  });
});
root.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
});
send.addEventListener('click', async () => {
  const text = input.value.trim();
  if (!text) {
    status.textContent = copy('aiAssistEmpty', 'Please enter a description first.');
    return;
  }
  send.disabled = true;
  suggestion = null;
  apply.hidden = true;
  status.textContent = copy('aiAssistBusy', 'Processing your description…');
  result.textContent = '';
  try {
    const data = await requestAiDescription({ text, lang: language() });
    if (data.source !== 'workers-ai') throw new Error('unavailable');
    result.textContent = [data.suggestedProfession, data.suggestedSectorName, data.text].filter(Boolean).join('\n');
    suggestion = data;
    apply.hidden = !target || !document.querySelector(target === 'partner' ? '#partnerForm #sector' : '#mainForm #sectorSelect');
    status.textContent = copy('aiAssistDone', 'Description processed.');
  } catch {
    status.textContent = copy('aiAssistError', 'The assistant is unavailable. Please try again.');
  } finally {
    send.disabled = false;
  }
});
apply.addEventListener('click', () => {
  if (!suggestion) return;
  const sector = document.querySelector(target === 'partner' ? '#partnerForm #sector' : '#mainForm #sectorSelect');
  const profession = document.querySelector(target === 'partner' ? '#partnerForm #professions' : '#mainForm #professionInput');
  if (sector && Array.from(sector.options).some((option) => option.value === suggestion.suggestedSector)) {
    sector.value = suggestion.suggestedSector;
    sector.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (profession && suggestion.suggestedProfession) {
    profession.value = suggestion.suggestedProfession;
    profession.dispatchEvent(new Event('input', { bubbles: true }));
  }
  apply.hidden = true;
});
