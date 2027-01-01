import React, { useState, useEffect } from 'react';
import { translations, languages } from './translations';

const sampleAuctions = [
  { id: 1, title: "Elektriker-Installation Neubau", specs: "Komplette Elektroinstallation für 5-Zimmer-Wohnung, 120m²", bid: 4850, time: "2 Tage 4 Std.", category: 1, uid: "CHE-123.456.789" },
  { id: 2, title: "Umzugsservice Bern-Stadt", specs: "3-Zimmer-Wohnung, inkl. Verpackung und Montage", bid: 1290, time: "18 Std. 30 Min.", category: 2, uid: null },
  { id: 3, title: "Webdesign & SEO für KMU", specs: "Responsive Website + SEO-Optimierung, 6 Seiten", bid: 3200, time: "5 Tage 12 Std.", category: 3, uid: "CHE-987.654.321" }
];

const cantons = ["Alle", "AG", "AI", "AR", "BE", "BL", "BS", "FR", "GE", "GL", "GR", "JU", "LU", "NE", "NW", "OW", "SG", "SH", "SO", "SZ", "TG", "TI", "UR", "VD", "VS", "ZG", "ZH"];

export default function App() {
  const [lang, setLang] = useState('de');
  const t = translations[lang] || translations.de;
  const [search, setSearch] = useState('');
  const [canton, setCanton] = useState('Alle');
  const [showBusinessModal, setShowBusinessModal] = useState(false);
  const [businessTab, setBusinessTab] = useState('overview');
  const [showAuctionModal, setShowAuctionModal] = useState(null);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestStep, setRequestStep] = useState(1);
  const [requestData, setRequestData] = useState({ desc: '', budget: '', plz: '3427', canton: 'BE', urgency: 'normal', price: '', contact: '' });
  const [showShareModal, setShowShareModal] = useState(false);
  const [showImpressum, setShowImpressum] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showAgb, setShowAgb] = useState(false);
  const [form, setForm] = useState({ name: '', uid: '', email: '', industry: '', plz: '3427 Utzenstorf', paymentModel: 'abo', billingPeriod: 'monthly' });
  const [submitted, setSubmitted] = useState(false);
  const [bidInput, setBidInput] = useState('');
  const [mwst, setMwst] = useState(true);
  const [calcAmount, setCalcAmount] = useState(5000);
  const [faqOpen, setFaqOpen] = useState(null);

  useEffect(() => {
    if (showShareModal && window.QRCode) {
      const canvas = document.getElementById('qr');
      if (canvas) {
        QRCode.toCanvas(canvas, 'https://rovgo.com', { width: 128 }, () => {});
      }
    }
  }, [showShareModal]);

  const handleCategoryClick = (cat) => {
    setSearch(cat.name);
    document.getElementById('search-input')?.focus();
  };

  const handleSearchSubmit = () => {
    setRequestData(prev => ({ ...prev, desc: search }));
    setShowRequestModal(true);
    setRequestStep(1);
  };

  const saveRequest = () => {
    const requests = JSON.parse(localStorage.getItem('rovgo_requests') || '[]');
    requests.push({ ...requestData, date: new Date().toISOString(), canton });
    localStorage.setItem('rovgo_requests', JSON.stringify(requests));
    setShowRequestModal(false);
    alert(t.confirmation || 'Anfrage gespeichert!');
  };

  const handleBusinessSubmit = (e) => {
    e.preventDefault();
    const businesses = JSON.parse(localStorage.getItem('rovgo_businesses') || '[]');
    businesses.push({ ...form, date: new Date().toISOString() });
    localStorage.setItem('rovgo_businesses', JSON.stringify(businesses));
    setSubmitted(true);
  };

  const copyLink = () => {
    navigator.clipboard.writeText('https://rovgo.com');
    alert('Link kopiert!');
  };

  const savings = calcAmount * 0.15;
  const withMwst = mwst ? savings * 1.081 : savings;

  return (
    <div className="min-h-screen bg-white text-gray-900 font-sans">
      {/* Header */}
      <header className="border-b border-gray-200 px-6 py-4 flex items-center justify-between bg-white sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <img src="/logo.jpg" alt="ROVGO" className="w-10 h-10 rounded-lg" />
          <span className="text-2xl font-bold text-[#D52B1E]">ROVGO</span>
        </div>
        <div className="flex items-center gap-4">
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="border border-gray-300 rounded px-2 py-1 text-sm text-gray-800">
            {languages.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <button onClick={() => setShowBusinessModal(true)} className="bg-[#D52B1E] text-white px-4 py-2 rounded-lg font-medium hover:bg-red-700">
            {t.forBusinesses}
          </button>
          <button onClick={() => setShowShareModal(true)} className="border border-gray-300 text-gray-800 px-4 py-2 rounded-lg font-medium hover:bg-gray-50">
            Teilen & Kontakt
          </button>
        </div>
      </header>

      {/* Hero */}
      <section className="px-6 py-16 text-center max-w-4xl mx-auto">
        <div dir="ltr" className="mb-6 inline-block max-w-full rounded-full bg-white px-6 py-2 text-sm font-bold text-black border-2 border-red-600 shadow-sm" style={{ overflowWrap: 'anywhere' }}>
          <span className="font-bold text-red-600">ROVGO.</span> {t.heroBadge}
        </div>
        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4 leading-tight">
          {t.heroHeadline}
        </h1>
        <p className="text-lg md:text-xl text-gray-700 font-medium mb-8">
          {t.heroSubheadline}
        </p>
        <div className="flex flex-col md:flex-row max-w-3xl mx-auto mt-8 shadow-lg rounded-xl overflow-hidden border border-gray-300">
          <input
            id="search-input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="flex-1 px-6 py-4 text-lg text-gray-900 placeholder-gray-600 outline-none"
          />
          <select value={canton} onChange={(e) => setCanton(e.target.value)} className="px-4 py-4 border-l border-gray-300 text-gray-800 bg-white">
            {cantons.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <button onClick={handleSearchSubmit} className="bg-[#D52B1E] text-white px-8 py-4 font-semibold hover:bg-red-700">
            {t.searchButton}
          </button>
        </div>
        {/* 4 key stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 max-w-3xl mx-auto text-sm text-gray-800">
          <div className="bg-gray-50 p-3 rounded-lg"><strong>0%</strong> Provision</div>
          <div className="bg-gray-50 p-3 rounded-lg"><strong>26</strong> Kantone</div>
          <div className="bg-gray-50 p-3 rounded-lg"><strong>CHF</strong> Preise</div>
          <div className="bg-gray-50 p-3 rounded-lg"><strong>nDSG</strong> konform</div>
        </div>
      </section>

      {/* 3 Steps */}
      <section className="px-6 py-12 bg-gray-50">
        <h2 className="text-2xl font-bold text-center text-gray-900 mb-8">{t.threeSteps}</h2>
        <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-xl shadow text-center">
            <div className="w-12 h-12 bg-red-100 text-[#D52B1E] rounded-full flex items-center justify-center mx-auto mb-3 font-bold text-xl">1</div>
            <h3 className="font-semibold text-gray-900">{t.step1}</h3>
          </div>
          <div className="bg-white p-6 rounded-xl shadow text-center">
            <div className="w-12 h-12 bg-red-100 text-[#D52B1E] rounded-full flex items-center justify-center mx-auto mb-3 font-bold text-xl">2</div>
            <h3 className="font-semibold text-gray-900">{t.step2}</h3>
          </div>
          <div className="bg-white p-6 rounded-xl shadow text-center">
            <div className="w-12 h-12 bg-red-100 text-[#D52B1E] rounded-full flex items-center justify-center mx-auto mb-3 font-bold text-xl">3</div>
            <h3 className="font-semibold text-gray-900">{t.step3}</h3>
          </div>
        </div>
      </section>

      {/* 20 Industries */}
      <section className="px-6 py-12 max-w-6xl mx-auto">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">{t.industriesTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {(t.categories && t.categories.length ? t.categories : translations.de.categories).map(cat => (
            <button
              key={cat.id}
              onClick={() => handleCategoryClick(cat)}
              className="text-left p-4 border border-gray-200 rounded-xl hover:border-[#D52B1E] hover:shadow-md transition bg-white"
            >
              <div className="font-semibold text-gray-900 mb-1">{cat.name}</div>
              <div className="text-sm text-gray-700">{cat.subs}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Sample Auctions */}
      <section className="px-6 py-12 bg-gray-50">
        <h2 className="text-2xl font-bold text-center text-gray-900 mb-8">{t.sampleAuctions}</h2>
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
          {sampleAuctions.map(auc => (
            <div
              key={auc.id}
              onClick={() => setShowAuctionModal(auc)}
              className="bg-white p-6 rounded-xl shadow hover:shadow-lg cursor-pointer border border-gray-200"
            >
              <h3 className="font-bold text-gray-900 mb-2">{auc.title}</h3>
              <p className="text-sm text-gray-700 mb-3">{auc.specs}</p>
              <div className="text-[#D52B1E] font-semibold">CHF {auc.bid.toLocaleString()}</div>
              <div className="text-xs text-gray-600 mt-1">{auc.time}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="px-6 py-8 border-t border-gray-200 text-center text-gray-800 text-sm">
        <p className="font-medium text-gray-900">{t.location}</p>
        <div className="mt-4 max-w-2xl mx-auto">
          <h3 className="font-semibold text-gray-900 mb-2">Häufige Fragen</h3>
          {['Wie funktioniert ROVGO?', 'Was kostet es?', 'Ist es nDSG-konform?'].map((q, i) => (
            <div key={i} className="border-b py-2 text-left">
              <button onClick={() => setFaqOpen(faqOpen === i ? null : i)} className="w-full text-left font-medium">{q}</button>
              {faqOpen === i && <p className="text-gray-700 mt-1">Antwort zu {q} – 100% Zero-Tracking, faire CHF-Preise aus Utzenstorf.</p>}
            </div>
          ))}
        </div>
        <div className="mt-4 space-x-4">
          <button onClick={() => setShowImpressum(true)} className="underline">Impressum</button>
          <button onClick={() => setShowPrivacy(true)} className="underline">Datenschutz (nDSG)</button>
        </div>
        <p className="mt-4">© ROVGO Ahmed. Alle Rechte vorbehalten.</p>
      </footer>

      {/* Request Wizard Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowRequestModal(false)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-4">Anfrage stellen – Schritt {requestStep}/3</h2>
            {requestStep === 1 && (
              <div className="space-y-4">
                <label className="block text-sm font-medium text-gray-800">Beschreibung</label>
                <textarea value={requestData.desc} onChange={e => setRequestData({...requestData, desc: e.target.value})} className="w-full border rounded px-3 py-2 text-gray-900" rows={3} />
                <label className="block text-sm font-medium text-gray-800">Vorgeschlagenes Budget CHF (AI)</label>
                <input type="number" value={requestData.budget} onChange={e => setRequestData({...requestData, budget: e.target.value})} placeholder="z.B. 2500" className="w-full border rounded px-3 py-2" />
                <button onClick={() => setRequestStep(2)} className="w-full bg-[#D52B1E] text-white py-2 rounded">Weiter</button>
              </div>
            )}
            {requestStep === 2 && (
              <div className="space-y-4">
                <label className="block text-sm font-medium text-gray-800">PLZ</label>
                <input value={requestData.plz} onChange={e => setRequestData({...requestData, plz: e.target.value})} className="w-full border rounded px-3 py-2" />
                <label className="block text-sm font-medium text-gray-800">Kanton</label>
                <select value={requestData.canton} onChange={e => setRequestData({...requestData, canton: e.target.value})} className="w-full border rounded px-3 py-2">
                  {cantons.filter(c => c !== 'Alle').map(c => <option key={c}>{c}</option>)}
                </select>
                <label className="block text-sm font-medium text-gray-800">Dringlichkeit</label>
                <select value={requestData.urgency} onChange={e => setRequestData({...requestData, urgency: e.target.value})} className="w-full border rounded px-3 py-2">
                  <option value="normal">Normal</option>
                  <option value="urgent">Dringend</option>
                </select>
                <button onClick={() => setRequestStep(3)} className="w-full bg-[#D52B1E] text-white py-2 rounded">Weiter</button>
              </div>
            )}
            {requestStep === 3 && (
              <div className="space-y-4">
                <label className="block text-sm font-medium text-gray-800">Zielpreis CHF</label>
                <input type="number" value={requestData.price} onChange={e => setRequestData({...requestData, price: e.target.value})} className="w-full border rounded px-3 py-2" />
                <label className="block text-sm font-medium text-gray-800">Kontakt (E-Mail)</label>
                <input type="email" value={requestData.contact} onChange={e => setRequestData({...requestData, contact: e.target.value})} className="w-full border rounded px-3 py-2" />
                <button onClick={saveRequest} className="w-full bg-[#D52B1E] text-white py-2 rounded">Absenden & speichern</button>
              </div>
            )}
            <button onClick={() => setShowRequestModal(false)} className="mt-4 text-sm text-gray-600">Schliessen</button>
          </div>
        </div>
      )}

      {/* Business Modal */}
      {showBusinessModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowBusinessModal(false)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-4">{t.forBusinesses}</h2>
            <div className="flex gap-2 mb-4 border-b">
              <button onClick={() => setBusinessTab('overview')} className={businessTab === 'overview' ? 'border-b-2 border-[#D52B1E] font-semibold' : ''}>Übersicht</button>
              <button onClick={() => setBusinessTab('register')} className={businessTab === 'register' ? 'border-b-2 border-[#D52B1E] font-semibold' : ''}>Registrieren</button>
              <button onClick={() => setBusinessTab('dashboard')} className={businessTab === 'dashboard' ? 'border-b-2 border-[#D52B1E] font-semibold' : ''}>Dashboard</button>
            </div>
            {businessTab === 'overview' && (
              <div className="space-y-4">
                <p className="text-gray-800">0% Provision im Abo oder 5% Provision ohne Abo.</p>
                <div>
                  <label className="block text-sm font-medium">Sparrechner (0% vs 15%)</label>
                  <input type="number" value={calcAmount} onChange={e => setCalcAmount(Number(e.target.value))} className="border rounded px-3 py-2 w-full" />
                  <div className="mt-2 flex items-center gap-2">
                    <input type="checkbox" checked={mwst} onChange={() => setMwst(!mwst)} id="mwst" />
                    <label htmlFor="mwst">Inkl. / Exkl. 8.1% MWST</label>
                  </div>
                  <p className="mt-2 font-semibold">Ersparnis: CHF {withMwst.toFixed(2)}</p>
                </div>
              </div>
            )}
            {businessTab === 'register' && (
              submitted ? (
                <p className="text-green-700 font-medium">{t.confirmation}</p>
              ) : (
                <form onSubmit={handleBusinessSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-800">{t.companyName}</label>
                    <input required value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="w-full border border-gray-300 rounded px-3 py-2 text-gray-900" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-800">{t.uid}</label>
                    <input placeholder="CHE-xxx.xxx.xxx" value={form.uid} onChange={e => setForm({...form, uid: e.target.value})} className="w-full border border-gray-300 rounded px-3 py-2 text-gray-900" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-800">{t.email}</label>
                    <input type="email" required value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="w-full border border-gray-300 rounded px-3 py-2 text-gray-900" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-800">{t.industry}</label>
                    <select required value={form.industry} onChange={e => setForm({...form, industry: e.target.value})} className="w-full border border-gray-300 rounded px-3 py-2 text-gray-900">
                      <option value="">--</option>
                      {translations.de.categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-800">{t.plzOrt}</label>
                    <input value={form.plz} onChange={e => setForm({...form, plz: e.target.value})} placeholder="3427 Utzenstorf" className="w-full border border-gray-300 rounded px-3 py-2 text-gray-900 placeholder-gray-600" />
                  </div>

                  <div className="pt-4 border-t border-gray-200">
                    <h3 className="font-bold text-gray-900 mb-3">Vergütungsmodell</h3>
                    <div className="space-y-3">
                      {[
                        { id: 'abo', label: 'Monats- oder Jahresabo · 0% Provision' },
                        { id: 'commission', label: '5% Provision pro Seite und Auftrag' },
                        { id: 'payg', label: 'Nutzungsabhängiges Guthaben (Pay-as-you-go)' },
                        { id: 'other', label: 'Andere Zahlungsart oder Angebot' }
                      ].map((m) => (
                        <label key={m.id} className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="radio"
                            name="paymentModel"
                            value={m.id}
                            checked={form.paymentModel === m.id}
                            onChange={e => setForm({...form, paymentModel: e.target.value})}
                            className="w-4 h-4 text-[#D52B1E] focus:ring-[#D52B1E] border-gray-300"
                            style={{ appearance: 'auto', accentColor: '#dc2626', flexShrink: 0 }}
                          />
                          <span className="text-sm text-gray-800">{m.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4">
                    <h3 className="font-bold text-gray-900 mb-3">Abrechnungszeitraum</h3>
                    <div className="flex gap-6 mb-2">
                      {[
                        { id: 'monthly', label: 'Monatlich' },
                        { id: 'yearly', label: 'Jährlich' }
                      ].map((p) => (
                        <label key={p.id} className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="radio"
                            name="billingPeriod"
                            value={p.id}
                            disabled={p.id === 'yearly'}
                            checked={form.billingPeriod === p.id}
                            onChange={e => setForm({...form, billingPeriod: e.target.value})}
                            className="w-4 h-4 text-[#D52B1E] focus:ring-[#D52B1E] border-gray-300"
                          />
                          <span className="text-sm text-gray-800">{p.label}</span>
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-gray-600 italic">
                      Die Wahl gilt für einen Monat. Im Abo 0% Provision, ohne Abo 5% pro Seite und Auftrag (mindestens CHF 8.–).
                    </p>
                  </div>

                  <button type="submit" className="w-full bg-[#D52B1E] text-white py-3 rounded-lg font-semibold hover:bg-red-700">{t.submit}</button>
                </form>
              )
            )}
            {businessTab === 'dashboard' && (
              <div>
                <h3 className="font-semibold mb-2">Firmen-Dashboard (Vorschau)</h3>
                <p className="text-sm text-gray-700">Eingehende Anfragen in Bern/Utzenstorf: 3 neue</p>
                <div className="mt-4 p-4 border rounded bg-gray-50">
                  <p className="font-medium">Swiss QR-Rechnung & TWINT bereit</p>
                  <p className="text-xs text-gray-600 mt-1">Vorschau: Zahlung via QR oder TWINT in CHF möglich.</p>
                </div>
              </div>
            )}
            <button onClick={() => { setShowBusinessModal(false); setSubmitted(false); setBusinessTab('overview'); }} className="mt-4 text-sm text-gray-600">Schliessen</button>
          </div>
        </div>
      )}

      {/* Auction Modal */}
      {showAuctionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowAuctionModal(null)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-2">{showAuctionModal.title}</h2>
            {showAuctionModal.uid && <span className="inline-block bg-green-100 text-green-800 text-xs px-2 py-1 rounded mb-2">Geprüftes Schweizer Unternehmen (UID: {showAuctionModal.uid})</span>}
            <p className="text-gray-800 mb-4">{showAuctionModal.specs}</p>
            <div className="flex justify-between mb-4">
              <div>
                <div className="text-sm text-gray-700">{t.currentBid}</div>
                <div className="text-2xl font-bold text-[#D52B1E]">CHF {showAuctionModal.bid.toLocaleString()}</div>
              </div>
              <div className="text-right">
                <div className="text-sm text-gray-700">{t.remainingTime}</div>
                <div className="font-semibold text-gray-900">{showAuctionModal.time}</div>
              </div>
            </div>
            <div className="border-t pt-4 mb-4">
              <h3 className="font-semibold mb-2">Angebotsvergleich</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="border p-2 rounded">Angebot A: CHF {showAuctionModal.bid}</div>
                <div className="border p-2 rounded">Angebot B: CHF {(showAuctionModal.bid * 1.1).toFixed(0)}</div>
              </div>
            </div>
            <div className="border-t pt-4">
              <label className="block text-sm font-medium text-gray-800 mb-1">{t.placeBid}</label>
              <div className="flex gap-2">
                <input type="number" value={bidInput} onChange={e => setBidInput(e.target.value)} placeholder="CHF" className="flex-1 border border-gray-300 rounded px-3 py-2 text-gray-900" />
                <button className="bg-[#D52B1E] text-white px-6 py-2 rounded-lg font-medium">{t.placeBid}</button>
              </div>
              <p className="text-xs text-gray-600 mt-2">Dies ist eine Vorschau. Ihr Angebot wird simuliert.</p>
            </div>
            <button onClick={() => setShowAuctionModal(null)} className="mt-4 text-sm text-gray-600">Schliessen</button>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowShareModal(false)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold text-gray-900 mb-4">Teilen & Kontakt</h2>
            <div className="space-y-3">
              <button onClick={copyLink} className="w-full border rounded py-2">Link kopieren (rovgo.com)</button>
              <a href="https://wa.me/?text=ROVGO%20-%20Alles%20finden.%20Direkt%20vergleichen.%20Fair%20abschliessen.%20https://rovgo.com" target="_blank" rel="noopener" className="block w-full border rounded py-2 text-center">WhatsApp teilen</a>
              <div className="text-center">
                <canvas id="qr" width="128" height="128" className="mx-auto"></canvas>
                <p className="text-xs mt-1">QR zu rovgo.com</p>
              </div>
              <a href="mailto:info@rovgo.ch" className="block w-full border rounded py-2 text-center">E-Mail an info@rovgo.ch</a>
            </div>
            <button onClick={() => setShowShareModal(false)} className="mt-4 text-sm text-gray-600">Schliessen</button>
          </div>
        </div>
      )}

      {/* Impressum Modal */}
      {showImpressum && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowImpressum(false)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold mb-4">Impressum</h2>
            <p className="text-gray-800">
              <strong>ROVGO Ahmed</strong><br />
              Bahnhofstrasse<br />
              3427 Utzenstorf<br />
              Bern, Schweiz<br />
              <br />
              E-Mail: info@rovgo.ch<br />
              Web: www.rovgo.com
            </p>
            <button onClick={() => setShowImpressum(false)} className="mt-6 bg-gray-100 px-4 py-2 rounded text-sm">Schliessen</button>
          </div>
        </div>
      )}

      {/* AGB Modal */}
      {showAgb && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowAgb(false)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold mb-4">Allgemeine Geschäftsbedingungen (AGB)</h2>
            <div className="text-sm text-gray-800 space-y-4">
              <p><strong>1. Geltungsbereich</strong><br />Diese AGB gelten für alle Dienstleistungen von ROVGO Ahmed, Utzenstorf.</p>
              <p><strong>2. Leistungen</strong><br />ROVGO bietet eine Vermittlungsplattform für Dienstleistungen in der Schweiz. Wir sind Vermittler, nicht Vertragspartner der ausgeführten Arbeiten.</p>
              <p><strong>3. Gebühren & Abonnements</strong><br />
                - <strong>Abo-Modell:</strong> CHF 149.– pro Monat (0% Vermittlungsprovision).<br />
                - <strong>Ohne Abo:</strong> 5% Vermittlungsprovision pro Auftrag (mindestens CHF 8.–).
              </p>
              <p><strong>4. Haftung</strong><br />ROVGO haftet nicht für Schäden aus den vermittelten Aufträgen. Die Vertragspartner sind selbst für Versicherungen und Qualität verantwortlich.</p>
              <p><strong>5. Gerichtsstand</strong><br />Gerichtsstand ist Bern, Schweiz.</p>
            </div>
            <button onClick={() => setShowAgb(false)} className="mt-6 bg-gray-100 px-4 py-2 rounded text-sm w-full">Schliessen</button>
          </div>
        </div>
      )}

      {/* Privacy Modal */}
      {showPrivacy && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowPrivacy(false)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold mb-4">Datenschutz (nDSG)</h2>
            <div className="text-sm text-gray-800 space-y-3">
              <p>Verantwortlich: ROVGO Ahmed.</p>
              <p><strong>100% Zero-Tracking:</strong> Wir verwenden keine Cookies, keine Google Analytics und keine externen Tracker.</p>
              <p><strong>Datenstandort:</strong> Alle Daten werden ausschliesslich in der Schweiz gespeichert und verarbeitet.</p>
              <p><strong>nDSG Konform:</strong> Wir halten uns strikt an das neue Schweizer Datenschutzgesetz (nDSG).</p>
              <p><strong>Sicherheit:</strong> Ihre Daten sind bei uns sicher und werden niemals an Dritte verkauft.</p>
            </div>
            <button onClick={() => setShowPrivacy(false)} className="mt-6 bg-gray-100 px-4 py-2 rounded text-sm w-full">Schliessen</button>
          </div>
        </div>
      )}
    </div>
  );
}
