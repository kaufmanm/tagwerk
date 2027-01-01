# Lebenswerk – Habit Tracker (Web-App)

**Das macht Lebenswerk besonders**

- **Deutsche App:** ganz auf Deutsch, auf Wunsch auch auf Englisch
- **Mit Haustier:** Hund oder Katze freut sich mit, wenn du etwas schaffst
- **Gesunde Vorlage:** startet mit fertigen Gewohnheiten für Achtsamkeit, Fitness, Ernährung, Gesundheit und Supplements, alles frei anpassbar

Einfacher Gewohnheits-Tracker als Web-App: läuft in jedem aktuellen Browser, lässt sich auf iPhone und Android wie eine App auf den Home-Bildschirm legen und funktioniert offline.

## Direkt ausprobieren

**👉 https://kaufmanm.github.io/tagwerk/**

Die App läuft dort fertig eingerichtet. Kein Konto, keine Installation, kostenlos.

- **Dropbox-Sync ist bereits eingerichtet:** In der App unter Einstellungen → „Mit Dropbox verbinden“ mit der eigenen Dropbox anmelden. Danach gleicht Lebenswerk Handy, Tablet und Computer automatisch ab. Die Daten liegen in deiner Dropbox im App-Ordner (`Apps/…/tagwerk.json`); Lebenswerk sieht nur diesen Ordner, und niemand sonst erhält deine Daten.
- **Als App aufs Handy:** iPhone: in Safari „Teilen“ → „Zum Home-Bildschirm“. Android: Chrome-Menü ⋮ → „App installieren“. Details unter [Auf dem Handy installieren](#auf-dem-handy-installieren).
- **Ohne Dropbox** bleiben die Daten nur auf dem Gerät. Sichern und umziehen geht über Einstellungen → „Daten exportieren“.

Betrieben von der **DeepDB GmbH** ([deepdb.ch](https://deepdb.ch)). Kostenlos, ohne Gewähr (siehe [Lizenz](#lizenz) und in der App unter Einstellungen → „Datenschutz & Haftung“).

## Funktionen

- **Kein Limit** bei der Anzahl der Gewohnheiten
- **Fünf Ziel-Typen** pro Gewohnheit:
  - *To-do*: leeres Kästchen zum Abhaken (z. B. Zahnseide)
  - *Wochenziel*: x-mal pro Woche, an beliebigen Tagen abhaken (z. B. 3× Sport); die Serie zählt in Wochen
  - *Not-to-do*: ist jeden Tag abgehakt, Haken entfernen = nicht eingehalten (z. B. kein rotes Fleisch)
  - *Anzahl*: pro Tag mit Tippen hochzählen bis zum Ziel (z. B. 5 Früchte & Gemüse)
  - *Summe*: Einträge mit Menge erfassen, Lebenswerk zählt sie bis zum Ziel zusammen (z. B. 30 dl Flüssigkeit: Kaffee 1 dl, Wasser 2 dl …); bisherige Bezeichnungen stehen in einer Liste zur Auswahl; der Begleiter freut sich bei jedem Eintrag
- **Klare Kategorien** mit Farbe und Emoji; eigene anlegen, umbenennen, löschen
- **Kategorien ein- und ausklappen:** Tipp auf den Kategorie-Titel auf „Heute“ (wird pro Gerät gemerkt)
- **Reihenfolge frei wählbar:** Gewohnheiten und Kategorien am Griff ≡ direkt auf „Heute“ verschieben (Finger, Maus oder Pfeiltasten); Gewohnheiten lassen sich auch in eine andere Kategorie ziehen, auch auf eine eingeklappte
- **Pro aufgeklappter Kategorie ein „+“** auf „Heute“: neue Gewohnheit direkt in dieser Kategorie anlegen
- **Abhaken und Rückgängig**: Tippen hakt ab, nochmal tippen entfernt den Haken; jede Änderung (auch Löschen) lässt sich per „Rückgängig“ zurücknehmen
- **To-dos und Not-to-dos getrennt gezählt:** im Tageskreis zeigt der grüne Ring erledigte To-dos, der rote nicht eingehaltene Not-to-dos; der Fortschrittsbalken zählt nur To-dos
- **Letzte 7 Tage** auf dem Startbildschirm, Monatskalender pro Gewohnheit zum Nachtragen, Serien und Gesamtzahl
- **Notiz pro Gewohnheit** direkt unter dem Titel und im Bearbeiten-Formular (wird automatisch gespeichert und synchronisiert)
- **Daten lokal** im Browser, **Export/Import** als JSON-Datei, optional **Sync über Dropbox**
- Deutsch, Englisch und Schwiitzertüütsch (Schwiiz), Hell- und Dunkelmodus, offline nutzbar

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

> **Wichtig auf dem iPhone:** Safari löscht Daten von Websites, die längere Zeit nicht geöffnet wurden. Vom Home-Bildschirm gestartete Apps sind davon ausgenommen. Installiere Lebenswerk deshalb und nutze zusätzlich Export oder Dropbox-Sync als Sicherung.

## Updates – deine Daten bleiben

- **Updates kommen von selbst.** Beim Öffnen prüft die App, ob es eine neue Version gibt, lädt sie vollständig im Hintergrund und zeigt dann „Neue Version verfügbar – Jetzt neu laden“. Spätestens beim nächsten Start läuft die neue Version. Neu installieren ist nie nötig.
- **Daten werden nicht angefasst.** Ein Update tauscht nur die Programmdateien aus. Deine Daten liegen getrennt davon im Speicher des Browsers bzw. der installierten App und werden beim ersten Start einer neuen Version bei Bedarf ins neue Format übernommen.
- **Ältere Version, neuere Daten:** Läuft irgendwo noch eine alte Version (z. B. ein zweiter Tab oder ein anderes Gerät per Dropbox), überschreibt sie neuere Daten nicht, sondern bittet ums Neuladen.

**Auf dem iPhone beachten**

- Die App auf dem Home-Bildschirm hat einen **eigenen Speicher, getrennt von Safari**. Was du vorher im Safari-Tab eingetragen hast, ist in der installierten App nicht automatisch da: in Safari exportieren und in der App importieren (oder Dropbox-Sync nutzen). Danach nur noch über das Icon öffnen.
- Beim Hinzufügen „Als Web-App öffnen“ eingeschaltet lassen.
- **Icon vom Home-Bildschirm löschen löscht auch die Daten.** Vorher exportieren.
- Die Adresse (`kaufmanm.github.io/tagwerk/`) nicht ändern: Speicher und installiertes Icon hängen an ihr. Falls doch nötig, vorher exportieren oder per Dropbox synchronisieren.

## Daten

- Alles liegt im lokalen Speicher des Browsers (`localStorage`) auf dem jeweiligen Gerät.
- **Export** (Einstellungen → Daten exportieren) erzeugt `lebenswerk-backup-JJJJ-MM-TT.json`. Auf dem Handy öffnet sich das Teilen-Menü, so kannst du die Datei z. B. in „Dateien“ sichern.
- **Import**: „Zusammenführen“ ergänzt die vorhandenen Daten, „Ersetzen“ löscht vorher alles auf diesem Gerät.

## Dropbox-Sync für eine eigene Installation einrichten

> Für https://kaufmanm.github.io/tagwerk/ ist das bereits erledigt – dort einfach in der App verbinden. Die folgenden Schritte brauchst du nur, wenn du Lebenswerk selbst betreibst (Fork, eigene Adresse) oder lokal mit Dropbox testen willst. Dauer: einmalig ca. 5 Minuten.

Der Sync läuft direkt zwischen Browser und Dropbox: ohne eigenen Server und ohne App-Secret (OAuth mit PKCE). Lebenswerk speichert eine Datei `tagwerk.json` im App-Ordner der Dropbox. Mehrere Geräte werden zusammengeführt; pro Eintrag gewinnt die neueste Änderung, nichts wird blind überschrieben.

1. Auf https://www.dropbox.com/developers/apps → **Create app**.
   - API: **Scoped access**
   - Zugriff: **App folder**
   - Name: frei wählbar, z. B. „Lebenswerk Sync“ (muss bei Dropbox eindeutig sein; daraus wird der Ordner `Apps/<Name>`)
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

Klappt die Rückleitung nach der Anmeldung in der installierten iPhone-App nicht, gibt es unter dem Verbinden-Knopf den Weg „Mit Code verbinden“: Dropbox zeigt einen Code an, den du in Lebenswerk einfügst.

Eine neue Dropbox-App ist im Status „Development“ und kann von bis zu 500 Konten genutzt werden – für den eigenen Gebrauch reicht das.

## Veröffentlichen auf GitHub Pages

Das Repository enthält einen Workflow (`.github/workflows/pages.yml`), der bei jedem Push auf `main` die Tests ausführt und den Ordner `app/` veröffentlicht.

1. Repository auf GitHub anlegen und pushen.
2. Repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Nach dem ersten Lauf ist die App unter `https://<dein-github-name>.github.io/<repo>/` erreichbar.

Wie neue Versionen auf die Geräte kommen, steht oben unter „Updates – deine Daten bleiben“.

## Datenformat ändern (für Entwickler)

Damit jede neue Version die Daten aller früheren lesen kann:

1. Felder nur **hinzufügen** – nie umbenennen, entfernen oder umdeuten, ohne in `sanitize()` (`app/js/model.js`) zu migrieren.
2. Würde eine ältere App-Version neue Felder beim Lesen verwerfen (sie kennt sie nicht), `FORMAT_VERSION` erhöhen und die bisherige Nummer in `READABLE_VERSIONS` behalten. Ältere Apps lehnen die neuen Daten dann ab, statt sie beim Speichern zu beschädigen.
3. Für jede Formatversion liegt ein Beispiel-Backup in `tests/fixtures/backup-v<N>.json`. Bei einer neuen Version eine neue Datei anlegen (Export aus der App), alte nie ändern. `tests/compat.test.js` prüft, dass alle gelesen werden; ohne Datei zur aktuellen Version schlägt der Test fehl.
4. Den Speicherschlüssel `tagwerk:data:v2` nicht ändern (die Formatversion steht in den Daten).
5. Neue Dateien in `app/` in die Liste `ASSETS` in `app/sw.js` eintragen (ebenfalls per Test geprüft).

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

Die App hat keine Werbung, kein Tracking, keine Cookies und keine externen Ressourcen. Datenschutzerklärung und Haftungsausschluss stehen in der App unter Einstellungen → „Datenschutz & Haftung“ (`app/js/privacy.js`). Betreiberin, Adresse und Kontakt stehen in `app/js/config.js`; wer einen Fork öffentlich betreibt, trägt dort eigene Angaben ein.

## Lizenz

© 2026 DeepDB GmbH. Open Source unter der [MIT-Lizenz](LICENSE): Nutzung, Änderung und Weitergabe sind frei; die Software wird ohne Gewähr und unter Ausschluss der Haftung bereitgestellt, soweit gesetzlich zulässig.
