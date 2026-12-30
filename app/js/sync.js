// Steuert, wann mit Dropbox synchronisiert wird, und meldet den Status an die Oberfläche.

import * as dbx from './dropbox.js';
import { getState, setState } from './store.js';
import { syncOnce } from './sync-core.js';

let phase = 'idle'; // idle | syncing | ok | error | offline
let lastError = null;
let running = null;
let again = false;
let timer = null;
let knownRev; // Revision der Dropbox-Datei nach dem letzten erfolgreichen Sync (undefined = unbekannt)
const listeners = new Set();
let prepare; // (local, remote) => local, siehe syncOnce()

export function setSyncPrepare(fn) {
  prepare = fn;
}

/** Solange die App offen ist, so oft nach Änderungen anderer Geräte schauen. */
export const POLL_INTERVAL = 60_000;

export function syncStatus() {
  const auth = dbx.getAuth();
  return {
    phase,
    error: lastError,
    configured: dbx.isConfigured(),
    connected: dbx.isConnected(),
    account: auth?.name ?? null,
    lastSync: auth?.lastSync ?? null,
  };
}

export function onSyncStatus(fn) {
  listeners.add(fn);
}

function setPhase(next, error = null) {
  phase = next;
  lastError = error;
  for (const fn of listeners) fn();
}

export const hasPendingSync = () => timer !== null;

/** Nach lokalen Änderungen: kurz warten, damit mehrere Haken in einem Upload landen. */
export function scheduleSync(delay = 1500) {
  if (!dbx.isConnected()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    syncNow();
  }, delay);
}

/** @returns {Promise<boolean>} true, wenn erfolgreich */
export function syncNow() {
  if (!dbx.isConnected()) return Promise.resolve(false);
  clearTimeout(timer);
  timer = null;
  if (!navigator.onLine) {
    setPhase('offline');
    return Promise.resolve(false);
  }
  if (running) {
    again = true;
    return running;
  }
  setPhase('syncing');
  running = syncOnce({
    download: dbx.downloadFile,
    upload: dbx.uploadFile,
    getState,
    prepare,
    setState: (s) => setState(s, 'sync'),
  })
    .then((result) => {
      knownRev = result?.rev ?? undefined;
      dbx.updateAuth({ lastSync: Date.now() });
      setPhase('ok');
      return true;
    })
    .catch((err) => {
      knownRev = undefined;
      setPhase(err?.auth ? 'idle' : 'error', err);
      return false;
    })
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        scheduleSync(300);
      }
    });
  return running;
}

/**
 * Regelmässige Prüfung, solange die App offen ist: fragt nur die Revision der Datei ab (ohne
 * Inhalt) und synchronisiert erst, wenn ein anderes Gerät etwas geändert hat. Eigene Änderungen
 * laufen ohnehin sofort über scheduleSync().
 */
export async function pollSync() {
  if (!dbx.isConnected() || running || timer !== null || !navigator.onLine) return;
  if (phase === 'error' || knownRev === undefined) {
    await syncNow();
    return;
  }
  try {
    const rev = await dbx.remoteRev();
    if (rev !== knownRev) await syncNow();
  } catch {
    await syncNow(); // zeigt einen Fehler wie gewohnt an
  }
}
