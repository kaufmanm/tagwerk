// Einstellungen für deine Installation von Tagwerk.

/**
 * Dropbox-Sync: „App key“ deiner Dropbox-App (https://www.dropbox.com/developers/apps).
 * Der Key ist öffentlich und kein Geheimnis (Anmeldung per PKCE, ohne App-Secret).
 * Leer lassen, um den Sync auszublenden. Einrichtung: siehe README.md.
 */
export const DROPBOX_APP_KEY = '';

/** Optional: erscheint in der Datenschutzerklärung, z. B. wenn du die App für andere bereitstellst. */
export const OPERATOR = 'Michael Kaufmann (github.com/kaufmanm)';
export const CONTACT_EMAIL = '';

export const APP_VERSION = '1.4.0';
/** Wird beim Deployment durch den Commit-Hash ersetzt. */
export const BUILD = '__BUILD__';
