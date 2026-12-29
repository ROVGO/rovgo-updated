# ROVGO App – Store-Vorbereitung

Dieses Dokument beschreibt, wie die installierbare Web-App von [rovgo.ch](https://rovgo.ch) später in die Stores gebracht werden kann. Es ist eine Anleitung für die Inhaberin. In diesem Schritt erfolgt **keine** Store-Einreichung, kein Push-Dienst und kein neues Backend.

Die Website bleibt im normalen Browser unverändert. Die App-Oberfläche erscheint nur im Standalone-Modus.

## Was bereits live ist

- Web-App-Manifest: `https://rovgo.ch/manifest.webmanifest`
- Service Worker: `https://rovgo.ch/sw.js` (Cache `rovgo-v17-pwa`)
- Offline-Seite: `https://rovgo.ch/offline.html`
- Digital Asset Links Platzhalter: `https://rovgo.ch/.well-known/assetlinks.json` (derzeit `[]`)
- Start-URL der App: `/?source=pwa`
- Anzeigename: **ROVGO**

Vor einer Store-Einreichung muss die Inhaberin die Screenshots und die Store-Texte freigeben.

## Konten, die die Inhaberin braucht

1. **Apple Developer Program** auf den rechtlichen Namen von ROVGO (Einzelunternehmen ROVGO, Ahmed, Inhaberin Sara Ahmed). Jährliche Gebühr, Identitätsprüfung, Bundle-ID z. B. `ch.rovgo.app`.
2. **Google Play Console** unter ROVGO, ebenfalls auf den rechtlichen Namen. Einmalige Registrierungsgebühr, Identitätsprüfung, Paketname z. B. `ch.rovgo.app`.
3. Zugriff auf die Domain `rovgo.ch` (Cloudflare Pages), damit Zertifikate, Manifest und `assetlinks.json` öffentlich bleiben.

Ohne diese Konten kann keine Store-App veröffentlicht werden.

## Google Play: Trusted Web Activity

Empfohlener Weg: die bestehende PWA als Trusted Web Activity (TWA) verpacken.

1. Play Console Konto anlegen und die App `ROVGO` erstellen.
2. Mit Bubblewrap oder PWABuilder ein Android-Projekt aus `https://rovgo.ch/manifest.webmanifest` erzeugen.
3. Signing-Schlüssel erzeugen und den SHA-256-Fingerabdruck notieren.
4. `/.well-known/assetlinks.json` von `[]` auf den echten Eintrag setzen, zum Beispiel:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "ch.rovgo.app",
      "sha256_cert_fingerprints": ["HIER_DEN_SHA256_FINGERABDRUCK_EINTRAGEN"]
    }
  }
]
```

5. Prüfen, dass `https://rovgo.ch/.well-known/assetlinks.json` ohne Weiterleitung mit `Content-Type: application/json` ausgeliefert wird.
6. Store-Eintrag: Name ROVGO, deutsche Beschreibung in der Sie-Form, Screenshots aus dem Manifest, Datenschutzerklärung `https://rovgo.ch/datenschutz`, Impressum `https://rovgo.ch/impressum`.
7. Internen Test in der Play Console, danach die Inhaberin gibt die Veröffentlichung frei.

Die TWA öffnet dieselbe Website. Zahlungen, Formulare, Tracking und Sprachen bleiben unverändert.

## Apple App Store: native Hülle

Apple nimmt eine reine Website in der Regel nicht als App an. Nötig ist eine native Hülle, zum Beispiel mit Capacitor oder PWABuilder für iOS.

1. Apple Developer Konto und App-ID `ch.rovgo.app` anlegen.
2. Mit Capacitor oder PWABuilder ein iOS-Projekt erzeugen, das `https://rovgo.ch/?source=pwa` in einer WKWebView lädt, oder die freigegebenen Web-Dateien einbettet.
3. App-Icons aus `/icons/` und den Namen ROVGO setzen.
4. In Xcode signieren, über TestFlight prüfen, danach die Inhaberin gibt die Einreichung frei.

### Was Apple zusätzlich erwartet

Apple prüft, ob die App mehr ist als eine Website im Vollbild. Für eine spätere Einreichung sollte die Inhaberin mindestens Folgendes einplanen:

- **Push-Mitteilungen** für den Auftragsstatus (noch nicht gebaut; braucht ein späteres Backend und die Erlaubnis der Nutzerinnen und Nutzer).
- Eine klare native Navigation (die Standalone-Leiste mit Start, Branchen, ROVGO Ai, Auftrag verfolgen, Anmeldung ist der erste Schritt).
- Offline-Hinweis (bereits vorhanden: `offline.html`).
- Datenschutzerklärung, Impressum und Kontakt in der App.
- Keine Zahlungsaufforderung, die Apples In-App-Kaufregeln umgeht. Partner-Abos bleiben auf der bestehenden Web-Zahlungsstrecke, bis eine Store-konforme Lösung entschieden ist.
- Screenshots für iPhone (und iPad, falls die App dort angeboten wird).

Push, native Konten und neue API-Endpunkte sind **nicht** Teil dieses Schritts.

## Nach der Store-Freigabe

1. `assetlinks.json` mit dem echten Fingerabdruck füllen.
2. Apple Associated Domains nur setzen, wenn Universal Links gewünscht sind.
3. Store-Texte ohne «kostenlos», «gratis» oder Vergleiche mit anderen Anbietern halten.
4. Jede neue Store-Version erst nach Freigabe der Inhaberin einreichen.
