# Lebenswerk Web

Habit-Tracker als PWA: reines HTML/CSS/JavaScript (ES-Module) in `app/`, kein Build-Schritt, keine Abhängigkeiten. Oberfläche Deutsch/Englisch (`app/js/i18n.js`), Antworten an den Nutzer auf Deutsch.

- Starten: `npm start` (http://localhost:8080), Tests: `npm test`
- Jeder Push auf `main` testet und veröffentlicht `app/` auf https://kaufmanm.github.io/tagwerk/ (`.github/workflows/pages.yml`).

## Daten der Nutzer niemals gefährden

Updates erreichen installierte Apps automatisch; die gespeicherten Daten bleiben und müssen von jeder neuen Version gelesen werden. Vor jeder Änderung am Datenmodell (`app/js/model.js`) die Regeln in README.md, Abschnitt „Datenformat ändern“, befolgen:

- Felder nur hinzufügen; Umbenennen/Entfernen nur mit Migration in `sanitize()`.
- Bei neuen Feldern, die ältere Versionen verwerfen würden: `FORMAT_VERSION` erhöhen, alte Nummer in `READABLE_VERSIONS` lassen, `tests/fixtures/backup-v<N>.json` neu anlegen. Bestehende Fixtures nie ändern.
- `merge()` muss kommutativ, assoziativ und idempotent bleiben (Dropbox-Sync); neue Daten mit Zeitstempel `t` pro Eintrag.
- Die App hiess früher Tagwerk. Repo, Adresse, Speicherschlüssel, `FORMAT = 'tagwerk'` und die Dropbox-Datei `tagwerk.json` heissen absichtlich weiter so, sonst gehen Daten verloren.
- Der Ziel-Typ `subgoals` ist nicht mehr wählbar, muss für bestehende Gewohnheiten aber lesbar und nutzbar bleiben.
- Speicherschlüssel `tagwerk:data:v2` und die Adresse der Seite nicht ändern.
- Neue Dateien in `app/` in `ASSETS` von `app/sw.js` aufnehmen.
