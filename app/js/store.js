// Lokale Speicherung im Browser (localStorage) und Benachrichtigung der Oberfläche.

import { canonical, emptyState, merge, sanitize } from './model.js';

// Der Schlüssel bleibt über alle Versionen gleich (das Datenformat steht in den Daten selbst).
const KEY = 'tagwerk:data:v2';

let state = emptyState();
const listeners = new Set();
const errorListeners = new Set();
let askedPersistence = false;
let hadData = false;
// Gespeicherte Daten stammen von einer neueren App-Version (z. B. in einem anderen Tab schon
// aktualisiert). Dann nichts speichern, damit diese ältere Version sie nicht überschreibt.
let newerData = false;

export const hasNewerData = () => newerData;

/** Lagen beim Start schon Daten auf diesem Gerät? Wenn nicht, ist es ein neues Profil. */
export const hadStoredData = () => hadData;

export function loadState() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Speicher gesperrt (z. B. strenge Datenschutz-Einstellungen)
  }
  if (!raw) return;
  hadData = true;
  try {
    state = sanitize(JSON.parse(raw));
  } catch (err) {
    if (err?.message === 'unsupported-version') {
      newerData = true;
      return;
    }
    // Unlesbare Daten nicht überschreiben, sondern beiseitelegen.
    try {
      localStorage.setItem(`${KEY}:unreadable`, raw);
    } catch {
      // ignorieren
    }
  }
}

export const getState = () => state;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function onPersistError(fn) {
  errorListeners.add(fn);
}

function emit(source) {
  for (const fn of listeners) fn(source);
}

function persist() {
  if (newerData) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    for (const fn of errorListeners) fn(err);
  }
  if (!askedPersistence) {
    askedPersistence = true;
    // Bittet den Browser, die Daten nicht automatisch zu löschen.
    navigator.storage?.persist?.().catch(() => {});
  }
}

/** source: 'local' (Nutzeraktion, löst Sync aus), 'sync' (aus Dropbox), 'tab' (anderer Tab) */
export function setState(next, source = 'local') {
  if (next === state) return;
  state = next;
  persist();
  emit(source);
}

export function commit(update) {
  setState(update(state), 'local');
}

// Gleicher Stand in mehreren offenen Tabs.
addEventListener('storage', (event) => {
  if (event.key !== KEY || !event.newValue) return;
  try {
    const other = sanitize(JSON.parse(event.newValue));
    const merged = merge(state, other);
    state = merged;
    if (canonical(merged) !== canonical(other)) persist();
    emit('tab');
  } catch (err) {
    if (err?.message === 'unsupported-version') {
      newerData = true;
      emit('tab');
    }
  }
});
