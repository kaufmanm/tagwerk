// Drei Beispiel-Gewohnheiten für ein wirklich neues Profil.
//
// Es sind ganz normale Gewohnheiten (bearbeiten, verschieben, löschen wie jede andere), nur mit
// festen IDs: So entstehen auf mehreren neuen Geräten keine Doppelten, und eine gelöschte bleibt
// gelöscht (ihr Löschvermerk liegt unter derselben ID in den Daten).
//
// Nie in bestehende Daten: angelegt wird nur, wenn auf diesem Gerät noch gar keine Daten
// gespeichert sind. Kommen danach fremde Daten dazu (Import „Zusammenführen“, erster Dropbox-Sync),
// entfernt dropUntouchedExamples() die Beispiele wieder, solange sie unverändert und unbenutzt sind.

import { addHabit, setHabitDeleted } from './model.js';

export const EXAMPLES = [
  { id: 'example-strength', categoryId: 'fitness', nameKey: 'example_strength' },
  { id: 'example-water', categoryId: 'nutrition', nameKey: 'example_water' },
  { id: 'example-walk', categoryId: 'mind', nameKey: 'example_walk' },
];

const IDS = new Set(EXAMPLES.map((x) => x.id));

/** Legt die Beispiele an; eine ID, die es schon gibt (auch gelöscht), bleibt unberührt. */
export function seedExamples(s, name, t) {
  let next = s;
  for (const x of EXAMPLES) {
    if (next.habits[x.id] || next.categories[x.categoryId]?.deleted) continue;
    // gleicher Zeitstempel für alle: daran erkennt dropUntouchedExamples() „unverändert“
    next = addHabit(next, { id: x.id, name: name(x.nameKey), categoryId: x.categoryId, type: 'todo' }, t);
  }
  return next;
}

function used(s, id) {
  const days = (map) => Object.keys(map?.[id] ?? {}).length > 0;
  return days(s.checks) || days(s.counts) || days(s.subgoals) || Boolean(s.notes?.[id]);
}

/**
 * Entfernt Beispiele, die seit dem Anlegen (Zeitstempel seedT) weder bearbeitet noch benutzt
 * wurden – aber nur, wenn es daneben andere (fremde) Gewohnheiten gibt.
 */
export function dropUntouchedExamples(s, seedT, t) {
  if (!seedT) return s;
  const others = Object.values(s.habits).some((x) => !x.deleted && !IDS.has(x.id));
  if (!others) return s;
  let next = s;
  for (const { id } of EXAMPLES) {
    const habit = next.habits[id];
    if (habit && !habit.deleted && habit.t === seedT && !used(next, id)) next = setHabitDeleted(next, id, true, t);
  }
  return next;
}
