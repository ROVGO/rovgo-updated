(function () {
  "use strict";

  var COPY = {
    de: { title: "Remote-Dienstleistungen weltweit", lead: "ROVGO. bleibt in der Schweiz, an der Koppigenstrasse 13 in 3427 Utzenstorf. Für IT, Design, Übersetzung und Beratung können Sie eine Anfrage senden, auch wenn die Arbeit nicht vor Ort stattfindet. Das Formular öffnet sich mit Ihrem Anliegen. Anbieter werden nach denselben Regeln vermittelt wie bei jeder anderen Anfrage: passender Bereich, Land und Region.", itTitle: "IT und Software", itText: "Websites, Support, Automatisierung und Softwarearbeit, die remote geliefert werden kann.", designTitle: "Design", designText: "Visuelle Gestaltung, Markenauftritt und digitale Medien, unabhängig vom Standort.", translateTitle: "Übersetzung", translateText: "Schriftliche und fachliche Übersetzung für Unternehmen und Privatpersonen.", consultTitle: "Beratung", consultText: "Fachliche Beratung, die per Video, Telefon oder Dokument remote stattfinden kann.", openForm: "Anfrage mit diesem Bedarf" },
    en: { title: "Remote services worldwide", lead: "ROVGO. is based in Switzerland, at Koppigenstrasse 13 in 3427 Utzenstorf. You can send a request for IT, design, translation, or consulting even when the work does not happen on site. The form opens with your request. Providers are matched with the same rules as any other request: the right field, country, and region.", itTitle: "IT and software", itText: "Websites, support, automation, and software work that can be delivered remotely.", designTitle: "Design", designText: "Visual design, brand work, and digital media, independent of location.", translateTitle: "Translation", translateText: "Written and specialist translation for companies and private clients.", consultTitle: "Consulting", consultText: "Specialist advice that can take place by video, phone, or document.", openForm: "Request with this need" },
    fr: { title: "Services à distance dans le monde", lead: "ROVGO. est établi en Suisse, à la Koppigenstrasse 13 à 3427 Utzenstorf. Vous pouvez envoyer une demande pour l’informatique, le design, la traduction ou le conseil, même si le travail ne se fait pas sur place. Le formulaire s’ouvre avec votre demande. Les prestataires sont mis en relation selon les mêmes règles que pour toute autre demande : domaine, pays et région.", itTitle: "Informatique et logiciels", itText: "Sites web, support, automatisation et travaux logiciels livrables à distance.", designTitle: "Design", designText: "Création visuelle, identité de marque et médias numériques, sans contrainte de lieu.", translateTitle: "Traduction", translateText: "Traduction écrite et spécialisée pour entreprises et particuliers.", consultTitle: "Conseil", consultText: "Conseil spécialisé par vidéo, téléphone ou document.", openForm: "Demande avec ce besoin" },
    it: { title: "Servizi da remoto nel mondo", lead: "ROVGO. ha sede in Svizzera, in Koppigenstrasse 13 a 3427 Utzenstorf. Può inviare una richiesta per informatica, design, traduzione o consulenza anche se il lavoro non avviene sul posto. Il modulo si apre con la sua richiesta. I fornitori sono abbinati con le stesse regole di ogni altra richiesta: ambito, Paese e regione.", itTitle: "IT e software", itText: "Siti web, supporto, automazione e lavoro software erogabile da remoto.", designTitle: "Design", designText: "Progettazione visiva, identità di marca e media digitali, indipendenti dal luogo.", translateTitle: "Traduzione", translateText: "Traduzione scritta e specialistica per aziende e privati.", consultTitle: "Consulenza", consultText: "Consulenza specialistica via video, telefono o documento.", openForm: "Richiesta con questa esigenza" },
    es: { title: "Servicios remotos en todo el mundo", lead: "ROVGO. tiene su sede en Suiza, en Koppigenstrasse 13, 3427 Utzenstorf. Puede enviar una solicitud de informática, diseño, traducción o consultoría aunque el trabajo no se haga en el lugar. El formulario se abre con su solicitud. Los proveedores se asignan con las mismas reglas que cualquier otra solicitud: ámbito, país y región.", itTitle: "TI y software", itText: "Sitios web, soporte, automatización y trabajo de software que puede entregarse en remoto.", designTitle: "Diseño", designText: "Diseño visual, marca y medios digitales, sin depender del lugar.", translateTitle: "Traducción", translateText: "Traducción escrita y especializada para empresas y particulares.", consultTitle: "Consultoría", consultText: "Asesoramiento especializado por vídeo, teléfono o documento.", openForm: "Solicitud con esta necesidad" },
    ar: { title: "خدمات عن بُعد حول العالم", lead: "مقر ROVGO. في سويسرا، في Koppigenstrasse 13 في 3427 Utzenstorf. يمكنكم إرسال طلب لتقنية المعلومات أو التصميم أو الترجمة أو الاستشارة حتى إذا لم يتم العمل في الموقع. يفتح النموذج مع طلبكم. تتم مطابقة مقدّمي الخدمة وفق القواعد نفسها لأي طلب آخر: المجال والبلد والمنطقة.", itTitle: "تقنية المعلومات والبرمجيات", itText: "مواقع ودعم وأتمتة وأعمال برمجية يمكن تقديمها عن بُعد.", designTitle: "التصميم", designText: "تصميم بصري وهوية علامة ووسائط رقمية دون ارتباط بالمكان.", translateTitle: "الترجمة", translateText: "ترجمة مكتوبة ومتخصصة للشركات والأفراد.", consultTitle: "الاستشارة", consultText: "استشارة متخصصة عبر الفيديو أو الهاتف أو المستند.", openForm: "طلب بهذه الحاجة" },
    pt: { title: "Serviços remotos em todo o mundo", lead: "A ROVGO. está sediada na Suíça, na Koppigenstrasse 13 em 3427 Utzenstorf. Pode enviar um pedido de informática, design, tradução ou consultoria mesmo quando o trabalho não acontece no local. O formulário abre com o seu pedido. Os prestadores são associados com as mesmas regras de qualquer outro pedido: área, país e região.", itTitle: "TI e software", itText: "Sítios web, suporte, automatização e trabalho de software que pode ser entregue remotamente.", designTitle: "Design", designText: "Design visual, marca e meios digitais, independentemente do local.", translateTitle: "Tradução", translateText: "Tradução escrita e especializada para empresas e particulares.", consultTitle: "Consultoria", consultText: "Aconselhamento especializado por vídeo, telefone ou documento.", openForm: "Pedido com esta necessidade" },
    tr: { title: "Dünya çapında uzaktan hizmetler", lead: "ROVGO. İsviçre’de, 3427 Utzenstorf’taki Koppigenstrasse 13 adresindedir. İş yerinde yapılmasa da BT, tasarım, çeviri veya danışmanlık için talep gönderebilirsiniz. Form talebinizle açılır. Sağlayıcılar diğer taleplerle aynı kurallarla eşleştirilir: alan, ülke ve bölge.", itTitle: "BT ve yazılım", itText: "Uzaktan sunulabilen web siteleri, destek, otomasyon ve yazılım işleri.", designTitle: "Tasarım", designText: "Konumdan bağımsız görsel tasarım, marka ve dijital medya.", translateTitle: "Çeviri", translateText: "Şirketler ve bireyler için yazılı ve uzman çeviri.", consultTitle: "Danışmanlık", consultText: "Video, telefon veya belge ile yapılabilecek uzman danışmanlık.", openForm: "Bu ihtiyaçla talep" },
    nl: { title: "Remote diensten wereldwijd", lead: "ROVGO. is gevestigd in Zwitserland, aan de Koppigenstrasse 13 in 3427 Utzenstorf. U kunt een aanvraag sturen voor IT, design, vertaling of advies, ook als het werk niet ter plaatse gebeurt. Het formulier opent met uw aanvraag. Aanbieders worden gekoppeld met dezelfde regels als bij elke andere aanvraag: vakgebied, land en regio.", itTitle: "IT en software", itText: "Websites, support, automatisering en softwarewerk dat remote geleverd kan worden.", designTitle: "Design", designText: "Visueel ontwerp, merkwerk en digitale media, onafhankelijk van de plaats.", translateTitle: "Vertaling", translateText: "Schriftelijke en vakvertaling voor bedrijven en particulieren.", consultTitle: "Advies", consultText: "Vakadvies via video, telefoon of document.", openForm: "Aanvraag met deze behoefte" },
    pl: { title: "Usługi zdalne na całym świecie", lead: "ROVGO. ma siedzibę w Szwajcarii, przy Koppigenstrasse 13 w 3427 Utzenstorf. Można wysłać zapytanie o IT, projektowanie, tłumaczenie lub doradztwo, nawet gdy praca nie odbywa się na miejscu. Formularz otwiera się z Państwa zapytaniem. Wykonawcy są dobierani według tych samych zasad co przy każdym innym zapytaniu: dziedzina, kraj i region.", itTitle: "IT i oprogramowanie", itText: "Strony, wsparcie, automatyzacja i prace programistyczne możliwe do wykonania zdalnie.", designTitle: "Design", designText: "Projektowanie wizualne, marka i media cyfrowe niezależnie od miejsca.", translateTitle: "Tłumaczenie", translateText: "Tłumaczenie pisemne i specjalistyczne dla firm i osób prywatnych.", consultTitle: "Doradztwo", consultText: "Doradztwo specjalistyczne przez wideo, telefon lub dokument.", openForm: "Zapytanie z tą potrzebą" },
    ru: { title: "Удалённые услуги по всему миру", lead: "ROVGO. находится в Швейцарии, Koppigenstrasse 13, 3427 Utzenstorf. Можно отправить заявку на ИТ, дизайн, перевод или консультацию, даже если работа выполняется не на месте. Форма открывается с вашей заявкой. Исполнители подбираются по тем же правилам, что и для любой другой заявки: сфера, страна и регион.", itTitle: "ИТ и программное обеспечение", itText: "Сайты, поддержка, автоматизация и программная работа, которую можно выполнить удалённо.", designTitle: "Дизайн", designText: "Визуальный дизайн, бренд и цифровые медиа независимо от места.", translateTitle: "Перевод", translateText: "Письменный и специальный перевод для компаний и частных клиентов.", consultTitle: "Консультации", consultText: "Специализированные консультации по видео, телефону или документу.", openForm: "Заявка с этой потребностью" },
    uk: { title: "Віддалені послуги в усьому світі", lead: "ROVGO. розташована у Швейцарії, Koppigenstrasse 13, 3427 Utzenstorf. Можна надіслати запит щодо ІТ, дизайну, перекладу чи консультації, навіть якщо робота виконується не на місці. Форма відкривається з вашим запитом. Виконавців добирають за тими самими правилами, що й для будь-якого іншого запиту: сфера, країна і регіон.", itTitle: "ІТ і програмне забезпечення", itText: "Сайти, підтримка, автоматизація та програмна робота, яку можна виконати віддалено.", designTitle: "Дизайн", designText: "Візуальний дизайн, бренд і цифрові медіа незалежно від місця.", translateTitle: "Переклад", translateText: "Письмовий і фаховий переклад для компаній і приватних клієнтів.", consultTitle: "Консультації", consultText: "Фахові консультації через відео, телефон або документ.", openForm: "Запит із цією потребою" },
    zh: { title: "全球远程服务", lead: "ROVGO. 位于瑞士 3427 Utzenstorf 的 Koppigenstrasse 13。即使工作不在现场完成，您也可以提交信息技术、设计、翻译或咨询的需求。表单会带上您的需求打开。服务方按与其他需求相同的规则匹配：领域、国家和地区。", itTitle: "信息技术与软件", itText: "可远程交付的网站、支持、自动化和软件工作。", designTitle: "设计", designText: "不受地点限制的视觉设计、品牌和数字媒体。", translateTitle: "翻译", translateText: "面向企业和个人的书面与专业翻译。", consultTitle: "咨询", consultText: "可通过视频、电话或文件进行的专业咨询。", openForm: "按此需求提交申请" },
    ja: { title: "世界向けリモートサービス", lead: "ROVGO. はスイス、3427 Utzenstorf の Koppigenstrasse 13 にあります。作業が現地で行われない場合でも、IT、デザイン、翻訳、コンサルティングの依頼を送れます。フォームは依頼内容とともに開きます。提供者は他の依頼と同じ規則で照合されます。分野、国、地域です。", itTitle: "ITとソフトウェア", itText: "遠隔で提供できるウェブサイト、サポート、自動化、ソフトウェア作業。", designTitle: "デザイン", designText: "場所に依存しないビジュアルデザイン、ブランド、デジタルメディア。", translateTitle: "翻訳", translateText: "企業と個人向けの文書翻訳と専門翻訳。", consultTitle: "コンサルティング", consultText: "ビデオ、電話、文書で行える専門的な助言。", openForm: "この内容で依頼" },
    ko: { title: "전 세계 원격 서비스", lead: "ROVGO.는 스위스 3427 Utzenstorf의 Koppigenstrasse 13에 있습니다. 작업이 현장에서 이루어지지 않아도 IT, 디자인, 번역, 컨설팅 요청을 보낼 수 있습니다. 양식은 요청 내용과 함께 열립니다. 제공자는 다른 요청과 같은 기준으로 연결됩니다. 분야, 국가, 지역입니다.", itTitle: "IT 및 소프트웨어", itText: "원격으로 제공할 수 있는 웹사이트, 지원, 자동화, 소프트웨어 작업.", designTitle: "디자인", designText: "장소와 관계없는 시각 디자인, 브랜드, 디지털 미디어.", translateTitle: "번역", translateText: "기업과 개인을 위한 문서 및 전문 번역.", consultTitle: "컨설팅", consultText: "화상, 전화 또는 문서로 진행할 수 있는 전문 상담.", openForm: "이 내용으로 요청" },
    hi: { title: "दुनिया भर में रिमोट सेवाएँ", lead: "ROVGO. स्विट्ज़रलैंड में, 3427 Utzenstorf के Koppigenstrasse 13 पर स्थित है। काम स्थल पर न होने पर भी आप आईटी, डिज़ाइन, अनुवाद या परामर्श का अनुरोध भेज सकते हैं। फ़ॉर्म आपके अनुरोध के साथ खुलता है। प्रदाताओं का मिलान किसी भी अन्य अनुरोध जैसे नियमों से होता है: क्षेत्र, देश और इलाका।", itTitle: "आईटी और सॉफ़्टवेयर", itText: "वेबसाइट, सहायता, स्वचालन और सॉफ़्टवेयर कार्य जो दूर से दिए जा सकते हैं।", designTitle: "डिज़ाइन", designText: "स्थान से स्वतंत्र दृश्य डिज़ाइन, ब्रांड और डिजिटल मीडिया।", translateTitle: "अनुवाद", translateText: "कंपनियों और व्यक्तियों के लिए लिखित और विशेषज्ञ अनुवाद।", consultTitle: "परामर्श", consultText: "वीडियो, फ़ोन या दस्तावेज़ से होने वाली विशेषज्ञ सलाह।", openForm: "इस आवश्यकता के साथ अनुरोध" },
    sv: { title: "Fjärrtjänster världen över", lead: "ROVGO. finns i Schweiz, på Koppigenstrasse 13 i 3427 Utzenstorf. Du kan skicka en förfrågan om IT, design, översättning eller rådgivning även när arbetet inte sker på plats. Formuläret öppnas med din förfrågan. Utförare matchas med samma regler som för varje annan förfrågan: område, land och region.", itTitle: "IT och programvara", itText: "Webbplatser, support, automation och programvaruarbete som kan levereras på distans.", designTitle: "Design", designText: "Visuell formgivning, varumärke och digitala medier oberoende av plats.", translateTitle: "Översättning", translateText: "Skriftlig och fackmässig översättning för företag och privatpersoner.", consultTitle: "Rådgivning", consultText: "Fackrådgivning via video, telefon eller dokument.", openForm: "Förfrågan med detta behov" },
    el: { title: "Απομακρυσμένες υπηρεσίες παγκοσμίως", lead: "Η ROVGO. εδρεύει στην Ελβετία, στην Koppigenstrasse 13 στο 3427 Utzenstorf. Μπορείτε να στείλετε αίτημα για πληροφορική, σχεδιασμό, μετάφραση ή συμβουλευτική ακόμη και όταν η εργασία δεν γίνεται επιτόπου. Η φόρμα ανοίγει με το αίτημά σας. Οι πάροχοι αντιστοιχίζονται με τους ίδιους κανόνες όπως σε κάθε άλλο αίτημα: τομέας, χώρα και περιοχή.", itTitle: "Πληροφορική και λογισμικό", itText: "Ιστότοποι, υποστήριξη, αυτοματοποίηση και εργασία λογισμικού που μπορεί να παραδοθεί εξ αποστάσεως.", designTitle: "Σχεδιασμός", designText: "Οπτικός σχεδιασμός, μάρκα και ψηφιακά μέσα, ανεξάρτητα από τον τόπο.", translateTitle: "Μετάφραση", translateText: "Γραπτή και εξειδικευμένη μετάφραση για εταιρείες και ιδιώτες.", consultTitle: "Συμβουλευτική", consultText: "Εξειδικευμένη συμβουλή μέσω βίντεο, τηλεφώνου ή εγγράφου.", openForm: "Αίτημα με αυτή την ανάγκη" },
    sq: { title: "Shërbime në distancë në mbarë botën", lead: "ROVGO. ndodhet në Zvicër, në Koppigenstrasse 13 në 3427 Utzenstorf. Mund të dërgoni një kërkesë për IT, dizajn, përkthim ose këshillim edhe kur puna nuk kryhet në vend. Formulari hapet me kërkesën tuaj. Ofruesit përputhen me të njëjtat rregulla si për çdo kërkesë tjetër: fusha, vendi dhe rajoni.", itTitle: "IT dhe softuer", itText: "Faqe interneti, mbështetje, automatizim dhe punë softuerike që mund të ofrohen në distancë.", designTitle: "Dizajn", designText: "Dizajn vizual, markë dhe media digjitale, pavarësisht vendit.", translateTitle: "Përkthim", translateText: "Përkthim i shkruar dhe profesional për kompani dhe individë.", consultTitle: "Këshillim", consultText: "Këshillim profesional me video, telefon ose dokument.", openForm: "Kërkesë me këtë nevojë" },
    id: { title: "Layanan jarak jauh di seluruh dunia", lead: "ROVGO. berkantor di Swiss, di Koppigenstrasse 13, 3427 Utzenstorf. Anda dapat mengirim permintaan untuk TI, desain, terjemahan, atau konsultasi meskipun pekerjaan tidak dilakukan di lokasi. Formulir terbuka bersama permintaan Anda. Penyedia dicocokkan dengan aturan yang sama seperti permintaan lain: bidang, negara, dan wilayah.", itTitle: "TI dan perangkat lunak", itText: "Situs web, dukungan, otomatisasi, dan pekerjaan perangkat lunak yang dapat dikerjakan dari jarak jauh.", designTitle: "Desain", designText: "Desain visual, merek, dan media digital tanpa terikat lokasi.", translateTitle: "Terjemahan", translateText: "Terjemahan tertulis dan khusus untuk perusahaan dan perorangan.", consultTitle: "Konsultasi", consultText: "Saran ahli melalui video, telepon, atau dokumen.", openForm: "Permintaan dengan kebutuhan ini" }
  };

  var LANGS = Object.keys(COPY);

  function readLang() {
    var params = new URLSearchParams(location.search);
    var fromQuery = String(params.get("lang") || "").toLowerCase();
    if (COPY[fromQuery]) return fromQuery;
    try {
      var stored = String(localStorage.getItem("rovgo_lang") || "").toLowerCase();
      if (COPY[stored]) return stored;
    } catch (err) {}
    return "de";
  }

  function apply(lang) {
    var pack = COPY[lang] || COPY.de;
    document.documentElement.lang = lang === "de" ? "de-CH" : lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach(function (node) {
      var key = node.getAttribute("data-i18n");
      if (pack[key]) node.textContent = pack[key];
    });
    document.querySelectorAll("#remoteLangBar button[data-lang]").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-lang") === lang);
    });
    try { localStorage.setItem("rovgo_lang", lang); } catch (err) {}
  }

  document.getElementById("remoteLangBar").addEventListener("click", function (event) {
    var btn = event.target.closest("button[data-lang]");
    if (!btn) return;
    apply(btn.getAttribute("data-lang"));
  });
  var more = document.getElementById("remoteMoreLangBtn");
  var popup = document.getElementById("remoteLangPopup");
  if (more && popup) {
    more.addEventListener("click", function () {
      popup.hidden = !popup.hidden;
    });
  }
  function styleLeadBrand() {
    document.querySelectorAll(".remote-lead").forEach(function (lead) {
      var text = lead.textContent || "";
      if (text.indexOf("ROVGO.") === -1 || lead.querySelector(".rovgo-brand-text")) return;
      var parts = text.split(/ROVGO\.+/);
      lead.textContent = "";
      parts.forEach(function (part, index) {
        if (index > 0) {
          var brand = document.createElement("span");
          brand.className = "rovgo-brand rovgo-brand-text";
          brand.setAttribute("dir", "ltr");
          brand.appendChild(document.createTextNode("ROVGO"));
          var square = document.createElement("span");
          square.className = "rovgo-square";
          square.setAttribute("aria-hidden", "true");
          brand.appendChild(square);
          lead.appendChild(brand);
        }
        var chunk = index === 0 ? part : part.replace(/^\.+/, "");
        if (chunk) lead.appendChild(document.createTextNode(chunk));
      });
    });
  }
  var originalApply = apply;
  apply = function (lang) {
    originalApply(lang);
    styleLeadBrand();
  };
  apply(readLang());
  if (LANGS.length !== 20) return;
})();
