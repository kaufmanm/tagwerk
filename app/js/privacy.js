import { CONTACT_EMAIL, OPERATOR } from './config.js';
import { lang } from './i18n.js';

export function privacySections() {
  const contact = [OPERATOR, CONTACT_EMAIL].filter(Boolean).join(', ');
  if (lang === 'de') {
    return [
      ['Kurz gesagt', 'Tagwerk speichert deine Gewohnheiten nur in deinem Browser auf deinem Gerät. Es gibt kein Konto, keine Werbung, kein Tracking, keine Cookies und keine Analyse-Dienste.'],
      contact ? ['Verantwortlich', contact] : null,
      ['Gespeicherte Daten', 'Gewohnheiten, Kategorien und Haken liegen im lokalen Speicher deines Browsers. Sie werden nicht an uns übertragen; wir haben keinen Zugriff darauf.'],
      ['Hosting', 'Die App wird über GitHub Pages ausgeliefert. Beim Laden verarbeitet GitHub technisch notwendige Verbindungsdaten wie deine IP-Adresse. Danach funktioniert die App auch offline. Es gilt die Datenschutzerklärung von GitHub.'],
      ['Dropbox-Sync (optional)', 'Wenn du Dropbox verbindest, speichert Tagwerk die Datei „tagwerk.json“ im App-Ordner deiner Dropbox. Die Daten gehen direkt von deinem Browser zu Dropbox; es gilt die Datenschutzerklärung von Dropbox. Wir erhalten weder deine Daten noch deine Zugangsdaten. Du kannst die Verbindung jederzeit in den Einstellungen trennen.'],
      ['Export', 'Exportierte Dateien speicherst du selbst, wo du möchtest.'],
      ['Löschen', 'Einzelne Einträge löschst du in der App, alles über Einstellungen → „Alle Daten löschen“ oder indem du die Website-Daten im Browser entfernst. Ist Dropbox verbunden, wird auch die Datei dort geleert.'],
      ['Deine Rechte', 'Nach der DSGVO hast du u. a. das Recht auf Auskunft, Berichtigung, Löschung und Beschwerde bei einer Datenschutz-Aufsichtsbehörde. Da wir keine Daten über dich speichern, liegen uns in der Regel keine vor.'],
    ].filter(Boolean);
  }
  return [
    ['In short', 'Tagwerk stores your habits only in your browser on your device. There is no account, no advertising, no tracking, no cookies and no analytics.'],
    contact ? ['Who is responsible', contact] : null,
    ['Stored data', 'Habits, categories and checks are kept in your browser’s local storage. They are never sent to us; we have no access to them.'],
    ['Hosting', 'The app is served by GitHub Pages. When loading it, GitHub processes technically necessary connection data such as your IP address. After that the app also works offline. GitHub’s privacy statement applies.'],
    ['Dropbox sync (optional)', 'If you connect Dropbox, Tagwerk stores the file “tagwerk.json” in your Dropbox app folder. Data goes directly from your browser to Dropbox; Dropbox’s privacy policy applies. We never receive your data or your credentials. You can disconnect at any time in Settings.'],
    ['Export', 'You store exported files wherever you like.'],
    ['Deletion', 'Delete single entries in the app, everything via Settings → “Delete all data”, or by clearing the site data in your browser. If Dropbox is connected, the file there is emptied too.'],
    ['Your rights', 'Under the GDPR you have, among others, the right of access, rectification, erasure and to lodge a complaint with a data protection authority. As we do not store data about you, we usually hold none.'],
  ].filter(Boolean);
}
