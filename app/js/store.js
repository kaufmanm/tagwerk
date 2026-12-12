// Lokale Speicherung im Browser (localStorage) und Benachrichtigung der Oberfläche.

import { canonical, emptyState, merge, sanitize } from './model.js';

const KEY = 'tagwerk:data:v2';

let state = emptyState();
const listeners = new Set();
const errorListeners = new Set();
let askedPersistence = false;

export function loadState() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Speicher gesperrt (z. B. strenge Datenschutz-Einstellungen)
  }
  if (!raw) return;
  try {
    state = sanitize(JSON.parse(raw));
  } catch {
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
  } catch {
    // ignorieren
  }
});
