# Tagwerk – Habit Tracker (Web-App)

Einfacher Gewohnheits-Tracker als Web-App: läuft in jedem aktuellen Browser, lässt sich auf iPhone und Android wie eine App auf den Home-Bildschirm legen und funktioniert offline.

**Direkt nutzen:** https://kaufmanm.github.io/tagwerk/

- **Kein Limit** bei der Anzahl der Gewohnheiten
- **Vier Ziel-Typen** pro Gewohnheit:
  - *To-do*: leeres Kästchen zum Abhaken (z. B. Zahnseide)
  - *Not-to-do*: ist jeden Tag abgehakt, Haken entfernen = nicht eingehalten (z. B. kein rotes Fleisch)
  - *Anzahl*: pro Tag mit Tippen hochzählen bis zum Ziel (z. B. 5 Früchte & Gemüse)
  - *Teilziele*: mit „+“ Teilschritte als Zeilen festhalten, Kästchen = Gesamtziel erreicht (z. B. 100 g Protein)
- **Klare Kategorien** mit Farbe und Emoji; eigene anlegen, umbenennen, löschen
- **Abhaken und Rückgängig**: Tippen hakt ab, nochmal tippen entfernt den Haken; jede Änderung (auch Löschen) lässt sich per „Rückgängig“ zurücknehmen
- **Letzte 7 Tage** auf dem Startbildschirm, Monatskalender pro Gewohnheit zum Nachtragen, Serien und Gesamtzahl
- **Daten lokal** im Browser, **Export/Import** als JSON-Datei, optional **Sync über Dropbox**
- Deutsch und Englisch, Hell- und Dunkelmodus, offline nutzbar

Reines HTML, CSS und JavaScript: kein Build-Schritt, keine Abhängigkeiten, keine externen Skripte oder Schriften.

## Lokal starten

Voraussetzung: Node.js ≥ 20.

```bash
npm start
```

Dann http://localhost:8080 öffnen. Tests:

```bash
npm test
```

## Auf dem Handy installieren

- **iPhone/iPad (Safari):** Seite öffnen → „Teilen“ → „Zum Home-Bildschirm“.
- **Android (Chrome):** Seite öffnen → in der App „Installieren“ tippen oder Menü ⋮ → „App installieren“.
- **Computer (Chrome/Edge):** Symbol „App installieren“ rechts in der Adressleiste.

> **Wichtig auf dem iPhone:** Safari löscht Daten von Websites, die längere Zeit nicht geöffnet wurden. Vom Home-Bildschirm gestartete Apps sind davon ausgenommen. Installiere Tagwerk deshalb und nutze zusätzlich Export oder Dropbox-Sync als Sicherung.

## Daten

- Alles liegt im lokalen Speicher des Browsers (`localStorage`) auf dem jeweiligen Gerät.
- **Export** (Einstellungen → Daten exportieren) erzeugt `tagwerk-backup-JJJJ-MM-TT.json`. Auf dem Handy öffnet sich das Teilen-Menü, so kannst du die Datei z. B. in „Dateien“ sichern.
- **Import**: „Zusammenführen“ ergänzt die vorhandenen Daten, „Ersetzen“ löscht vorher alles auf diesem Gerät.

## Dropbox-Sync einrichten (einmalig, ca. 5 Minuten)

Der Sync läuft direkt zwischen Browser und Dropbox: ohne eigenen Server und ohne App-Secret (OAuth mit PKCE). Tagwerk speichert eine Datei `tagwerk.json` im App-Ordner der Dropbox. Mehrere Geräte werden zusammengeführt; pro Eintrag gewinnt die neueste Änderung, nichts wird blind überschrieben.

1. Auf https://www.dropbox.com/developers/apps → **Create app**.
   - API: **Scoped access**
   - Zugriff: **App folder**
   - Name: frei wählbar, z. B. „Tagwerk Sync“ (muss bei Dropbox eindeutig sein; daraus wird der Ordner `Apps/<Name>`)
2. Tab **Permissions**: `files.content.write` und `files.content.read` anhaken → **Submit**.
3. Tab **Settings**:
   - Unter **OAuth 2 → Redirect URIs** beide Adressen hinzufügen (genau so, mit `/` am Ende):
     - `https://kaufmanm.github.io/tagwerk/` (bei einem Fork: `https://<dein-github-name>.github.io/<repo>/`)
     - `http://localhost:8080/`
   - **Allow public clients (Implicit Grant & PKCE)** muss auf „Allow“ stehen (Standard).
   - Den **App key** kopieren.
4. In `app/js/config.js` eintragen: `export const DROPBOX_APP_KEY = 'dein-app-key';`
   Der App-Key ist öffentlich und darf ins Repository (kein Geheimnis).
5. Committen und pushen – fertig. In der App: Einstellungen → „Mit Dropbox verbinden“.

Klappt die Rückleitung nach der Anmeldung in der installierten iPhone-App nicht, gibt es unter dem Verbinden-Knopf den Weg „Mit Code verbinden“: Dropbox zeigt einen Code an, den du in Tagwerk einfügst.

Eine neue Dropbox-App ist im Status „Development“ und kann von bis zu 500 Konten genutzt werden – für den eigenen Gebrauch reicht das.

## Veröffentlichen auf GitHub Pages

Das Repository enthält einen Workflow (`.github/workflows/pages.yml`), der bei jedem Push auf `main` die Tests ausführt und den Ordner `app/` veröffentlicht.

1. Repository auf GitHub anlegen und pushen.
2. Repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Nach dem ersten Lauf ist die App unter `https://<dein-github-name>.github.io/<repo>/` erreichbar.

Neue Versionen landen beim nächsten Öffnen im Hintergrund im Cache und sind beim übernächsten Start aktiv.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `app/index.html` | Einstiegsseite |
| `app/js/app.js` | Oberfläche: Screens, Navigation, Export/Import |
| `app/js/model.js` | Datenmodell, Zusammenführen (Sync/Import), Prüfung importierter Daten |
| `app/js/store.js` | Lokale Speicherung, Abgleich zwischen Tabs |
| `app/js/dropbox.js` | Dropbox: Anmeldung (PKCE), Download/Upload |
| `app/js/sync.js`, `sync-core.js` | Wann und wie synchronisiert wird |
| `app/js/config.js` | **Dropbox-App-Key**, optionale Kontaktangaben |
| `app/sw.js` | Service Worker (offline, installierbar) |
| `app/manifest.webmanifest` | App-Name, Icons, Farben |
| `tests/` | Tests für Datenmodell, Sync, PKCE, Offline-Dateiliste |

## Datenschutz

Die App hat keine Werbung, kein Tracking, keine Cookies und keine externen Ressourcen. Die Datenschutzerklärung steht in der App unter Einstellungen → Datenschutz (`app/js/privacy.js`). Wer einen Fork öffentlich betreibt, trägt in `app/js/config.js` eigenen Namen und Kontakt ein.

## Lizenz

Open Source unter der [MIT-Lizenz](LICENSE).
