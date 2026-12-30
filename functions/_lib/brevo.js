import {
  CONTACT_EMAIL,
  SITE_ORIGIN,
  asTrimmedString,
  isValidEmail,
  sanitizeLang,
  trackingUrl
} from './platform.js';

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const SENDER = { name: 'ROVGO.CH', email: CONTACT_EMAIL };

const FORM_LABELS = {
  anfrage: {
    de: 'Anfrage senden',
    en: 'Service request',
    fr: 'Envoyer une demande',
    it: 'Invia richiesta',
    es: 'Enviar solicitud',
    ar: 'إرسال طلب',
    pt: 'Enviar pedido',
    tr: 'Talep gönder',
    nl: 'Aanvraag versturen',
    pl: 'Wyślij zapytanie',
    ru: 'Отправить запрос',
    uk: 'Надіслати запит',
    zh: '发送请求',
    ja: '依頼を送信',
    ko: '요청 보내기',
    hi: 'अनुरोध भेजें',
    sv: 'Skicka förfrågan',
    el: 'Αποστολή αιτήματος',
    sq: 'Dërgo kërkesën',
    id: 'Kirim permintaan'
  },
  herzensprojekt: {
    de: 'ROVGO Herzensprojekt',
    en: 'ROVGO Herzensprojekt',
    fr: 'ROVGO Herzensprojekt',
    it: 'ROVGO Herzensprojekt',
    es: 'ROVGO Herzensprojekt',
    ar: 'مشروع ROVGO القلبي',
    pt: 'ROVGO Herzensprojekt',
    tr: 'ROVGO Herzensprojekt',
    nl: 'ROVGO Herzensprojekt',
    pl: 'ROVGO Herzensprojekt',
    ru: 'ROVGO Herzensprojekt',
    uk: 'ROVGO Herzensprojekt',
    zh: 'ROVGO Herzensprojekt',
    ja: 'ROVGO Herzensprojekt',
    ko: 'ROVGO Herzensprojekt',
    hi: 'ROVGO Herzensprojekt',
    sv: 'ROVGO Herzensprojekt',
    el: 'ROVGO Herzensprojekt',
    sq: 'ROVGO Herzensprojekt',
    id: 'ROVGO Herzensprojekt'
  },
  partner_anmeldung: {
    de: 'Partner-Anmeldung',
    en: 'Partner registration',
    fr: 'Inscription partenaire',
    it: 'Registrazione partner',
    es: 'Registro de partner',
    ar: 'تسجيل شريك',
    pt: 'Registo de parceiro',
    tr: 'Partner kaydı',
    nl: 'Partneraanmelding',
    pl: 'Rejestracja partnera',
    ru: 'Регистрация партнёра',
    uk: 'Реєстрація партнера',
    zh: '合作伙伴注册',
    ja: 'パートナー登録',
    ko: '파트너 등록',
    hi: 'पार्टनर पंजीकरण',
    sv: 'Partneranmälan',
    el: 'Εγγραφή συνεργάτη',
    sq: 'Regjistrimi i partnerit',
    id: 'Pendaftaran mitra'
  }
};

const COPY = {
  de: {
    hello: 'Guten Tag',
    thanks: 'vielen Dank für Ihre Nachricht an ROVGO.CH.',
    tracking: 'Ihre Auftragsnummer',
    trackLink: 'Auftrag verfolgen',
    privacy: 'Wir bearbeiten Ihre Angaben nach dem Schweizer nDSG / FADP und geben sie nicht an unberechtigte Dritte weiter.',
    questions: 'Fragen beantworten wir unter',
    adminSubject: 'Neue ROVGO Meldung',
    signoff: 'Freundliche Grüsse',
    team: 'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
  },
  en: {
    hello: 'Hello',
    thanks: 'thank you for contacting ROVGO.CH.',
    tracking: 'Your order number',
    trackLink: 'Track your order',
    privacy: 'We process your details under the Swiss nDSG / FADP and do not share them with unauthorised third parties.',
    questions: 'Questions are welcome at',
    adminSubject: 'New ROVGO notification',
    signoff: 'Kind regards',
    team: 'ROVGO.CH Team · 3427 Utzenstorf, Bern, Switzerland'
  },
  fr: {
    hello: 'Bonjour',
    thanks: 'merci d’avoir contacté ROVGO.CH.',
    tracking: 'Votre numéro de dossier',
    trackLink: 'Suivre le dossier',
    privacy: 'Nous traitons vos données selon la nLPD / nDSG suisse et ne les transmettons pas à des tiers non autorisés.',
    questions: 'Pour toute question',
    adminSubject: 'Nouvelle notification ROVGO',
    signoff: 'Meilleures salutations',
    team: 'Équipe ROVGO.CH · 3427 Utzenstorf, Berne, Suisse'
  },
  it: {
    hello: 'Buongiorno',
    thanks: 'grazie per aver contattato ROVGO.CH.',
    tracking: 'Il suo numero di pratica',
    trackLink: 'Segui la pratica',
    privacy: 'Trattiamo i suoi dati secondo la nLPD / nDSG svizzera e non li comunichiamo a terzi non autorizzati.',
    questions: 'Per domande',
    adminSubject: 'Nuova notifica ROVGO',
    signoff: 'Cordiali saluti',
    team: 'Team ROVGO.CH · 3427 Utzenstorf, Berna, Svizzera'
  },
  es: {
    hello: 'Hola',
    thanks: 'gracias por contactar con ROVGO.CH.',
    tracking: 'Su número de pedido',
    trackLink: 'Seguir el pedido',
    privacy: 'Tratamos sus datos según la nLPD / nDSG suiza y no los cedemos a terceros no autorizados.',
    questions: 'Para cualquier pregunta',
    adminSubject: 'Nueva notificación ROVGO',
    signoff: 'Un cordial saludo',
    team: 'Equipo ROVGO.CH · 3427 Utzenstorf, Berna, Suiza'
  },
  ar: {
    hello: 'مرحباً',
    thanks: 'شكراً لتواصلكم مع ROVGO.CH.',
    tracking: 'رقم طلبكم',
    trackLink: 'تتبع الطلب',
    privacy: 'نعالج بياناتكم وفق قانون حماية البيانات السويسري nDSG / FADP ولا نشاركها مع أطراف غير مخوّلة.',
    questions: 'للاستفسار راسلونا على',
    adminSubject: 'إشعار ROVGO جديد',
    signoff: 'مع أطيب التحيات',
    team: 'فريق ROVGO.CH · 3427 Utzenstorf، برن، سويسرا'
  },
  pt: {
    hello: 'Olá',
    thanks: 'obrigado por contactar a ROVGO.CH.',
    tracking: 'O seu número de pedido',
    trackLink: 'Acompanhar o pedido',
    privacy: 'Tratamos os seus dados segundo a nLPD / nDSG suíça e não os partilhamos com terceiros não autorizados.',
    questions: 'Para questões',
    adminSubject: 'Nova notificação ROVGO',
    signoff: 'Com os melhores cumprimentos',
    team: 'Equipa ROVGO.CH · 3427 Utzenstorf, Berna, Suíça'
  },
  tr: {
    hello: 'Merhaba',
    thanks: 'ROVGO.CH ile iletişime geçtiğiniz için teşekkür ederiz.',
    tracking: 'Sipariş numaranız',
    trackLink: 'Siparişi takip et',
    privacy: 'Bilgilerinizi İsviçre nDSG / FADP kapsamında işler, yetkisiz üçüncü kişilerle paylaşmayız.',
    questions: 'Sorularınız için',
    adminSubject: 'Yeni ROVGO bildirimi',
    signoff: 'Saygılarımızla',
    team: 'ROVGO.CH Ekibi · 3427 Utzenstorf, Bern, İsviçre'
  },
  nl: {
    hello: 'Goedendag',
    thanks: 'dank u voor uw bericht aan ROVGO.CH.',
    tracking: 'Uw opdrachtnummer',
    trackLink: 'Opdracht volgen',
    privacy: 'Wij verwerken uw gegevens volgens de Zwitserse nDSG / FADP en delen ze niet met onbevoegde derden.',
    questions: 'Vragen beantwoorden wij via',
    adminSubject: 'Nieuwe ROVGO-melding',
    signoff: 'Met vriendelijke groet',
    team: 'ROVGO.CH Team · 3427 Utzenstorf, Bern, Zwitserland'
  },
  pl: {
    hello: 'Dzień dobry',
    thanks: 'dziękujemy za kontakt z ROVGO.CH.',
    tracking: 'Państwa numer zlecenia',
    trackLink: 'Śledź zlecenie',
    privacy: 'Przetwarzamy dane zgodnie ze szwajcarską ustawą nDSG / FADP i nie przekazujemy ich nieuprawnionym podmiotom.',
    questions: 'Pytania prosimy kierować na',
    adminSubject: 'Nowe powiadomienie ROVGO',
    signoff: 'Z poważaniem',
    team: 'Zespół ROVGO.CH · 3427 Utzenstorf, Berno, Szwajcaria'
  },
  ru: {
    hello: 'Здравствуйте',
    thanks: 'благодарим вас за обращение в ROVGO.CH.',
    tracking: 'Номер вашего заказа',
    trackLink: 'Отследить заказ',
    privacy: 'Мы обрабатываем данные по швейцарскому закону nDSG / FADP и не передаём их неуполномоченным третьим лицам.',
    questions: 'Вопросы направляйте на',
    adminSubject: 'Новое уведомление ROVGO',
    signoff: 'С уважением',
    team: 'Команда ROVGO.CH · 3427 Utzenstorf, Берн, Швейцария'
  },
  uk: {
    hello: 'Доброго дня',
    thanks: 'дякуємо, що звернулися до ROVGO.CH.',
    tracking: 'Номер вашого замовлення',
    trackLink: 'Відстежити замовлення',
    privacy: 'Ми обробляємо дані згідно зі швейцарським законом nDSG / FADP і не передаємо їх неуповноваженим третім особам.',
    questions: 'Питання надсилайте на',
    adminSubject: 'Нове сповіщення ROVGO',
    signoff: 'З повагою',
    team: 'Команда ROVGO.CH · 3427 Utzenstorf, Берн, Швейцарія'
  },
  zh: {
    hello: '您好',
    thanks: '感谢您联系 ROVGO.CH。',
    tracking: '您的订单编号',
    trackLink: '跟踪订单',
    privacy: '我们依据瑞士 nDSG / FADP 处理您的资料，不会向未经授权的第三方提供。',
    questions: '如有疑问请联系',
    adminSubject: '新的 ROVGO 通知',
    signoff: '此致',
    team: 'ROVGO.CH 团队 · 瑞士伯尔尼州 3427 Utzenstorf'
  },
  ja: {
    hello: 'こんにちは',
    thanks: 'ROVGO.CH へご連絡いただきありがとうございます。',
    tracking: '受付番号',
    trackLink: '進捗を確認',
    privacy: 'お客様の情報はスイスの nDSG / FADP に基づき取り扱い、権限のない第三者には提供しません。',
    questions: 'ご質問はこちらまで',
    adminSubject: '新しい ROVGO 通知',
    signoff: 'よろしくお願いいたします',
    team: 'ROVGO.CH チーム · スイス・ベルン州 3427 Utzenstorf'
  },
  ko: {
    hello: '안녕하세요',
    thanks: 'ROVGO.CH에 연락해 주셔서 감사합니다.',
    tracking: '주문 번호',
    trackLink: '주문 조회',
    privacy: '고객 정보는 스위스 nDSG / FADP에 따라 처리하며 권한 없는 제3자에게 제공하지 않습니다.',
    questions: '문의는 다음으로 연락해 주세요',
    adminSubject: '새 ROVGO 알림',
    signoff: '감사합니다',
    team: 'ROVGO.CH 팀 · 스위스 베른주 3427 Utzenstorf'
  },
  hi: {
    hello: 'नमस्ते',
    thanks: 'ROVGO.CH से संपर्क करने के लिए धन्यवाद।',
    tracking: 'आपका ऑर्डर नंबर',
    trackLink: 'ऑर्डर ट्रैक करें',
    privacy: 'हम आपके विवरण स्विस nDSG / FADP के अनुसार संसाधित करते हैं और अनधिकृत तृतीय पक्षों से साझा नहीं करते।',
    questions: 'प्रश्नों के लिए लिखें',
    adminSubject: 'नई ROVGO सूचना',
    signoff: 'सादर',
    team: 'ROVGO.CH टीम · 3427 Utzenstorf, बर्न, स्विट्ज़रलैंड'
  },
  sv: {
    hello: 'Hej',
    thanks: 'tack för att du kontaktade ROVGO.CH.',
    tracking: 'Ditt ordernummer',
    trackLink: 'Följ ordern',
    privacy: 'Vi behandlar dina uppgifter enligt schweiziska nDSG / FADP och lämnar dem inte till obehöriga tredje parter.',
    questions: 'Frågor besvaras via',
    adminSubject: 'Ny ROVGO-avisering',
    signoff: 'Vänliga hälsningar',
    team: 'ROVGO.CH-teamet · 3427 Utzenstorf, Bern, Schweiz'
  },
  el: {
    hello: 'Καλημέρα',
    thanks: 'σας ευχαριστούμε που επικοινωνήσατε με το ROVGO.CH.',
    tracking: 'Ο αριθμός της υπόθεσής σας',
    trackLink: 'Παρακολούθηση υπόθεσης',
    privacy: 'Επεξεργαζόμαστε τα στοιχεία σας σύμφωνα με τον ελβετικό nDSG / FADP και δεν τα διαβιβάζουμε σε μη εξουσιοδοτημένους τρίτους.',
    questions: 'Για ερωτήσεις',
    adminSubject: 'Νέα ειδοποίηση ROVGO',
    signoff: 'Με εκτίμηση',
    team: 'Ομάδα ROVGO.CH · 3427 Utzenstorf, Βέρνη, Ελβετία'
  },
  sq: {
    hello: 'Mirëdita',
    thanks: 'faleminderit që kontaktuat ROVGO.CH.',
    tracking: 'Numri i porosisë suaj',
    trackLink: 'Ndiq porosinë',
    privacy: 'Të dhënat tuaja i përpunojmë sipas nDSG / FADP zvicerane dhe nuk ua japim palëve të treta të paautorizuara.',
    questions: 'Për pyetje na shkruani në',
    adminSubject: 'Njoftim i ri ROVGO',
    signoff: 'Me respekt',
    team: 'Ekipi ROVGO.CH · 3427 Utzenstorf, Bernë, Zvicër'
  },
  id: {
    hello: 'Halo',
    thanks: 'terima kasih telah menghubungi ROVGO.CH.',
    tracking: 'Nomor pesanan Anda',
    trackLink: 'Lacak pesanan',
    privacy: 'Kami memproses data Anda sesuai nDSG / FADP Swiss dan tidak membagikannya kepada pihak ketiga yang tidak berwenang.',
    questions: 'Untuk pertanyaan, hubungi',
    adminSubject: 'Notifikasi ROVGO baru',
    signoff: 'Hormat kami',
    team: 'Tim ROVGO.CH · 3427 Utzenstorf, Bern, Swiss'
  }
};

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function copyFor(lang) {
  return COPY[lang] || COPY.de;
}

function formLabel(formType, lang) {
  const pack = FORM_LABELS[formType] || FORM_LABELS.anfrage;
  return pack[lang] || pack.de;
}

function textToHtml(text) {
  return escapeHtml(text).replace(/\n/g, '<br>');
}

export function buildCustomerEmail({ lang, formType, name, trackingId, description, recurrence }) {
  const language = sanitizeLang(lang);
  const copy = copyFor(language);
  const label = formLabel(formType, language);
  const track = trackingUrl(trackingId);
  const safeName = asTrimmedString(name) || '';
  const greeting = safeName ? `${copy.hello} ${safeName},` : `${copy.hello},`;
  const subject = `ROVGO.CH · ${label} · ${trackingId}`;
  const recurrenceLine = recurrence && recurrence !== 'once' ? `Wiederholung: ${recurrence}` : '';
  const text = [
    greeting,
    '',
    copy.thanks,
    `${copy.tracking}: ${trackingId}`,
    `${copy.trackLink}: ${track}`,
    recurrenceLine,
    '',
    description ? String(description).slice(0, 2000) : '',
    '',
    copy.privacy,
    `${copy.questions} ${CONTACT_EMAIL}.`,
    '',
    copy.signoff,
    copy.team
  ].filter((line, index, arr) => !(line === '' && arr[index - 1] === '')).join('\n');

  const html = `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#1a1a1a;">
  <p>${escapeHtml(greeting)}</p>
  <p>${escapeHtml(copy.thanks)}</p>
  <p><strong>${escapeHtml(copy.tracking)}:</strong> ${escapeHtml(trackingId)}</p>
  <p><a href="${escapeHtml(track)}">${escapeHtml(copy.trackLink)}</a></p>
  ${recurrenceLine ? `<p>${escapeHtml(recurrenceLine)}</p>` : ''}
  ${description ? `<p>${textToHtml(String(description).slice(0, 2000))}</p>` : ''}
  <p>${escapeHtml(copy.privacy)}</p>
  <p>${escapeHtml(copy.questions)} <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
  <p>${escapeHtml(copy.signoff)}<br>${escapeHtml(copy.team)}</p>
</body>
</html>`;

  return { subject, text, html };
}

export function buildAdminEmail(record) {
  const trackingId = record.tracking_id;
  const copy = COPY.de;
  const subject = `${copy.adminSubject} · ${record.form_type || 'anfrage'} · ${trackingId}`;
  const rows = [
    ['Auftragsnummer', trackingId],
    ['Typ', record.form_type || 'anfrage'],
    ['Quelle', record.source || 'web'],
    ['Name', record.customer_name],
    ['E-Mail', record.customer_email],
    ['Telefon', record.customer_phone || '-'],
    ['Sprache', record.language || 'de'],
    ['Sektor', record.sector || '-'],
    ['PLZ', record.postal_code || '-'],
    ['Ort', record.city || '-'],
    ['Land', record.country || '-'],
    ['Agent', record.agent_name || '-'],
    ['Beschreibung', record.description || '-'],
    ['Wiederholung', record.recurrence || 'once']
  ];
  const text = rows.map(([label, value]) => `${label}: ${value}`).join('\n')
    + `\n\nTracking: ${trackingUrl(trackingId)}\n${SITE_ORIGIN}`;
  const htmlRows = rows.map(([label, value]) => (
    `<tr><td style="padding:4px 8px;font-weight:700;">${escapeHtml(label)}</td>`
    + `<td style="padding:4px 8px;">${textToHtml(value)}</td></tr>`
  )).join('');
  const html = `<!DOCTYPE html>
<html lang="de">
<body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#1a1a1a;">
  <p>Neue Meldung auf ROVGO.CH.</p>
  <table>${htmlRows}</table>
  <p><a href="${escapeHtml(trackingUrl(trackingId))}">${escapeHtml(trackingUrl(trackingId))}</a></p>
</body>
</html>`;
  return { subject, text, html };
}

export async function sendBrevoEmail(env, payload) {
  const apiKey = env && env.BREVO_API_KEY ? String(env.BREVO_API_KEY).trim() : '';
  if (!apiKey) {
    return { ok: false, skipped: true, reason: 'BREVO_API_KEY missing' };
  }

  const response = await fetch(BREVO_ENDPOINT, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey
    },
    body: JSON.stringify(payload)
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  return {
    ok: response.ok,
    skipped: false,
    status: response.status,
    message_id: data && data.messageId ? data.messageId : null
  };
}

export async function sendCustomerConfirmation(env, record) {
  if (!isValidEmail(record.customer_email)) {
    return { ok: false, skipped: true, reason: 'invalid customer email' };
  }
  const email = buildCustomerEmail({
    lang: record.language,
    formType: record.form_type,
    name: record.customer_name,
    trackingId: record.tracking_id,
    description: record.description,
    recurrence: record.recurrence || 'once'
  });
  return sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: record.customer_email, name: record.customer_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text
  });
}

export async function sendAdminNotification(env, record) {
  const email = buildAdminEmail(record);
  return sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: CONTACT_EMAIL, name: 'ROVGO.CH' }],
    replyTo: isValidEmail(record.customer_email)
      ? { email: record.customer_email, name: record.customer_name || undefined }
      : { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text
  });
}

export async function sendProviderBillingReviewNotification(env, record) {
  const details = {
    email: asTrimmedString(record && record.email),
    company: asTrimmedString(record && record.company_name),
    entity: asTrimmedString(record && record.custom_entity_type)
      || asTrimmedString(record && record.entity_type),
    billingMethod: asTrimmedString(record && record.requested_billing_method),
    customOffer: asTrimmedString(record && record.custom_billing_offer)
  };
  const rows = [
    ['Contact email', details.email],
    ['Business / account name', details.company],
    ['Account type', details.entity],
    ['Requested billing method', details.billingMethod],
    ['Requested offer', details.customOffer || 'Not provided']
  ];
  const textContent = [
    'A ROVGO registration is waiting for billing review.',
    ...rows.map(([label, value]) => `${label}: ${value}`)
  ].join('\n');
  const htmlContent = `<p>A ROVGO registration is waiting for billing review.</p><table>${rows
    .map(([label, value]) => `<tr><th align="left">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`)
    .join('')}</table>`;
  return sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: CONTACT_EMAIL, name: 'ROVGO.CH' }],
    replyTo: isValidEmail(details.email)
      ? { email: details.email, name: details.company || undefined }
      : { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: 'ROVGO registration: billing review requested',
    htmlContent,
    textContent
  });
}

export async function dispatchRequestEmails(env, record) {
  const customer = await sendCustomerConfirmation(env, record);
  const admin = await sendAdminNotification(env, record);
  return {
    email_dispatched: Boolean(customer.ok || admin.ok),
    customer_email_sent: Boolean(customer.ok),
    admin_email_sent: Boolean(admin.ok),
    brevo_configured: !(customer.skipped && customer.reason === 'BREVO_API_KEY missing')
  };
}

function swissFooterHtml() {
  return `<p>${escapeHtml(COPY.de.privacy)}</p>
  <p>${escapeHtml(COPY.de.signoff)}<br>${escapeHtml(COPY.de.team)}</p>`;
}

function wrapHtml(lang, inner) {
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang || 'de')}">
<body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#1a1a1a;">
  ${inner}
</body>
</html>`;
}

export function buildPartnerMatchEmail({ partner, request, acceptUrl, summary, translation }) {
  const name = asTrimmedString(partner.contact_name || partner.company_name) || 'Partner';
  const trackingId = request.tracking_id;
  const place = [request.postal_code, request.city].filter(Boolean).join(' ') || request.country || 'CH';
  const subject = `ROVGO.CH · Neue Anfrage in Ihrer Nähe · ${trackingId}`;
  const text = [
    `Guten Tag ${name},`,
    '',
    'auf ROVGO.CH ist eine neue Anfrage in Ihrem Sektor eingegangen.',
    `Auftragsnummer: ${trackingId}`,
    `Sektor: ${request.sector || '-'}`,
    `Ort: ${place}`,
    request.customer_name ? `Kunde: ${request.customer_name}` : '',
    request.customer_email ? `E-Mail: ${request.customer_email}` : '',
    request.customer_phone ? `Telefon: ${request.customer_phone}` : '',
    summary ? `Zusammenfassung: ${summary}` : '',
    translation && translation.translated && translation.translatedText
      ? `Deutsch: ${translation.translatedText}`
      : '',
    translation && translation.originalText && translation.sourceLang && translation.sourceLang !== 'de'
      ? `Original (${translation.sourceLang}): ${translation.originalText}`
      : '',
    '',
    'Auftrag mit einem Klick annehmen (Link 48 Stunden gültig):',
    acceptUrl,
    '',
    'Bitte behandeln Sie die Kundendaten vertraulich nach nDSG / FADP.',
    COPY.de.privacy,
    '',
    COPY.de.signoff,
    COPY.de.team
  ].filter((line, index, arr) => !(line === '' && arr[index - 1] === '')).join('\n');

  const html = wrapHtml('de', `
  <p>Guten Tag ${escapeHtml(name)},</p>
  <p>auf ROVGO.CH ist eine neue Anfrage in Ihrem Sektor eingegangen.</p>
  <p><strong>Auftragsnummer:</strong> ${escapeHtml(trackingId)}<br>
     <strong>Sektor:</strong> ${escapeHtml(request.sector || '-')}<br>
     <strong>Ort:</strong> ${escapeHtml(place)}<br>
     <strong>Kunde:</strong> ${escapeHtml(request.customer_name || '-')}<br>
     <strong>E-Mail:</strong> ${escapeHtml(request.customer_email || '-')}<br>
     <strong>Telefon:</strong> ${escapeHtml(request.customer_phone || '-')}</p>
  ${summary ? `<p>${textToHtml(summary)}</p>` : ''}
  ${translation && translation.translated && translation.translatedText
    ? `<p><strong>Deutsch:</strong><br>${textToHtml(translation.translatedText)}</p>`
    : ''}
  ${translation && translation.originalText && translation.sourceLang && translation.sourceLang !== 'de'
    ? `<p><strong>Original (${escapeHtml(translation.sourceLang)}):</strong><br>${textToHtml(translation.originalText)}</p>`
    : ''}
  <p><a href="${escapeHtml(acceptUrl)}" style="display:inline-block;background:#D52B1E;color:#fff;padding:10px 16px;text-decoration:none;border-radius:4px;">Auftrag annehmen</a></p>
  <p>Bitte behandeln Sie die Kundendaten vertraulich nach nDSG / FADP. Der Link ist 48 Stunden gültig.</p>
  ${swissFooterHtml()}
  `);

  return { subject, text, html };
}

export async function sendPartnerMatchEmail(env, { partner, request, acceptUrl, summary }) {
  if (!isValidEmail(partner.email)) {
    return { ok: false, skipped: true, reason: 'invalid partner email' };
  }
  let translation = null;
  try {
    const translator = await import('./translate.js');
    translation = await translator.translateForPartnerEmail(env, request);
  } catch {
    translation = null;
  }
  const email = buildPartnerMatchEmail({ partner, request, acceptUrl, summary, translation });
  return sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: partner.email, name: partner.company_name || partner.contact_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text
  });
}

export function buildMatchAcceptedCustomerEmail({ request, partner }) {
  const lang = sanitizeLang(request.language);
  const copy = copyFor(lang);
  const name = asTrimmedString(request.customer_name);
  const greeting = name ? `${copy.hello} ${name},` : `${copy.hello},`;
  const partnerName = partner.company_name || partner.contact_name || 'ROVGO Partner';
  const subject = `ROVGO.CH · Auftrag ${request.tracking_id} angenommen`;
  const text = [
    greeting,
    '',
    `Ihr Auftrag ${request.tracking_id} wurde von ${partnerName} angenommen.`,
    partner.email ? `Kontakt: ${partner.email}` : '',
    partner.phone ? `Telefon: ${partner.phone}` : '',
    `${copy.trackLink}: ${trackingUrl(request.tracking_id)}`,
    '',
    copy.privacy,
    `${copy.questions} ${CONTACT_EMAIL}.`,
    '',
    copy.signoff,
    copy.team
  ].filter(Boolean).join('\n');
  const html = wrapHtml(lang, `
  <p>${escapeHtml(greeting)}</p>
  <p>Ihr Auftrag <strong>${escapeHtml(request.tracking_id)}</strong> wurde von <strong>${escapeHtml(partnerName)}</strong> angenommen.</p>
  ${partner.email ? `<p>Kontakt: <a href="mailto:${escapeHtml(partner.email)}">${escapeHtml(partner.email)}</a></p>` : ''}
  ${partner.phone ? `<p>Telefon: ${escapeHtml(partner.phone)}</p>` : ''}
  <p><a href="${escapeHtml(trackingUrl(request.tracking_id))}">${escapeHtml(copy.trackLink)}</a></p>
  <p>${escapeHtml(copy.privacy)}</p>
  <p>${escapeHtml(copy.signoff)}<br>${escapeHtml(copy.team)}</p>
  `);
  return { subject, text, html };
}

export async function sendMatchAcceptedNotifications(env, { request, partner }) {
  const customerEmail = buildMatchAcceptedCustomerEmail({ request, partner });
  const customer = isValidEmail(request.customer_email)
    ? await sendBrevoEmail(env, {
      sender: SENDER,
      to: [{ email: request.customer_email, name: request.customer_name || undefined }],
      replyTo: isValidEmail(partner.email)
        ? { email: partner.email, name: partner.company_name || undefined }
        : { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
      subject: customerEmail.subject,
      htmlContent: customerEmail.html,
      textContent: customerEmail.text
    })
    : { ok: false, skipped: true };

  const adminRows = [
    ['Auftragsnummer', request.tracking_id],
    ['Partner', partner.company_name || '-'],
    ['Partner E-Mail', partner.email || '-'],
    ['Kunde', request.customer_name || '-'],
    ['Kunden-E-Mail', request.customer_email || '-'],
    ['Sektor', request.sector || '-'],
    ['Ort', [request.postal_code, request.city].filter(Boolean).join(' ') || '-']
  ];
  const adminText = adminRows.map(([label, value]) => `${label}: ${value}`).join('\n');
  const adminHtml = wrapHtml('de', `
  <p>Ein ROVGO-Partner hat einen Auftrag angenommen.</p>
  <table>${adminRows.map(([label, value]) => (
    `<tr><td style="padding:4px 8px;font-weight:700;">${escapeHtml(label)}</td><td style="padding:4px 8px;">${escapeHtml(value)}</td></tr>`
  )).join('')}</table>
  `);
  const admin = await sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: CONTACT_EMAIL, name: 'ROVGO.CH' }],
    subject: `ROVGO.CH · Auftrag ${request.tracking_id} angenommen`,
    htmlContent: adminHtml,
    textContent: adminText
  });

  return {
    customer_email_sent: Boolean(customer.ok),
    admin_email_sent: Boolean(admin.ok)
  };
}

export function buildSwissInvoiceEmail({ partner, invoice }) {
  const name = asTrimmedString(partner.contact_name || partner.company_name) || 'Partner';
  const referralLink = partner.referral_code
    ? `${SITE_ORIGIN}/?ref=${encodeURIComponent(partner.referral_code)}`
    : SITE_ORIGIN;
  const subject = `ROVGO.CH · Rechnung ${invoice.invoice_number}`;
  const text = [
    `Guten Tag ${name},`,
    '',
    'vielen Dank für Ihre Zahlung. Ihr ROVGO-Partnerkonto ist aktiv.',
    `Rechnung: ${invoice.invoice_number}`,
    `Datum: ${invoice.date}`,
    `Leistung: Partner-Pro ${invoice.tier_label}`,
    `Betrag: ${invoice.amount_chf} ${invoice.currency}`,
    `Zahlungsart: ${invoice.payment_method}`,
    '0% Provision im Abo oder 5% pro Auftrag ohne Abo, lebenslang.',
    '',
    'ROVGO, 3427 Utzenstorf, Kanton Bern, Switzerland',
    `GOLD PARTNER PROGRAM: ${referralLink}`,
    'Für jeweils 3 aktivierte Empfehlungen erhalten Sie 3 Monate gratis.',
    '',
    COPY.de.privacy,
    '',
    COPY.de.signoff,
    COPY.de.team
  ].join('\n');
  const html = wrapHtml('de', `
  <p>Guten Tag ${escapeHtml(name)},</p>
  <p>vielen Dank für Ihre Zahlung. Ihr ROVGO-Partnerkonto ist aktiv.</p>
  <table>
    <tr><td style="padding:4px 8px;font-weight:700;">Rechnung</td><td style="padding:4px 8px;">${escapeHtml(invoice.invoice_number)}</td></tr>
    <tr><td style="padding:4px 8px;font-weight:700;">Datum</td><td style="padding:4px 8px;">${escapeHtml(invoice.date)}</td></tr>
    <tr><td style="padding:4px 8px;font-weight:700;">Leistung</td><td style="padding:4px 8px;">Partner-Pro ${escapeHtml(invoice.tier_label)}</td></tr>
    <tr><td style="padding:4px 8px;font-weight:700;">Betrag</td><td style="padding:4px 8px;">${escapeHtml(invoice.amount_chf)} ${escapeHtml(invoice.currency)}</td></tr>
    <tr><td style="padding:4px 8px;font-weight:700;">Zahlungsart</td><td style="padding:4px 8px;">${escapeHtml(invoice.payment_method)}</td></tr>
    <tr><td style="padding:4px 8px;font-weight:700;">Provision</td><td style="padding:4px 8px;">0% lebenslang</td></tr>
  </table>
  <p>ROVGO, 3427 Utzenstorf, Kanton Bern, Switzerland<br>${escapeHtml(CONTACT_EMAIL)}</p>
  <p><strong>GOLD PARTNER PROGRAM:</strong> <a href="${escapeHtml(referralLink)}">${escapeHtml(referralLink)}</a><br>
  Für jeweils 3 aktivierte Empfehlungen erhalten Sie 3 Monate gratis.</p>
  ${swissFooterHtml()}
  `);
  return { subject, text, html };
}

export async function sendSwissInvoiceEmail(env, { partner, invoice }) {
  if (!isValidEmail(partner.email)) {
    return { ok: false, skipped: true, reason: 'invalid partner email' };
  }
  const email = buildSwissInvoiceEmail({ partner, invoice });
  const partnerSend = await sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: partner.email, name: partner.company_name || partner.contact_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text
  });
  const adminSend = await sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: CONTACT_EMAIL, name: 'ROVGO.CH' }],
    subject: `ROVGO.CH · Zahlung ${invoice.invoice_number} · ${partner.email}`,
    htmlContent: email.html,
    textContent: email.text
  });
  return {
    partner_email_sent: Boolean(partnerSend.ok),
    admin_email_sent: Boolean(adminSend.ok)
  };
}

export function buildCheckoutReminderEmail({ name, amountChf, paymentLink, iban, creditor }) {
  const greetingName = asTrimmedString(name) || 'Partner';
  const subject = 'ROVGO.CH · Partner-Pro Zahlung noch offen';
  const text = [
    `Guten Tag ${greetingName},`,
    '',
    'Ihre Partner-Pro Zahlung bei ROVGO.CH wurde noch nicht abgeschlossen.',
    `Sie können die Zahlung mit Stripe / TWINT hier fortsetzen (${amountChf} CHF):`,
    paymentLink,
    '',
    'Alternativ per Swiss QR-Rechnung:',
    creditor,
    `IBAN: ${iban}`,
    `Betrag: ${amountChf} CHF`,
    '',
    'Der erste Abschluss bleibt 100% gratis. Danach gilt 0% Provision im Abo oder 5% pro Auftrag ohne Abo.',
    '',
    COPY.de.signoff,
    COPY.de.team
  ].join('\n');
  const html = wrapHtml('de', `
  <p>Guten Tag ${escapeHtml(greetingName)},</p>
  <p>Ihre Partner-Pro Zahlung bei ROVGO.CH wurde noch nicht abgeschlossen.</p>
  <p><a href="${escapeHtml(paymentLink)}">Zahlung mit Stripe / TWINT fortsetzen (${escapeHtml(amountChf)} CHF)</a></p>
  <p>Alternativ per Swiss QR-Rechnung:<br>
     ${escapeHtml(creditor)}<br>
     IBAN: ${escapeHtml(iban)}<br>
     Betrag: ${escapeHtml(amountChf)} CHF</p>
  <p>Der erste Abschluss bleibt 100% gratis. Danach gilt 0% Provision im Abo oder 5% pro Auftrag ohne Abo.</p>
  ${swissFooterHtml()}
  `);
  return { subject, text, html };
}

export async function sendCheckoutReminderEmail(env, payload) {
  if (!isValidEmail(payload.email)) {
    return { ok: false, skipped: true, reason: 'invalid email' };
  }
  const email = buildCheckoutReminderEmail(payload);
  return sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: payload.email, name: payload.name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text
  });
}

export function buildPartnerProReminderEmail({ partner, paymentLink, amountChf }) {
  const name = asTrimmedString(partner.contact_name || partner.company_name) || 'Partner';
  const subject = 'ROVGO.CH · 3 Monate gratis — Partner-Pro freischalten';
  const text = [
    `Guten Tag ${name},`,
    '',
    'Sie haben Ihren ersten ROVGO-Abschluss erfolgreich abgeschlossen. Dieser erste Abschluss ist 100% gratis.',
    `Wenn Sie weitere Anfragen erhalten möchten, können Sie Partner-Pro für ${amountChf} CHF pro Monat aktivieren.`,
    'Es gilt weiterhin 0% Provision im Abo oder 5% pro Auftrag ohne Abo.',
    paymentLink,
    '',
    COPY.de.signoff,
    COPY.de.team
  ].join('\n');
  const html = wrapHtml('de', `
  <p>Guten Tag ${escapeHtml(name)},</p>
  <p>Sie haben Ihren ersten ROVGO-Abschluss erfolgreich abgeschlossen. Dieser erste Abschluss ist 100% gratis.</p>
  <p>Wenn Sie weitere Anfragen erhalten möchten, können Sie Partner-Pro für ${escapeHtml(amountChf)} CHF pro Monat aktivieren. Es gilt weiterhin 0% Provision im Abo oder 5% pro Auftrag ohne Abo.</p>
  <p><a href="${escapeHtml(paymentLink)}">Partner-Pro aktivieren</a></p>
  ${swissFooterHtml()}
  `);
  return { subject, text, html };
}

export async function sendPartnerProReminderEmail(env, payload) {
  if (!isValidEmail(payload.partner && payload.partner.email)) {
    return { ok: false, skipped: true, reason: 'invalid partner email' };
  }
  const email = buildPartnerProReminderEmail(payload);
  return sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: payload.partner.email, name: payload.partner.company_name || undefined }],
    replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text
  });
}

export function buildGoldPartnerEmail({ partner, freeMonthsEarned }) {
  const name = asTrimmedString(partner.contact_name || partner.company_name) || 'Partner';
  const subject = 'ROVGO.CH · GOLD PARTNER PROGRAM · 3 Monate gratis';
  const text = [
    `Guten Tag ${name},`,
    '',
    'herzlichen Glückwunsch: 3 von Ihnen empfohlene Partner sind jetzt aktiv.',
    'Wir haben Ihnen 3 Monate Partner-Pro gutgeschrieben.',
    `Bisher gutgeschriebene Gratismonate: ${freeMonthsEarned}`,
    '',
    COPY.de.signoff,
    COPY.de.team
  ].join('\n');
  const html = wrapHtml('de', `
  <p>Guten Tag ${escapeHtml(name)},</p>
  <p>herzlichen Glückwunsch: 3 von Ihnen empfohlene Partner sind jetzt aktiv.</p>
  <p>Wir haben Ihnen 3 Monate Partner-Pro gutgeschrieben. Bisher gutgeschriebene Gratismonate: ${escapeHtml(freeMonthsEarned)}.</p>
  ${swissFooterHtml()}
  `);
  return { subject, text, html };
}

export async function sendGoldPartnerRewardEmail(env, { partner, freeMonthsEarned }) {
  const email = buildGoldPartnerEmail({ partner, freeMonthsEarned });
  const partnerSend = isValidEmail(partner.email)
    ? await sendBrevoEmail(env, {
      sender: SENDER,
      to: [{ email: partner.email, name: partner.company_name || undefined }],
      replyTo: { email: CONTACT_EMAIL, name: 'ROVGO.CH' },
      subject: email.subject,
      htmlContent: email.html,
      textContent: email.text
    })
    : { ok: false, skipped: true };
  const adminSend = await sendBrevoEmail(env, {
    sender: SENDER,
    to: [{ email: CONTACT_EMAIL, name: 'ROVGO.CH' }],
    subject: `ROVGO.CH · GOLD PARTNER Belohnung · ${partner.email || partner.company_name}`,
    htmlContent: email.html,
    textContent: email.text
  });
  return {
    partner_email_sent: Boolean(partnerSend.ok),
    admin_email_sent: Boolean(adminSend.ok)
  };
}
