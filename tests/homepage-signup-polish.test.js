import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import vm from 'node:vm';

import { ensureSchema } from '../functions/_lib/db.js';
import { registerProvider } from '../functions/_lib/providers.js';
import { createEnv } from './d1-mock.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['de', 'en', 'fr', 'it', 'es', 'ar', 'pt', 'tr', 'nl', 'pl', 'ru', 'uk', 'zh', 'ja', 'ko', 'hi', 'sv', 'el', 'sq', 'id'];

function read(rel) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function loadI18n() {
  const sandbox = { window: {} };
  vm.runInNewContext(read('i18n.js'), sandbox);
  return sandbox.window.ROVGO_I18N;
}

describe('homepage partner CTA, signup model, and payment modal', () => {
  it('offers searchable international calling codes and avoids an advertised profession count', () => {
    const index = read('index.html');
    assert.match(index, /data-combo="dial" data-sync-country="true" id="dialCodeCombo"/);
    assert.match(index, /<input type="tel" name="phone" id="phoneInput" required>/);
    const translations = loadI18n();
    for (const lang of LANGS) assert.doesNotMatch(translations[lang].heroCountLine, /\b(?:85|240)\b/, lang);
  });

  it('shows four circular account choices and removes redundant human wording', () => {
    const css = read('rovgo-ds.css');
    const translations = loadI18n();
    assert.match(css, /\.account-toggle \{[^}]*grid-template-columns: repeat\(4,/);
    assert.match(css, /\.account-toggle-btn \{[^}]*aspect-ratio: 1;[^}]*border-radius: 50%/);
    assert.match(css, /@media \(max-width: 600px\) \{\s*\.account-toggle \{ grid-template-columns: repeat\(2,/);
    assert.match(read('index.html'), /data-account="private" data-i18n="accountHuman">Individual<\/button>/);
    assert.equal(translations.de.accountHuman, 'Einzelperson');
    assert.equal(translations.en.accountHuman, 'Individual');
    assert.equal(translations.fr.accountHuman, 'Particulier');
    for (const lang of LANGS) {
      assert.doesNotMatch(translations[lang].accountHuman, /\/|Mensch|Human|إنسان|manusia|人間|사람|मानव|άνθρωπος/i, lang);
    }
  });

  it('centers signup headings and presents billing intervals as accessible rectangular choices', () => {
    const css = read('rovgo-ds.css');
    assert.equal(css, read('public/rovgo-ds.css'));
    assert.match(css, /\.account-block > \.field-label,[\s\S]*?\.billing-interval-block > legend \{[^}]*text-align: center/);
    assert.match(css, /\.earning-model-row > label \{[^}]*aspect-ratio: 1;[^}]*border-radius: 50%/);
    assert.match(css, /\.billing-interval-block > div\.choice-row \{[^}]*grid-template-columns: repeat\(2,[^}]*gap: 16px/);
    assert.match(css, /\.billing-interval-block > div\.choice-row > input \{[^}]*position: absolute;[^}]*width: 1px;[^}]*clip: rect\(0, 0, 0, 0\)/);
    assert.match(css, /\.billing-interval-block > div\.choice-row > label \{[^}]*border: 2px solid #e5e7eb;[^}]*border-radius: 12px;[^}]*background: #fff/);
    assert.match(css, /\.billing-interval-block > div\.choice-row > input:checked \+ label \{[^}]*border-color: #dc2626; color: #dc2626; font-weight: 700/);
    assert.match(css, /\.billing-interval-block > div\.choice-row > input:focus \+ label/);
    assert.match(css, /@media \(max-width: 440px\) \{\s*\.earning-model-row \{ grid-template-columns: 1fr;/);
    assert.match(css, /\.billing-interval-block > div\.choice-row > input:disabled \+ label/);
    const index = read('index.html');
    assert.match(index, /name="billing_interval" value="monthly" id="billingMonthly" checked>\s*<label for="billingMonthly">/);
    assert.match(index, /name="billing_interval" value="yearly" id="billingYearly">\s*<label for="billingYearly">/);
  });

  it('keeps the existing monthly and yearly availability rules', () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('function syncBillingChoice()');
    const end = source.indexOf('document.querySelectorAll(\'input[name="earning_model"]\')', start);
    assert.ok(start !== -1 && end !== -1);
    const model = { value: 'subscription' };
    const account = { value: 'company' };
    const yearly = { checked: true, disabled: false };
    const monthly = { checked: false };
    const basic = { checked: false };
    const nodes = {
      accountTypeSelect: account,
      billingIntervalBlock: {},
      subscriptionPlanChoices: {},
      businessPlanMonthlyOnly: {},
      customBillingOfferBlock: {},
      customBillingOfferInput: { value: '' }
    };
    const context = {
      document: {
        getElementById: (id) => nodes[id] || null,
        querySelector(selector) {
          if (selector === 'input[name="earning_model"]:checked') return model;
          if (selector === 'input[name="billing_interval"][value="yearly"]') return yearly;
          if (selector === 'input[name="billing_interval"][value="monthly"]') return monthly;
          if (selector === 'input[name="subscription_plan"][value="basic"]') return basic;
          return null;
        }
      }
    };
    vm.runInNewContext(source.slice(start, end), context);
    context.syncBillingChoice();
    assert.equal(yearly.disabled, true);
    assert.equal(monthly.checked, true);
    assert.equal(nodes.billingIntervalBlock.hidden, false);
    account.value = 'private';
    context.syncBillingChoice();
    assert.equal(yearly.disabled, false);
    assert.equal(basic.checked, true);
    model.value = 'commission';
    context.syncBillingChoice();
    assert.equal(nodes.billingIntervalBlock.hidden, true);
  });

  it('offers clear entry points for customer inquiries and provider signup', () => {
    const index = read('index.html');
    const navigation = index.match(/<div class="form-navigation">([\s\S]*?)<\/div>/);
    assert.ok(navigation);
    assert.equal((navigation[1].match(/class="btn-primary\b/g) || []).length, 3);
    assert.match(navigation[1], /id="tabAnfrage"[^>]*aria-controls="requestDialog"/);
    assert.match(navigation[1], /id="providerCompanyLink" href="#partner" data-signup-account="company" data-i18n="signupForCompany">Für Unternehmen/);
    assert.match(navigation[1], /id="providerPrivateLink" href="#partner" data-signup-account="private" data-i18n="signupForPrivate">Für Privat/);
    assert.match(index, /id="partner">[\s\S]*?id="providerFormHost"/);
    const pack = loadI18n();
    assert.equal(pack.de.signupForCompany, 'Für Unternehmen');
    assert.equal(pack.de.signupForPrivate, 'Für Privat');
    const css = read('rovgo-ds.css');
    assert.match(css, /\.form-navigation \{ display: grid; grid-template-columns: minmax\(0, 1fr\)/);
    assert.match(css, /@media \(min-width: 640px\) \{ \.form-navigation \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    assert.match(index, /data-i18n="requestEntryHeading">Anfrage senden oder Anbieter werden</);
    assert.match(index, /data-i18n="requestEntryDescription">Wählen Sie Ihr Anliegen: Auftrag kostenlos anfragen oder als Unternehmen &amp; Privat registrieren\.</);
    assert.equal(pack.de.requestEntryHeading, 'Anfrage senden oder Anbieter werden');
    assert.equal(pack.de.requestEntryDescription, 'Wählen Sie Ihr Anliegen: Auftrag kostenlos anfragen oder als Unternehmen & Privat registrieren.');
    for (const lang of LANGS) {
      assert.ok(pack[lang].requestTitle, `${lang}.requestTitle`);
      assert.ok(pack[lang].tabFreeSignup, `${lang}.tabFreeSignup`);
      assert.ok(pack[lang].requestEntryHeading, `${lang}.requestEntryHeading`);
      assert.ok(pack[lang].requestEntryDescription, `${lang}.requestEntryDescription`);
      assert.ok(pack[lang].signupForCompany, `${lang}.signupForCompany`);
      assert.ok(pack[lang].signupForPrivate, `${lang}.signupForPrivate`);
    }
  });

  it('opens inquiries and selects the requested provider account', () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('var triActiveTab =');
    const end = source.indexOf('setupTriCard();', start) + 'setupTriCard();'.length;
    assert.ok(start !== -1 && end > start);
    const events = {};
    const makeButton = (id) => ({
      addEventListener(type, handler) { events[`${id}:${type}`] = handler; }
    });
    const companyLink = { ...makeButton('company'), getAttribute: () => 'company' };
    const privateLink = { ...makeButton('private'), getAttribute: () => 'private' };
    const panel = {
      parentElement: null,
      setAttribute(name, value) { this[name] = value; }
    };
    const providerHost = { appendChild(child) { child.parentElement = this; } };
    const requestHost = { appendChild(child) { child.parentElement = this; } };
    const dialog = {
      open: false,
      addEventListener(type, handler) { events[`dialog:${type}`] = handler; },
      showModal() { this.open = true; },
      close() { this.open = false; events['dialog:close'](); }
    };
    const desc = { required: false, value: 'Unsubmitted inquiry', focus() { this.focused = true; } };
    const nodes = {
      partner: { classList: { contains: () => true } },
      triPanelMain: panel,
      providerFormHost: providerHost,
      requestFormHost: requestHost,
      requestDialog: dialog,
      tabAnfrage: makeButton('request'),
      requestDialogClose: makeButton('close'),
      triCardSubtitle: {},
      activeTabInput: { setAttribute() {} },
      mainFormSubmit: {},
      recurrenceGroup: {},
      matchingModeGroup: {},
      descBox: {},
      descInput: desc,
      preferEfzRow: {},
      accountTypeBlock: {},
      earningModelBlock: {},
      signupConsentRow: {}
    };
    let selectedAccount;
    let scrolledTo;
    const context = {
      document: {
        getElementById: (id) => nodes[id] || null,
        querySelectorAll: (selector) => selector === '[data-signup-account]' ? [companyLink, privateLink] : []
      },
      translations: { de: {} },
      currentLang: 'de',
      syncCompanyFields() {},
      setAccountType(value) { selectedAccount = value; },
      jumpToRequestForm(value) { scrolledTo = value; }
    };
    vm.runInNewContext(source.slice(start, end), context);
    assert.equal(panel.parentElement, providerHost);
    assert.equal(nodes.accountTypeBlock.hidden, false);
    assert.equal(nodes.descBox.hidden, true);
    assert.equal(nodes.activeTabInput.value, 'Anmeldung');

    events['request:click']();
    assert.equal(dialog.open, true);
    assert.equal(panel.parentElement, requestHost);
    assert.equal(nodes.accountTypeBlock.hidden, true);
    assert.equal(nodes.descBox.hidden, false);
    assert.equal(desc.required, true);
    assert.equal(desc.focused, true);
    assert.equal(nodes.activeTabInput.value, 'Anfrage senden');

    dialog.close();
    assert.equal(panel.parentElement, providerHost);
    assert.equal(nodes.accountTypeBlock.hidden, false);
    assert.equal(desc.required, false);
    assert.equal(desc.value, 'Unsubmitted inquiry');
    assert.equal(nodes.activeTabInput.value, 'Anmeldung');

    for (const account of ['company', 'private']) {
      let prevented = false;
      events[`${account}:click`]({ preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
      assert.equal(selectedAccount, account);
      assert.equal(scrolledTo, 'anmeldung');
      assert.equal(panel.parentElement, providerHost);
      assert.equal(nodes.accountTypeBlock.hidden, false);
      assert.equal(nodes.activeTabInput.value, 'Anmeldung');
    }
  });

  it('hides provider-only fields during inquiries without clearing their values', () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('function syncCompanyFields()');
    const end = source.indexOf('function setupAccountToggle(', start);
    assert.ok(start !== -1 && end !== -1);
    const input = { value: 'Example business', disabled: false };
    const company = {
      classList: { toggle(name, active) { company.open = active; } },
      querySelectorAll: () => [input]
    };
    const account = { value: 'company', dispatchEvent() {} };
    const accountButtons = ['company', 'private'].map((type) => ({
      getAttribute: () => type,
      classList: { toggle() {} },
      setAttribute(name, value) { this[name] = value; }
    }));
    const customBlock = {};
    const customInput = { value: '', required: false };
    const nodes = {
      accountTypeSelect: account,
      companyFields: company,
      customEntityTypeBlock: customBlock,
      customEntityTypeInput: customInput
    };
    const context = {
      triActiveTab: 'anfrage',
      document: {
        getElementById: (id) => nodes[id],
        querySelectorAll: () => accountButtons
      },
      Event: class {},
      syncBillingChoice() {}
    };
    vm.runInNewContext(source.slice(start, end), context);
    context.syncCompanyFields();
    assert.equal(company.open, false);
    assert.equal(input.disabled, true);
    assert.equal(input.value, 'Example business');
    context.triActiveTab = 'anmeldung';
    context.syncCompanyFields();
    assert.equal(company.open, true);
    assert.equal(input.disabled, false);
    assert.equal(input.value, 'Example business');

    account.value = 'other';
    customInput.value = 'Custom identity';
    context.triActiveTab = 'anfrage';
    context.syncCompanyFields();
    assert.equal(customBlock.hidden, true);
    assert.equal(customInput.required, false);
    assert.equal(customInput.value, 'Custom identity');
    context.triActiveTab = 'anmeldung';
    context.syncCompanyFields();
    assert.equal(customBlock.hidden, false);
    assert.equal(customInput.required, true);
    assert.equal(customInput.value, 'Custom identity');

    context.setAccountType('private');
    assert.equal(account.value, 'private');
    assert.equal(accountButtons[1]['aria-pressed'], 'true');
    assert.equal(accountButtons[0]['aria-pressed'], 'false');
    context.setAccountType('company');
    assert.equal(account.value, 'company');
    assert.equal(accountButtons[0]['aria-pressed'], 'true');
    assert.equal(accountButtons[1]['aria-pressed'], 'false');
    assert.equal(company.open, true);
  });

  it('updates search suggestions immediately from the first character', () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('function setupUnifiedSearch(');
    const end = source.indexOf('function setupSuggestions(', start);
    assert.ok(start !== -1 && end !== -1);
    let onInput;
    const input = { value: '', addEventListener: (_, listener) => { onInput = listener; } };
    const box = { style: { display: 'block' } };
    const queries = [];
    const context = {
      document: { getElementById: () => ({ value: 'F' }) },
      searchCatalog: (query, options) => { queries.push([query, options.noga]); return []; },
      renderSuggestionBox: () => {}
    };
    vm.runInNewContext(source.slice(start, end), context);
    context.setupUnifiedSearch(input, box, { nogaFromForm: true });
    input.value = 'a';
    onInput();
    assert.deepEqual(queries, [['a', 'F']]);
    input.value = ' ';
    onInput();
    assert.equal(box.style.display, 'none');
    assert.equal(queries.length, 1);
  });

  it('finds countries by their localized names and calling codes', () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('function renderCombo(');
    const end = source.indexOf('function setComboValue(', start);
    assert.ok(start !== -1 && end !== -1);
    const countries = [
      { iso: 'CH', de: 'Schweiz', en: 'Switzerland', dial: '+41', flag: '🇨🇭' },
      { iso: 'EG', de: 'Ägypten', en: 'Egypt', dial: '+20', flag: '🇪🇬' }
    ];
    const list = { innerHTML: '' };
    const hidden = { value: 'CH' };
    const toggle = { textContent: '' };
    const combo = {
      dataset: { combo: 'country' },
      querySelector(selector) {
        return { "input[type='hidden']": hidden, '.combo-list': list, '.combo-toggle': toggle }[selector];
      }
    };
    const context = {
      currentLang: 'ar',
      orderedCountries: () => countries,
      countryByIso: (iso) => countries.find((country) => country.iso === iso),
      countryRegionNames: () => new Intl.DisplayNames(['ar'], { type: 'region' }),
      comboLabel: (_, country) => country.en
    };
    vm.runInNewContext(source.slice(start, end), context);
    context.renderCombo(combo, 'مصر');
    assert.match(list.innerHTML, /data-iso="EG"/);
    assert.doesNotMatch(list.innerHTML, /data-iso="CH"/);
    context.renderCombo(combo, '+41');
    assert.match(list.innerHTML, /data-iso="CH"/);
  });

  it('shows country names in the chosen language', () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('let regionNamesLanguage =');
    const end = source.indexOf('function orderedCountries(', start);
    assert.ok(start !== -1 && end !== -1);
    const context = { currentLang: 'ar' };
    vm.runInNewContext(source.slice(start, end), context);
    const egypt = { iso: 'EG', de: 'Ägypten', en: 'Egypt' };
    assert.equal(context.countryLabel(egypt), 'مصر');
    context.currentLang = 'fr';
    assert.equal(context.countryLabel(egypt), 'Égypte');
  });

  it('explains unconfirmed signup without clearing the form on server or network errors', async () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('async function submitHomepageSignup(');
    const end = source.indexOf('document.getElementById("mainForm").addEventListener', start);
    assert.ok(start !== -1 && end !== -1);
    assert.match(read('index.html'), /id="mainAlert" role="alert"/);
    const translations = loadI18n();
    for (const lang of LANGS) assert.match(translations[lang].signupError, /info@rovgo\.ch/, lang);

    for (const fetch of [
      async () => ({ ok: false, json: async () => ({}) }),
      async () => { throw new Error('network failure'); }
    ]) {
      const alert = { textContent: '', classList: { add(value) { assert.equal(value, 'open'); } } };
      const button = { disabled: false };
      let reset = false;
      const form = {
        querySelector(selector) {
          if (selector === 'button[type="submit"]') return button;
          if (selector === '.form-alert') return alert;
          return null;
        },
        reset() { reset = true; }
      };
      const confirm = { innerHTML: '', style: {} };
      const context = {
        validateForm: () => true,
        collectMainForm: () => ({}),
        currentLang: 'en',
        fetch,
        tget: (key) => translations.en[key],
        console: { error() {} }
      };
      vm.runInNewContext(source.slice(start, end), context);
      assert.equal(await context.submitHomepageSignup(form, confirm), false);
      assert.equal(alert.textContent, translations.en.signupError);
      assert.equal(button.disabled, false);
      assert.equal(reset, false);
      assert.equal(confirm.innerHTML, '');
    }
  });

  it('explains unavailable checkout without affecting other billing choices', async () => {
    const source = read('rovgo-homepage.js');
    const start = source.indexOf('async function submitHomepageSignup(');
    const end = source.indexOf('document.getElementById("mainForm").addEventListener', start);
    assert.ok(start !== -1 && end !== -1);
    async function submit(data, billingMethod = 'subscription') {
      const confirm = { innerHTML: '', children: [], style: {}, appendChild(child) { this.children.push(child); } };
      const form = {
        querySelector(selector) {
          if (selector === '[name="consent"]') return { checked: true };
          return null;
        },
        reset() {}
      };
      const noop = () => {};
      const context = {
        validateForm: () => true,
        collectMainForm: () => ({ billingMethod }),
        currentLang: 'en',
        fetch: async () => ({ ok: true, json: async () => data }),
        tget: (key) => key,
        escapeHtml: String,
        document: { createElement: (tag) => ({ tag }) },
        populateCountryAndDial: noop, syncDialFromCountry: noop, syncCompanyFields: noop,
        syncBillingChoice: noop, syncTriCard: noop
      };
      vm.runInNewContext(source.slice(start, end), context);
      assert.equal(await context.submitHomepageSignup(form, confirm), true);
      return confirm;
    }

    const unavailable = await submit({ created: true, payment_link: '', payment_error: 'stripe_not_configured' });
    assert.ok(unavailable.children.some((node) => node.textContent === 'signupPaymentUnavailable'));
    assert.ok(unavailable.children.some((node) => node.href === 'mailto:info@rovgo.ch'));
    const success = await submit({ created: true, payment_link: 'https://checkout.stripe.com/test' });
    assert.ok(success.children.some((node) => node.href === 'https://checkout.stripe.com/test'));
    assert.equal(success.children.some((node) => node.textContent === 'signupPaymentUnavailable'), false);
    const commission = await submit({ created: true, payment_link: '' }, 'commission');
    assert.equal(commission.children.some((node) => node.textContent === 'signupPaymentUnavailable'), false);
    const review = await submit({ created: true, billing_review_required: true });
    assert.equal(review.children.some((node) => node.textContent === 'signupPaymentUnavailable'), false);
  });

  it('restores Partner werden, opens the pricing modal, and leads that modal to homepage signup', () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    assert.match(index, /id="headerSignupCta"[^>]*data-i18n="partner">Partner werden</);
    assert.match(index, /class="btn-partner js-partner-cta" id="headerSignupCta"/);
    assert.match(homepage, /document\.querySelectorAll\("\.js-partner-cta"\)/);
    assert.match(homepage, /openOverlay\("paymentModal"\)/);
    assert.match(index, /id="paymentModalLink"[^>]*href="#partner"/);
    assert.match(homepage, /setTriTab\("anmeldung", false\)/);
    assert.match(homepage, /jumpToRequestForm\(\)/);
    assert.equal(homepage.includes('headerSignupCta.addEventListener'), false);
  });

  it('shows the earning model only on homepage signup and posts it to registerProvider', async () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    assert.match(index, /id="earningModelBlock" hidden/);
    assert.match(index, /name="earning_model" value="subscription"/);
    assert.match(index, /name="earning_model" value="commission"/);
    assert.match(index, /name="earning_model" value="payg"/);
    assert.match(index, /name="earning_model" value="custom"/);
    assert.match(index, /name="billing_interval" value="yearly"/);
    assert.match(index, /data-account="ai_agent"/);
    assert.match(index, /data-account="other"/);
    assert.match(homepage, /earningModelBlock\.hidden = tab !== "anmeldung"/);
    assert.match(homepage, /fetch\("\/api\/v1\/providers\/register"/);
    assert.match(homepage, /requested_billing_method: order\.billingMethod/);
    assert.match(homepage, /custom_billing_offer: order\.customBillingOffer/);
    assert.match(homepage, /custom_entity_type: order\.customEntityType/);

    const env = createEnv();
    await ensureSchema(env.DB);
    const homepagePayload = {
      company_name: 'Homepage Partner',
      contact_name: 'Homepage Partner',
      email: 'homepage-signup@example.com',
      phone: '+41791234567',
      sector: 'F',
      professions: 'Maler',
      city: 'Utzenstorf',
      postal_code: '3427',
      country: 'CH',
      language: 'de',
      earning_model: 'commission',
      receive_requests: true,
      consent: true
    };
    const created = await registerProvider(env, homepagePayload);
    assert.equal(created.status, 201);
    const stored = await env.DB.prepare(`SELECT earning_model FROM partners WHERE email = ?`).bind('homepage-signup@example.com').first();
    assert.equal(stored.earning_model, 'commission');
    const provider = await env.DB.prepare(`SELECT earning_model FROM providers WHERE email = ?`).bind('homepage-signup@example.com').first();
    assert.equal(provider.earning_model, 'commission');
  });

  it('stores custom identity and routes pay-as-you-go or custom billing to review without checkout', async () => {
    const env = createEnv();
    await ensureSchema(env.DB);
    const invalid = await registerProvider(env, {
      company_name: 'Automation Studio',
      email: 'incomplete-custom@example.com',
      phone: '+41791234568',
      sector: 'K',
      city: 'Utzenstorf',
      consent: true,
      entity_type: 'other',
      requested_billing_method: 'custom'
    });
    assert.equal(invalid.status, 400);
    assert.ok(invalid.fields.includes('custom_entity_type'));
    assert.ok(invalid.fields.includes('custom_billing_offer'));
    const created = await registerProvider(env, {
      company_name: 'Automation Studio',
      contact_name: 'Automation Studio',
      email: 'custom-billing@example.com',
      phone: '+41791234568',
      sector: 'K',
      city: 'Utzenstorf',
      postal_code: '3427',
      country: 'CH',
      language: 'en',
      entity_type: 'other',
      custom_entity_type: 'Autonomous task agent',
      requested_billing_method: 'custom',
      earning_model: 'subscription',
      custom_billing_offer: 'Charge only for completed tasks',
      consent: true
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.billing_review_required, true);
    assert.equal(created.body.payment_link, '');
    assert.equal(created.body.admin_notification.custom_billing_offer, 'Charge only for completed tasks');
    const stored = await env.DB.prepare(
      `SELECT entity_type, custom_entity_type, requested_billing_method, custom_billing_offer, billing_review_status
       FROM providers WHERE email = ?`
    ).bind('custom-billing@example.com').first();
    assert.deepEqual(stored, {
      entity_type: 'other',
      custom_entity_type: 'Autonomous task agent',
      requested_billing_method: 'custom',
      custom_billing_offer: 'Charge only for completed tasks',
      billing_review_status: 'pending'
    });
  });

  it('localizes the payment country picker, price line, and signup CTA in all 20 languages', () => {
    const index = read('index.html');
    const homepage = read('rovgo-homepage.js');
    const v7 = read('rovgo-v7-enterprise.js');
    const pack = loadI18n();
    assert.match(index, /id="paymentCountrySelect"/);
    assert.match(index, /id="paymentTierSelect"/);
    assert.match(index, /value="TIER_1_CH"/);
    assert.match(index, /value="TIER_4_DEVELOPING_DEFAULT"/);
    assert.match(index, /value="TIER_1_CH" data-i18n="tierCH">Schweiz und Liechtenstein/);
    assert.equal(index.includes('>TIER_1_CH</option>'), false);
    assert.equal(index.includes('>Emerging'), false);
    assert.equal(index.includes('>Developing'), false);
    assert.equal(index.includes('Preisstufe wählen'), false);
    assert.match(homepage, /getCountryPricing\(country\.iso\)/);
    assert.match(homepage, /data-legacy-price/);
    assert.match(v7, /data-legacy-price/);
    assert.match(index, /Ihr Tarif: 14\.90 CHF \/ Monat \(monatlich kündbar\) oder 99.– CHF \/ Jahr/);
    for (const lang of LANGS) {
      assert.ok(pack[lang].signupPaymentUnavailable, `${lang}.signupPaymentUnavailable`);
      assert.equal(pack[lang].paymentTierLabel === 'Preisstufe wählen', false);
      assert.ok(pack[lang].geoPriceLine.includes('{monthly}'), `${lang}.geoPriceLine`);
      assert.ok(pack[lang].geoPriceLine.includes('{yearly}'), `${lang}.geoPriceLine yearly`);
      assert.ok(pack[lang].paymentCtaSignup, `${lang}.paymentCtaSignup`);
      for (const key of ['accountHuman', 'accountAi', 'accountOther', 'customAccountTypeLabel', 'billingSubscriptionLabel', 'billingPayg', 'billingCustom', 'customBillingLabel', 'billingReviewSuccess', 'billingIntervalLabel', 'billingMonthly', 'billingYearly', 'tierCH', 'tierEU', 'tierEmerging', 'tierDeveloping']) {
        assert.ok(pack[lang][key], `${lang}.${key}`);
      }
      assert.equal(/gratis|kostenlos|\bfree\b|3 Monate/i.test(pack[lang].paymentCtaLive), false, `${lang}.paymentCtaLive`);
      assert.equal(/Emerging|Developing|Default|Preisstufe/.test(pack[lang].paymentTierLabel), false);
      assert.equal(pack[lang].phone.includes('*'), false, `${lang}.phone`);
      assert.equal(/erforderlich|required|obligatoire/i.test(pack[lang].phone), false, `${lang}.phone required`);
    }
    assert.equal(pack.de.paymentTierLabel, 'Land');
    assert.equal(pack.ru.paymentCtaLive, 'Оплатить подписку');
    assert.equal(pack.ja.paymentCtaLive, 'サブスクリプションを支払う');
  });

  it('keeps partner-werden coherent and mirrors public assets', () => {
    const page = read('partner-werden.html');
    assert.match(page, /name="entity_type" value="ai_agent"/);
    assert.match(page, /name="earning_model" value="payg"/);
    assert.match(page, /name="earning_model" value="custom"/);
    assert.equal(page, read('public/partner-werden.html'));
    assert.equal(page.includes('Gratis'), false);
    assert.equal(page.includes('Gratuit'), false);
    assert.equal(/\bFree\b/.test(page), false);
    assert.equal(page.includes('Danach'), false);
    assert.equal(page.includes('100% jedes Deals'), false);
    assert.match(page, /mindestens CHF 8.–/);
    assert.doesNotMatch(page, /mindestens CHF 5|höchstens CHF 99/);
    assert.equal(read('i18n.js'), read('public/i18n.js'));
    assert.equal(read('rovgo-homepage.js'), read('public/rovgo-homepage.js'));
    assert.equal(read('rovgo-ds.css'), read('public/rovgo-ds.css'));
    assert.equal(read('rovgo-v7-enterprise.js'), read('public/rovgo-v7-enterprise.js'));
    assert.equal(read('sw.js'), read('public/sw.js'));
  });
});
