// Steuert, wann mit Dropbox synchronisiert wird, und meldet den Status an die Oberfläche.

import * as dbx from './dropbox.js';
import { getState, setState } from './store.js';
import { syncOnce } from './sync-core.js';

let phase = 'idle'; // idle | syncing | ok | error | offline
let lastError = null;
let running = null;
let again = false;
let timer = null;
const listeners = new Set();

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
    setState: (s) => setState(s, 'sync'),
  })
    .then(() => {
      dbx.updateAuth({ lastSync: Date.now() });
      setPhase('ok');
      return true;
    })
    .catch((err) => {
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
