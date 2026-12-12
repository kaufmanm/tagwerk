// Einstellungen für deine Installation von Tagwerk.

/**
 * Dropbox-Sync: „App key“ deiner Dropbox-App (https://www.dropbox.com/developers/apps).
 * Der Key ist öffentlich und kein Geheimnis (Anmeldung per PKCE, ohne App-Secret).
 * Leer lassen, um den Sync auszublenden. Einrichtung: siehe README.md.
 */
export const DROPBOX_APP_KEY = '';

/** Betreiberin der App: erscheint in Datenschutz & Haftung (Verantwortliche, Haftungsausschluss). */
export const OPERATOR = 'DeepDB GmbH';
/** Postadresse und Kontakt-E-Mail der Betreiberin (Pflichtangaben für die Datenschutzerklärung). */
export const OPERATOR_ADDRESS = '';
export const CONTACT_EMAIL = '';

export const APP_VERSION = '1.4.1';
/** Wird beim Deployment durch den Commit-Hash ersetzt. */
export const BUILD = '__BUILD__';
