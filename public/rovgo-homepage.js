    /*
     * ROVGO public configuration
     * Paste the live values below. Empty values fall back safely:
     * - Firebase: localStorage order storage/tracking on the same device
     * - Web3Forms: request is stored, email notification is skipped
     * - Stripe/TWINT: Partner-werden opens the payment/contact modal
     * Optional Vite/host injection: window.ROVGO_ENV = { VITE_FIREBASE_DATABASE_URL, VITE_WEB3FORMS_ACCESS_KEY, VITE_STRIPE_PAYMENT_LINK }
     */
    const ROVGO_CONFIG = {
      firebaseDatabaseUrl: "",
      web3formsAccessKey: "f036c348-c42e-4b03-a6ee-b936825f26ad",
      stripePaymentLink: "", // Optional legacy fallback if a single live Stripe link is used
      // Three live Stripe Payment Links. Empty slots fall back to stripePaymentLink, then mailto.
      stripeLinks: {
        tier1_29chf: "https://buy.stripe.com/00w7sKdmP117eaB5HJ9R601", // Tier 1 (29 CHF/Monat): CH, LI, US, NO, DE, AT, FR, UK, etc.
        tier2_14chf: "https://buy.stripe.com/9B6eVc2IbcJP4A17PR9R602", // Tier 2 (14 CHF/Monat): IT, ES, PT, PL, TR, SA, BR, MX, KR, etc.
        tier3_7chf: "https://buy.stripe.com/fZucN4fuX1172rT4DF9R603"   // Tier 3 (7 CHF/Monat): EG, MA, IN, PK, ID, UA, NG, etc.
      },
      adminEmail: "info@rovgo.ch",
      orderStart: 10001,
      indexNowKey: "cacfd2a5091778bde712875d6f581230",
      swissIban: "CH11 8080 8006 7340 0966 3",
      creditorName: "ROVGO, 3427 Utzenstorf, Bern",
      legalInfo: {
        companyName: "ROVGO",
        ownerName: "ROVGO Ahmed, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz",
        uidNumber: "Einzelunternehmen",
        address: "Koppigenstrasse 13, 3427 Utzenstorf, Kanton Bern, Schweiz",
        email: "info@rovgo.ch"
      }
    };

    const suggestionsPool = ["Klempner","Elektriker","Schreiner","Maler","Gärtner","Reinigung","Umzug","IT-Support","Architekt","Friseur","Restaurant","Zahnarzt","Dachdecker","Sanitär"];

    const AI_SECTOR_KEYWORDS = {
      A: ["landwirt","bauer","bauernhof","ackerbau","forst","förster","fischerei","fischer","gärtner","gartenbau","farm","farmer","agricultur","forestry","fishing","fisher","gardener","agriculteur","ferme","pêche","agricoltore","agricoltura","pesca","agricultor","granja","pesca","مزارع","زراعة","غابات","صيد","çiftçi","tarım","rolnik","фермер","农业","農家","농장","किसान","boer","αγρότης","fermer","petani"],
      B: ["bergbau","steinbruch","mine","mining","quarry","rohstoff","mineral","mineur","miniera","minería","منجم","تعدين","madencilik","kopalnia","шахта","采矿","鉱山","광산","खान","mijnbouw","ορυχείο","minierë","tambang"],
      C: ["produktion","herstellung","fabrik","industrie","schreiner","tischler","metallbau","manufactur","factory","production","workshop","carpenter","usine","menuisier","fabbrica","falegname","fábrica","carpintero","مصنع","نجار","fabrika","marangoz","fabryka","stolarz","завод","工厂","工場","공장","कारखाना","fabriek","εργοστάσιο","fabrikë","pabrik"],
      D: ["energie","strom","elektrizität","gasversorgung","fernwärme","solar","photovoltaik","energy","electricity","power supply","heating","énergie","électricité","energia","elettricità","energía","electricidad","طاقة","كهرباء","enerji","elektrik","energia","elektryczność","энергия","能源","電力","에너지","ऊर्जा","energie","ενέργεια","energji","energi"],
      E: ["wasserversorgung","abwasser","kläranlage","entsorgung","recycling","kehricht","müll","water supply","wastewater","sewage","recycling","waste","eau potable","assainissement","déchets","acqua","rifiuti","agua","residuos","مياه","صرف","نفايات","su","atık","woda","odpady","вода","отходы","供水","垃圾","水道","폐기물","जल","पानी","water","νερό","ujë","air","limbah"],
      F: ["klempner","sanitär","sanitaer","installateur","elektriker","dachdecker","maurer","maler","gipser","plattenleger","heizung","bau","umbau","renovation","architekt","plumber","plumbing","electrician","roofer","mason","painter","construction","builder","renovation","architect","plombier","électricien","couvreur","maçon","peintre","construction","idraulico","elettricista","muratore","imbianchino","edilizia","fontanero","electricista","albañil","pintor","construcción","سباك","كهربائي","بناء","دهان","معماري","tesisatçı","elektrikçi","inşaat","hidraulik","elektryk","budowa","сантехник","электрик","строитель","水管","电工","建筑","配管","電気","建設","배관","전기","건설","प्लंबर","इलेक्ट्रीशियन","निर्माण","loodgieter","elektricien","bouw","υδραυλικός","ηλεκτρολόγος","κατασκευή","hidraulik","elektricist","ndërtim","tukang ledeng","listrik","konstruksi"],
      G: ["handel","laden","shop","einzelhandel","grosshandel","verkauf","einkauf","retail","wholesale","store","commerce","magasin","commercio","negozio","comercio","tienda","تجارة","متجر","ticaret","mağaza","handel","sklep","торговля","магазин","零售","商店","小売","소매","दुकान","winkel","κατάστημα","dyqan","toko"],
      H: ["transport","umzug","zügel","logistik","lager","kurier","taxi","spedition","moving","relocation","logistics","warehouse","courier","déménagement","transport","trasloco","logistica","mudanza","transporte","نقل","شحن","تخزين","nakliyat","taşıma","przeprowadzka","transport","переезд","логистика","搬家","物流","引っ越し","이사","परिवहन","verhuizing","μετακόμιση","zhvendosje","pindahan"],
      I: ["restaurant","hotel","gastronomie","café","cafe","catering","koch","bäcker","gasthaus","hospitality","chef","baker","hôtel","restauration","ristorante","albergo","restaurante","hotel","مطعم","فندق","طباخ","restoran","otel","restauracja","ресторан","отель","餐厅","酒店","レストラン","호텔","रेस्तरां","restaurant","εστιατόριο","restorant","restoran"],
      J: ["verlag","medien","journalist","film","video","radio","podcast","content","publishing","media","journalist","édition","médias","editoria","media","editorial","medios","إعلام","نشر","medya","yayın","media","wydawnictwo","медиа","издательство","媒体","出版","メディア","미디어","मीडिया","media","μέσα","media","media"],
      K: ["software","informatik","it-support","itsupport","webdesign","website","app","programmier","cyber","telekom","cloud","developer","programming","it support","web design","informatique","logiciel","informatica","software","informática","برمج","تقنية","موقع","yazılım","bilişim","oprogramowanie","informatyka","программ","сайт","软件","网站","ソフトウェア","소프트웨어","सॉफ्टवेयर","software","λογισμικό","softuer","perangkat lunak"],
      L: ["bank","versicherung","finanz","buchhaltung","steuer","kredit","hypothek","insurance","finance","accounting","tax","bank","assurance","comptabilité","assicurazione","contabilità","seguro","contabilidad","تأمين","مالية","محاسبة","sigorta","finans","muhasebe","ubezpieczenie","finanse","страхование","финансы","保险","金融","保険","保険","보험","बीमा","verzekering","ασφάλεια","sigurim","asuransi"],
      M: ["immobilie","wohnung","miete","vermietung","makler","hausverwaltung","liegenschaft","real estate","apartment","rent","landlord","property","immobilier","appartement","location","immobiliare","appartamento","affitto","inmobiliaria","piso","alquiler","عقار","شقة","إيجار","emlak","kira","nieruchomość","mieszkanie","недвижимость","квартира","房产","公寓","不動産","부동산","संपत्ति","vastgoed","ακίνητα","patundshmëri","properti"],
      N: ["beratung","ingenieur","anwalt","übersetzer","forschung","labor","consulting","engineer","lawyer","translator","research","conseil","ingénieur","avocat","consulenza","ingegnere","avvocato","consultoría","ingeniero","abogado","استشار","مهندس","محام","danışmanlık","mühendis","doradztwo","inżynier","консалтинг","инженер","咨询","工程师","コンサル","컨설팅","परामर्श","advies","σύμβουλος","këshillim","konsultan"],
      O: ["reinigung","sicherheit","personalverleih","facility","reinigungsfirma","cleaning","security","staffing","facility","nettoyage","sécurité","pulizia","sicurezza","limpieza","seguridad","تنظيف","حراسة","temizlik","güvenlik","sprzątanie","ochrona","уборка","охрана","清洁","安保","清掃","청소","सफाई","schoonmaak","καθαρισμός","pastrim","kebersihan"],
      P: ["verwaltung","behörde","gemeinde","sozialversicherung","public administration","government","municipality","administration","commune","amministrazione","comune","administración","ayuntamiento","إدارة","بلدية","kamu","belediye","administracja","gmina","администрация","行政","行政","행정","प्रशासन","overheid","διοίκηση","administratë","administrasi"],
      Q: ["schule","unterricht","nachhilfe","lehrer","kurs","ausbildung","tutor","education","school","teacher","course","training","école","cours","professeur","scuola","corso","insegnante","escuela","curso","profesor","تعليم","مدرسة","مدرس","eğitim","okul","öğretmen","edukacja","szkoła","образование","школа","教育","学校","教育","교육","शिक्षा","onderwijs","εκπαίδευση","arsim","pendidikan"],
      R: ["arzt","zahnarzt","pflege","therapie","apotheke","spital","gesundheit","physio","doctor","dentist","nurse","therapy","pharmacy","health","médecin","dentiste","soins","medico","dentista","salute","médico","dentista","salud","طبيب","أسنان","صحة","doktor","diş","sağlık","lekarz","dentysta","zdrowie","врач","стоматолог","здоровье","医生","牙医","医者","치과","चिकित्सक","arts","tandarts","γιατρός","mjek","dokter"],
      S: ["kunst","sport","musik","fitness","museum","theater","trainer","art","sport","music","fitness","coach","culture","art","sport","musique","arte","sport","musica","arte","deporte","música","فن","رياضة","موسيقى","sanat","spor","müzik","sztuka","sport","muzyka","искусство","спорт","艺术","体育","芸術","スポーツ","예술","कला","खेल","kunst","sport","τέχνη","αθλητισμός","art","sport","seni","olahraga"],
      T: ["coiffeur","friseur","kosmetik","wäscherei","reparatur","schneider","bestattung","hairdresser","barber","laundry","repair","tailor","funeral","coiffeur","blanchisserie","réparation","parrucchiere","lavanderia","riparazione","peluquería","lavandería","reparación","حلاق","غسيل","إصلاح","kuaför","çamaşır","tamir","fryzjer","pralnia","naprawa","парикмахер","химчистка","ремонт","理发","洗衣","美容","미용","नाई","kapper","κομμωτήριο","parukier","salon"],
      U: ["haushaltshilfe","hauspersonal","nanny","babysitter","putzfrau","haushälterin","household","nanny","babysitter","housekeeper","aide ménagère","nounou","collaboratrice domestica","baby-sitter","empleada de hogar","niñera","مدبرة","مربية","خادمة","ev yardımcısı","bakıcı","pomoc domowa","niania","домработница","няня","家政","保姆","家政","가사","घरेलू","huishoudhulp","οικιακή βοηθός","ndihmëse shtëpie","asisten rumah"],
      V: ["botschaft","uno","internationale organisation","diplomat","embassy","united nations","international organisation","diplomat","ambassade","onu","ambasciata","onu","embajada","onu","سفارة","أمم متحدة","büyükelçilik","bm","ambasada","onz","посольство","оон","大使馆","联合国","大使館","国連","대사관","유엔","दूतावास","ambassade","πρεσβεία","ambasada","kedutaan"]
    };

    const AI_SECTOR_KEYWORDS_V3 = {
      A: ["gärtner","gaertner","garten","landschaftsgärtner","landschaftsgaertner","bauernhof","agricultura","jardinero","بستاني","حديقة","مزرعة"],
      B: ["kieswerk","steinbruch","quarry","محجر"],
      C: ["schreiner","schreinerei","tischler","metallbauer","schlosser","schmied","werkstatt","carpenter","joiner","blacksmith","welder","menuisier","serrurier","falegname","fabbro","carpintero","herrero","نجار","حداد","ورشة","marangoz","demirci","stolarz","ślusarz","столяр","плотник","木工","铁匠","大工","목수","बढ़ई","timmerman","ξυλουργός","marangoz","tukang kayu"],
      D: ["photovoltaik","wärmepumpe","waermepumpe","elektrizitätswerk","solar","طاقة شمسية"],
      E: ["kläranlage","kehricht","entsorgung","recycling","صرف صحي"],
      F: ["handwerk","handwerker","sanitär","sanitaer","sanitaerinstallateur","maler","gipser","plattenleger","dachdecker","maurer","heizung","klima","klimaanlage","elektriker","klempner","installateur","umbau","renovation","bauunternehmer","plumber","electrician","painter","hvac","air conditioning","contractor","artisan","plombier","électricien","peintre","chauffagiste","idraulico","elettricista","imbianchino","fontanero","electricista","pintor","سباك","كهربائي","مقاول","دهان","تكييف","سباكة","كهرباء منزلية","tesisatçı","boyacı","klima","loodgieter","schilder","υδραυλικός","ελαιοχρωματιστής","hidraulik","bojaxhi","tukang cat","ac"],
      G: ["einzelhandel","grosshandel","laden","shop","einkaufen","تجارة","تسوق"],
      H: ["zügeln","zuegeln","züglete","umzug","umzugsfirma","transport","spedition","kurier","möbeltransport","moving","relocation","haulage","shipping","freight","déménagement","trasloco","mudanza","نقل عفش","نقل اثاث","شحن","عفش","نقل","nakliyat","przeprowadzka","переезд","搬家","引っ越し","이사","स्थानांतरण","verhuizing","μετακόμιση","zhvendosje","pindahan","سفر"],
      I: ["hotel","restaurant","catering","gasthaus","übernachtung","uebernachtung","فندق","مطعم","ضيافة","سفر","سياحة"],
      J: ["verlag","medien","podcast","video","تصميم محتوى"],
      K: ["it","software","webdesign","website","webseite","app","anwendung","programmier","informatik","homepage","online shop","web design","developer","موقع","تطبيق","برمجة","تصميم مواقع","تصميم","yazılım","site","sito","sitio","сайт","网站","アプリ","앱","वेबसाइट"],
      L: ["treuhand","steuerberater","buchhaltung","versicherung","krankenkasse","bank","finanz","steuer","accountant","tax advisor","insurance","fiduciaire","comptable","commercialista","contable","محاسب","تأمين","محاسبة","ضرائب","mali müşavir","księgowy","бухгалтер","会计","会計士","회계사","लेखाकार","boekhouder","λογιστής","kontabilist","akuntan"],
      M: ["immobilien","immobilie","wohnung","miete","makler","liegenschaft","apartment","flat","real estate","logement","appartamento","piso","شقة","عقار","سكن","إيجار","emlak","mieszkanie","квартира","房产","不動産","부동산","मकान","woning","διαμέρισμα","banesë","apartemen"],
      N: ["anwalt","anwältin","rechtsanwalt","jurist","recht","übersetzer","übersetzung","dolmetscher","beratung","marketing","ingenieur","lawyer","attorney","legal","translator","translation","consulting","avocat","traducteur","avvocato","traduttore","abogado","traductor","محامي","محاماة","ترجمة","مترجم","استشارة","تسويق","avukat","çeviri","advocaat","δικηγόρος","avokat","pengacara","penerjemah"],
      O: ["reinigung","putzen","putzfirma","reinigungsfirma","wohnungsreinigung","facility","cleaning","janitor","nettoyage","pulizia","limpieza","تنظيف","شركة تنظيف","temizlik","sprzątanie","уборка","清洁","清掃","청소","सफाई","schoonmaak","καθαρισμός","pastrim","kebersihan"],
      P: ["gemeinde","behörde","verwaltung","sozialversicherung"],
      Q: ["lehrer","nachhilfe","unterricht","schule","kurs","tutor","teacher","tutoring","professeur","insegnante","profesor","مدرس","معلم","دروس","تعليم","öğretmen","nauczyciel","учитель","老师","教師","교사","शिक्षक","leraar","δάσκαλος","mësues","guru"],
      R: ["arzt","ärztin","doktor","zahnarzt","pflege","therapie","apotheke","spital","gesundheit","krankenhaus","doctor","physician","dentist","clinic","médecin","medico","médico","دكتور","طبيب","عيادة","مستشفى","صحة","doktor","lekarz","врач","医生","医者","의사","डॉक्टर","arts","γιατρός","mjek","dokter"],
      S: ["kunst","sport","fitness","musik","theater","تصميم فني"],
      T: ["coiffeur","friseur","garage","autowerkstatt","reparatur","kosmetik","wäscherei","hairdresser","barber","car repair","mechanic","coiffeur","parrucchiere","peluquería","حلاق","كوافير","تصليح سيارات","عربية","سيارة","kuaför","fryzjer","парикмахер","理发","美容室","미용실","नाई","kapper","κομμωτήριο","parukier","salon"],
      U: ["haushaltshilfe","putzfrau","nanny","babysitter","hauspersonal","مدبرة منزل"],
      V: ["botschaft","uno","embassy","سفارة"]
    };

    const SECTOR_PARAM_ALIASES = {
      a: "A", agriculture: "A", landwirtschaft: "A", farming: "A", fischerei: "A",
      b: "B", mining: "B", bergbau: "B",
      c: "C", manufacturing: "C", industrie: "C", schreiner: "C", carpenter: "C", produktion: "C",
      d: "D", energie: "D", energy: "D", solar: "D",
      e: "E", wasser: "E", waste: "E", recycling: "E",
      f: "F", bau: "F", handwerk: "F", construction: "F", building: "F", sanitär: "F", sanitaer: "F", plumber: "F",
      g: "G", handel: "G", trade: "G", retail: "G",
      h: "H", umzug: "H", transport: "H", moving: "H", logistics: "H", zügeln: "H", zuegeln: "H",
      i: "I", hotel: "I", gastro: "I", restaurant: "I", hospitality: "I", gastgewerbe: "I",
      j: "J", medien: "J", media: "J", publishing: "J",
      k: "K", it: "K", software: "K", webdesign: "K", website: "K", informatik: "K",
      l: "L", finanz: "L", finance: "L", versicherung: "L", insurance: "L", treuhand: "L",
      m: "M", immobilien: "M", immobilie: "M", realestate: "M", "real-estate": "M", housing: "M",
      n: "N", recht: "N", legal: "N", anwalt: "N", lawyer: "N", beratung: "N", consulting: "N", translation: "N",
      o: "O", reinigung: "O", cleaning: "O", facility: "O",
      p: "P", verwaltung: "P", government: "P", administration: "P",
      q: "Q", bildung: "Q", education: "Q", schule: "Q", teaching: "Q",
      r: "R", gesundheit: "R", health: "R", arzt: "R", doctor: "R", medizin: "R",
      s: "S", kunst: "S", sport: "S", arts: "S",
      t: "T", coiffeur: "T", beauty: "T", reparatur: "T", services: "T",
      u: "U", haushalt: "U", household: "U", nanny: "U",
      v: "V", botschaft: "V", embassy: "V",
      rovgo: "ROVGO", other: "ROVGO", sonstiges: "ROVGO", individuelle: "ROVGO", custom: "ROVGO", otherprojects: "ROVGO"
    };

    const translations = window.ROVGO_I18N || {
      de: {
        title: "Direkt finden. Sofort abschliessen.",
        sub1: "Alle Branchen, Berufe, Services & Projekte — Schweiz & Weltweit.",
        sub2: "Abo ab dem ersten Monat (100 Firmen & 99 Privatpersonen) – danach faires Abo ohne Provision.",
        search: "Was brauchst du? (z. B. Klempner, Schreiner…)",
        searchBtn: "Suchen",
        partner: "Partner werden",
        aiTitle: "ROVGO Ai Agent",
        ai: "Der Agent findet passende Anbieter für dich.",
        aiBtn: "AI-Anfrage starten",
        badge: "0% Provision im Abo oder 5% pro Auftrag ohne Abo • nDSG-konform • AI-Powered",
        faqTitle: "Häufige Fragen",
        faq1q: "Wie funktioniert ROVGO?",
        faq1a: "Anfrage stellen → Angebote vergleichen → Fair abschließen. 0% Provision im Abo oder 5% pro Auftrag ohne Abo.",
        faq2q: "Was kostet es?",
        faq2a: "Anfragen stellen ist für Auftraggeber kostenlos. Anbieter wählen ein Abo oder 5% pro Auftrag ohne Abo.",
        faq3q: "Ist es nDSG-konform?",
        faq3a: "Ja. Schweizer Datenschutzstandards.",
        secureTitle: "Weltweit & sicher abschliessen",
        payCh: "Schweiz: Sofort zahlen mit TWINT (CHF).",
        payInt: "International: Visa, Mastercard, Amex, Apple Pay & Google Pay.",
        paySecure: "Banken-Sicherheit & 100 % Käuferschutz via Stripe.",
        commissionLine: "0% Provision im Abo oder 5% pro Auftrag ohne Abo",
        companyName: "Firmenname", companyNamePlaceholder: "Firmenname eingeben",
        uid: "UID / Handelsregister", uidPlaceholder: "CHE-123.456.789 oder Handelsregister-Nr.",
        cantonPlaceholder: "Kanton eingeben", regionPlaceholder: "Region / State eingeben",
        searchCountry: "Land suchen", searchDial: "Vorwahl suchen",
        reviewTitle: "Deine Meinung / Partnerschaft", reviewDesc: "Hilf uns, ROVGO besser zu machen.",
        reviewRating: "Bewertung", reviewFeedback: "Dein Feedback oder Idee",
        reviewPlaceholder: "Was können wir verbessern?", reviewThanks: "Danke! Deine Meinung stärkt die Partnerschaft.",
        reviewOrderLabel: "Auftragsnummer (optional)", reviewOrderPlaceholder: "10001", reviewVerifiedBadge: "✓ Verifizierter Abschluss",
        trackPlaceholder: "10001",
        herzensTitle: "ROVGO Herzensprojekt für Familien",
        herzensDesc: "Kontaktieren Sie uns vertraulich mit Fragen zu Familienunterstützung.",
        name: "Name", email: "E-Mail", phone: "Telefon (erforderlich)", message: "Kurze Nachricht", send: "Senden",
        requestTitle: "Anfrage senden", firstFree: "0% Provision im Abo", commissionZero: "0% Provision im Abo oder 5% pro Auftrag ohne Abo",
        descLabel: "Beschreibung der Anfrage / gewünschte Dienstleistung",
        contactMethod: "Bevorzugte Kontaktmethode",
        accountType: "Art des Kontos", selectAccount: "Bitte wählen", private: "Privatperson", company: "Unternehmen",
        country: "Land", canton: "Kanton", region: "Region / State", city: "Stadt", village: "Dorf", street: "Strasse", number: "Nr.",
        sendRequest: "Anfrage senden",
        privacy: "Deine Daten werden gemäß nDSG vertraulich behandelt und nicht an Dritte weitergegeben.",
        trackTitle: "Auftrag verfolgen", trackDesc: "Gib deine Auftragsnummer ein.", trackBtn: "Prüfen",
        startRequest: "Anfrage starten",
        confirmTitle: "Vielen Dank!", confirmText: "Deine Anfrage wurde erfolgreich gesendet.",
        refNumber: "Auftragsnummer", emailSent: "Eine Bestätigungs-E-Mail wurde gesendet.",
        emailError: "Die E-Mail konnte nicht gesendet werden. Bitte versuchen Sie es erneut oder schreiben Sie an info@rovgo.ch.",
        validationTitle: "Bitte prüfen Sie die markierten Felder:",
        validationRequired: "Bitte füllen Sie das Feld «{field}» aus.",
        validationEmail: "Bitte geben Sie eine gültige E-Mail-Adresse im Feld «{field}» ein.",
        validationPhone: "Bitte geben Sie eine gültige Telefonnummer im Feld «{field}» ein.",
        trackChecking: "Prüfung läuft…",
        trackMissing: "Keine Anfrage gefunden.",
        trackNeedNumber: "Bitte geben Sie eine gültige Auftragsnummer ein.",
        statusProcessing: "In Bearbeitung",
        detailStatus: "Status", detailNumber: "Auftragsnummer", detailDate: "Datum",
        detailType: "Typ", detailDesc: "Beschreibung", detailPlace: "Ort",
        aiAnalysisTitle: "Smart-Analyse", aiSummaryLabel: "Zusammenfassung", aiFillForm: "Anfrageformular ausfüllen",
        aiFollowUpQuestion: "Wie schnell brauchst du Unterstützung?", aiTimingUrgent: "Heute dringend", aiTimingWeek: "Diese Woche", aiTimingConsult: "Beratung / Offerte",
        aiAdvisorConfirmed: "Professionelle Anfrage erstellt & im Formular eingetragen", aiComposeSectorLabel: "Sektor", aiComposeRequestLabel: "Anfrage", aiComposeTimingLabel: "Zeitrahmen",
        aiAdvisorChangeHint: "Andere Auswahl antippen, um die Anfrage anzupassen.",
        sectorLabel: "Sektor", selectSector: "Sektor wählen",
        trackCopy: "Nummer kopieren / teilen", trackCopied: "Kopiert",
        trackCopyFail: "Kopieren nicht möglich. Bitte Nummer manuell markieren.",
        trackTimelineTitle: "Auftragsstatus", trackStepReceived: "Eingegangen",
        trackStepMatching: "KI-Matching läuft", trackStepOffers: "Anbieter-Angebote (0% Provision im Abo oder 5% pro Auftrag ohne Abo)",
        trackStepReceivedHint: "Ihre Anfrage ist bei ROVGO eingegangen.",
        trackStepMatchingHint: "Der ROVGO Ai Agent ordnet passende Anbieter zu.",
        trackStepOffersHint: "Als Nächstes folgen Angebote ohne Provision.",
        trackDemoDesc: "Beispielauftrag zur Statusanzeige.",
        aiSummaryLead: "Die Anfrage wurde dem Sektor {sector} zugeordnet.",
        geoPriceMonth: "Ihr Tarif (monatlich kündbar):",
        geoTiersSummary: "Faire Preise nach Land & Kontotyp: Schweiz (Privat CHF 14.90 / Firmen CHF 29.–), EU/Golf/USA (Privat EUR 7.90 / Firmen EUR 14.90), Schwellenländer (Privat USD 3.90 / Firmen USD 7.90), Entwicklungsländer (Privat USD 1.90 / Firmen USD 3.90) – jeweils 0% Provision im Abo oder 5% pro Auftrag ohne Abo.",
        geoFirstFree: "Abo ab dem ersten Monat",
        paymentModalContact: "Schnelle Hilfe & Support (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (nur Nachrichten): +41 79 903 14 99",
        paymentCtaLive: "Zum Bezahlen fortfahren",
        heroGruenderBanner: "",
        planPrivateTitle: "Privat & Nebenerwerb",
        planPrivateSubtitle: "Für Privatpersonen, Freelancer & Alltagshelfer",
        planBusinessTitle: "Firmen & Profis",
        planBusinessSubtitle: "Für eingetragene Firmen, Einzelunternehmen & Handwerker",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Kostenloses Familien-Abo anfragen (100% vertraulich)",
        quickTitle: "Schnell anfragen",
        quickPlaceholder: "Was brauchen Sie? z. B. Reinigung in Bern",
        quickContact: "Telefon oder E-Mail",
        quickSubmit: "Sofort anfragen",
        quickError: "Bitte Anfrage und Telefon oder E-Mail angeben.",
        quickSending: "Anfrage wird gesendet…",
        quickDone: "Danke. Ihre Auftragsnummer:"
      },
      en: {
        title: "Every sector. Every profession.<br>Every project. From A to Z.",
        sub1: "Connect directly. Close fairly – for customers & providers worldwide.",
        sub2: "Fair 4-tier subscription by country and account type. Paid from the first month.",
        search: "What do you need? (e.g. plumber, carpenter…)",
        searchBtn: "Search", partner: "Become a Partner",
        aiTitle: "ROVGO Ai Agent",
        ai: "The agent finds suitable providers for you.", aiBtn: "Start AI Request",
        badge: "0% Commission • nDSG-compliant • AI-Powered",
        faqTitle: "Frequently asked questions",
        faq1q: "How does ROVGO work?",
        faq1a: "Send a request → compare offers → close fairly. 0% commission for subscribers, or 5% per job without a subscription.",
        faq2q: "What does it cost?",
        faq2a: "Submitting a request is free for clients. Providers choose a subscription or 5% per job without a subscription.",
        faq3q: "Is it nDSG-compliant?",
        faq3a: "Yes. Swiss data protection standards.",
        secureTitle: "Close securely worldwide",
        payCh: "Switzerland: pay instantly with TWINT (CHF).",
        payInt: "International: Visa, Mastercard, Amex, Apple Pay & Google Pay.",
        paySecure: "Bank-level security & 100% buyer protection via Stripe.",
        commissionLine: "0% commission for subscribers, or 5% per job without a subscription",
        companyName: "Company name", companyNamePlaceholder: "Enter company name",
        uid: "UID / Commercial register", uidPlaceholder: "CHE-123.456.789 or register number",
        cantonPlaceholder: "Enter canton", regionPlaceholder: "Enter region / state",
        searchCountry: "Search country", searchDial: "Search dial code",
        reviewTitle: "Your opinion / Partnership", reviewDesc: "Help us make ROVGO better.",
        reviewRating: "Rating", reviewFeedback: "Your feedback or idea",
        reviewPlaceholder: "What can we improve?", reviewThanks: "Thank you! Your opinion strengthens the partnership.",
        reviewOrderLabel: "Order number (optional)", reviewOrderPlaceholder: "10001", reviewVerifiedBadge: "✓ Verified Deal",
        trackPlaceholder: "10001",
        herzensTitle: "ROVGO community project for families",
        herzensDesc: "Contact us confidentially with questions about family support.",
        name: "Name", email: "Email", phone: "Phone (required)", message: "Short message", send: "Send",
        requestTitle: "Send Request", firstFree: "0% commission with a subscription", commissionZero: "0% commission for subscribers, or 5% per job without a subscription",
        descLabel: "Request description / desired service",
        contactMethod: "Preferred contact method",
        accountType: "Account type", selectAccount: "Please select", private: "Private", company: "Company",
        country: "Country", canton: "Canton", region: "Region / State", city: "City", village: "Village", street: "Street", number: "No.",
        sendRequest: "Send Request",
        privacy: "Your data is treated confidentially according to nDSG.",
        trackTitle: "Track Order", trackDesc: "Enter your order number.", trackBtn: "Check",
        startRequest: "Start request",
        confirmTitle: "Thank you!", confirmText: "Your request has been successfully submitted.",
        refNumber: "Order number", emailSent: "A confirmation email has been sent.",
        emailError: "The email could not be sent. Please try again or write to info@rovgo.ch.",
        validationTitle: "Please check the highlighted fields:",
        validationRequired: "Please fill in the field “{field}”.",
        validationEmail: "Please enter a valid email address in the field “{field}”.",
        validationPhone: "Please enter a valid phone number in the field “{field}”.",
        trackChecking: "Checking…",
        trackMissing: "No request found.",
        trackNeedNumber: "Please enter a valid order number.",
        statusProcessing: "In progress",
        detailStatus: "Status", detailNumber: "Order number", detailDate: "Date",
        detailType: "Type", detailDesc: "Description", detailPlace: "Place",
        aiAnalysisTitle: "Smart analysis", aiSummaryLabel: "Summary", aiFillForm: "Fill the request form",
        aiFollowUpQuestion: "How soon do you need this?", aiTimingUrgent: "Urgent today", aiTimingWeek: "This week", aiTimingConsult: "Consultation / Quote",
        aiAdvisorConfirmed: "Structured request prepared & filled in the form", aiComposeSectorLabel: "Sector", aiComposeRequestLabel: "Request", aiComposeTimingLabel: "Timing",
        aiAdvisorChangeHint: "Tap another option to update the request.",
        sectorLabel: "Sector", selectSector: "Select a sector",
        trackCopy: "Copy / share number", trackCopied: "Copied",
        trackCopyFail: "Copy failed. Please select the number manually.",
        trackTimelineTitle: "Order status", trackStepReceived: "Received",
        trackStepMatching: "AI matching in progress", trackStepOffers: "Provider offers (0% commission for subscribers, or 5% per job without a subscription)",
        trackStepReceivedHint: "Your request has been received by ROVGO.",
        trackStepMatchingHint: "The ROVGO Ai Agent is matching suitable providers.",
        trackStepOffersHint: "Provider offers without commission come next.",
        trackDemoDesc: "Sample order for the status display.",
        aiSummaryLead: "The request was matched to the sector {sector}.",
        geoPriceMonth: "Your rate (cancel anytime):",
        geoTiersSummary: "Fair pricing by country & account type: Switzerland (Private CHF 14.90 / Business CHF 29.–), EU/Gulf/USA (Private EUR 7.90 / Business EUR 14.90), Emerging Markets (Private USD 3.90 / Business USD 7.90), Developing Markets (Private USD 1.90 / Business USD 3.90) – always 0% commission for subscribers, or 5% per job without a subscription.",
        geoFirstFree: "Subscription from the first month.",
        paymentModalContact: "Fast Help & Support (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (messages only): +41 79 903 14 99",
        paymentCtaLive: "Continue to payment",
        heroGruenderBanner: "",
        planPrivateTitle: "Private & Side-Hustle",
        planPrivateSubtitle: "For individuals, freelancers & everyday helpers",
        planBusinessTitle: "Business & Pros",
        planBusinessSubtitle: "For registered companies, sole proprietors & trades",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Request Free Family Subscription (100% Confidential)"
      },
      ar: {
        title: "كل قطاع. كل مهنة.<br>كل مشروع. من الألف للياء.",
        sub1: "تواصل مباشر. إغلاق عادل – للعملاء والمقدمين في كل العالم.",
        sub2: "اشتراك عادل من 4 مستويات حسب البلد ونوع الحساب. الاشتراك مدفوع من الشهر الأول.",
        search: "إيه اللي محتاجه؟ (مثال: سباك، نجار...)", searchBtn: "بحث", partner: "كن شريكًا",
        aiTitle: "وكيل ROVGO الذكي",
        ai: "الوكيل يلاقي لك المقدمين المناسبين.", aiBtn: "ابدأ طلب الذكاء الاصطناعي",
        badge: "عمولة 0% مع الاشتراك أو 5% على الطلب • متوافق مع nDSG • مدعوم بالذكاء الاصطناعي",
        faqTitle: "أسئلة شائعة",
        faq1q: "إزاي بيشتغل \u2066ROVGO\u2069\u200F؟",
        faq1a: "ابعت طلب → قارن العروض → أقفل بعدل. عمولة 0% مع الاشتراك أو 5% على الطلب.",
        faq2q: "بكام\u200F؟",
        faq2a: "إرسال الطلب مجاني للعملاء. يختار المزوّد اشتراكاً أو 5% لكل صفقة بدون اشتراك.",
        faq3q: "متوافق مع \u2066nDSG\u2069\u200F؟",
        faq3a: "أيوة. معايير حماية البيانات السويسرية.",
        secureTitle: "أقفل بأمان حول العالم",
        payCh: "سويسرا: ادفع فورًا عبر TWINT (CHF).",
        payInt: "دوليًا: Visa وMastercard وAmex وApple Pay وGoogle Pay.",
        paySecure: "أمان مصرفي وحماية كاملة للمشتري عبر Stripe.",
        commissionLine: "0% عمولة للمشتركين، أو 5% لكل صفقة بدون اشتراك",
        companyName: "اسم الشركة", companyNamePlaceholder: "أدخل اسم الشركة",
        uid: "رقم التعريف / السجل التجاري", uidPlaceholder: "CHE-123.456.789 أو رقم السجل",
        cantonPlaceholder: "أدخل الكانتون", regionPlaceholder: "أدخل المنطقة / الولاية",
        searchCountry: "ابحث عن البلد", searchDial: "ابحث عن رمز الاتصال",
        reviewTitle: "رأيك / الشراكة", reviewDesc: "ساعدنا في تحسين ROVGO.",
        reviewRating: "التقييم", reviewFeedback: "ملاحظاتك أو فكرتك",
        reviewPlaceholder: "ما الذي يمكننا تحسينه؟", reviewThanks: "شكرًا! رأيك يعزز الشراكة.",
        reviewOrderLabel: "رقم الطلب (اختياري)", reviewOrderPlaceholder: "10001", reviewVerifiedBadge: "✓ صفقة موثقة",
        trackPlaceholder: "10001",
        herzensTitle: "مبادرة ROVGO للعائلات",
        herzensDesc: "تواصلوا معنا بسرية بشأن استفسارات دعم العائلات.",
        name: "الاسم", email: "البريد الإلكتروني", phone: "رقم الهاتف (إلزامي)", message: "رسالة قصيرة", send: "إرسال",
        requestTitle: "إرسال طلب", firstFree: "0% عمولة مع الاشتراك", commissionZero: "0 % عمولة",
        descLabel: "وصف الطلب / الخدمة المطلوبة",
        contactMethod: "طريقة التواصل المفضلة",
        accountType: "نوع الحساب", selectAccount: "يرجى الاختيار", private: "فرد", company: "شركة",
        country: "البلد", canton: "الكانتون", region: "المنطقة / الولاية", city: "المدينة", village: "القرية", street: "الشارع", number: "رقم المبنى",
        sendRequest: "إرسال طلب",
        privacy: "يتم التعامل مع بياناتك بسرية وفقًا لـ nDSG ولا يتم مشاركتها مع طرف ثالث.",
        trackTitle: "تتبع الطلب", trackDesc: "أدخل رقم الطلب.", trackBtn: "تحقق",
        startRequest: "ابدأ الطلب",
        cat_A: "الزراعة والغابات وصيد الأسماك",
        cat_B: "التعدين واستخراج الأحجار",
        cat_C: "الصناعة التحويلية",
        cat_D: "إمدادات الطاقة",
        cat_E: "إمدادات المياه والصرف الصحي",
        cat_F: "البناء والتشييد",
        cat_G: "التجارة",
        cat_H: "النقل والتخزين",
        cat_I: "الفنادق والمطاعم",
        cat_J: "النشر والإعلام",
        cat_K: "الاتصالات وتكنولوجيا المعلومات",
        cat_L: "الخدمات المالية والتأمين",
        cat_M: "العقارات",
        cat_N: "الخدمات العلمية والتقنية",
        cat_O: "الخدمات الاقتصادية الأخرى",
        cat_P: "الإدارة العامة",
        cat_Q: "التعليم",
        cat_R: "الصحة والخدمات الاجتماعية",
        cat_S: "الفنون والرياضة",
        cat_T: "الخدمات الأخرى",
        cat_U: "الأسر المعيشية",
        cat_V: "المنظمات الدولية",
        confirmTitle: "شكرًا لك!", confirmText: "تم إرسال طلبك بنجاح.",
        refNumber: "رقم الطلب", emailSent: "تم إرسال بريد إلكتروني للتأكيد.",
        emailError: "تعذر إرسال البريد الإلكتروني. يرجى المحاولة مرة أخرى أو الكتابة إلى info@rovgo.ch.",
        validationTitle: "يرجى مراجعة الحقول المحددة:",
        validationRequired: "يرجى تعبئة الحقل «{field}».",
        validationEmail: "يرجى إدخال بريد إلكتروني صالح في الحقل «{field}».",
        validationPhone: "يرجى إدخال رقم هاتف صالح في الحقل «{field}».",
        trackChecking: "جارٍ التحقق…",
        trackMissing: "لم يتم العثور على طلب.",
        trackNeedNumber: "يرجى إدخال رقم طلب صالح.",
        statusProcessing: "قيد المعالجة",
        detailStatus: "الحالة", detailNumber: "رقم الطلب", detailDate: "التاريخ",
        detailType: "النوع", detailDesc: "الوصف", detailPlace: "المكان",
        aiAnalysisTitle: "تحليل ذكي", aiSummaryLabel: "الملخص", aiFillForm: "تعبئة نموذج الطلب",
        aiFollowUpQuestion: "متى تحتاج هذه الخدمة؟", aiTimingUrgent: "عاجل اليوم", aiTimingWeek: "خلال هذا الأسبوع", aiTimingConsult: "استشارة / عرض سعر",
        aiAdvisorConfirmed: "تمت صياغة طلبك وتعبئة النموذج تلقائياً", aiComposeSectorLabel: "القطاع", aiComposeRequestLabel: "الطلب", aiComposeTimingLabel: "الإطار الزمني",
        aiAdvisorChangeHint: "اختر توقيتاً آخر لتحديث الطلب.",
        sectorLabel: "القطاع", selectSector: "اختر القطاع",
        trackCopy: "نسخ / مشاركة الرقم", trackCopied: "تم النسخ",
        trackCopyFail: "تعذر النسخ. يرجى تحديد الرقم يدويًا.",
        trackTimelineTitle: "حالة الطلب", trackStepReceived: "تم الاستلام",
        trackStepMatching: "جاري المطابقة بالذكاء الاصطناعي", trackStepOffers: "بانتظار عروض المزودين بـ عمولة 0% مع الاشتراك أو 5% على الطلب",
        trackStepReceivedHint: "تم استلام طلبك لدى ROVGO.",
        trackStepMatchingHint: "وكيل ROVGO الذكي يطابق المزودين المناسبين.",
        trackStepOffersHint: "بعد ذلك تصل عروض المزودين بدون عمولة.",
        trackDemoDesc: "طلب تجريبي لعرض الحالة.",
        aiSummaryLead: "تم مطابقة الطلب مع القطاع {sector}.",
        geoPriceMonth: "سعرك التفضيلي الثابت ابتداءً من الشهر الرابع (يمكن الإلغاء في أي وقت):",
        geoTiersSummary: "تسعير عادل حسب الدولة ونوع الحساب: سويسرا (أفراد 14.90 CHF / شركات 29.– CHF)، أوروبا والخليج وأمريكا (أفراد 7.90 EUR / شركات 14.90 EUR)، الدول المتوسطة (أفراد 3.90 USD / شركات 7.90 USD)، الدول النامية (أفراد 1.90 USD / شركات 3.90 USD) – دائماً عمولة 0% مع الاشتراك أو 5% على الطلب.",
        geoFirstFree: "الاشتراك من الشهر الأول.",
        paymentModalContact: "للمساعدة والتفعيل السريع (3427 Utzenstorf): info@rovgo.ch | واتساب أو رسائل فقط: +41 79 903 14 99",
        paymentCtaLive: "متابعة إلى الدفع",
        heroGruenderBanner: "",
        planPrivateTitle: "باقة الأفراد والعمل الإضافي",
        planPrivateSubtitle: "للأفراد والمستقلين وأصحاب المهارات",
        planBusinessTitle: "باقة الشركات والمحترفين",
        planBusinessSubtitle: "للشركات والمؤسسات الفردية والحرفيين",
        founderGuaranteeNote: "",
        herzensprojektBtn: "طلب اشتراك العائلات المجاني (بسرية تامة 100%)"
      },
      fr: {
        geoPriceMonth: "Votre tarif fondateur bloqué à partir du 4e mois (résiliable à tout moment) :",
        geoTiersSummary: "Tarifs équitables selon le pays et le type de compte : Suisse (Particulier CHF 14.90 / Entreprise CHF 29.–), UE/Golfe/USA (Particulier EUR 7.90 / Entreprise EUR 14.90), Marchés émergents (Particulier USD 3.90 / Entreprise USD 7.90), Pays en développement (Particulier USD 1.90 / Entreprise USD 3.90) – toujours 0 % de commission pour les abonnés, ou 5 % par mandat sans abonnement.",
        paymentModalContact: "Aide et support rapides (3427 Utzenstorf) : info@rovgo.ch | WhatsApp / SMS (messages uniquement) : +41 79 903 14 99",
        paymentCtaLive: "Continuer vers le paiement",
        heroGruenderBanner: "",
        planPrivateTitle: "Particulier et activité complémentaire",
        planPrivateSubtitle: "Pour les particuliers, freelances et aides du quotidien",
        planBusinessTitle: "Entreprises et professionnels",
        planBusinessSubtitle: "Pour les sociétés inscrites, entreprises individuelles et artisans",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Demander l’abonnement familial gratuit (100 % confidentiel)"
      },
      it: {
        geoPriceMonth: "La tua tariffa fondatore bloccata dal 4° mese (disdici quando vuoi):",
        geoTiersSummary: "Prezzi equi per Paese e tipo di account: Svizzera (Privato CHF 14.90 / Azienda CHF 29.–), UE/Golfo/USA (Privato EUR 7.90 / Azienda EUR 14.90), Mercati emergenti (Privato USD 3.90 / Azienda USD 7.90), Paesi in via di sviluppo (Privato USD 1.90 / Azienda USD 3.90) – sempre 0% di commissione per gli abbonati, o 5% per incarico senza abbonamento.",
        paymentModalContact: "Aiuto e supporto rapido (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (solo messaggi): +41 79 903 14 99",
        paymentCtaLive: "Continua al pagamento",
        heroGruenderBanner: "",
        planPrivateTitle: "Privato e attività extra",
        planPrivateSubtitle: "Per privati, freelance e aiuti quotidiani",
        planBusinessTitle: "Aziende e professionisti",
        planBusinessSubtitle: "Per società registrate, ditte individuali e artigiani",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Richiedi l’abbonamento famiglia gratuito (100% riservato)"
      },
      es: {
        geoPriceMonth: "Tu tarifa fundador bloqueada a partir del mes 4 (cancela cuando quieras):",
        geoTiersSummary: "Precios justos por país y tipo de cuenta: Suiza (Particular CHF 14.90 / Empresa CHF 29.–), UE/Golfo/EE. UU. (Particular EUR 7.90 / Empresa EUR 14.90), Mercados emergentes (Particular USD 3.90 / Empresa USD 7.90), Países en desarrollo (Particular USD 1.90 / Empresa USD 3.90) – siempre 0% de comisión.",
        paymentModalContact: "Ayuda y soporte rápidos (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (solo mensajes): +41 79 903 14 99",
        paymentCtaLive: "Continuar al pago",
        heroGruenderBanner: "",
        planPrivateTitle: "Particular y actividad extra",
        planPrivateSubtitle: "Para particulares, autónomos y ayuda cotidiana",
        planBusinessTitle: "Empresas y profesionales",
        planBusinessSubtitle: "Para sociedades registradas, autónomos y oficios",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Solicitar suscripción familiar gratuita (100% confidencial)"
      },
      pt: {
        geoPriceMonth: "A sua tarifa de fundador bloqueada a partir do 4.º mês (cancele quando quiser):",
        geoTiersSummary: "Preços justos por país e tipo de conta: Suíça (Particular CHF 14.90 / Empresa CHF 29.–), UE/Golfo/EUA (Particular EUR 7.90 / Empresa EUR 14.90), Mercados emergentes (Particular USD 3.90 / Empresa USD 7.90), Países em desenvolvimento (Particular USD 1.90 / Empresa USD 3.90) – sempre 0% de comissão.",
        paymentModalContact: "Ajuda e suporte rápidos (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (apenas mensagens): +41 79 903 14 99",
        paymentCtaLive: "Continuar para pagamento",
        heroGruenderBanner: "",
        planPrivateTitle: "Particular e atividade extra",
        planPrivateSubtitle: "Para particulares, freelancers e ajuda do dia a dia",
        planBusinessTitle: "Empresas e profissionais",
        planBusinessSubtitle: "Para empresas registadas, empresários em nome individual e ofícios",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Pedir subscrição familiar gratuita (100% confidencial)"
      },
      tr: {
        geoPriceMonth: "4. aydan itibaren kilitli kurucu tarifeniz (istediğiniz zaman iptal):",
        geoTiersSummary: "Ülke ve hesap türüne göre adil fiyatlar: İsviçre (Bireysel CHF 14.90 / İşletme CHF 29.–), AB/Körfez/ABD (Bireysel EUR 7.90 / İşletme EUR 14.90), Gelişen pazarlar (Bireysel USD 3.90 / İşletme USD 7.90), Gelişmekte olan ülkeler (Bireysel USD 1.90 / İşletme USD 3.90) – her zaman %0 komisyon.",
        paymentModalContact: "Hızlı yardım ve destek (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (yalnızca mesaj): +41 79 903 14 99",
        paymentCtaLive: "Ödemeye devam et",
        heroGruenderBanner: "",
        planPrivateTitle: "Bireysel ve ek iş",
        planPrivateSubtitle: "Bireyler, serbest çalışanlar ve günlük yardımcılar için",
        planBusinessTitle: "İşletmeler ve profesyoneller",
        planBusinessSubtitle: "Kayıtlı şirketler, şahıs işletmeleri ve ustalar için",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Ücretsiz aile aboneliği talep et (%100 gizli)"
      },
      nl: {
        geoPriceMonth: "Uw vaste oprichterstarief vanaf maand 4 (maandelijks opzegbaar):",
        geoTiersSummary: "Eerlijke prijzen per land en accounttype: Zwitserland (Particulier CHF 14.90 / Bedrijf CHF 29.–), EU/Golf/VS (Particulier EUR 7.90 / Bedrijf EUR 14.90), Opkomende markten (Particulier USD 3.90 / Bedrijf USD 7.90), Ontwikkelingslanden (Particulier USD 1.90 / Bedrijf USD 3.90) – altijd 0% commissie.",
        paymentModalContact: "Snelle hulp en support (3427 Utzenstorf): info@rovgo.ch | WhatsApp / sms (alleen berichten): +41 79 903 14 99",
        paymentCtaLive: "Doorgaan naar betalen",
        heroGruenderBanner: "",
        planPrivateTitle: "Particulier en bijverdienste",
        planPrivateSubtitle: "Voor particulieren, freelancers en dagelijkse helpers",
        planBusinessTitle: "Bedrijven en professionals",
        planBusinessSubtitle: "Voor geregistreerde bedrijven, eenmanszaken en vakmensen",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Gratis gezinsabonnement aanvragen (100% vertrouwelijk)"
      },
      pl: {
        geoPriceMonth: "Twoja zablokowana stawka założycielska od 4. miesiąca (anuluj w dowolnym momencie):",
        geoTiersSummary: "Uczciwe ceny według kraju i typu konta: Szwajcaria (Prywatnie CHF 14.90 / Firma CHF 29.–), UE/Zatoka/USA (Prywatnie EUR 7.90 / Firma EUR 14.90), Rynki wschodzące (Prywatnie USD 3.90 / Firma USD 7.90), Kraje rozwijające się (Prywatnie USD 1.90 / Firma USD 3.90) – zawsze 0% prowizji.",
        paymentModalContact: "Szybka pomoc i wsparcie (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (tylko wiadomości): +41 79 903 14 99",
        paymentCtaLive: "Przejdź do płatności",
        heroGruenderBanner: "",
        planPrivateTitle: "Prywatnie i dodatkowy zarobek",
        planPrivateSubtitle: "Dla osób prywatnych, freelancerów i codziennej pomocy",
        planBusinessTitle: "Firmy i profesjonaliści",
        planBusinessSubtitle: "Dla zarejestrowanych firm, jednoosobowych działalności i rzemieślników",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Poproś o darmową subskrypcję rodzinną (100% poufnie)"
      },
      ru: {
        geoPriceMonth: "Ваш зафиксированный тариф основателя с 4-го месяца (можно отменить в любой момент):",
        geoTiersSummary: "Справедливые цены по стране и типу аккаунта: Швейцария (частные CHF 14.90 / компании CHF 29.–), ЕС/Залив/США (частные EUR 7.90 / компании EUR 14.90), развивающиеся рынки (частные USD 3.90 / компании USD 7.90), развивающиеся страны (частные USD 1.90 / компании USD 3.90) – всегда 0% комиссии.",
        paymentModalContact: "Быстрая помощь и поддержка (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (только сообщения): +41 79 903 14 99",
        paymentCtaLive: "Перейти к оплате",
        heroGruenderBanner: "",
        planPrivateTitle: "Частные лица и подработка",
        planPrivateSubtitle: "Для частных лиц, фрилансеров и повседневной помощи",
        planBusinessTitle: "Компании и профессионалы",
        planBusinessSubtitle: "Для зарегистрированных компаний, ИП и мастеров",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Запросить бесплатную семейную подписку (100% конфиденциально)"
      },
      uk: {
        geoPriceMonth: "Ваш зафіксований тариф засновника з 4-го місяця (скасувати можна будь-коли):",
        geoTiersSummary: "Справедливі ціни за країною та типом облікового запису: Швейцарія (приватні CHF 14.90 / компанії CHF 29.–), ЄС/Затока/США (приватні EUR 7.90 / компанії EUR 14.90), ринки що розвиваються (приватні USD 3.90 / компанії USD 7.90), країни що розвиваються (приватні USD 1.90 / компанії USD 3.90) – завжди 0% комісії.",
        paymentModalContact: "Швидка допомога та підтримка (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (лише повідомлення): +41 79 903 14 99",
        paymentCtaLive: "Перейти до оплати",
        heroGruenderBanner: "",
        planPrivateTitle: "Приватні особи та підробіток",
        planPrivateSubtitle: "Для приватних осіб, фрилансерів і щоденної допомоги",
        planBusinessTitle: "Компанії та професіонали",
        planBusinessSubtitle: "Для зареєстрованих компаній, ФОП і майстрів",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Запросити безкоштовну сімейну підписку (100% конфіденційно)"
      },
      zh: {
        geoPriceMonth: "自第 4 个月起锁定的创始价格（可随时取消）：",
        geoTiersSummary: "按国家与账户类型的公平定价：瑞士（个人 CHF 14.90 / 企业 CHF 29.–），欧盟/海湾/美国（个人 EUR 7.90 / 企业 EUR 14.90），新兴市场（个人 USD 3.90 / 企业 USD 7.90），发展中市场（个人 USD 1.90 / 企业 USD 3.90）– 始终 0% 佣金。",
        paymentModalContact: "快速帮助与支持（3427 Utzenstorf）：info@rovgo.ch | WhatsApp / 短信（仅限消息）：+41 79 903 14 99",
        paymentCtaLive: "继续付款",
        heroGruenderBanner: "",
        planPrivateTitle: "个人与副业",
        planPrivateSubtitle: "适用于个人、自由职业者与日常帮手",
        planBusinessTitle: "企业与专业人士",
        planBusinessSubtitle: "适用于注册公司、个体经营者与工匠",
        founderGuaranteeNote: "",
        herzensprojektBtn: "申请免费家庭订阅（100% 保密）"
      },
      ja: {
        geoPriceMonth: "4か月目からの固定創設者料金（いつでも解約可能）：",
        geoTiersSummary: "国とアカウント種別による公正な料金：スイス（個人 CHF 14.90 / 企業 CHF 29.–）、EU/湾岸/米国（個人 EUR 7.90 / 企業 EUR 14.90）、新興市場（個人 USD 3.90 / 企業 USD 7.90）、発展途上市場（個人 USD 1.90 / 企業 USD 3.90）– 常に手数料0%。",
        paymentModalContact: "迅速なヘルプとサポート（3427 Utzenstorf）：info@rovgo.ch | WhatsApp / SMS（メッセージのみ）：+41 79 903 14 99",
        paymentCtaLive: "支払いに進む",
        heroGruenderBanner: "",
        planPrivateTitle: "個人・副業",
        planPrivateSubtitle: "個人、フリーランス、日常の手伝い向け",
        planBusinessTitle: "企業・プロ",
        planBusinessSubtitle: "登記企業、個人事業主、職人向け",
        founderGuaranteeNote: "",
        herzensprojektBtn: "無料ファミリープランを申請（100%機密）"
      },
      ko: {
        geoPriceMonth: "4개월 차부터 적용되는 고정 창립 요금(언제든 해지 가능):",
        geoTiersSummary: "국가 및 계정 유형별 공정 요금: 스위스(개인 CHF 14.90 / 기업 CHF 29.–), EU/걸프/미국(개인 EUR 7.90 / 기업 EUR 14.90), 신흥 시장(개인 USD 3.90 / 기업 USD 7.90), 개발도상 시장(개인 USD 1.90 / 기업 USD 3.90) – 항상 수수료 0%.",
        paymentModalContact: "빠른 도움 및 지원(3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS(메시지만): +41 79 903 14 99",
        paymentCtaLive: "결제 진행",
        heroGruenderBanner: "",
        planPrivateTitle: "개인 및 부업",
        planPrivateSubtitle: "개인, 프리랜서 및 일상 도우미용",
        planBusinessTitle: "기업 및 전문가",
        planBusinessSubtitle: "등록 기업, 개인사업자 및 기술자용",
        founderGuaranteeNote: "",
        herzensprojektBtn: "무료 가족 구독 요청(100% 비밀 유지)"
      },
      hi: {
        geoPriceMonth: "चौथे महीने से आपकी लॉक की गई संस्थापक दर (कभी भी रद्द करें):",
        geoTiersSummary: "देश और खाता प्रकार के अनुसार उचित मूल्य: स्विट्ज़रलैंड (निजी CHF 14.90 / व्यवसाय CHF 29.–), यूरोपीय संघ/खाड़ी/अमेरिका (निजी EUR 7.90 / व्यवसाय EUR 14.90), उभरते बाज़ार (निजी USD 3.90 / व्यवसाय USD 7.90), विकासशील बाज़ार (निजी USD 1.90 / व्यवसाय USD 3.90) – हमेशा 0% कमीशन।",
        paymentModalContact: "तेज़ सहायता और समर्थन (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (केवल संदेश): +41 79 903 14 99",
        paymentCtaLive: "भुगतान जारी रखें",
        heroGruenderBanner: "",
        planPrivateTitle: "निजी और अतिरिक्त काम",
        planPrivateSubtitle: "व्यक्तियों, फ्रीलांसरों और रोज़मर्रा की मदद के लिए",
        planBusinessTitle: "व्यवसाय और पेशेवर",
        planBusinessSubtitle: "पंजीकृत कंपनियों, एकल स्वामियों और कारीगरों के लिए",
        founderGuaranteeNote: "",
        herzensprojektBtn: "मुफ़्त पारिवारिक सदस्यता का अनुरोध करें (100% गोपनीय)"
      },
      sv: {
        geoPriceMonth: "Ditt låsta grundarpris från månad 4 (avsluta när som helst):",
        geoTiersSummary: "Rättvisa priser efter land och kontotyp: Schweiz (Privat CHF 14.90 / Företag CHF 29.–), EU/Gulfen/USA (Privat EUR 7.90 / Företag EUR 14.90), Tillväxtmarknader (Privat USD 3.90 / Företag USD 7.90), Utvecklingsländer (Privat USD 1.90 / Företag USD 3.90) – alltid 0 % provision.",
        paymentModalContact: "Snabb hjälp och support (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (endast meddelanden): +41 79 903 14 99",
        paymentCtaLive: "Fortsätt till betalning",
        heroGruenderBanner: "",
        planPrivateTitle: "Privat och extrajobb",
        planPrivateSubtitle: "För privatpersoner, frilansare och vardagshjälp",
        planBusinessTitle: "Företag och proffs",
        planBusinessSubtitle: "För registrerade bolag, enskilda firmor och hantverkare",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Begär gratis familjeabonnemang (100 % konfidentiellt)"
      },
      el: {
        geoPriceMonth: "Η κλειδωμένη ιδρυτική σας τιμή από τον 4ο μήνα (ακύρωση οποτεδήποτε):",
        geoTiersSummary: "Δίκαιες τιμές ανά χώρα και τύπο λογαριασμού: Ελβετία (Ιδιώτης CHF 14.90 / Επιχείρηση CHF 29.–), ΕΕ/Κόλπος/ΗΠΑ (Ιδιώτης EUR 7.90 / Επιχείρηση EUR 14.90), Αναδυόμενες αγορές (Ιδιώτης USD 3.90 / Επιχείρηση USD 7.90), Αναπτυσσόμενες αγορές (Ιδιώτης USD 1.90 / Επιχείρηση USD 3.90) – πάντα 0% προμήθεια.",
        paymentModalContact: "Γρήγορη βοήθεια και υποστήριξη (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (μόνο μηνύματα): +41 79 903 14 99",
        paymentCtaLive: "Συνέχεια στην πληρωμή",
        heroGruenderBanner: "",
        planPrivateTitle: "Ιδιώτες και συμπληρωματική εργασία",
        planPrivateSubtitle: "Για ιδιώτες, ελεύθερους επαγγελματίες και καθημερινή βοήθεια",
        planBusinessTitle: "Επιχειρήσεις και επαγγελματίες",
        planBusinessSubtitle: "Για εγγεγραμμένες εταιρείες, ατομικές επιχειρήσεις και τεχνίτες",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Αίτημα δωρεάν οικογενειακής συνδρομής (100% εμπιστευτικό)"
      },
      sq: {
        geoPriceMonth: "Tarifa juaj e bllokuar e themeluesit nga muaji 4 (anuloni kur të doni):",
        geoTiersSummary: "Çmime të drejta sipas vendit dhe llojit të llogarisë: Zvicra (Privat CHF 14.90 / Biznes CHF 29.–), BE/Gjiri/SHBA (Privat EUR 7.90 / Biznes EUR 14.90), Tregjet në zhvillim (Privat USD 3.90 / Biznes USD 7.90), Vendet në zhvillim (Privat USD 1.90 / Biznes USD 3.90) – gjithmonë 0% komision.",
        paymentModalContact: "Ndihmë dhe mbështetje e shpejtë (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (vetëm mesazhe): +41 79 903 14 99",
        paymentCtaLive: "Vazhdo te pagesa",
        heroGruenderBanner: "",
        planPrivateTitle: "Privat dhe punë shtesë",
        planPrivateSubtitle: "Për individë, freelancerë dhe ndihmë të përditshme",
        planBusinessTitle: "Biznese dhe profesionistë",
        planBusinessSubtitle: "Për kompani të regjistruara, biznese individuale dhe zejtarë",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Kërko abonim familjar falas (100% konfidencial)"
      },
      id: {
        geoPriceMonth: "Tarif pendiri terkunci Anda mulai bulan ke-4 (batalkan kapan saja):",
        geoTiersSummary: "Harga adil menurut negara dan jenis akun: Swiss (Pribadi CHF 14.90 / Bisnis CHF 29.–), UE/Teluk/AS (Pribadi EUR 7.90 / Bisnis EUR 14.90), Pasar berkembang (Pribadi USD 3.90 / Bisnis USD 7.90), Negara berkembang (Pribadi USD 1.90 / Bisnis USD 3.90) – selalu 0% komisi.",
        paymentModalContact: "Bantuan dan dukungan cepat (3427 Utzenstorf): info@rovgo.ch | WhatsApp / SMS (pesan saja): +41 79 903 14 99",
        paymentCtaLive: "Lanjutkan ke pembayaran",
        heroGruenderBanner: "",
        planPrivateTitle: "Pribadi dan kerja sampingan",
        planPrivateSubtitle: "Untuk individu, pekerja lepas, dan bantuan sehari-hari",
        planBusinessTitle: "Bisnis dan profesional",
        planBusinessSubtitle: "Untuk perusahaan terdaftar, usaha perorangan, dan tukang",
        founderGuaranteeNote: "",
        herzensprojektBtn: "Minta langganan keluarga gratis (100% rahasia)"
      }
    };

    let currentLang = "de";

    function tget(key) {
      const t = translations[currentLang] || translations.de;
      return t[key] || translations.de[key] || key;
    }

    const FALLBACK_PRICING_TIERS = {
      TIER_1_CH: { currency: "CHF", countries: ["CH","LI","NO","LU"], private: { monthly: 14.90, yearly: 99.00 }, business: { monthly: 29.00, yearly: 249.00 } },
      TIER_2_EU_GULF_US: { currency: "EUR", countries: ["DE","FR","AT","IT","NL","BE","ES","PT","SE","DK","FI","IE","GB","US","CA","AU","AE","SA","QA","KW"], private: { monthly: 7.90, yearly: 59.00 }, business: { monthly: 14.90, yearly: 129.00 } },
      TIER_3_EMERGING: { currency: "USD", countries: ["TR","PL","RO","BG","HR","GR","BR","MX","AR","CL","CO","JO","LB","MA","DZ","TN","MY","TH"], private: { monthly: 3.90, yearly: 29.00 }, business: { monthly: 7.90, yearly: 69.00 } },
      TIER_4_DEVELOPING_DEFAULT: { currency: "USD", countries: ["DEFAULT"], private: { monthly: 1.90, yearly: 15.00 }, business: { monthly: 3.90, yearly: 35.00 }, recommendYearly: true }
    };
    let activePricingCountryIso = "CH";
    let lastUpsellCountryIso = "";
    let paymentTierManual = "";
    let paymentAccountType = "private";
    let businessPlanPricingData = null;

    function pricingApi() {
      return (typeof window !== "undefined" && window.ROVGO_PRICING) || (typeof globalThis !== "undefined" && globalThis.ROVGO_PRICING) || null;
    }

    function fallbackPricingForCountry(countryIso) {
      let iso = String(countryIso || "CH").trim().toUpperCase();
      if (iso === "UK") iso = "GB";
      if (!iso) iso = "CH";
      let tierId = "TIER_4_DEVELOPING_DEFAULT";
      const ids = Object.keys(FALLBACK_PRICING_TIERS);
      for (let i = 0; i < ids.length; i += 1) {
        if (FALLBACK_PRICING_TIERS[ids[i]].countries.indexOf(iso) !== -1) {
          tierId = ids[i];
          break;
        }
      }
      const tier = FALLBACK_PRICING_TIERS[tierId];
      return {
        countryCode: iso,
        tierId: tierId,
        currency: tier.currency,
        privatePlan: { monthly: tier.private.monthly, yearly: tier.private.yearly },
        businessPlan: { monthly: tier.business.monthly, yearly: tier.business.yearly },
        recommendYearly: Boolean(tier.recommendYearly),
        commissionRate: 0,
        founderOffer: { eligible: false, freeDays: 0, totalSpots: 0, remainingBusiness: 0, remainingPrivate: 0, remainingTotal: 0, autoRenew: false, requireCreditCard: false }
      };
    }

    function getCountryPricing(countryIso) {
      const api = pricingApi();
      if (api && typeof api.getPricingForCountry === "function") {
        return api.getPricingForCountry(countryIso, { business: 0, private: 0 });
      }
      return fallbackPricingForCountry(countryIso);
    }

    function stripeKeyForPrice(price, currency) {
      if (currency !== "CHF") return "";
      if (Number(price) === 29) return "tier1_29chf";
      if (Number(price) === 14) return "tier2_14chf";
      if (Number(price) === 7) return "tier3_7chf";
      return "";
    }

    function selectedPlan(pricing) {
      return paymentAccountType === "business" ? pricing.businessPlan : pricing.privatePlan;
    }

    function formatMoney(amount, currency) {
      const value = Number(amount);
      const pretty = Number.isInteger(value) ? String(value) + ".–" : value.toFixed(2);
      return pretty + " " + currency;
    }

    function getGeoPricingTier(countryIso) {
      const pricing = getCountryPricing(countryIso);
      const plan = selectedPlan(pricing);
      return {
        key: stripeKeyForPrice(plan.monthly, pricing.currency),
        price: plan.monthly,
        yearly: plan.yearly,
        currency: pricing.currency,
        iso: pricing.countryCode,
        tierId: pricing.tierId,
        pricing: pricing
      };
    }

    const billingPeriodLabels = {
      de: { month: "Monat", year: "Jahr gesamt" },
      en: { month: "month", year: "year total" },
      ar: { month: "شهريًا", year: "إجمالي السنة" },
      fr: { month: "mois", year: "année au total" },
      it: { month: "mese", year: "anno totale" },
      es: { month: "mes", year: "año total" },
      pt: { month: "mês", year: "ano total" },
      tr: { month: "ay", year: "yıl toplamı" },
      nl: { month: "maand", year: "jaar totaal" },
      pl: { month: "miesiąc", year: "rok łącznie" },
      ru: { month: "месяц", year: "год всего" },
      uk: { month: "місяць", year: "рік загалом" },
      zh: { month: "月", year: "年总计" },
      ja: { month: "月", year: "年合計" },
      ko: { month: "월", year: "연간 합계" },
      hi: { month: "महीना", year: "वर्ष कुल" },
      sv: { month: "månad", year: "år totalt" },
      el: { month: "μήνα", year: "έτος συνολικά" },
      sq: { month: "muaj", year: "vit gjithsej" },
      id: { month: "bulan", year: "tahun total" }
    };

    function formatGeoPrice(price, yearly, currency) {
      const label = tget("geoPriceMonth");
      const safeLabel = label && label !== "geoPriceMonth" ? label.replace("{price}", String(price)) : "";
      if (!currency) return (safeLabel ? safeLabel + " " : "") + String(price);
      const periods = billingPeriodLabels[currentLang] || billingPeriodLabels.en;
      return (safeLabel ? safeLabel + " " : "")
        + formatMoney(price, currency) + " / " + periods.month
        + " · " + formatMoney(yearly, currency) + " / " + periods.year;
    }

    function formatGeoPriceLegacy(price, yearly, currency) {
      const label = "Ihr Tarif (monatlich kündbar):";
      if (yearly == null || !currency) {
        return label + " " + String(price);
      }
      return label + " " + formatMoney(price, currency) + " · " + formatMoney(yearly, currency);
    }

    function formatGeoPrice(price, yearly, currency) {
      const monthly = formatMoney(price, currency);
      const yearlyLabel = formatMoney(yearly, currency);
      const line = tget("geoPriceLine");
      if (line && line !== "geoPriceLine" && line.indexOf("{monthly}") !== -1) {
        return line.replace("{monthly}", monthly).replace("{yearly}", yearlyLabel);
      }
      return "Ihr Tarif: " + monthly + " / Monat (monatlich kündbar) oder " + yearlyLabel + " / Jahr";
    }

    function withRovgoCheckoutRef(url) {
      const href = String(url || "").trim();
      if (!/^https:\/\//.test(href)) return href;
      try {
        const parsed = new URL(href);
        if (!parsed.searchParams.get("client_reference_id")) {
          parsed.searchParams.set("client_reference_id", "rovgo");
        }
        return parsed.toString();
      } catch (err) {
        return href;
      }
    }

    function getStripeCheckoutUrl(tier) {
      const links = ROVGO_CONFIG.stripeLinks || {};
      const specific = String((tier && links[tier.key]) || "").trim();
      if (specific) return withRovgoCheckoutRef(specific);
      return "";
    }

    function geoMailto(price, currency) {
      return "mailto:info@rovgo.ch?subject=ROVGO%20Partner%20Pro%20(" + encodeURIComponent(price + " " + currency) + ")";
    }

    function currentFormCountryIso() {
      const countrySelect = document.getElementById("countrySelect");
      return (countrySelect && countrySelect.value) || "CH";
    }

    function paymentTierFromSelectValue(value) {
      const api = pricingApi();
      const tiers = (api && api.PRICING_TIERS) || FALLBACK_PRICING_TIERS;
      const tierId = tiers[value] ? value : "TIER_1_CH";
      const tier = tiers[tierId] || FALLBACK_PRICING_TIERS.TIER_1_CH;
      const plan = paymentAccountType === "business" ? tier.business : tier.private;
      return {
        key: stripeKeyForPrice(plan.monthly, tier.currency),
        price: plan.monthly,
        yearly: plan.yearly,
        currency: tier.currency,
        tierId: tierId
      };
    }

    function getActivePaymentTier() {
      const geoTier = getGeoPricingTier(activePricingCountryIso || currentFormCountryIso());
      if (!paymentTierManual) return geoTier;
      const manual = paymentTierFromSelectValue(paymentTierManual);
      return {
        key: manual.key,
        price: manual.price,
        yearly: manual.yearly,
        currency: manual.currency,
        iso: geoTier.iso,
        tierId: manual.tierId,
        pricing: geoTier.pricing
      };
    }

    function syncPaymentAccountType() {
      const wrap = document.getElementById("paymentAccountType");
      if (!wrap) return;
      wrap.querySelectorAll("[data-account-type]").forEach(function(btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-account-type") === paymentAccountType);
      });
    }

    function monthSuffix() {
      const line = tget("geoPriceLine") || "";
      if (line.indexOf("/ Monat") !== -1) return "/ Monat";
      if (line.indexOf("/ month") !== -1) return "/ month";
      if (line.indexOf("/ mois") !== -1) return "/ mois";
      if (line.indexOf("/ mese") !== -1) return "/ mese";
      if (line.indexOf("/ mes") !== -1) return "/ mes";
      if (line.indexOf("/ maand") !== -1) return "/ maand";
      if (line.indexOf("/ miesiąc") !== -1) return "/ miesiąc";
      if (line.indexOf("/ месяц") !== -1) return "/ месяц";
      if (line.indexOf("/ місяць") !== -1) return "/ місяць";
      if (line.indexOf("/ månad") !== -1) return "/ månad";
      if (line.indexOf("/ μήνα") !== -1) return "/ μήνα";
      if (line.indexOf("/ muaj") !== -1) return "/ muaj";
      if (line.indexOf("/ bulan") !== -1) return "/ bulan";
      if (line.indexOf("/ ay") !== -1) return "/ ay";
      if (line.indexOf("/ شهر") !== -1) return "/ شهر";
      if (line.indexOf("/ 月") !== -1) return "/ 月";
      if (line.indexOf("/ 월") !== -1) return "/ 월";
      if (line.indexOf("/ माह") !== -1) return "/ माह";
      return "/ Monat";
    }

    function fillPaymentCountrySelect() {
      const select = document.getElementById("paymentCountrySelect");
      if (!select) return;
      const current = select.value || activePricingCountryIso || currentFormCountryIso() || "CH";
      const suffix = monthSuffix();
      select.innerHTML = "";
      orderedCountries().forEach(function(country) {
        const pricing = getCountryPricing(country.iso);
        const plan = selectedPlan(pricing);
        const option = document.createElement("option");
        option.value = country.iso;
        option.textContent = countryLabel(country) + " · " + formatMoney(plan.monthly, pricing.currency) + " " + suffix;
        select.appendChild(option);
      });
      if (current) select.value = current;
    }

    function syncPaymentTierSelect(tier) {
      const select = document.getElementById("paymentTierSelect");
      if (select) select.value = tier.tierId || "TIER_1_CH";
      const label = tget("paymentTierLabel");
      const wrapLabel = document.querySelector('label[for="paymentCountrySelect"]');
      const countrySelect = document.getElementById("paymentCountrySelect");
      if (wrapLabel && label && label !== "paymentTierLabel") wrapLabel.textContent = label;
      if (select) {
        select.value = tier.tierId || "TIER_1_CH";
        if (label && label !== "paymentTierLabel") select.setAttribute("aria-label", label);
      }
      if (countrySelect && label && label !== "paymentTierLabel") countrySelect.setAttribute("aria-label", label);
      fillPaymentCountrySelect();
      if (countrySelect) countrySelect.value = activePricingCountryIso || currentFormCountryIso() || "CH";
    }

    function setActivePricingCountry(iso) {
      activePricingCountryIso = String(iso || "CH").toUpperCase() || "CH";
      paymentTierManual = "";
      updateGeoPricing();
    }

    function updateSubscriptionPlanPricing(countryIso) {
      const data = businessPlanPricingData;
      if (!data || !data.service_country_tiers || !data.business_plan_prices) return;
      let iso = String(countryIso || "CH").trim().toUpperCase();
      if (iso === "UK") iso = "GB";
      const serviceTier = Object.values(data.service_country_tiers).find((tier) => (
        Array.isArray(tier.countries) && tier.countries.includes(iso)
      )) || data.service_country_tiers.TIER_4_DEVELOPING_DEFAULT;
      const pricing = serviceTier && data.business_plan_prices[serviceTier.id];
      if (!pricing) return;
      ["basic", "pro", "vip"].forEach((plan) => {
        const input = document.querySelector(`input[name="subscription_plan"][value="${plan}"]`);
        const label = input && input.closest("label");
        const text = label && label.querySelector("[data-i18n]");
        if (text) {
          const key = `plan${plan.charAt(0).toUpperCase()}${plan.slice(1)}`;
          text.textContent = `${tget(key)} · ${formatMoney(pricing[plan], pricing.currency)}`;
        }
      });
    }

    fetch("/api/v1/pricing").then((response) => {
      if (!response.ok) throw new Error(`Pricing API returned ${response.status}`);
      return response.json();
    }).then((data) => {
      if (!data || !data.service_country_tiers || !data.business_plan_prices) {
        throw new Error("Pricing API omitted business plan prices");
      }
      businessPlanPricingData = data;
      updateSubscriptionPlanPricing(activePricingCountryIso);
    }).catch((error) => {
      console.error("Could not load country-specific business plan prices:", error);
    });

    function updateGeoPricing() {
      updateSubscriptionPlanPricing(activePricingCountryIso);
      const tier = getActivePaymentTier();
      const priceLabel = formatGeoPrice(tier.price, tier.yearly, tier.currency);
      const paymentPrice = document.getElementById("paymentGeoPrice");
      if (paymentPrice) {
        paymentPrice.textContent = priceLabel;
        paymentPrice.setAttribute("data-legacy-price", formatGeoPriceLegacy(tier.price, tier.yearly, tier.currency));
      }
      syncPaymentAccountType();
      syncPaymentTierSelect(tier);
      const payLink = document.getElementById("paymentModalLink");
      const checkout = getStripeCheckoutUrl(tier);
      const liveCheckout = /^https:\/\//.test(checkout);
      const hintEl = document.querySelector('#paymentModal [data-i18n="paymentModalHint"]');
      if (hintEl) {
        const liveHint = tget("paymentModalHintLive");
        hintEl.textContent = liveCheckout
          ? (liveHint && liveHint !== "paymentModalHintLive" ? liveHint : tget("paySecure"))
          : tget("paymentModalHint");
      }
      const contactEl = document.getElementById("paymentModalContactLine") || document.querySelector('#paymentModal [data-i18n="paymentModalContact"]');
      if (contactEl) contactEl.textContent = tget("paymentModalContact");
      if (payLink) {
        if (liveCheckout) {
          payLink.href = checkout;
          payLink.target = "_blank";
          payLink.rel = "noopener noreferrer";
          payLink.textContent = tget("paymentCtaLive");
        } else {
          payLink.href = "#partner";
          payLink.removeAttribute("target");
          payLink.removeAttribute("rel");
          payLink.textContent = tget("paymentCtaSignup") || tget("partner");
        }
      }
      const upsellPrice = document.getElementById("upsellGeoPrice");
      if (upsellPrice && lastUpsellCountryIso) {
        const upsellTier = getGeoPricingTier(lastUpsellCountryIso);
        upsellPrice.textContent = formatGeoPrice(upsellTier.price, upsellTier.yearly, upsellTier.currency);
      }
    }

    function styleInlineRovgo(root) {
      const scope = root || document.body;
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
        acceptNode: function(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (parent.closest("script, style, title, textarea, .rovgo-brand, .rovgo-inline, .rovgo-mark")) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue || node.nodeValue.indexOf("ROVGO") === -1) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function(node) {
        const source = node.nodeValue;
        const pattern = /ROVGO(?![A-Za-z])(?:\.+|[ \u00a0]+([A-Z][A-Za-z0-9+]*))?/g;
        let last = 0;
        let match;
        const frag = document.createDocumentFragment();
        let changed = false;
        while ((match = pattern.exec(source))) {
          changed = true;
          if (match.index > last) frag.appendChild(document.createTextNode(source.slice(last, match.index)));
          if (match[1]) {
            const mark = document.createElement("span");
            mark.className = "rovgo-mark";
            mark.setAttribute("dir", "ltr");
            mark.setAttribute("data-suffix", match[1]);
            const name = document.createElement("span");
            name.className = "rovgo-mark-name";
            name.textContent = "ROVGO";
            const suffix = document.createElement("span");
            suffix.className = "rovgo-mark-suffix";
            suffix.textContent = match[1];
            mark.appendChild(name);
            mark.appendChild(suffix);
            frag.appendChild(mark);
          } else {
            const brand = document.createElement("span");
            brand.className = "rovgo-brand rovgo-brand-text";
            brand.setAttribute("dir", "ltr");
            brand.appendChild(document.createTextNode("ROVGO"));
            const square = document.createElement("span");
            square.className = "rovgo-square";
            square.setAttribute("aria-hidden", "true");
            brand.appendChild(square);
            frag.appendChild(brand);
          }
          last = match.index + match[0].length;
          if (!match[1]) {
            while (source.charAt(last) === ".") last += 1;
          }
        }
        if (!changed) return;
        if (last < source.length) frag.appendChild(document.createTextNode(source.slice(last)));
        node.parentNode.replaceChild(frag, node);
      });
    }

    let regionNamesLanguage = "";
    let regionNamesFormatter = null;
    function countryRegionNames() {
      if (typeof Intl !== "object" || typeof Intl.DisplayNames !== "function") return null;
      if (regionNamesLanguage !== currentLang) {
        regionNamesFormatter = new Intl.DisplayNames([currentLang], { type: "region" });
        regionNamesLanguage = currentLang;
      }
      return regionNamesFormatter;
    }

    function countryLabel(country) {
      const names = countryRegionNames();
      const localized = names ? names.of(country.iso) : "";
      return localized && localized !== country.iso ? localized : (currentLang === "de" ? country.de : country.en);
    }

    function orderedCountries() {
      return window.ROVGO_COUNTRIES || [];
    }

    function comboLabel(kind, country) {
      if (!country) return kind === "dial" ? "🇨🇭 +41" : "🇨🇭 Schweiz";
      return kind === "dial"
        ? (country.flag + " " + country.dial)
        : (country.flag + " " + countryLabel(country));
    }

    function closeAllCombos(except) {
      document.querySelectorAll(".combo.open").forEach(function(combo) {
        if (combo === except) return;
        combo.classList.remove("open");
        const panel = combo.querySelector(".combo-panel");
        const toggle = combo.querySelector(".combo-toggle");
        if (panel) panel.hidden = true;
        if (toggle) toggle.setAttribute("aria-expanded", "false");
      });
    }

    function renderCombo(combo, query) {
      if (!combo) return;
      const kind = combo.dataset.combo;
      const hidden = combo.querySelector("input[type='hidden']");
      const list = combo.querySelector(".combo-list");
      const toggle = combo.querySelector(".combo-toggle");
      const selected = (hidden && hidden.value) || "CH";
      const q = String(query || "").trim().toLowerCase();
      const regionNames = countryRegionNames();
      const items = orderedCountries().filter(function(c) {
        if (!q) return true;
        const localName = regionNames ? regionNames.of(c.iso) : "";
        return [c.iso, c.de, c.en, localName, c.dial, c.flag].join(" ").toLowerCase().indexOf(q) !== -1;
      });
      list.innerHTML = items.map(function(c) {
        const label = comboLabel(kind, c);
        return '<div class="combo-option' + (c.iso === selected ? " active" : "") + '" role="option" data-iso="' + c.iso + '" aria-selected="' + (c.iso === selected ? "true" : "false") + '">' + label + "</div>";
      }).join("");
      const chosen = countryByIso(selected) || countryByIso("CH");
      if (hidden) hidden.value = chosen ? chosen.iso : "CH";
      if (toggle) toggle.textContent = comboLabel(kind, chosen);
    }

    function setComboValue(combo, iso, emit) {
      if (!combo) return;
      const hidden = combo.querySelector("input[type='hidden']");
      if (hidden) hidden.value = iso || "CH";
      renderCombo(combo, combo.querySelector(".combo-search") ? combo.querySelector(".combo-search").value : "");
      if (emit && hidden) hidden.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function openCombo(combo) {
      if (!combo) return;
      closeAllCombos(combo);
      combo.classList.add("open");
      const panel = combo.querySelector(".combo-panel");
      const toggle = combo.querySelector(".combo-toggle");
      const search = combo.querySelector(".combo-search");
      if (panel) panel.hidden = false;
      if (toggle) toggle.setAttribute("aria-expanded", "true");
      renderCombo(combo, "");
      if (search) {
        search.value = "";
        search.focus();
      }
    }

    function populateCountryAndDial() {
      document.querySelectorAll(".combo").forEach(function(combo) {
        const hidden = combo.querySelector("input[type='hidden']");
        if (hidden && !hidden.value) hidden.value = "CH";
        renderCombo(combo, "");
      });
    }

    function syncRegionFields() {
      const countrySelect = document.getElementById("countrySelect");
      const isCH = countrySelect && countrySelect.value === "CH";
      document.querySelectorAll(".ch-only").forEach(function(el) { el.style.display = isCH ? "flex" : "none"; });
      document.querySelectorAll(".other-only").forEach(function(el) { el.style.display = isCH ? "none" : "flex"; });
      const cantonLabel = document.querySelector(".ch-only label");
      const regionLabel = document.querySelector(".other-only label");
      if (cantonLabel) cantonLabel.textContent = tget("canton");
      if (regionLabel) regionLabel.textContent = tget("region");
    }

    function syncDialFromCountry() {
      const countrySelect = document.getElementById("countrySelect");
      const dialCombo = document.getElementById("dialCodeCombo");
      const dialHidden = document.getElementById("dialCodeSelect");
      const prefix = document.getElementById("phonePrefix");
      if (countrySelect && dialCombo) setComboValue(dialCombo, countrySelect.value, false);
      if (countrySelect && dialHidden) dialHidden.value = countrySelect.value || "CH";
      if (prefix) {
        const country = countryByIso((countrySelect && countrySelect.value) || "CH");
        prefix.textContent = country && country.dial ? country.dial : "+41";
      }
      syncRegionFields();
    }

    function syncCountryFromDial() {
      const countrySelect = document.getElementById("countrySelect");
      const dial = document.getElementById("dialCodeSelect");
      const countryCombo = document.getElementById("countryCombo");
      if (dial && countryCombo) setComboValue(countryCombo, dial.value, false);
      if (countrySelect && dial) countrySelect.value = dial.value;
      syncRegionFields();
      if (countrySelect) setActivePricingCountry(countrySelect.value || "CH");
    }

    function setupCombos() {
      document.querySelectorAll(".combo").forEach(function(combo) {
        const toggle = combo.querySelector(".combo-toggle");
        const search = combo.querySelector(".combo-search");
        const list = combo.querySelector(".combo-list");
        const hidden = combo.querySelector("input[type='hidden']");
        if (!toggle || !search || !list || !hidden) return;
        toggle.addEventListener("click", function(e) {
          e.preventDefault();
          e.stopPropagation();
          if (combo.classList.contains("open")) closeAllCombos();
          else openCombo(combo);
        });
        toggle.addEventListener("keydown", function(e) {
          if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openCombo(combo);
          }
        });
        search.addEventListener("input", function() {
          renderCombo(combo, search.value);
        });
        search.addEventListener("keydown", function(e) {
          const options = Array.from(list.querySelectorAll(".combo-option"));
          const active = list.querySelector(".combo-option.active") || options[0];
          const idx = options.indexOf(active);
          if (e.key === "Escape") {
            e.preventDefault();
            closeAllCombos();
            toggle.focus();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            const next = options[Math.min(idx + 1, options.length - 1)] || options[0];
            options.forEach(function(o) { o.classList.remove("active"); });
            if (next) { next.classList.add("active"); next.scrollIntoView({ block: "nearest" }); }
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            const prev = options[Math.max(idx - 1, 0)] || options[0];
            options.forEach(function(o) { o.classList.remove("active"); });
            if (prev) { prev.classList.add("active"); prev.scrollIntoView({ block: "nearest" }); }
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (active) active.click();
          }
        });
        list.addEventListener("click", function(e) {
          const option = e.target.closest(".combo-option");
          if (!option) return;
          setComboValue(combo, option.dataset.iso, true);
          closeAllCombos();
          toggle.focus();
        });
        hidden.addEventListener("change", function() {
          if (combo.dataset.combo === "country") syncDialFromCountry();
          if (combo.dataset.combo === "dial" && combo.dataset.syncCountry === "true") syncCountryFromDial();
        });
      });
      document.addEventListener("click", function(e) {
        if (!e.target.closest(".combo")) closeAllCombos();
      });
      document.addEventListener("keydown", function(e) {
        if (e.key === "Escape") closeAllCombos();
      });
    }

    function syncCompanyFields() {
      const select = document.getElementById("accountTypeSelect");
      const box = document.getElementById("companyFields");
      if (!select || !box) return;
      const isSignup = typeof triActiveTab === "undefined" || triActiveTab === "anmeldung";
      const isCompany = select.value === "company" && isSignup;
      const isCustomType = select.value === "other" && isSignup;
      const customTypeBlock = document.getElementById("customEntityTypeBlock");
      const customTypeInput = document.getElementById("customEntityTypeInput");
      if (customTypeBlock) customTypeBlock.hidden = !isCustomType;
      if (customTypeInput) {
        customTypeInput.required = isCustomType;
        if (select.value !== "other") customTypeInput.value = "";
      }
      box.classList.toggle("open", isCompany);
      box.querySelectorAll("input").forEach(function(input) {
        input.disabled = !isCompany;
        if (select.value !== "company") input.value = "";
      });
      syncBillingChoice();
      document.querySelectorAll(".account-toggle-btn").forEach(function(btn) {
        const active = btn.getAttribute("data-account") === select.value;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }

    function setAccountType(value) {
      const select = document.getElementById("accountTypeSelect");
      if (!select) return;
      select.value = ["company", "private", "ai_agent", "other"].indexOf(value) !== -1 ? value : "";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      syncCompanyFields();
    }

    function setupAccountToggle() {
      document.querySelectorAll(".account-toggle-btn").forEach(function(btn) {
        btn.addEventListener("click", function() {
          setAccountType(btn.getAttribute("data-account"));
        });
      });
      syncCompanyFields();
    }

    function syncBillingChoice() {
      const model = (document.querySelector('input[name="earning_model"]:checked') || {}).value || "subscription";
      const intervalBlock = document.getElementById("billingIntervalBlock");
      const accountType = (document.getElementById("accountTypeSelect") || {}).value || "";
      const isPrivate = accountType === "private";
      const yearly = document.querySelector('input[name="billing_interval"][value="yearly"]');
      const planChoices = document.getElementById("subscriptionPlanChoices");
      const planNote = document.getElementById("businessPlanMonthlyOnly");
      const customBlock = document.getElementById("customBillingOfferBlock");
      const customInput = document.getElementById("customBillingOfferInput");
      if (intervalBlock) intervalBlock.hidden = model !== "subscription";
      if (yearly) {
        yearly.disabled = !isPrivate;
        if (yearly.disabled && yearly.checked) {
          document.querySelector('input[name="billing_interval"][value="monthly"]').checked = true;
        }
      }
      if (planChoices) planChoices.hidden = model !== "subscription" || isPrivate;
      if (planNote) planNote.hidden = model !== "subscription" || isPrivate;
      if (isPrivate) document.querySelector('input[name="subscription_plan"][value="basic"]').checked = true;
      if (customBlock) customBlock.hidden = model !== "custom";
      if (customInput) {
        customInput.required = model === "custom";
        if (model !== "custom") customInput.value = "";
      }
    }

    document.querySelectorAll('input[name="earning_model"]').forEach(function(input) {
      input.addEventListener("change", syncBillingChoice);
    });
    syncBillingChoice();

    function applyLang(lang) {
      currentLang = lang;
      const t = translations[lang] || translations.de;
      document.querySelectorAll("[data-i18n]").forEach(function(el) {
        const key = el.dataset.i18n;
        if (t[key] || translations.de[key]) el.textContent = t[key] || translations.de[key];
      });
      document.querySelectorAll("[data-i18n-html]").forEach(function(el) {
        const key = el.dataset.i18nHtml;
        if (t[key] || translations.de[key]) el.innerHTML = t[key] || translations.de[key];
      });
      decorateHeroTitle(t.title || translations.de.title);
      document.querySelectorAll("input, textarea").forEach(function(el) {
        if (el.id === "mainSearch") return;
        if (el.placeholder) el.placeholder = "";
        if (el.hasAttribute("placeholder")) el.removeAttribute("placeholder");
        if (el.hasAttribute("data-i18n-placeholder")) el.removeAttribute("data-i18n-placeholder");
      });
      startSearchPlaceholderRotation();
      document.querySelectorAll("[data-i18n-aria]").forEach(function(el) {
        const key = el.dataset.i18nAria;
        if (t[key] || translations.de[key]) el.setAttribute("aria-label", t[key] || translations.de[key]);
      });
      document.querySelectorAll(".lang-bar button, #langPopup button").forEach(function(b) {
        b.classList.toggle("active", b.dataset.lang === lang);
      });
      const popup = document.getElementById("langPopup");
      if (popup) popup.style.display = "none";
      const dir = lang === "ar" ? "rtl" : "ltr";
      document.body.dir = dir;
      document.documentElement.dir = dir;
      document.documentElement.lang = lang;
      populateCountryAndDial();
      updateSubscriptionPlanPricing(activePricingCountryIso);
      syncDialFromCountry();
      syncCompanyFields();
      populateLegalInfo(document);
      if (document.getElementById("legalModal") && document.getElementById("legalModal").classList.contains("open")) {
        populateLegalInfo(document.getElementById("legalModalBody"));
      }
      updateGeoPricing();
      if (typeof window.ROVGO_V7 !== "undefined" && window.ROVGO_V7 && typeof window.ROVGO_V7.localizeQrBillModal === "function") {
        try { window.ROVGO_V7.localizeQrBillModal(); } catch (err) {}
      }
      if (document.getElementById("partnerUpsell")) renderPartnerUpsell(lastUpsellCountryIso || activePricingCountryIso);
      if (typeof refreshDynamicUi === "function") refreshDynamicUi();
      polishArabicFaqQuestions(lang);
      styleInlineRovgo(document.body);
      if (typeof syncTriCard === "function") syncTriCard();
      const sectorsToggle = document.getElementById("sectorsToggle");
      const sectorsMore = document.getElementById("sectorsMore");
      if (sectorsToggle && sectorsMore) {
        sectorsToggle.textContent = sectorsMore.hidden ? tget("sectorsShowAll") : tget("sectorsShowLess");
      }
      if (typeof renderFounderSpots === "function") renderFounderSpots();
    }

    function decorateHeroTitle(raw) {
      const el = document.querySelector(".hero .hero-title");
      if (!el || !raw) return;
      const plain = String(raw).replace(/<br\s*\/?>/gi, " ").replace(/\s+/g, " ").trim();
      el.setAttribute("aria-label", plain);
      el.innerHTML = String(raw).replace(/([.。．।])/g, '<span class="hero-period">$1</span>');
    }

    function polishArabicFaqQuestions(lang) {
      const faq = document.getElementById("faqSection");
      if (!faq) return;
      const isAr = lang === "ar";
      const dir = isAr ? "rtl" : "ltr";
      faq.setAttribute("dir", dir);
      faq.querySelectorAll("h2, details, summary, p").forEach(function(el) {
        el.setAttribute("dir", dir);
      });
      if (!isAr) return;
      faq.querySelectorAll("summary[data-i18n]").forEach(function(summary) {
        let text = summary.textContent || "";
        text = text.replace(/\?/g, "؟");
        text = text.replace(/\u200F*؟/g, "\u200F؟");
        text = text.replace(/(^|[^\u2066A-Za-z0-9])(ROVGO\.?|nDSG)(?=$|[^\u2069A-Za-z0-9])/g, function(_, pre, token) {
          return pre + "\u2066" + token + "\u2069";
        });
        summary.textContent = text;
        isolateFaqLatinTokens(summary);
      });
    }

    function isolateFaqLatinTokens(summary) {
      const walker = document.createTreeWalker(summary, NodeFilter.SHOW_TEXT, null);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function(node) {
        if (!node.nodeValue || !/nDSG/.test(node.nodeValue)) return;
        const parts = node.nodeValue.split(/(nDSG)/g);
        if (parts.length === 1) return;
        const frag = document.createDocumentFragment();
        parts.forEach(function(part) {
          if (part === "nDSG") {
            const span = document.createElement("span");
            span.className = "latin-isolate";
            span.setAttribute("dir", "ltr");
            span.textContent = "nDSG";
            frag.appendChild(span);
          } else if (part) {
            frag.appendChild(document.createTextNode(part));
          }
        });
        node.parentNode.replaceChild(frag, node);
      });
    }

    document.querySelectorAll(".lang-bar button[data-lang], #langPopup button").forEach(function(btn) {
      btn.addEventListener("click", function(e) { e.stopPropagation(); applyLang(btn.dataset.lang); });
    });
    document.getElementById("moreLangBtn").addEventListener("click", function(e) {
      e.stopPropagation();
      const p = document.getElementById("langPopup");
      p.style.display = p.style.display === "grid" ? "none" : "grid";
    });
    document.addEventListener("click", function() { document.getElementById("langPopup").style.display = "none"; });

    setupCombos();
    const accountTypeField = document.getElementById("accountTypeSelect");
    if (accountTypeField) accountTypeField.addEventListener("change", syncCompanyFields);
    setupAccountToggle();
    document.getElementById("countrySelect").addEventListener("change", function() {
      syncDialFromCountry();
      setActivePricingCountry(this.value || "CH");
      const first = this.value === "CH" ? document.getElementById("cantonInput") : document.getElementById("regionInput");
      if (first) first.focus();
    });

    function efzApi() {
      return window.ROVGO_EFZ_EBA || null;
    }

    function searchCatalog(query, options) {
      const api = efzApi();
      if (api && typeof api.search === "function") return api.search(query, options || {});
      return [];
    }

    function fillIfEmpty(el, value) {
      if (!el) return;
      const next = String(value || "").trim();
      if (!next) return;
      const current = String(el.value || "").trim();
      if (!current) el.value = next;
      else if (current.toLowerCase() === next.toLowerCase()) el.value = current;
    }

    function setSearchStatus(message) {
      const status = document.getElementById("searchStatus");
      if (status) status.textContent = message || "";
    }

    function applySearchResult(result, rawQuery, shouldScroll) {
      searchAiSequence++;
      const query = String(rawQuery || (result && result.title) || "").trim();
      const noga = result && result.noga ? result.noga : (query ? matchAiSector(query) : "");
      if (noga) setSelectedSector(noga);
      const profession = document.getElementById("professionInput");
      if (result && result.type === "profession") fillIfEmpty(profession, result.title);
      const desc = document.getElementById("descInput");
      fillIfEmpty(desc, query);
      const search = document.getElementById("mainSearch");
      if (search && query && !String(search.value || "").trim()) search.value = query;
      if (!result) setSearchStatus(tget("searchNoMatch"));
      else setSearchStatus(tget("searchApplied"));
      const card = noga ? document.querySelector('.card[data-noga="' + noga + '"]') : null;
      if (card && card.closest("#sectorsMore")) expandSectors(true);
      if (shouldScroll !== false) {
        if (card && !noga) card.scrollIntoView({ behavior: "smooth", block: "center" });
        jumpToRequestForm();
      }
    }

    let searchAiSequence = 0;
    function runUnifiedSearch(rawQuery, shouldScroll, useAi) {
      const query = String(rawQuery || "").trim();
      if (!query) return null;
      const sequence = ++searchAiSequence;
      const results = searchCatalog(query, { limit: 8 });
      const best = results[0] || null;
      const api = efzApi();
      const normalize = api && typeof api.normalize === "function" ? api.normalize : function(value) { return String(value || "").trim().toLowerCase(); };
      const normalizedQuery = normalize(query);
      const exact = results.find(function(item) {
        return [item.title, item.official].concat(item.synonyms || []).some(function(value) {
          return value && normalize(value) === normalizedQuery;
        });
      });
      if (!exact && useAi) {
        setSearchStatus(tget("aiAssistBusy"));
        import("/rovgo-ai-privacy.js").then(function(ai) {
          return ai.requestAiDescription({ text: query, lang: currentLang });
        }).then(function(data) {
          const input = document.getElementById("mainSearch");
          if (sequence !== searchAiSequence || (input && input.value.trim() !== query)) return;
          if (data.source !== "workers-ai" || !data.suggestedSector) {
            if (best) applySearchResult(best, query, false);
            setSearchStatus(tget("aiAssistError"));
            return;
          }
          applySearchResult({
            type: data.suggestedProfession ? "profession" : "sector",
            title: data.suggestedProfession || data.suggestedSectorName,
            noga: data.suggestedSector
          }, query, shouldScroll);
        }).catch(function() {
          const input = document.getElementById("mainSearch");
          if (sequence !== searchAiSequence || (input && input.value.trim() !== query)) return;
          if (best) applySearchResult(best, query, false);
          setSearchStatus(tget("aiAssistError"));
        });
        return null;
      }
      applySearchResult(exact || best, query, shouldScroll);
      return exact || best;
    }

    function renderSuggestionBox(box, results, onPick) {
      if (!box) return;
      if (!results.length) { box.style.display = "none"; box.innerHTML = ""; return; }
      box.innerHTML = results.map(function(item, idx) {
        const label = item.type === "profession"
          ? item.title + " · NOGA " + (item.noga === "ROVGO" ? "Sonstiges" : item.noga)
          : item.title + " · " + (item.official || "");
        return '<div data-idx="' + idx + '">' + label.replace(/</g, "") + "</div>";
      }).join("");
      box.style.display = "block";
      box.querySelectorAll("div").forEach(function(node) {
        node.onclick = function() {
          onPick(results[Number(node.getAttribute("data-idx"))]);
          box.style.display = "none";
        };
      });
    }

    function setupUnifiedSearch(input, box, options) {
      if (!input || !box) return;
      const opts = options || {};
      input.addEventListener("input", function() {
        const v = input.value.trim();
        if (!v) { box.style.display = "none"; return; }
        const results = searchCatalog(v, { limit: 8, noga: opts.nogaFromForm ? ((document.getElementById("sectorSelect") || {}).value || "") : "" });
        renderSuggestionBox(box, results, function(item) {
          input.value = item.title;
          if (opts.applyOnPick) applySearchResult(item, item.title, true);
        });
      });
    }

    function setupSuggestions(input, box) {
      setupUnifiedSearch(input, box, { applyOnPick: false });
    }

    let professionListState = null;

    function sectorHumanTitle(code) {
      if (!code || code === "ROVGO") return tget("human_OTHER") || "Sonstiges & Individuelle Projekte";
      return tget("human_" + code) || tget("cat_" + code) || code;
    }

    function highlightProfessionOption(index) {
      const box = document.getElementById("professionSuggestions");
      if (!box || !professionListState) return;
      const options = box.querySelectorAll(".profession-list-option");
      if (!options.length) return;
      const next = Math.max(0, Math.min(options.length - 1, index));
      professionListState.index = next;
      options.forEach(function(opt, i) {
        const on = i === next;
        opt.classList.toggle("active", on);
        opt.setAttribute("aria-selected", on ? "true" : "false");
      });
      options[next].scrollIntoView({ block: "nearest" });
    }

    function closeProfessionList() {
      const box = document.getElementById("professionSuggestions");
      const input = document.getElementById("professionInput");
      if (box) {
        box.style.display = "none";
        box.innerHTML = "";
        box.removeAttribute("role");
      }
      if (input) input.setAttribute("aria-expanded", "false");
      professionListState = null;
    }

    function openSectorProfessionList(code) {
      const input = document.getElementById("professionInput");
      const box = document.getElementById("professionSuggestions");
      if (!input || !box) return;
      const api = efzApi();
      const noga = code === "ROVGO" ? "OTHER" : code;
      const jobs = api && typeof api.professionsForSector === "function" ? api.professionsForSector(noga) : [];
      const sorted = jobs.slice().sort(function(a, b) {
        return String(a.title || "").localeCompare(String(b.title || ""), currentLang || "de", { sensitivity: "base" });
      });
      const nogaLabel = (!code || code === "ROVGO") ? "Sonstiges" : code;
      box.innerHTML = "";
      box.setAttribute("role", "listbox");
      box.setAttribute("aria-label", sectorHumanTitle(code) + " · NOGA " + nogaLabel);
      const heading = document.createElement("div");
      heading.className = "profession-list-heading";
      heading.textContent = sectorHumanTitle(code) + " · NOGA " + nogaLabel;
      box.appendChild(heading);
      sorted.forEach(function(job, idx) {
        const row = document.createElement("div");
        row.className = "profession-list-option";
        row.setAttribute("role", "option");
        row.setAttribute("data-idx", String(idx));
        row.id = "professionOption" + idx;
        const title = document.createElement("span");
        title.textContent = job.title || "";
        row.appendChild(title);
        if (job.cert && String(job.title || "").indexOf(job.cert) === -1) {
          const cert = document.createElement("span");
          cert.className = "profession-cert";
          cert.textContent = job.cert;
          row.appendChild(cert);
        } else if (job.cert) {
          row.setAttribute("data-cert", job.cert);
        }
        row.addEventListener("mousedown", function(ev) { ev.preventDefault(); });
        row.addEventListener("click", function() {
          input.value = job.title || "";
          closeProfessionList();
          input.focus({ preventScroll: true });
        });
        box.appendChild(row);
      });
      box.style.display = "block";
      professionListState = { jobs: sorted, index: 0 };
      input.setAttribute("aria-expanded", "true");
      input.setAttribute("aria-controls", "professionSuggestions");
      input.setAttribute("role", "combobox");
      if (sorted.length) highlightProfessionOption(0);
      input.focus({ preventScroll: true });
    }

    function openSectorProfessionPicker(code) {
      setSelectedSector(code);
      const profession = document.getElementById("professionInput");
      if (profession) profession.value = "";
      jumpToRequestForm();
      window.setTimeout(function() {
        openSectorProfessionList(code);
      }, 380);
    }

    function setupProfessionListKeyboard() {
      const input = document.getElementById("professionInput");
      const box = document.getElementById("professionSuggestions");
      if (!input || !box) return;
      input.addEventListener("keydown", function(e) {
        if (!professionListState || box.style.display === "none") return;
        if (e.key === "ArrowDown") {
          e.preventDefault();
          highlightProfessionOption(professionListState.index + 1);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          highlightProfessionOption(professionListState.index - 1);
        } else if (e.key === "Enter") {
          const job = professionListState.jobs[professionListState.index];
          if (!job) return;
          e.preventDefault();
          input.value = job.title || "";
          closeProfessionList();
        } else if (e.key === "Escape") {
          e.preventDefault();
          closeProfessionList();
        }
      });
      input.addEventListener("input", function() {
        if (professionListState) professionListState = null;
      });
    }

    setupUnifiedSearch(document.getElementById("mainSearch"), document.getElementById("mainSuggestions"), { applyOnPick: true });
    setupUnifiedSearch(document.getElementById("professionInput"), document.getElementById("professionSuggestions"), { applyOnPick: false, nogaFromForm: true });
    setupProfessionListKeyboard();
    setupSuggestions(document.getElementById("descInput"), document.getElementById("descSuggestions"));

    const mainSearchBtn = document.getElementById("mainSearchBtn");
    const mainSearchInput = document.getElementById("mainSearch");
    const universalResults = document.getElementById("universalSearchResults");
    if (mainSearchInput) mainSearchInput.addEventListener("input", function() {
      searchAiSequence++;
      if (universalResults) universalResults.replaceChildren();
    });
    async function submitUniversalSearch() {
      const query = String((mainSearchInput && mainSearchInput.value) || "").trim();
      if (!query) return;
      const sequence = ++searchAiSequence;
      if (universalResults) universalResults.replaceChildren();
      setSearchStatus(currentLang === "ar" ? "جارٍ البحث…" : currentLang === "de" ? "Suche läuft…" : "Searching…");
      try {
        const privacy = await import("/rovgo-ai-privacy.js");
        const response = await fetch("/api/v1/universal-search", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ query: privacy.maskAiText(query), lang: currentLang })
        });
        const data = await response.json();
        if (sequence !== searchAiSequence) return;
        if (!response.ok || !data.ok) throw new Error("search_unavailable");
        if (data.mode === "SWISS_LOCAL_SERVICE") {
          const local = searchCatalog(query, { limit: 8 });
          applySearchResult(local[0] || null, query, false);
          setSearchStatus(data.providers.length
            ? (currentLang === "ar" ? "نتائج الشركات المحلية" : currentLang === "de" ? "Lokale Anbieter" : "Local providers")
            : (currentLang === "ar" ? "لا توجد شركات مطابقة حاليًا" : currentLang === "de" ? "Keine passenden Anbieter gefunden" : "No matching providers found"));
          data.providers.forEach(function(provider) {
            if (!universalResults) return;
            const row = document.createElement("p");
            const label = [provider.name, provider.city].filter(Boolean).join(" · ");
            if (/^[a-z0-9-]+$/i.test(provider.slug || "")) {
              const link = document.createElement("a");
              link.href = "/p/" + encodeURIComponent(provider.slug);
              link.textContent = label;
              row.appendChild(link);
            } else {
              row.textContent = label;
            }
            universalResults.appendChild(row);
          });
          return;
        }
        setSearchStatus(data.results.length
          ? (currentLang === "ar" ? "نتائج بحث حية؛ الأسعار والحجوزات غير مؤكدة" : currentLang === "de" ? "Live-Suchergebnisse; Preise und Buchungen sind nicht bestätigt" : "Live search results; prices and bookings are not confirmed")
          : (currentLang === "ar" ? "لم يتم العثور على نتائج" : currentLang === "de" ? "Keine Ergebnisse gefunden" : "No results found"));
        data.results.forEach(function(result) {
          if (!universalResults) return;
          let url;
          try { url = new URL(result.url); } catch (error) { return; }
          if (url.protocol !== "https:" && url.protocol !== "http:") return;
          const row = document.createElement("p");
          const link = document.createElement("a");
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = result.title || url.hostname;
          row.appendChild(link);
          if (result.snippet) row.appendChild(document.createTextNode(" — " + result.snippet));
          universalResults.appendChild(row);
        });
      } catch (error) {
        if (sequence !== searchAiSequence) return;
        setSearchStatus(currentLang === "ar" ? "البحث غير متاح حاليًا، حاول مجددًا." : currentLang === "de" ? "Suche derzeit nicht verfügbar. Bitte erneut versuchen." : "Search is unavailable. Please try again.");
      }
    }
    if (mainSearchBtn) mainSearchBtn.addEventListener("click", function() {
      submitUniversalSearch();
    });
    if (mainSearchInput) mainSearchInput.addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        submitUniversalSearch();
      }
    });

    function expandSectors(open) {
      const more = document.getElementById("sectorsMore");
      const toggle = document.getElementById("sectorsToggle");
      if (!more || !toggle) return;
      more.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.textContent = open ? tget("sectorsShowLess") : tget("sectorsShowAll");
    }

    function setupSectorCards() {
      const toggle = document.getElementById("sectorsToggle");
      if (toggle) toggle.addEventListener("click", function() {
        const more = document.getElementById("sectorsMore");
        expandSectors(!(more && !more.hidden));
      });
      document.querySelectorAll(".card[data-noga]").forEach(function(card) {
        function activate() {
          const code = card.getAttribute("data-noga");
          setSelectedSector(code);
          const profession = document.getElementById("professionInput");
          if (profession) profession.value = "";
          jumpToRequestForm();
        }
        card.addEventListener("click", function(e) {
          if (e.target.closest(".sector-chip")) return;
          activate();
        });
        card.addEventListener("keydown", function(e) {
          if (e.target.closest(".sector-chip")) return;
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); }
        });
        card.querySelectorAll(".sector-chip").forEach(function(chip) {
          chip.addEventListener("click", function(e) {
            e.preventDefault();
            e.stopPropagation();
            const code = card.getAttribute("data-noga");
            if (chip.classList.contains("sector-chip-more")) {
              openSectorProfessionPicker(code);
              return;
            }
            setSelectedSector(code);
            const profession = document.getElementById("professionInput");
            if (profession) profession.value = chip.getAttribute("data-profession") || chip.textContent || "";
            jumpToRequestForm();
          });
        });
      });
    }
    setupSectorCards();

    const PLZ_CANTON_RANGES = [
      [1000, 1199, "VD"], [1200, 1299, "GE"], [1300, 1499, "VD"], [1500, 1699, "FR"],
      [1700, 1799, "FR"], [1800, 1899, "VD"], [1900, 1999, "VS"], [2000, 2499, "NE"],
      [2500, 2999, "BE"], [3000, 3999, "BE"], [4000, 4099, "BS"], [4100, 4499, "BL"],
      [4500, 4999, "SO"], [5000, 5999, "AG"], [6000, 6299, "LU"], [6300, 6399, "ZG"],
      [6400, 6499, "SZ"], [6500, 6999, "TI"], [7000, 7999, "GR"], [8000, 8999, "ZH"],
      [9000, 9099, "SG"], [9100, 9499, "SG"], [9500, 9699, "SG"], [9700, 9999, "SG"]
    ];

    function cantonFromPlz(plz) {
      const num = parseInt(String(plz || "").replace(/\D+/g, "").slice(0, 4), 10);
      if (!Number.isFinite(num)) return "";
      for (let i = 0; i < PLZ_CANTON_RANGES.length; i += 1) {
        if (num >= PLZ_CANTON_RANGES[i][0] && num <= PLZ_CANTON_RANGES[i][1]) return PLZ_CANTON_RANGES[i][2];
      }
      return "";
    }

    function setupPlzCantonAutofill() {
      const plz = document.getElementById("plzInput");
      const canton = document.getElementById("cantonInput");
      const country = document.getElementById("countrySelect");
      if (!plz || !canton) return;
      plz.addEventListener("input", function() {
        if (country && country.value && country.value !== "CH") return;
        const code = cantonFromPlz(plz.value);
        if (code && !String(canton.value || "").trim()) canton.value = code;
        else if (code) canton.value = code;
      });
    }
    setupPlzCantonAutofill();

    const LEGAL_PAGES = {
      impressum: {
        title: "Impressum",
        href: "/impressum",
        html: '<p><strong data-legal-company>ROVGO</strong><br>Inhaberin: ROVGO Ahmed<br><span data-legal-address>Koppigenstrasse 13, 3427 Utzenstorf, Kanton Bern, Schweiz</span></p><p>Domain: <a href="https://rovgo.ch/">rovgo.ch</a> / rovgo.com<br>E-Mail: <a data-legal-email href="mailto:info@rovgo.ch">info@rovgo.ch</a></p><p><strong>Verantwortliche Person:</strong> <span data-legal-owner>ROVGO Ahmed, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz</span><br><strong>Rechtsform:</strong> Einzelunternehmen</p><h3>Angaben zum Anbieter</h3><p>ROVGO betreibt einen globalen KI-Marktplatz mit Sitz in 3427 Utzenstorf, Kanton Bern, Schweiz. Verantwortlich für den Inhalt dieser Website ist ROVGO Ahmed, erreichbar unter info@rovgo.ch.</p><h3>Haftung</h3><p>ROVGO vermittelt Kontakte zwischen Kundinnen, Kunden und Anbietenden. Verträge über Dienstleistungen kommen direkt zwischen den Parteien zustande. Trotz sorgfältiger Prüfung übernimmt ROVGO keine Gewähr für die Richtigkeit, Vollständigkeit und Aktualität der bereitgestellten Inhalte.</p><h3>Urheberrecht</h3><p>Inhalte, Marken und Gestaltung von ROVGO sind geschützt. Die Nutzung ausserhalb der gesetzlichen Schranken bedarf der vorherigen Zustimmung.</p>'
      },
      datenschutz: {
        title: "Datenschutz (nDSG)",
        href: "/datenschutz",
        html: '<p>Verantwortliche Person: ROVGO Ahmed, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz, <a data-legal-email href="mailto:info@rovgo.ch">info@rovgo.ch</a>.</p><p><strong>Verantwortliche Person:</strong> <span data-legal-owner>ROVGO Ahmed, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz</span><br><strong>Rechtsform:</strong> Einzelunternehmen</p><h3>Bearbeitung von Personendaten</h3><p>Wir bearbeiten Personendaten nach dem Schweizer Bundesgesetz über den Datenschutz (nDSG / FADP). Dazu gehören Angaben aus Anfrage-, Herzensprojekt- und Kontaktformularen, insbesondere Name, E-Mail, Telefon, Ort und Beschreibung des Auftrags sowie die Auftragsnummer 10001 und folgende.</p><h3>Zwecke</h3><ul><li>Entgegennahme, Zuordnung und Nachverfolgung von Anfragen</li><li>Benachrichtigung von ROVGO unter info@rovgo.ch</li><li>Partner-Abos und Zahlungsabwicklung über Stripe / TWINT über unsere aktiven Zahlungslinks</li><li>Betrieb, Sicherheit und Missbrauchsprävention der Website</li></ul><h3>Empfänger und Auftragsbearbeiter</h3><p>Je nach Konfiguration können Cloudflare (Hosting), Cloudflare D1 (Auftragsnummern und Tracking), Web3Forms (E-Mail-Zustellung) und Stripe (Zahlungen) eingesetzt werden. Eine Weitergabe zu Werbezwecken an Dritte findet nicht statt.</p><h3>Speicherdauer und Rechte</h3><p>Daten werden nur so lange gespeichert, wie es für den Auftrag, gesetzliche Pflichten oder die Nachverfolgung erforderlich ist. Betroffene Personen haben nach nDSG insbesondere Auskunfts-, Berichtigungs-, Löschungs- und Herausgaberechte. Anfragen richten Sie an info@rovgo.ch.</p><h3>Modell</h3><p>Firmen wählen monatlich ein provisionsfreies Abo (Basic CHF 29.–, Pro CHF 149.–, VIP CHF 499.– in der Schweiz; maximal drei VIP-Plätze je Stadt). Internationale Firmenpreise richten sich nach der Ländergruppe. Einzelpersonen behalten ihre bisherigen Preise und Abrechnungsoptionen. Ohne Abo gilt eine Provision von 5%, mindestens CHF 8.–.</p>'
      },
      agb: {
        title: "AGB",
        href: "/agb",
        html: '<p>Diese AGB gelten für die Nutzung von <span data-legal-company>ROVGO</span>, <span data-legal-address>3427 Utzenstorf, Kanton Bern, Schweiz</span>, rovgo.ch / rovgo.com, Kontakt: <a data-legal-email href="mailto:info@rovgo.ch">info@rovgo.ch</a>.</p><p><strong>Verantwortliche Person:</strong> <span data-legal-owner>ROVGO Ahmed, Inhaberin ROVGO, Koppigenstrasse 13, 3427 Utzenstorf, Bern, Schweiz</span><br><strong>Rechtsform:</strong> Einzelunternehmen</p><h3>Leistungsmodell</h3><p>ROVGO ist ein Marktplatz für Menschen und KI. Firmen wählen monatlich Basic, Pro oder VIP ohne Provision; die Schweizer Preise betragen CHF 29.–, CHF 149.– und CHF 499.–. Internationale Preise richten sich nach der Ländergruppe. Einzelpersonen behalten ihre bisherigen Preise und Abrechnungsoptionen. Ohne Abo gilt eine Provision von 5%, mindestens CHF 8.–.</p><h3>Rolle von ROVGO</h3><p>ROVGO stellt die Plattform, die Anfrageannahme und die Nachverfolgung bereit. Verträge über konkrete Arbeiten entstehen zwischen Kundschaft und Anbietenden. ROVGO wird nicht Vertragspartnerin dieser Leistungsbeziehung.</p><h3>Auftragsnummern</h3><p>Anfragen erhalten eine fortlaufende rein numerische Auftragsnummer, beginnend bei 10001.</p><h3>Pflichten der Nutzenden</h3><p>Angaben müssen wahrheitsgetreu sein. Rechtswidrige, irreführende oder missbräuchliche Anfragen sind untersagt. ROVGO kann Anfragen bei Missbrauch ablehnen oder sperren.</p><h3>Zahlungen</h3><p>Partner-Abos werden monatlich über Stripe bezahlt. Schweizer Firmenpläne: CHF 29.– (Basic), CHF 149.– (Pro) und CHF 499.– (VIP; maximal drei Plätze pro Stadt). Internationale Firmenpreise richten sich nach der Ländergruppe. Die bisherigen Preise und Abrechnungsoptionen für Einzelpersonen bleiben unverändert. Ohne Abo gilt eine Provision von 5%, mindestens CHF 8.–. Es gelten zusätzlich die Bedingungen des Zahlungsdienstleisters.</p><h3>Haftung und Recht</h3><p>ROVGO haftet nur bei Vorsatz oder grober Fahrlässigkeit, soweit gesetzlich zulässig. Es gilt Schweizer Recht. Gerichtsstand ist, soweit zulässig, Bern, Schweiz.</p>'
      }
    };

    function firebaseEnabled() {
      return /^https:\/\//.test(ROVGO_CONFIG.firebaseDatabaseUrl || "");
    }

    function firebaseUrl(path) {
      return ROVGO_CONFIG.firebaseDatabaseUrl.replace(/\/$/, "") + path + ".json";
    }

    function formatRef(seq) {
      return String(seq);
    }

    function persistLocalCounter(seq) {
      const current = parseInt(localStorage.getItem("rovgo_order_counter") || "0", 10);
      if (!Number.isFinite(current) || seq > current) {
        localStorage.setItem("rovgo_order_counter", String(seq));
      }
    }

    function allocateLocalSequence() {
      const stored = parseInt(localStorage.getItem("rovgo_order_counter") || "", 10);
      const current = Number.isFinite(stored) ? stored : (ROVGO_CONFIG.orderStart - 1);
      const next = Math.max(current, ROVGO_CONFIG.orderStart - 1) + 1;
      localStorage.setItem("rovgo_order_counter", String(next));
      return next;
    }

    async function allocateFirebaseSequence() {
      const url = firebaseUrl("/counters/orderSeq");
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const getRes = await fetch(url, { headers: { "X-Firebase-ETag": "true" } });
        if (!getRes.ok) throw new Error("Firebase counter read failed");
        const etag = getRes.headers.get("ETag");
        const current = await getRes.json();
        const base = (typeof current === "number" && current >= ROVGO_CONFIG.orderStart - 1)
          ? current
          : (ROVGO_CONFIG.orderStart - 1);
        const next = base + 1;
        const headers = { "Content-Type": "application/json" };
        if (etag) headers["if-match"] = etag;
        const putRes = await fetch(url, {
          method: "PUT",
          headers: headers,
          body: JSON.stringify(next)
        });
        if (putRes.status === 412) continue;
        if (!putRes.ok) throw new Error("Firebase counter write failed");
        return next;
      }
      throw new Error("Firebase counter contention");
    }

    async function nextOrderNumber() {
      if (firebaseEnabled()) {
        try {
          const seq = await allocateFirebaseSequence();
          persistLocalCounter(seq);
          return formatRef(seq);
        } catch (err) {
          /* Firebase counter unavailable: use the local sequential fallback. */
        }
      }
      return formatRef(allocateLocalSequence());
    }

    function readLocalOrders() {
      try {
        return JSON.parse(localStorage.getItem("rovgo_orders") || "{}");
      } catch (err) {
        return {};
      }
    }

    async function saveOrder(order) {
      const orders = readLocalOrders();
      orders[order.reference] = order;
      localStorage.setItem("rovgo_orders", JSON.stringify(orders));
      if (!firebaseEnabled()) return { firebase: false };
      const res = await fetch(firebaseUrl("/orders/" + encodeURIComponent(order.reference)), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order)
      });
      if (!res.ok) throw new Error("Firebase order save failed");
      return { firebase: true };
    }

    function digitsOnly(value) {
      return String(value || "").replace(/\D+/g, "");
    }

    function demoOrder10001() {
      return {
        reference: "10001",
        status: "processing",
        createdAt: new Date().toISOString(),
        type: "request",
        description: tget("trackDemoDesc"),
        city: "Utzenstorf",
        canton: "Bern",
        country: "Schweiz",
        demo: true
      };
    }

    async function lookupOrder(reference) {
      const normalized = digitsOnly(reference);
      if (!normalized) return null;
      if (firebaseEnabled()) {
        try {
          const res = await fetch(firebaseUrl("/orders/" + encodeURIComponent(normalized)));
          if (res.ok) {
            const remote = await res.json();
            if (remote) return remote;
          }
          const legacy = await fetch(firebaseUrl("/orders/" + encodeURIComponent("ROV-2026-" + normalized)));
          if (legacy.ok) {
            const remoteLegacy = await legacy.json();
            if (remoteLegacy) return remoteLegacy;
          }
        } catch (err) {
          /* Firebase unavailable: fall through to localStorage. */
        }
      }
      const orders = readLocalOrders();
      const local = orders[normalized] || orders["ROV-2026-" + normalized] || null;
      if (local) return local;
      if (normalized === "10001") return demoOrder10001();
      return null;
    }

    function parseReviewOrderId(raw) {
      const trimmed = String(raw || "").trim();
      if (!trimmed || !/^\d+$/.test(trimmed)) return "";
      const numeric = Number(trimmed);
      if (!Number.isFinite(numeric) || numeric < (ROVGO_CONFIG.orderStart || 10001)) return "";
      return String(numeric);
    }

    function isRecordedReviewOrder(order) {
      return Boolean(order && typeof order === "object" && !order.demo);
    }

    async function findRecordedReviewOrder(id) {
      if (!id) return null;
      const orders = readLocalOrders();
      const local = orders[id] || orders["ROV-2026-" + id] || null;
      if (isRecordedReviewOrder(local)) return local;
      if (!firebaseEnabled()) return null;
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timer = controller ? setTimeout(function() { controller.abort(); }, 4500) : null;
      try {
        const opts = controller ? { signal: controller.signal } : {};
        const res = await fetch(firebaseUrl("/orders/" + encodeURIComponent(id)), opts);
        if (res.ok) {
          const remote = await res.json();
          if (isRecordedReviewOrder(remote)) return remote;
        }
        const legacy = await fetch(firebaseUrl("/orders/" + encodeURIComponent("ROV-2026-" + id)), opts);
        if (legacy.ok) {
          const remoteLegacy = await legacy.json();
          if (isRecordedReviewOrder(remoteLegacy)) return remoteLegacy;
        }
      } catch (err) {
        /* Firebase unavailable: keep the local recorded-order result. */
      } finally {
        if (timer) clearTimeout(timer);
      }
      return null;
    }

    let lastVerifiedReviewId = "";
    let reviewConfirmVisible = false;

    function renderReviewConfirm(verifiedId) {
      const box = document.getElementById("reviewConfirm");
      const thanks = document.getElementById("reviewThanksText");
      const badge = document.getElementById("reviewVerifiedBadge");
      if (thanks) thanks.textContent = tget("reviewThanks");
      if (badge) {
        if (verifiedId) {
          badge.hidden = false;
          badge.textContent = tget("reviewVerifiedBadge") + " · #" + verifiedId;
        } else {
          badge.hidden = true;
          badge.textContent = "";
        }
      }
      if (box) box.style.display = "block";
      reviewConfirmVisible = true;
      lastVerifiedReviewId = verifiedId || "";
    }

    async function sendReviewWeb3Forms(payload) {
      if (!ROVGO_CONFIG.web3formsAccessKey) return { ok: false, skipped: true };
      const badge = tget("reviewVerifiedBadge");
      const verifiedReview = payload.verifiedId
        ? (badge + " (" + tget("refNumber") + " #" + payload.verifiedId + ")")
        : "";
      const subjectBase = "ROVGO Meinung / Partnerschaft";
      const subject = payload.verifiedId
        ? (subjectBase + " [" + badge + " #" + payload.verifiedId + "]")
        : subjectBase;
      const lines = [
        "Bewertung: " + (payload.rating || "0"),
        "Feedback: " + (payload.feedback || "-")
      ];
      if (payload.verifiedId) {
        lines.push("Auftragsnummer: " + payload.verifiedId);
        lines.push("Verifiziert: " + verifiedReview);
        lines.push("[" + badge + " #" + payload.verifiedId + "]");
      }
      const formData = new FormData();
      formData.append("access_key", ROVGO_CONFIG.web3formsAccessKey);
      formData.append("subject", subject);
      formData.append("from_name", "ROVGO Website");
      formData.append("rating", payload.rating || "0");
      formData.append("feedback", payload.feedback || "");
      formData.append("message", lines.join("\n"));
      if (payload.verifiedId) {
        formData.append("order_number", payload.verifiedId);
        formData.append("verified_review", verifiedReview);
      }
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: formData
      });
      const data = await res.json().catch(function() { return {}; });
      return { ok: Boolean(res.ok && data.success !== false), data: data };
    }

    function countryByIso(iso) {
      return (window.ROVGO_COUNTRIES || []).find(function(c) { return c.iso === iso; }) || null;
    }

    function combinePhone(form) {
      const iso = (form.querySelector('[name="dialCode"]') || {}).value || "CH";
      const country = countryByIso(iso);
      const dial = country ? country.dial : "+41";
      const raw = ((form.querySelector('[name="phone"]') || {}).value || "").trim();
      const digits = raw.replace(/[^\d+]/g, "");
      if (!digits) return "";
      if (digits.charAt(0) === "+") return digits;
      const dialDigits = dial.replace(/\D+/g, "");
      let local = digits.replace(/\D+/g, "");
      if (local.indexOf(dialDigits) === 0) return "+" + local;
      local = local.replace(/^0+/, "");
      return dial + local;
    }

    function collectMainForm(form) {
      const countryIso = (form.querySelector("#countrySelect") || {}).value || "";
      const country = countryByIso(countryIso);
      return {
        type: "request",
        description: (form.querySelector('[name="description"]') || {}).value || "",
        name: (form.querySelector('[name="name"]') || {}).value || "",
        email: (form.querySelector('[name="email"]') || {}).value || "",
        phone: combinePhone(form),
        contactMethod: (form.querySelector('input[name="contact"]:checked') || {}).value || "email",
        accountType: (form.querySelector('[name="accountType"]') || {}).value || "",
        customEntityType: (form.querySelector('[name="custom_entity_type"]') || {}).value || "",
        billingMethod: (form.querySelector('input[name="earning_model"]:checked') || {}).value || "subscription",
        billingInterval: (form.querySelector('input[name="billing_interval"]:checked') || {}).value || "monthly",
        billingPlan: (form.querySelector('input[name="subscription_plan"]:checked') || {}).value || "basic",
        customBillingOffer: (form.querySelector('[name="custom_billing_offer"]') || {}).value || "",
        companyName: (form.querySelector('[name="companyName"]') || {}).value || "",
        uid: (form.querySelector('[name="uid"]') || {}).value || "",
        sector: (form.querySelector('[name="sector"]') || {}).value || "",
        sectorTitle: sectorTitleFor((form.querySelector('[name="sector"]') || {}).value || "ROVGO"),
        country: country ? countryLabel(country) : countryIso,
        countryIso: countryIso,
        canton: (form.querySelector('[name="canton"]') || {}).value || "",
        region: (form.querySelector('[name="region"]') || {}).value || "",
        city: (form.querySelector('[name="city"]') || {}).value || "",
        village: "",
        street: (form.querySelector('[name="street"]') || {}).value || "",
        number: (form.querySelector('[name="number"]') || {}).value || "",
        postalCode: (form.querySelector('[name="postal_code"]') || {}).value || "",
        profession: (form.querySelector('[name="profession"]') || {}).value || "",
        preferEfzEba: Boolean((form.querySelector('[name="preferEfzEba"]') || {}).checked),
        activeTab: (form.querySelector('[name="active_tab"]') || {}).value || "Anmeldung",
        leadPriority: (form.querySelector('[name="rovgo_lead_priority"]') || {}).value || "",
        referredBy: (form.querySelector('[name="referred_by"]') || {}).value || "",
        recurrence: (form.querySelector('[name="recurrence"]') || {}).value || "once",
        matchingMode: (form.querySelector('[name="matching_mode"]:checked') || {}).value || "offerten",
        remoteService: (new URLSearchParams(window.location.search).get("remote") === "1")
      };
    }

    function collectHerzensForm(form) {
      return {
        type: "herzensprojekt",
        description: (form.querySelector('[name="message"]') || {}).value || "",
        name: (form.querySelector('[name="name"]') || {}).value || "",
        email: (form.querySelector('[name="email"]') || {}).value || "",
        phone: combinePhone(form)
      };
    }

    function fieldLabel(form, field) {
      const group = field.closest(".form-group, .desc-box, .inline-field");
      const label = group ? group.querySelector("label") : null;
      if (label && label.textContent.trim()) return label.textContent.trim();
      return field.name || "Feld";
    }

    function clearValidation(form) {
      form.querySelectorAll(".field-error").forEach(function(el) { el.classList.remove("field-error"); });
      const alertBox = form.querySelector(".form-alert");
      if (alertBox) {
        alertBox.classList.remove("open");
        alertBox.innerHTML = "";
      }
    }

    function validateForm(form) {
      clearValidation(form);
      const errors = [];
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      form.querySelectorAll("input, textarea, select").forEach(function(field) {
        if (field.closest("[hidden]")) return;
        if (field.name === "accountType") {
          if (triActiveTab !== "anmeldung") return;
          const accountValue = (field.value || "").trim();
          if (!accountValue) {
            const toggle = document.querySelector(".account-toggle");
            if (toggle) toggle.classList.add("field-error");
            errors.push(tget("validationRequired").replace("{field}", tget("accountType")));
          }
          return;
        }
        if (field.name === "honeypot" || field.type === "hidden" || field.type === "radio" || field.type === "checkbox" || field.type === "search" || field.disabled) return;
        if (field.closest(".company-fields") && !field.closest(".company-fields").classList.contains("open")) return;
        if (field.closest(".ch-only") && field.closest(".ch-only").style.display === "none") return;
        if (field.closest(".other-only") && field.closest(".other-only").style.display === "none") return;
        const value = (field.value || "").trim();
        const label = fieldLabel(form, field);
        if (field.required && !value) {
          field.classList.add("field-error");
          errors.push(tget("validationRequired").replace("{field}", label));
          return;
        }
        if (field.type === "email" && value && !emailRe.test(value)) {
          field.classList.add("field-error");
          errors.push(tget("validationEmail").replace("{field}", label));
        }
        if (field.name === "phone" && value) {
          const digits = value.replace(/\D+/g, "");
          if (digits.length < 6) {
            field.classList.add("field-error");
            errors.push(tget("validationPhone").replace("{field}", label));
          }
        }
      });
      if (triActiveTab === "anmeldung") {
        const sector = ((form.querySelector('[name="sector"]') || {}).value || "").trim();
        if (!sector) {
          const sectorField = form.querySelector('[name="sector"]');
          if (sectorField) sectorField.classList.add("field-error");
          errors.push(tget("validationRequired").replace("{field}", tget("sectorLabel") || "Sektor"));
        }
        const city = ((form.querySelector('[name="city"]') || {}).value || "").trim();
        const plz = ((form.querySelector('[name="postal_code"]') || {}).value || "").trim();
        if (!city && !plz) {
          const cityField = form.querySelector('[name="city"]');
          const plzField = form.querySelector('[name="postal_code"]');
          if (cityField) cityField.classList.add("field-error");
          if (plzField) plzField.classList.add("field-error");
          errors.push(tget("signupLocation") || "Bitte Ort oder PLZ angeben.");
        }
        const consent = form.querySelector('[name="consent"]');
        if (!consent || !consent.checked) {
          if (consent) consent.classList.add("field-error");
          errors.push(tget("validationRequired").replace("{field}", tget("signupConsent") || "Datenschutz"));
        }
      }
      if (!errors.length) return true;
      const alertBox = form.querySelector(".form-alert");
      if (alertBox) {
        alertBox.innerHTML = "<strong>" + tget("validationTitle") + "</strong><ul>" + errors.map(function(msg) { return "<li>" + msg + "</li>"; }).join("") + "</ul>";
        alertBox.classList.add("open");
      }
      const first = form.querySelector(".field-error");
      if (first) first.focus();
      return false;
    }

    async function sendWeb3Forms(order) {
      if (!ROVGO_CONFIG.web3formsAccessKey) return { ok: false, skipped: true };
      const address = [order.street, order.number, order.postalCode, order.village, order.city, order.canton, order.region]
        .map(function(part) { return (part || "").trim(); })
        .filter(Boolean)
        .join(", ");
      const lines = [
        "Auftragsnummer: " + order.reference,
        "Typ: " + order.type,
        "Name: " + order.name,
        "E-Mail: " + order.email,
        "Telefon: " + order.phone,
        "Kontaktmethode: " + (order.contactMethod || "-"),
        "Konto: " + (order.accountType || "-"),
        "Firmenname: " + (order.companyName || "-"),
        "UID / Handelsregister: " + (order.uid || "-"),
        "Land: " + (order.country || "-"),
        "Kanton: " + (order.canton || "-"),
        "Region: " + (order.region || "-"),
        "Ort / Stadt: " + (order.city || "-"),
        "Beruf: " + (order.profession || "-"),
        "EFZ / EBA bevorzugt: " + (order.preferEfzEba ? "ja" : "nein"),
        "Strasse: " + (order.street || "-"),
        "Nr.: " + (order.number || "-"),
        "PLZ: " + (order.postalCode || "-"),
        "Aktiver Tab: " + (order.activeTab || "-"),
        "Sektor: " + (order.sectorTitle || order.sector || "-"),
        "Beschreibung: " + order.description,
        "Lead-Priorität: " + (order.leadPriority || "-"),
        "Wiederholung: " + (order.recurrence || "once")
      ];
      let storedReferral = "";
      try {
        storedReferral = String(sessionStorage.getItem("rovgo_ref") || localStorage.getItem("rovgo_referred_by") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
      } catch (err) {}
      const referredBy = String(
        order.referredBy
        || ((document.querySelector('#mainForm input[name="referred_by"]') || {}).value || "")
        || (storedReferral ? ("VIP_REF_" + storedReferral) : "")
        || ""
      ).trim();
      if (referredBy) lines.push("Empfohlen von: " + referredBy);
      const formData = new FormData();
      formData.append("access_key", ROVGO_CONFIG.web3formsAccessKey);
      formData.append("subject", "ROVGO Anfrage " + order.reference);
      formData.append("from_name", "ROVGO Website");
      if (order.email) formData.append("replyto", order.email);
      formData.append("name", order.name || "");
      if (order.email) formData.append("email", order.email);
      formData.append("phone", order.phone || "");
      formData.append("Auftragsnummer", order.reference || "");
      formData.append("Firmenname", order.companyName || "");
      formData.append("UID", order.uid || "");
      formData.append("country", order.country || "");
      formData.append("address", address);
      formData.append("sector", order.sectorTitle || order.sector || "");
      formData.append("description", order.description || "");
      if (order.postalCode) formData.append("postalCode", order.postalCode);
      if (order.activeTab) formData.append("activeTab", order.activeTab);
      formData.append("rovgo_lead_priority", order.leadPriority || ((document.querySelector('#mainForm input[name="rovgo_lead_priority"]') || {}).value || ""));
      if (referredBy) formData.append("referred_by", referredBy);
      formData.append("message", lines.join("\n"));
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: formData
      });
      const data = await res.json().catch(function() { return {}; });
      return { ok: Boolean(res.ok && data.success !== false), data: data };
    }

    function showConfirm(el, ref, emailStatus) {
      let extra = "";
      if (emailStatus === "sent") extra = "<br><br>" + tget("emailSent");
      else if (emailStatus === "failed") extra = "<br><br>" + tget("emailError");
      el.innerHTML = "<strong>" + tget("confirmTitle") + "</strong><br><br>" + tget("confirmText") + "<br><br><strong>" + tget("refNumber") + ": " + ref + "</strong>" + extra;
      if (el.id === "mainConfirm") {
        const trackBtn = document.createElement("button");
        trackBtn.type = "button";
        trackBtn.className = "btn-secondary";
        trackBtn.id = "confirmTrackBtn";
        trackBtn.textContent = tget("trackTitle");
        trackBtn.addEventListener("click", function() {
          const track = document.getElementById("trackInput");
          if (track) track.value = String(ref);
          const section = document.getElementById("trackSection");
          if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
          if (typeof runTrackLookup === "function") runTrackLookup(true);
        });
        el.appendChild(document.createElement("br"));
        el.appendChild(trackBtn);
      }
      el.style.display = "block";
      styleInlineRovgo(el);
    }

    function showLeadOtpForm(confirmEl, challengeId, onVerified) {
      if (!confirmEl) return;
      confirmEl.replaceChildren();
      const isArabic = String(currentLang || "").toLowerCase().startsWith("ar");
      const section = document.createElement("section");
      section.className = "lead-otp-confirm";
      const heading = document.createElement("strong");
      heading.textContent = isArabic ? "أدخل رمز التأكيد المرسل إلى بريدك" : "Enter the verification code sent to your email";
      const note = document.createElement("p");
      note.textContent = isArabic ? "لن يظهر طلبك للشركات قبل تأكيد الرمز." : "Businesses will not see your request until you verify this code.";
      const form = document.createElement("form");
      const input = document.createElement("input");
      input.type = "text";
      input.name = "otp";
      input.inputMode = "numeric";
      input.autocomplete = "one-time-code";
      input.pattern = "[0-9]{6}";
      input.maxLength = 6;
      input.required = true;
      input.setAttribute("aria-label", isArabic ? "رمز التأكيد" : "Verification code");
      const button = document.createElement("button");
      button.type = "submit";
      button.className = "btn-submit";
      button.textContent = isArabic ? "تأكيد الطلب" : "Verify request";
      const error = document.createElement("p");
      error.setAttribute("role", "alert");
      form.append(input, button, error);
      section.append(heading, note, form);
      confirmEl.appendChild(section);
      confirmEl.style.display = "block";
      input.focus();
      form.addEventListener("submit", async function(event) {
        event.preventDefault();
        if (!/^\d{6}$/.test(input.value.trim())) {
          error.textContent = isArabic ? "أدخل الرمز المكوّن من 6 أرقام." : "Enter the 6-digit code.";
          return;
        }
        button.disabled = true;
        error.textContent = "";
        try {
          const response = await fetch("/api/v1/leads/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challenge_id: challengeId, code: input.value.trim() })
          });
          const data = await response.json().catch(function() { return {}; });
          if (!response.ok || !data.ok) {
            error.textContent = isArabic ? "الرمز غير صحيح أو انتهت صلاحيته. حاول مجددًا." : "The code is invalid or expired. Try again.";
            button.disabled = false;
            return;
          }
          await onVerified(data);
        } catch (err) {
          error.textContent = isArabic ? "تعذّر تأكيد الرمز. تحقق من الاتصال وحاول مجددًا." : "Could not verify the code. Check your connection and try again.";
          button.disabled = false;
        }
      });
    }

    async function startLeadOtp(payload, endpoint, confirmEl, onVerified) {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(function() { return {}; });
      if (!response.ok || !data.ok || !data.challenge_id) {
        const isArabic = String(currentLang || "").toLowerCase().startsWith("ar");
        const message = data.error || ((data.errors || []).join(", "));
        if (confirmEl) {
          confirmEl.textContent = isArabic
            ? (message || "تعذّر إرسال رمز التأكيد. تحقق من البريد والمدينة والتخصص.")
            : (message || "Could not send a verification code. Check your email, city, and profession.");
          confirmEl.style.display = "block";
        }
        return false;
      }
      showLeadOtpForm(confirmEl, data.challenge_id, onVerified);
      return true;
    }


    async function persistRequestToBackend(order) {
      const payload = {
        form_type: order.type === "herzensprojekt" ? "herzensprojekt" : "anfrage",
        customer_name: order.name || "",
        customer_email: order.email || "",
        customer_phone: order.phone || "",
        description: order.description || "",
        sector: order.sector || "",
        city: order.city || "",
        canton: order.canton || "",
        country: order.countryIso || "CH",
        language: currentLang || "de",
        source: "homepage",
        recurrence: order.recurrence || "once",
        profession: order.profession || "",
        prefer_efz_eba: order.preferEfzEba ? 1 : 0,
        matching_mode: order.matchingMode || "offerten",
        remote_service: order.remoteService ? 1 : 0
      };
      if (order.profession || order.preferEfzEba) {
        payload.description = [payload.description, order.profession ? ("Beruf: " + order.profession) : "", order.preferEfzEba ? "Bevorzugt mit EFZ / EBA" : ""].filter(Boolean).join("\n");
      }
      if (!payload.customer_email || !payload.customer_name) return;
      await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    }


    function postMainFormToD1(order) {
      if (!order || order.type === "herzensprojekt") return;
      const honeypot = ((document.querySelector('#mainForm input[name="honeypot"]') || {}).value || "").trim();
      if (honeypot) return;
      const tab = order.activeTab === "Anfrage senden" ? "Anfrage senden" : "Anmeldung";
      const payload = {
        description: [order.description || "", order.profession ? ("Beruf: " + order.profession) : "", order.preferEfzEba ? "Bevorzugt mit EFZ / EBA" : ""].filter(Boolean).join("\n"),
        sector: order.sector || "",
        customer_name: order.name || "",
        customer_email: order.email || "",
        customer_phone: order.phone || "",
        city: order.city || "",
        postal_code: order.postalCode || "",
        profession: order.profession || "",
        prefer_efz_eba: order.preferEfzEba ? 1 : 0,
        language: currentLang || "de",
        source: tab,
        active_tab: tab,
        honeypot: "",
        recurrence: order.recurrence || "once",
        matching_mode: order.matchingMode || "offerten",
        remote_service: order.remoteService ? 1 : 0,
        country: order.countryIso || "CH",
        referred_by: order.referredBy || ""
      };
      try {
        fetch("/api/v1/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }).catch(function() {});
      } catch (err) {}
    }

    async function submitTrackedForm(form, confirmEl, collector) {
      if (!validateForm(form)) return false;
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const reference = await nextOrderNumber();
        const order = Object.assign(collector(form), {
          reference: reference,
          status: "processing",
          createdAt: new Date().toISOString()
        });
        if (order.type === "request") {
          const payload = {
            description: order.description || "",
            sector: order.sector || "",
            customer_name: order.name || "",
            customer_email: order.email || "",
            customer_phone: order.phone || "",
            city: order.city || "",
            postal_code: order.postalCode || "",
            profession: order.profession || "",
            prefer_efz_eba: order.preferEfzEba ? 1 : 0,
            language: currentLang || "de",
            source: order.activeTab === "Anfrage senden" ? "Anfrage senden" : "Anmeldung",
            recurrence: order.recurrence || "once",
            matching_mode: order.matchingMode || "offerten",
            remote_service: order.remoteService ? 1 : 0,
            country: order.countryIso || "CH",
            referred_by: order.referredBy || ""
          };
          return await startLeadOtp(payload, "/api/v1/requests", confirmEl, async function(data) {
            showConfirm(confirmEl, data.tracking_id, "sent");
            form.reset();
            populateCountryAndDial();
            syncDialFromCountry();
            syncCompanyFields();
          });
        }
        try {
          await saveOrder(order);
        } catch (err) {
          const orders = readLocalOrders();
          orders[order.reference] = order;
          localStorage.setItem("rovgo_orders", JSON.stringify(orders));
        }
        let emailStatus = "sent";
        try {
          const mail = await sendWeb3Forms(order);
          if (mail.skipped) emailStatus = "skipped";
          else if (!mail.ok) emailStatus = "failed";
        } catch (err) {
          emailStatus = "failed";
        }
        try {
          await persistRequestToBackend(order);
        } catch (err) {}
        postMainFormToD1(order);
        showConfirm(confirmEl, reference, emailStatus);
        form.reset();
        populateCountryAndDial();
        syncDialFromCountry();
        syncCompanyFields();
        if (typeof window.captureReferralCode === "function") {
          try { window.captureReferralCode(); } catch (err) {}
        }
        return true;
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    }

    function escapeHtml(value) {
      return String(value || "").replace(/[&<>"']/g, function(ch) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
      });
    }

    function twintBadgeSvg() {
      return '<svg class="pay-svg" viewBox="0 0 72 24" role="img" aria-label="TWINT"><rect width="72" height="24" rx="4" fill="#000"/><text x="36" y="16.5" text-anchor="middle" fill="#fff" font-size="11" font-weight="800" font-family="Arial, Helvetica, sans-serif">TWINT</text></svg>';
    }

    function stripeBadgeSvg() {
      return '<svg class="pay-svg" viewBox="0 0 62 24" role="img" aria-label="Stripe"><rect width="62" height="24" rx="4" fill="#635BFF"/><text x="31" y="16.5" text-anchor="middle" fill="#fff" font-size="11" font-weight="800" font-family="Arial, Helvetica, sans-serif">Stripe</text></svg>';
    }

    function openPartnerPayment(countryIso) {
      const iso = countryIso || lastUpsellCountryIso || activePricingCountryIso || currentFormCountryIso();
      const tier = getGeoPricingTier(iso);
      const paymentLink = getStripeCheckoutUrl(tier);
      if (/^https:\/\//.test(paymentLink)) {
        window.open(paymentLink, "_blank", "noopener,noreferrer");
        return;
      }
      setActivePricingCountry(iso);
      openOverlay("paymentModal");
    }

    function renderPartnerUpsell(countryIso) {
      const confirmEl = document.getElementById("mainConfirm");
      if (!confirmEl) return;
      lastUpsellCountryIso = String(countryIso || lastUpsellCountryIso || activePricingCountryIso || "CH").toUpperCase();
      const tier = getGeoPricingTier(lastUpsellCountryIso);
      const existing = confirmEl.querySelector(".partner-upsell");
      if (existing) existing.remove();
      const card = document.createElement("div");
      card.className = "partner-upsell";
      card.id = "partnerUpsell";
      card.innerHTML =
        "<h3>" + escapeHtml(tget("upsellTitle")) + "</h3>" +
        "<p>" + escapeHtml(tget("upsellIntro")) + "</p>" +
        '<p class="geo-price" id="upsellGeoPrice">' + escapeHtml(formatGeoPrice(tier.price, tier.yearly, tier.currency)) + "</p>" +
        '<p class="geo-tiers">' + escapeHtml(tget("geoTiersSummary")) + "</p>" +
        '<p class="geo-free">' + escapeHtml(tget("geoFirstFree")) + "</p>" +
        "<ul>" +
          "<li>" + escapeHtml(tget("upsellBenefit1")) + "</li>" +
          "<li>" + escapeHtml(tget("upsellBenefit2")) + "</li>" +
          "<li>" + escapeHtml(tget("upsellBenefit3")) + "</li>" +
          "<li>" + escapeHtml(tget("upsellBenefit4")) + "</li>" +
        "</ul>" +
        '<div class="upsell-badges">' + twintBadgeSvg() + stripeBadgeSvg() + "</div>" +
        "<p>" + escapeHtml(tget("upsellPayHint")) + "</p>" +
        '<button type="button" class="btn-submit" id="upsellCta">' + escapeHtml(tget("upsellCta")) + "</button>";
      confirmEl.appendChild(card);
      confirmEl.style.display = "block";
      const cta = document.getElementById("upsellCta");
      if (cta) cta.addEventListener("click", function() { openPartnerPayment(lastUpsellCountryIso); });
    }

    async function submitHomepageSignup(form, confirmEl) {
      if (!validateForm(form)) return false;
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      function showSignupError() {
        const alertBox = form.querySelector(".form-alert");
        if (alertBox) {
          alertBox.textContent = tget("signupError");
          alertBox.classList.add("open");
        }
      }
      try {
        const order = collectMainForm(form);
        const accountType = order.accountType || "";
        const payload = {
          company_name: (accountType === "company" && order.companyName) ? order.companyName : order.name,
          contact_name: order.name || "",
          email: order.email || "",
          phone: order.phone || "",
          sector: order.sector || "",
          professions: order.profession || "",
          city: order.city || "",
          postal_code: order.postalCode || "",
          country: order.countryIso || "CH",
          language: currentLang || "de",
          referred_by: order.referredBy || "",
          earning_model: order.billingMethod === "commission" ? "commission" : "subscription",
          requested_billing_method: order.billingMethod,
          billing_interval: order.billingInterval,
          subscription_plan: order.billingPlan,
          entity_type: ({ private: "human", company: "business", ai_agent: "ai_agent", other: "other" })[accountType] || "business",
          custom_entity_type: order.customEntityType,
          custom_billing_offer: order.customBillingOffer,
          receive_requests: true,
          consent: Boolean((form.querySelector('[name="consent"]') || {}).checked),
          website: ((form.querySelector('[name="honeypot"]') || {}).value || "")
        };
        const response = await fetch("/api/v1/providers/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const data = await response.json().catch(function() { return {}; });
        if (!response.ok) {
          showSignupError();
          return false;
        }
        const reviewRequired = Boolean(data && data.billing_review_required);
        confirmEl.innerHTML = "<strong>" + tget("confirmTitle") + "</strong><br><br>"
          + (reviewRequired ? tget("billingReviewSuccess") : (tget("signupSuccess") || ""));
        if (data && data.created && data.referral_code) {
          confirmEl.innerHTML += "<br><br><strong>" + escapeHtml(data.referral_code) + "</strong>";
        }
        if (!reviewRequired && data && data.created && payload.requested_billing_method === "subscription" && data.payment_link) {
          const pay = document.createElement("a");
          pay.className = "btn-submit btn-primary";
          pay.href = data.payment_link;
          pay.target = "_blank";
          pay.rel = "noopener noreferrer";
          pay.textContent = tget("paymentCtaLive") || "Konto eröffnen";
          confirmEl.appendChild(document.createElement("br"));
          confirmEl.appendChild(pay);
        } else if (!reviewRequired && data && data.created && payload.requested_billing_method === "subscription") {
          const warning = document.createElement("p");
          warning.textContent = tget("signupPaymentUnavailable");
          confirmEl.appendChild(warning);
          const contact = document.createElement("a");
          contact.href = "mailto:info@rovgo.ch";
          contact.textContent = "info@rovgo.ch";
          confirmEl.appendChild(contact);
        }
        confirmEl.style.display = "block";
        form.reset();
        populateCountryAndDial();
        syncDialFromCountry();
        syncCompanyFields();
        syncBillingChoice();
        syncTriCard();
        return true;
      } catch (err) {
        console.error("Could not confirm partner registration.");
        showSignupError();
        return false;
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    }

    document.getElementById("mainForm").addEventListener("submit", function(e) {
      e.preventDefault();
      if (e.target.honeypot && e.target.honeypot.value) return;
      if (triActiveTab === "anmeldung") {
        submitHomepageSignup(e.target, document.getElementById("mainConfirm"));
        return;
      }
      const accountType = ((e.target.querySelector('[name="accountType"]') || {}).value || "");
      const submittedCountryIso = ((e.target.querySelector("#countrySelect") || {}).value || "CH");
      Promise.resolve(submitTrackedForm(e.target, document.getElementById("mainConfirm"), collectMainForm)).then(function(ok) {
        if (ok && accountType === "company") {
          setActivePricingCountry(submittedCountryIso);
          renderPartnerUpsell(submittedCountryIso);
        }
      });
    });
    const herzensForm = document.getElementById("herzensForm");
    if (herzensForm) {
      herzensForm.addEventListener("submit", function(e) {
        e.preventDefault();
        if (e.target.honeypot && e.target.honeypot.value) return;
        submitTrackedForm(e.target, document.getElementById("herzensConfirm"), collectHerzensForm);
      });
    }

    const quickForm = document.getElementById("quickRequestForm");
    if (quickForm) {
      quickForm.addEventListener("submit", async function(e) {
        e.preventDefault();
        if (e.target.website && e.target.website.value) return;
        const alertBox = document.getElementById("quickRequestAlert");
        const confirmEl = document.getElementById("quickRequestConfirm");
        const text = ((document.getElementById("quickRequestText") || {}).value || "").trim();
        const contact = ((document.getElementById("quickRequestContact") || {}).value || "").trim();
        if (alertBox) { alertBox.classList.remove("open"); alertBox.textContent = ""; }
        if (!text || !contact) {
          if (alertBox) {
            alertBox.textContent = tget("quickError");
            alertBox.classList.add("open");
          }
          return;
        }
        const submitBtn = quickForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        if (confirmEl) {
          confirmEl.style.display = "block";
          confirmEl.textContent = tget("quickSending");
        }
        const payload = {
          description: text,
          contact: contact,
          consent: true,
          language: currentLang || "de",
          source: "Schnell anfragen",
          active_tab: "Schnell anfragen",
          referred_by: (function() { try { return sessionStorage.getItem("rovgo_ref") || ""; } catch (err) { return ""; } })(),
          website: ""
        };
        if (contact.indexOf("@") !== -1) payload.customer_email = contact;
        else payload.customer_phone = contact;
        try {
          const started = await startLeadOtp(payload, "/api/v1/quick-request", confirmEl, async function(data) {
            if (confirmEl) confirmEl.textContent = tget("quickDone") + " " + tget("refNumber") + ": " + (data.tracking_id || "");
            quickForm.reset();
          });
          if (!started && alertBox && confirmEl) {
            alertBox.textContent = confirmEl.textContent || tget("quickError");
            alertBox.classList.add("open");
            confirmEl.style.display = "none";
          }
        } catch (err) {
          if (confirmEl) confirmEl.style.display = "none";
          if (alertBox) {
            alertBox.textContent = tget("quickError");
            alertBox.classList.add("open");
          }
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    document.querySelectorAll("#stars span").forEach(function(s) {
      s.onclick = function() {
        const v = +s.dataset.v;
        document.getElementById("ratingValue").value = v;
        document.querySelectorAll("#stars span").forEach(function(x) { x.classList.toggle("active", +x.dataset.v <= v); });
      };
    });
    const reviewForm = document.getElementById("reviewForm");
    if (reviewForm) reviewForm.addEventListener("submit", function(e) {
      e.preventDefault();
      const form = e.target;
      const submitBtn = form.querySelector('button[type="submit"]');
      const rating = (document.getElementById("ratingValue") || {}).value || "0";
      const feedback = ((document.getElementById("reviewFeedbackText") || {}).value || "").trim();
      const orderRaw = ((document.getElementById("reviewOrderNumber") || {}).value || "").trim();
      if (submitBtn) submitBtn.disabled = true;
      Promise.resolve().then(async function() {
        let verifiedId = "";
        const parsedId = parseReviewOrderId(orderRaw);
        if (parsedId) {
          const recorded = await findRecordedReviewOrder(parsedId);
          if (recorded) verifiedId = parsedId;
        }
        try {
          await sendReviewWeb3Forms({
            rating: rating,
            feedback: feedback,
            verifiedId: verifiedId
          });
        } catch (err) {
          /* Keep the thank-you confirmation even if email delivery fails. */
        }
        renderReviewConfirm(verifiedId);
        form.reset();
        document.querySelectorAll("#stars span").forEach(function(x) { x.classList.remove("active"); });
      }).finally(function() {
        if (submitBtn) submitBtn.disabled = false;
      });
    });

    const trackInput = document.getElementById("trackInput");
    let trackTimer = null;
    let lastTrackedOrder = null;
    let lastTrackedNumber = "";

    function appendDetailLine(parent, label, value) {
      const p = document.createElement("p");
      const strong = document.createElement("strong");
      strong.textContent = label + ": ";
      p.appendChild(strong);
      p.appendChild(document.createTextNode(value || "-"));
      parent.appendChild(p);
    }

    function trackingShareUrl(reference) {
      const origin = (window.location && window.location.origin) ? window.location.origin : "https://rovgo.ch";
      return origin.replace(/\/$/, "") + "/?track=" + encodeURIComponent(reference);
    }

    function copyTextFallback(text) {
      return new Promise(function(resolve, reject) {
        try {
          const area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.insetInlineStart = "-9999px";
          document.body.appendChild(area);
          area.select();
          const ok = document.execCommand("copy");
          area.remove();
          if (ok) resolve();
          else reject(new Error("copy failed"));
        } catch (err) {
          reject(err);
        }
      });
    }

    function copyTextSafe(text) {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        return navigator.clipboard.writeText(text).catch(function() {
          return copyTextFallback(text);
        });
      }
      return copyTextFallback(text);
    }

    function renderTrackTimeline(order, num) {
      const timeline = document.getElementById("trackTimeline");
      const details = document.getElementById("trackDetails");
      if (!timeline || !details) return;
      timeline.replaceChildren();
      details.replaceChildren();
      const title = document.createElement("h3");
      title.textContent = tget("trackTimelineTitle");
      timeline.appendChild(title);
      const list = document.createElement("ol");
      list.className = "track-steps";
      const steps = [
        { state: "done", label: tget("trackStepReceived"), hint: tget("trackStepReceivedHint"), mark: "✓" },
        { state: "active", label: tget("trackStepMatching"), hint: tget("trackStepMatchingHint"), mark: "2" },
        { state: "next", label: tget("trackStepOffers"), hint: tget("trackStepOffersHint"), mark: "3" }
      ];
      steps.forEach(function(step) {
        const item = document.createElement("li");
        item.className = "track-step " + step.state;
        const dot = document.createElement("div");
        dot.className = "track-step-dot";
        dot.textContent = step.mark;
        const body = document.createElement("div");
        body.className = "track-step-body";
        const strong = document.createElement("strong");
        strong.textContent = step.label;
        const hint = document.createElement("span");
        hint.textContent = step.hint;
        body.appendChild(strong);
        body.appendChild(hint);
        item.appendChild(dot);
        item.appendChild(body);
        list.appendChild(item);
      });
      timeline.appendChild(list);
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "track-copy-btn";
      copyBtn.textContent = tget("trackCopy");
      const feedback = document.createElement("div");
      feedback.className = "track-copy-feedback";
      copyBtn.addEventListener("click", function() {
        const payload = trackingShareUrl(order.reference || num);
        copyTextSafe(payload).then(function() {
          feedback.textContent = tget("trackCopied");
          feedback.classList.add("show");
        }).catch(function() {
          feedback.textContent = tget("trackCopyFail");
          feedback.classList.add("show");
        });
      });
      timeline.appendChild(copyBtn);
      timeline.appendChild(feedback);
      timeline.classList.add("open");

      const statusLabel = order.status === "processing" ? tget("statusProcessing") : (order.status || tget("statusProcessing"));
      const place = [order.city, order.canton || order.region, order.country].filter(Boolean).join(", ");
      appendDetailLine(details, tget("detailNumber"), order.reference || num);
      appendDetailLine(details, tget("detailStatus"), statusLabel);
      appendDetailLine(details, tget("detailDate"), order.createdAt ? new Date(order.createdAt).toLocaleString(currentLang === "de" ? "de-CH" : currentLang) : "-");
      appendDetailLine(details, tget("detailType"), order.type === "herzensprojekt" ? tget("herzensTitle") : tget("requestTitle"));
      if (order.sectorTitle || order.sector) appendDetailLine(details, tget("sectorLabel"), order.sectorTitle || sectorTitleFor(order.sector));
      appendDetailLine(details, tget("detailDesc"), order.description || "-");
      appendDetailLine(details, tget("detailPlace"), place || "-");
      details.classList.add("open");
    }

    async function runTrackLookup(showEmptyError) {
      const num = digitsOnly(trackInput.value);
      const res = document.getElementById("trackResult");
      const details = document.getElementById("trackDetails");
      const timeline = document.getElementById("trackTimeline");
      details.classList.remove("open");
      details.replaceChildren();
      if (timeline) {
        timeline.classList.remove("open");
        timeline.replaceChildren();
      }
      setTrackActionsVisible(false);
      if (!num) {
        lastTrackedOrder = null;
        lastTrackedNumber = "";
        if (showEmptyError) {
          res.textContent = tget("trackNeedNumber");
          res.style.color = "#dc2626";
        } else {
          res.textContent = "";
        }
        return;
      }
      res.textContent = tget("trackChecking");
      res.style.color = "#4b5563";
      const order = await lookupOrder(num);
      if (order) {
        lastTrackedOrder = order;
        lastTrackedNumber = num;
        const statusLabel = order.status === "processing" ? tget("statusProcessing") : (order.status || tget("statusProcessing"));
        res.textContent = tget("detailStatus") + ": " + statusLabel + " · " + (order.reference || num);
        res.style.color = "#16a34a";
        renderTrackTimeline(order, num);
        setTrackActionsVisible(true);
      } else if (showEmptyError || num.length >= 5) {
        lastTrackedOrder = null;
        lastTrackedNumber = "";
        res.textContent = tget("trackMissing");
        res.style.color = "#dc2626";
      } else {
        res.textContent = "";
      }
    }
    trackInput.addEventListener("input", function() {
      const cleaned = digitsOnly(trackInput.value);
      if (trackInput.value !== cleaned) trackInput.value = cleaned;
      clearTimeout(trackTimer);
      trackTimer = setTimeout(function() { runTrackLookup(false); }, 120);
    });

    document.getElementById("trackBtn").addEventListener("click", function() {
      runTrackLookup(true);
    });

    function openOverlay(id) {
      const el = document.getElementById(id);
      if (el) el.classList.add("open");
    }
    function closeOverlay(id) {
      const el = document.getElementById(id);
      if (el) el.classList.remove("open");
    }
    function openLegal(key) {
      const page = LEGAL_PAGES[key];
      if (!page) return;
      document.getElementById("legalModalTitle").textContent = page.title;
      document.getElementById("legalModalBody").innerHTML = page.html;
      document.getElementById("legalModalPageLink").href = page.href;
      populateLegalInfo(document.getElementById("legalModalBody"));
      styleInlineRovgo(document.getElementById("legalModalBody"));
      openOverlay("legalModal");
    }

    function populateLegalInfo(root) {
      const info = ROVGO_CONFIG.legalInfo || {};
      const scope = root || document;
      scope.querySelectorAll("[data-legal-company]").forEach(function(el) {
        if (info.companyName) el.textContent = info.companyName;
      });
      scope.querySelectorAll("[data-legal-owner]").forEach(function(el) {
        if (info.ownerName && info.ownerName !== "[wird nachgetragen]") el.textContent = info.ownerName;
      });
      scope.querySelectorAll("[data-legal-uid]").forEach(function(el) {
        el.textContent = info.uidNumber || "Einzelunternehmen";
      });
      scope.querySelectorAll("[data-legal-address]").forEach(function(el) {
        if (info.address) el.textContent = info.address;
      });
      scope.querySelectorAll("[data-legal-email]").forEach(function(el) {
        if (!info.email) return;
        el.textContent = info.email;
        if (el.tagName === "A") el.setAttribute("href", "mailto:" + info.email);
      });
    }
    document.querySelectorAll("[data-legal]").forEach(function(link) {
      link.addEventListener("click", function(e) {
        e.preventDefault();
        openLegal(link.dataset.legal);
      });
    });
    document.getElementById("legalModalClose").addEventListener("click", function() { closeOverlay("legalModal"); });
    document.getElementById("legalModal").addEventListener("click", function(e) {
      if (e.target.id === "legalModal") closeOverlay("legalModal");
    });
    document.getElementById("paymentModalClose").addEventListener("click", function() { closeOverlay("paymentModal"); });
    document.getElementById("paymentModal").addEventListener("click", function(e) {
      if (e.target.id === "paymentModal") closeOverlay("paymentModal");
    });
    const paymentTierSelect = document.getElementById("paymentTierSelect");
    if (paymentTierSelect) {
      paymentTierSelect.addEventListener("change", function() {
        paymentTierManual = paymentTierSelect.value || "TIER_1_CH";
        updateGeoPricing();
      });
    }
    const paymentCountrySelect = document.getElementById("paymentCountrySelect");
    if (paymentCountrySelect) {
      paymentCountrySelect.addEventListener("change", function() {
        setActivePricingCountry(paymentCountrySelect.value || "CH");
      });
    }
    const paymentAccountTypeWrap = document.getElementById("paymentAccountType");
    if (paymentAccountTypeWrap) {
      paymentAccountTypeWrap.addEventListener("click", function(e) {
        const btn = e.target.closest("[data-account-type]");
        if (!btn) return;
        paymentAccountType = btn.getAttribute("data-account-type") === "business" ? "business" : "private";
        updateGeoPricing();
      });
    }
    const paymentHerzensprojektLink = document.getElementById("paymentHerzensprojektLink");
    if (paymentHerzensprojektLink) {
      paymentHerzensprojektLink.addEventListener("click", function(e) {
        e.preventDefault();
        closeOverlay("paymentModal");
        const target = document.getElementById("herzensprojekt") || document.getElementById("herzensForm");
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    document.addEventListener("keydown", function(e) {
      if (e.key === "Escape") {
        const qrModal = document.getElementById("rovgo-qrbill-modal");
        if (qrModal && qrModal.classList.contains("open")) return;
        closeOverlay("legalModal");
        closeOverlay("paymentModal");
      }
    });

    function setupPartnerCtas() {
      document.querySelectorAll(".js-partner-cta").forEach(function(el) {
        el.addEventListener("click", function(e) {
          e.preventDefault();
          setActivePricingCountry(currentFormCountryIso());
          openOverlay("paymentModal");
        });
      });
      updateGeoPricing();
    }
    setupPartnerCtas();

    document.getElementById("stickyStart").addEventListener("click", function() {
      document.getElementById("mainForm").scrollIntoView({ behavior: "smooth", block: "start" });
      const desc = document.getElementById("descInput");
      if (desc) desc.focus({ preventScroll: true });
    });
    document.getElementById("stickyTrack").addEventListener("click", function() {
      document.getElementById("trackSection").scrollIntoView({ behavior: "smooth", block: "start" });
      const track = document.getElementById("trackInput");
      if (track) track.focus({ preventScroll: true });
    });

    const chatMessages = document.getElementById("chatMessages");
    const chatInput = document.getElementById("chatInput");
    const chatBox = document.getElementById("aiChatSection");
    function revealChatMessages() {
      if (chatBox) {
        chatBox.classList.remove("is-empty");
        chatBox.classList.add("has-messages");
      }
      if (chatMessages) chatMessages.classList.remove("is-empty");
    }
    function escapeRegExp(value) {
      return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function normalizeMatchText(value) {
      return String(value || "")
        .toLowerCase()
        .replace(/[أإآٱ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي")
        .replace(/ؤ/g, "و")
        .replace(/ئ/g, "ي")
        .replace(/ـ/g, "")
        .replace(/ß/g, "ss");
    }

    function keywordHits(query, keyword) {
      const raw = normalizeMatchText(query);
      const key = normalizeMatchText(keyword);
      if (!key) return false;
      if (key.length <= 3) {
        try {
          const re = new RegExp("(^|[^\\p{L}\\p{N}])" + escapeRegExp(key) + "([^\\p{L}\\p{N}]|$)", "iu");
          return re.test(raw);
        } catch (err) {
          return raw.indexOf(key) !== -1;
        }
      }
      return raw.indexOf(key) !== -1;
    }

    function sectorKeywordList(code) {
      return (AI_SECTOR_KEYWORDS[code] || []).concat(AI_SECTOR_KEYWORDS_V3[code] || []);
    }

    const AI_SERVICE_BONUS = {
      F: ["klempner","sanitär","sanitaer","elektriker","maler","handwerk","plumber","electrician","سباك","كهربائي","مقاول","دهان","تكييف"],
      H: ["zügeln","zuegeln","umzug","moving","نقل عفش","شحن"],
      K: ["webdesign","website","software","موقع","تطبيق"],
      L: ["treuhand","steuerberater","accountant","محاسب","تأمين","krankenkasse"],
      M: ["immobilien","makler","real estate"],
      N: ["anwalt","lawyer","محامي","übersetzer","ترجمة","marketing","تسويق"],
      O: ["putzen","reinigung","cleaning","تنظيف","nettoyage","pulizia"],
      Q: ["lehrer","teacher","مدرس","nachhilfe"],
      R: ["arzt","doctor","دكتور","طبيب","zahnarzt"],
      T: ["coiffeur","garage","حلاق"]
    };

    function matchAiSectorByKeywords(query) {
      let bestCode = "ROVGO";
      let bestScore = 0;
      Object.keys(AI_SECTOR_KEYWORDS).forEach(function(code) {
        let score = 0;
        sectorKeywordList(code).forEach(function(keyword) {
          if (keywordHits(query, keyword)) score += Math.max(String(keyword).length, 2);
        });
        (AI_SERVICE_BONUS[code] || []).forEach(function(keyword) {
          if (keywordHits(query, keyword)) score += 18;
        });
        const title = sectorTitleFor(code);
        if (title && keywordHits(query, title)) score += Math.max(title.length, 4);
        if (score > bestScore) {
          bestScore = score;
          bestCode = code;
        }
      });
      return bestCode;
    }

    function matchAiSector(query) {
      const cleaned = String(query || "").trim();
      const compact = normalizeMatchText(cleaned).replace(/[^a-z0-9\u00c0-\u024f\u0600-\u06ff]+/g, "");
      if (cleaned.length <= 40 && SECTOR_PARAM_ALIASES[compact]) return SECTOR_PARAM_ALIASES[compact];
      if (/^[a-v]$/i.test(cleaned)) return cleaned.toUpperCase();
      return matchAiSectorByKeywords(query);
    }

    function sectorTitleFor(code) {
      if (!code || code === "ROVGO") return tget("catOther");
      return tget("cat_" + code) || tget("catOther");
    }

    function sectorTipFor(code) {
      return (!code || code === "ROVGO") ? tget("aiTipOther") : (tget("aiTip" + code) || tget("aiTipOther"));
    }

    function jumpToRequestForm(mode) {
      const signup = mode === "anmeldung";
      setTriTab(signup ? "anmeldung" : "anfrage", false);
      if (signup) {
        const card = document.getElementById("partner");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        const desc = document.getElementById("descInput");
        if (desc) desc.focus({ preventScroll: true });
      }
    }

    function setSelectedSector(code) {
      const select = document.getElementById("sectorSelect");
      if (!select) return;
      const value = code && (code === "ROVGO" || /^[A-V]$/.test(code)) ? code : "";
      select.value = value;
    }

    function sanitizePlainText(value, maxLen) {
      return String(value || "")
        .replace(/[\u0000-\u001F\u007F]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maxLen || 2000);
    }

    function clipSummary(text) {
      const clean = sanitizePlainText(text, 2000);
      if (clean.length <= 180) return clean;
      return clean.slice(0, 177) + "…";
    }

    function buildAnalysisSummary(sectorTitle, userQuery, tip) {
      const lead = tget("aiSummaryLead").replace("{sector}", sectorTitle);
      const excerpt = clipSummary(userQuery);
      return lead + " " + excerpt + " " + tip;
    }

    const ADVISOR_TIMING = [
      { id: "urgent", key: "aiTimingUrgent" },
      { id: "week", key: "aiTimingWeek" },
      { id: "consult", key: "aiTimingConsult" }
    ];

    let chatHistory = [];
    let lastAdvisorComposed = "";

    function historyQuery(item) {
      return typeof item === "string" ? item : String((item && item.query) || "");
    }

    function historyTiming(item) {
      return typeof item === "string" ? "" : String((item && item.timing) || "");
    }

    function timingLabelFor(timingId) {
      const found = ADVISOR_TIMING.find(function(entry) { return entry.id === timingId; });
      return found ? tget(found.key) : "";
    }

    function composeAdvisorRequest(sectorCode, userQuery, timingId) {
      const sectorTitle = sectorTitleFor(sectorCode);
      const request = sanitizePlainText(userQuery, 1800);
      const timingLabel = timingLabelFor(timingId);
      return [
        tget("aiComposeSectorLabel") + ": " + sectorTitle,
        tget("aiComposeRequestLabel") + ": " + request,
        tget("aiComposeTimingLabel") + ": " + timingLabel
      ].join("\n").slice(0, 2000);
    }

    function applyAdvisorPrefill(sectorCode, composed, shouldScroll) {
      const desc = document.getElementById("descInput");
      if (!desc) return;
      setSelectedSector(sectorCode);
      desc.value = String(composed || "").slice(0, 2000);
      desc.classList.add("ai-highlight");
      setTimeout(function() { desc.classList.remove("ai-highlight"); }, 2200);
      desc.dispatchEvent(new Event("input", { bubbles: true }));
      desc.dispatchEvent(new Event("change", { bubbles: true }));
      lastAdvisorComposed = desc.value;
      if (shouldScroll) jumpToRequestForm();
    }

    function applyAdvisorChoice(index, timingId, shouldScroll) {
      const item = chatHistory[index];
      if (!item || typeof item === "string") return;
      item.timing = timingId;
      const query = historyQuery(item);
      const code = matchAiSector(query);
      applyAdvisorPrefill(code, composeAdvisorRequest(code, query, timingId), shouldScroll);
    }

    function maybeRefreshAdvisorPrefill() {
      if (!chatHistory.length || !lastAdvisorComposed) return;
      const desc = document.getElementById("descInput");
      if (!desc || desc.value !== lastAdvisorComposed) return;
      for (let i = chatHistory.length - 1; i >= 0; i -= 1) {
        const timing = historyTiming(chatHistory[i]);
        if (!timing) continue;
        const query = historyQuery(chatHistory[i]);
        const code = matchAiSector(query);
        applyAdvisorPrefill(code, composeAdvisorRequest(code, query, timing), false);
        return;
      }
    }

    function appendUserBubble(text) {
      const userRow = document.createElement("div");
      userRow.className = "ai-msg-row user";
      const bubble = document.createElement("span");
      bubble.className = "ai-user-bubble";
      bubble.textContent = text;
      userRow.appendChild(bubble);
      chatMessages.appendChild(userRow);
    }

    function appendAiReply(item, index) {
      const userQuery = historyQuery(item);
      const selectedTiming = historyTiming(item);
      const code = matchAiSector(userQuery);
      const sectorTitle = sectorTitleFor(code);
      const tip = sectorTipFor(code);
      const row = document.createElement("div");
      row.className = "ai-msg-row agent";
      const card = document.createElement("div");
      card.className = "ai-analysis-card";
      card.setAttribute("data-ai-sector", code);
      card.setAttribute("data-ai-advisor", "1");
      const heading = document.createElement("h4");
      heading.textContent = tget("aiAnalysisTitle");
      const sectorLine = document.createElement("p");
      sectorLine.className = "ai-sector-line";
      sectorLine.textContent = tget("aiMatchLabel") + ": " + sectorTitle;
      const summaryLabel = document.createElement("p");
      summaryLabel.className = "ai-summary-label";
      summaryLabel.textContent = tget("aiSummaryLabel");
      const summary = document.createElement("p");
      summary.textContent = buildAnalysisSummary(sectorTitle, userQuery, tip);
      const badge = document.createElement("div");
      badge.className = "ai-qualify";
      badge.textContent = tget("aiQualify") || tget("commissionLine");
      const followUp = document.createElement("p");
      followUp.className = "ai-followup";
      followUp.textContent = tget("aiFollowUpQuestion");
      const replies = document.createElement("div");
      replies.className = "ai-quick-replies";
      replies.setAttribute("role", "group");
      replies.setAttribute("aria-label", tget("aiFollowUpQuestion"));
      ADVISOR_TIMING.forEach(function(entry) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ai-quick-btn" + (selectedTiming === entry.id ? " is-selected" : "");
        btn.setAttribute("data-ai-timing", entry.id);
        btn.setAttribute("aria-pressed", selectedTiming === entry.id ? "true" : "false");
        btn.textContent = tget(entry.key);
        btn.addEventListener("click", function() {
          applyAdvisorChoice(index, entry.id, true);
          renderChatHistory();
        });
        replies.appendChild(btn);
      });
      const confirm = document.createElement("div");
      confirm.className = "ai-advisor-confirm" + (selectedTiming ? " is-visible" : "");
      confirm.setAttribute("role", "status");
      confirm.textContent = selectedTiming ? tget("aiAdvisorConfirmed") : "";
      const hint = document.createElement("p");
      hint.className = "ai-advisor-hint";
      hint.textContent = selectedTiming ? tget("aiAdvisorChangeHint") : "";
      if (!selectedTiming) hint.hidden = true;
      card.appendChild(heading);
      card.appendChild(sectorLine);
      card.appendChild(summaryLabel);
      card.appendChild(summary);
      card.appendChild(badge);
      card.appendChild(followUp);
      card.appendChild(replies);
      card.appendChild(confirm);
      card.appendChild(hint);
      row.appendChild(card);
      chatMessages.appendChild(row);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function renderChatHistory() {
      if (!chatMessages) return;
      chatMessages.replaceChildren();
      if (!chatHistory.length) {
        chatMessages.classList.add("is-empty");
        if (chatBox) {
          chatBox.classList.add("is-empty");
          chatBox.classList.remove("has-messages");
        }
        return;
      }
      revealChatMessages();
      chatHistory.forEach(function(item, index) {
        appendUserBubble(historyQuery(item));
        appendAiReply(item, index);
      });
    }

    let founderSpotsRemaining = 199;

    function founderSpotsLabel(count) {
      const template = tget("founderSpotsRemaining") || "";
      return String(template).replace("{n}", String(count));
    }

    function renderFounderSpots() {
      const text = founderSpotsLabel(founderSpotsRemaining);
      ["founderSpotsLiveModal"].forEach(function(id) {
        const el = document.getElementById(id);
        if (!el) return;
        el.dataset.remaining = String(founderSpotsRemaining);
        el.textContent = text;
      });
    }

    function hydrateFounderSpots() {
      renderFounderSpots();
      if (typeof fetch !== "function") return;
      fetch("/api/v1/founder-spots", { headers: { Accept: "application/json" } })
        .then(function(res) { return res.ok ? res.json() : null; })
        .then(function(data) {
          if (!data || typeof data.total_remaining !== "number") return;
          founderSpotsRemaining = Math.max(0, Math.min(199, Number(data.total_remaining)));
          renderFounderSpots();
        })
        .catch(function() {});
    }

    function refreshDynamicUi() {
      renderChatHistory();
      maybeRefreshAdvisorPrefill();
      if (lastTrackedOrder && lastTrackedNumber) {
        const res = document.getElementById("trackResult");
        const statusLabel = lastTrackedOrder.status === "processing" ? tget("statusProcessing") : (lastTrackedOrder.status || tget("statusProcessing"));
        if (res) {
          res.textContent = tget("detailStatus") + ": " + statusLabel + " · " + (lastTrackedOrder.reference || lastTrackedNumber);
          res.style.color = "#16a34a";
        }
        renderTrackTimeline(lastTrackedOrder, lastTrackedNumber);
      }
      if (reviewConfirmVisible) renderReviewConfirm(lastVerifiedReviewId);
    }

    document.getElementById("chatSend").addEventListener("click", function() {
      const text = chatInput.value.trim();
      if (!text) return;
      revealChatMessages();
      const item = { query: text, timing: "" };
      chatHistory.push(item);
      appendUserBubble(text);
      chatInput.value = "";
      appendAiReply(item, chatHistory.length - 1);
      chatMessages.scrollTop = chatMessages.scrollHeight;
      const applyLocal = function() {
        const code = matchAiSector(text);
        if (code) setSelectedSector(code);
        const hits = searchCatalog(text, { limit: 1 });
        const profession = document.getElementById("professionInput");
        if (profession && hits[0] && hits[0].type === "profession") profession.value = hits[0].title;
        const desc = document.getElementById("descInput");
        if (desc && !desc.value.trim()) desc.value = text;
      };
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timer = setTimeout(function() { if (controller) controller.abort(); }, 15000);
      const status = document.getElementById("chatAiStatus");
      const chatSend = document.getElementById("chatSend");
      if (status) status.textContent = tget("aiAssistBusy");
      if (chatSend) chatSend.disabled = true;
      import("/rovgo-ai-privacy.js").then(function(ai) {
        return ai.requestAiDescription({
          text: text, lang: currentLang, signal: controller ? controller.signal : undefined
        }).then(function(data) { return { data: data, restoredText: ai.restoreAiText(data.text, text) }; });
      }).then(function(result) {
        clearTimeout(timer);
        if (chatSend) chatSend.disabled = false;
        const data = result.data;
        if (!data || data.source !== "workers-ai") {
          applyLocal();
          if (status) status.textContent = tget("aiAssistError");
          return;
        }
        if (data.suggestedSector) setSelectedSector(data.suggestedSector);
        const profession = document.getElementById("professionInput");
        if (profession && data.suggestedProfession) profession.value = data.suggestedProfession;
        const desc = document.getElementById("descInput");
        if (desc && !desc.value.trim()) desc.value = result.restoredText || text;
        if (status) status.textContent = tget("aiAssistDone");
      }).catch(function() {
        clearTimeout(timer);
        if (chatSend) chatSend.disabled = false;
        applyLocal();
        if (status) status.textContent = tget("aiAssistError");
      });
    });
    chatInput.addEventListener("keypress", function(e) { if (e.key === "Enter") document.getElementById("chatSend").click(); });

    function sanitizeQueryValue(value, maxLen) {
      return sanitizePlainText(value, maxLen);
    }

    function resolveSectorParam(raw) {
      const cleaned = sanitizeQueryValue(raw, 80);
      if (!cleaned) return "";
      const compact = normalizeMatchText(cleaned).replace(/[^a-z0-9\u00c0-\u024f\u0600-\u06ff]+/g, "");
      if (SECTOR_PARAM_ALIASES[compact]) return SECTOR_PARAM_ALIASES[compact];
      if (/^[a-v]$/i.test(cleaned)) return cleaned.toUpperCase();
      if (/^rovgo$/i.test(cleaned) || /sonstiges|individuell|other|custom/i.test(cleaned)) return "ROVGO";
      const langs = Object.keys(translations);
      for (let i = 0; i < langs.length; i += 1) {
        const pack = translations[langs[i]] || {};
        for (let code = 65; code <= 86; code += 1) {
          const letter = String.fromCharCode(code);
          const title = pack["cat_" + letter];
          if (title && normalizeMatchText(title) === normalizeMatchText(cleaned)) return letter;
        }
        if (pack.catOther && normalizeMatchText(pack.catOther) === normalizeMatchText(cleaned)) return "ROVGO";
      }
      const matched = matchAiSectorByKeywords(cleaned);
      return matched || "";
    }

    function resolveCountryParam(raw) {
      const cleaned = sanitizeQueryValue(raw, 80);
      if (!cleaned) return "";
      let iso = cleaned.toUpperCase();
      if (iso === "UK") iso = "GB";
      if (/^[A-Z]{2}$/.test(iso) && countryByIso(iso)) return iso;
      const needle = normalizeMatchText(cleaned);
      const found = (window.ROVGO_COUNTRIES || []).find(function(country) {
        return normalizeMatchText(country.iso) === needle
          || normalizeMatchText(country.de) === needle
          || normalizeMatchText(country.en) === needle;
      });
      return found ? found.iso : "";
    }

    function applyCountrySelection(iso) {
      if (!iso) return;
      const countryCombo = document.getElementById("countryCombo");
      const countrySelect = document.getElementById("countrySelect");
      if (countryCombo) setComboValue(countryCombo, iso, false);
      if (countrySelect) countrySelect.value = iso;
      syncDialFromCountry();
      setActivePricingCountry(iso);
    }

    function applyUrlQueryParams() {
      let params;
      try {
        params = new URLSearchParams(window.location.search);
      } catch (err) {
        return;
      }
      const sectorRaw = sanitizeQueryValue(params.get("sector"), 80);
      const queryRaw = sanitizeQueryValue(params.get("q"), 2000);
      const countryRaw = sanitizeQueryValue(params.get("country"), 80);
      const cityRaw = sanitizeQueryValue(params.get("city"), 80);
      const langRaw = sanitizeQueryValue(params.get("lang"), 8).toLowerCase();
      const trackRaw = digitsOnly(params.get("track") || "").slice(0, 12);
      const partnerRaw = sanitizeQueryValue(params.get("partner"), 80);
      let shouldScrollForm = false;

      if (langRaw && translations[langRaw]) applyLang(langRaw);

      if (partnerRaw) {
        let note = document.getElementById("rovgoPartnerNote");
        if (!note) {
          note = document.createElement("p");
          note.id = "rovgoPartnerNote";
          note.setAttribute("role", "status");
          const hero = document.querySelector(".hero") || document.querySelector("main") || document.body;
          hero.insertBefore(note, hero.firstChild);
        }
        note.textContent = "Direktanfrage für Partner: " + partnerRaw;
        note.style.cssText = "margin:0 0 14px;padding:10px 12px;border:1px solid rgba(224,90,80,0.35);border-radius:10px;background:#fff7f6;color:#111111;font-weight:700;";
      }

      if (countryRaw) {
        const iso = resolveCountryParam(countryRaw);
        if (iso) applyCountrySelection(iso);
      }
      if (sectorRaw) {
        const code = resolveSectorParam(sectorRaw);
        if (code) {
          setSelectedSector(code);
          shouldScrollForm = true;
        }
      }
      if (queryRaw) {
        const desc = document.getElementById("descInput");
        if (desc && !String(desc.value || "").trim()) desc.value = queryRaw;
        const quick = document.getElementById("quickRequestText");
        if (quick && !String(quick.value || "").trim()) quick.value = queryRaw;
        const search = document.getElementById("mainSearch");
        if (search && !String(search.value || "").trim()) search.value = queryRaw;
        runUnifiedSearch(queryRaw, false);
        if (!sectorRaw) {
          const guessed = matchAiSector(queryRaw);
          if (guessed) setSelectedSector(guessed);
        }
        shouldScrollForm = true;
      }
      if (cityRaw) {
        const cityInputs = document.querySelectorAll('input[name="city"]');
        cityInputs.forEach(function(input) {
          if (!String(input.value || "").trim()) input.value = cityRaw;
        });
      }
      if (trackRaw) {
        const track = document.getElementById("trackInput");
        if (track) track.value = trackRaw;
        runTrackLookup(true);
        const section = document.getElementById("trackSection");
        if (section && !shouldScrollForm) section.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      if (shouldScrollForm) {
        setTimeout(jumpToRequestForm, 80);
      }
    }


    var triActiveTab = "anmeldung";
    function triText(key, fallback) {
      const t = translations[currentLang] || translations.de;
      return (t && t[key]) || (translations.de && translations.de[key]) || fallback;
    }
    function syncTriCard() {
      const card = document.getElementById("partner");
      if (!card || !card.classList.contains("tri-card")) return;
      const tab = triActiveTab === "anmeldung" ? "anmeldung" : "anfrage";
      const mainPanel = document.getElementById("triPanelMain");
      const panelHost = document.getElementById(tab === "anfrage" ? "requestFormHost" : "providerFormHost");
      if (mainPanel) {
        if (panelHost && mainPanel.parentElement !== panelHost) panelHost.appendChild(mainPanel);
        mainPanel.hidden = false;
        mainPanel.setAttribute("aria-labelledby", tab === "anfrage" ? "requestDialogTitle" : "providerHeading");
      }
      const subtitle = document.getElementById("triCardSubtitle");
      if (subtitle) {
        subtitle.textContent = tab === "anfrage"
          ? triText("tabRequestSubtitle", "Beschreiben Sie den Auftrag. Wir leiten ihn an passende Anbieter weiter.")
          : triText("tabSignupSubtitle", "Ihr Anbieterprofil");
      }
      const activeName = tab === "anfrage" ? "Anfrage senden" : "Anmeldung";
      const hidden = document.getElementById("activeTabInput");
      if (hidden) { hidden.value = activeName; hidden.setAttribute("value", activeName); }
      const submit = document.getElementById("mainFormSubmit");
      if (submit) {
        submit.textContent = tab === "anfrage" ? triText("sendRequest", "Anfrage senden") : triText("tabFreeSubmit", "Anmeldung");
      }
      const recurrenceGroup = document.getElementById("recurrenceGroup");
      if (recurrenceGroup) recurrenceGroup.hidden = tab !== "anfrage";
      const matchingModeGroup = document.getElementById("matchingModeGroup");
      if (matchingModeGroup) matchingModeGroup.hidden = tab !== "anfrage";
      const descBox = document.getElementById("descBox");
      if (descBox) descBox.hidden = tab !== "anfrage";
      const descInput = document.getElementById("descInput");
      if (descInput) descInput.required = tab === "anfrage";
      const preferEfzRow = document.getElementById("preferEfzRow");
      if (preferEfzRow) preferEfzRow.hidden = tab !== "anfrage";
      const accountBlock = document.getElementById("accountTypeBlock");
      if (accountBlock) accountBlock.hidden = tab !== "anmeldung";
      const earningModelBlock = document.getElementById("earningModelBlock");
      if (earningModelBlock) earningModelBlock.hidden = tab !== "anmeldung";
      const signupConsentRow = document.getElementById("signupConsentRow");
      if (signupConsentRow) signupConsentRow.hidden = tab !== "anmeldung";
      syncCompanyFields();
    }
    function setTriTab(tab, focusTab) {
      if (tab !== "anmeldung" && tab !== "anfrage") tab = "anmeldung";
      triActiveTab = tab; syncTriCard();
      const dialog = document.getElementById("requestDialog");
      if (dialog && tab === "anfrage" && !dialog.open) dialog.showModal();
      if (dialog && tab === "anmeldung" && dialog.open) dialog.close();
      if (focusTab && tab === "anfrage") {
        const input = document.getElementById("descInput");
        if (input) input.focus();
      }
    }
    function setupTriCard() {
      const button = document.getElementById("tabAnfrage");
      const close = document.getElementById("requestDialogClose");
      const dialog = document.getElementById("requestDialog");
      if (button) button.addEventListener("click", function() { setTriTab("anfrage", true); });
      document.querySelectorAll("[data-signup-account]").forEach(function(link) {
        link.addEventListener("click", function(event) {
          event.preventDefault();
          setTriTab("anmeldung", false);
          setAccountType(link.getAttribute("data-signup-account"));
          jumpToRequestForm("anmeldung");
        });
      });
      if (close) close.addEventListener("click", function() { setTriTab("anmeldung", false); });
      if (dialog) dialog.addEventListener("close", function() {
        if (triActiveTab === "anfrage") setTriTab("anmeldung", false);
      });
      syncTriCard();
    }
    setupTriCard();

    function setTrackActionsVisible(on) {
      const box = document.getElementById("trackActions");
      if (box) box.classList.toggle("is-visible", !!on);
      const legacyPrint = document.getElementById("rovgo-print-receipt");
      if (legacyPrint) legacyPrint.hidden = !on;
    }
    const trackPrintBtn = document.getElementById("trackPrintBtn");
    if (trackPrintBtn) trackPrintBtn.addEventListener("click", function() {
      try { window.print(); } catch (err) {}
    });
    const trackShareBtn = document.getElementById("trackShareBtn");
    if (trackShareBtn) trackShareBtn.addEventListener("click", function() {
      const ref = lastTrackedNumber || (lastTrackedOrder && lastTrackedOrder.reference) || "";
      if (!ref) return;
      const payload = trackingShareUrl(ref);
      if (navigator.share) {
        navigator.share({ title: "ROVGO", text: String(ref), url: payload }).catch(function() {
          copyTextSafe(payload);
        });
      } else {
        copyTextSafe(payload);
      }
    });

    let searchPlaceholderTimer = 0;
    let searchPlaceholderIndex = 0;
    function startSearchPlaceholderRotation() {
      const input = document.getElementById("mainSearch");
      if (!input) return;
      const keys = ["searchPh1", "searchPh2", "searchPh3"];
      function tick() {
        if (document.activeElement === input || String(input.value || "").trim()) return;
        const key = keys[searchPlaceholderIndex % keys.length];
        input.setAttribute("placeholder", tget(key) || "z. B. Maler …");
        searchPlaceholderIndex += 1;
      }
      tick();
      if (searchPlaceholderTimer) window.clearInterval(searchPlaceholderTimer);
      searchPlaceholderTimer = window.setInterval(tick, 2800);
    }

    function renderFooterSocial() {
      const host = document.getElementById("footerSocial");
      if (!host) return;
      const list = Array.isArray(window.ROVGO_SOCIAL) ? window.ROVGO_SOCIAL.filter(function(item) {
        return item && String(item.href || "").trim();
      }) : [];
      host.replaceChildren();
      if (!list.length) {
        host.hidden = true;
        return;
      }
      host.hidden = false;
      list.forEach(function(item) {
        const link = document.createElement("a");
        link.href = item.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = item.label || item.href;
        host.appendChild(link);
      });
    }
    renderFooterSocial();

    const paymentModalLink = document.getElementById("paymentModalLink");
    if (paymentModalLink) {
      paymentModalLink.addEventListener("click", function(e) {
        e.preventDefault();
        closeOverlay("paymentModal");
        setTriTab("anmeldung", false);
        jumpToRequestForm("anmeldung");
      });
    }

    window.ROVGO_runUnifiedSearch = runUnifiedSearch;
    applyLang("de");
    populateLegalInfo(document);
    updateGeoPricing();
    applyUrlQueryParams();
    hydrateFounderSpots();
