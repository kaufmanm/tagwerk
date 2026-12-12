// Einstellungen für deine Installation von Tagwerk.

/**
 * Dropbox-Sync: „App key“ deiner Dropbox-App (https://www.dropbox.com/developers/apps).
 * Der Key ist öffentlich und kein Geheimnis (Anmeldung per PKCE, ohne App-Secret).
 * Leer lassen, um den Sync auszublenden. Einrichtung: siehe README.md.
 */
export const DROPBOX_APP_KEY = '';

/** Betreiberin der App: erscheint im Haftungsausschluss und beim Lizenzhinweis. */
export const OPERATOR = 'DeepDB GmbH';
/** Erscheint in der Datenschutzerklärung unter „Verantwortlich“. */
export const RESPONSIBLE = 'DeepDB GmbH, vertreten durch Michael Kaufmann';
/** Öffentlicher Quellcode (Open Source, MIT-Lizenz). */
export const SOURCE_URL = 'https://github.com/kaufmanm/tagwerk';
/** Postadresse und Kontakt-E-Mail der Betreiberin (Pflichtangaben für die Datenschutzerklärung). */
export const OPERATOR_ADDRESS = '';
export const CONTACT_EMAIL = '';

export const APP_VERSION = '1.4.3';
/** Wird beim Deployment durch den Commit-Hash ersetzt. */
export const BUILD = '__BUILD__';
