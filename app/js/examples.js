// Gesunde Vorlage: Gewohnheiten für ein wirklich neues Profil.
//
// Es sind ganz normale Gewohnheiten (bearbeiten, verschieben, löschen wie jede andere), nur mit
// festen IDs: So entstehen auf mehreren neuen Geräten keine Doppelten, und eine gelöschte bleibt
// gelöscht (ihr Löschvermerk liegt unter derselben ID in den Daten).
//
// Angelegt wird nur, wenn auf diesem Gerät noch gar keine Daten gespeichert sind, und zwar mit dem
// kleinsten Zeitstempel SEED_T: Beim Zusammenführen gewinnt dadurch immer, was jemand auf einem
// anderen Gerät geändert oder gelöscht hat, nie die frische Vorlage. Kommen fremde Daten dazu
// (Import „Zusammenführen“, erster Dropbox-Sync), nimmt dropUntouchedExamples() die Vorlage vorher weg.

import { addCategory, addHabit, dayOfStamp } from './model.js';

/** Zeitstempel der Vorlage (älter als jede echte Änderung). */
export const SEED_T = 1;

/** Eigene Kategorie der Vorlage. Eine normale Kategorie, damit ältere App-Versionen sie lesen können. */
export const EXAMPLE_CATEGORY = { id: 'example-supplements', nameKey: 'example_supplements', color: '#8E4EC6', icon: '💊' };

export const EXAMPLES = [
  { id: 'example-breathing', categoryId: 'mind', nameKey: 'example_breathing' },
  { id: 'example-bodyscan', categoryId: 'mind', nameKey: 'example_bodyscan' },
  { id: 'example-pushups', categoryId: 'fitness', nameKey: 'example_pushups' },
  { id: 'example-squats', categoryId: 'fitness', nameKey: 'example_squats' },
  { id: 'example-water2l', categoryId: 'nutrition', nameKey: 'example_water2l', type: 'sum', target: 2, unit: 'l' },
  { id: 'example-veggies', categoryId: 'nutrition', nameKey: 'example_veggies', type: 'count', target: 5 },
  { id: 'example-oliveoil', categoryId: 'nutrition', nameKey: 'example_oliveoil' },
  { id: 'example-sleep', categoryId: 'health', nameKey: 'example_sleep' },
  { id: 'example-alcohol', categoryId: 'health', nameKey: 'example_alcohol', type: 'avoid' },
  { id: 'example-smoking', categoryId: 'health', nameKey: 'example_smoking', type: 'avoid' },
  { id: 'example-omega3', categoryId: EXAMPLE_CATEGORY.id, nameKey: 'example_omega3' },
  { id: 'example-magnesium', categoryId: EXAMPLE_CATEGORY.id, nameKey: 'example_magnesium' },
];

/** Beispiele bis Version 1.7: werden nicht mehr angelegt, auf bestehenden Geräten aber noch erkannt. */
const FORMER_IDS = ['example-strength', 'example-water', 'example-walk'];
const IDS = new Set([...EXAMPLES.map((x) => x.id), ...FORMER_IDS]);

/** Legt die Vorlage an; eine ID, die es schon gibt (auch gelöscht), bleibt unberührt. */
export function seedExamples(s, name, now) {
  let next = s;
  if (!next.categories[EXAMPLE_CATEGORY.id]) {
    const { nameKey, ...category } = EXAMPLE_CATEGORY;
    next = addCategory(next, { ...category, name: name(nameKey) }, SEED_T);
  }
  for (const { nameKey, ...habit } of EXAMPLES) {
    if (next.habits[habit.id] || next.categories[habit.categoryId]?.deleted) continue;
    next = addHabit(next, { ...habit, name: name(nameKey) }, SEED_T);
    // Not-to-dos gelten ab dem Anlegen als eingehalten: dafür zählt der echte Zeitpunkt.
    next = { ...next, habits: { ...next.habits, [habit.id]: { ...next.habits[habit.id], createdAt: now } } };
  }
  return next;
}

function used(s, habit, today) {
  const days = (map) => Object.keys(map?.[habit.id] ?? {}).length > 0;
  if (days(s.checks) || days(s.counts) || days(s.subgoals) || s.notes?.[habit.id]) return true;
  return habit.type === 'avoid' && dayOfStamp(habit.createdAt) < today; // hat ohne Tippen schon eine Serie
}

/**
 * Vor dem Zusammenführen mit fremden Daten: nimmt lokale Beispiele weg, die seit dem Anlegen
 * (Zeitstempel seedT) weder bearbeitet noch benutzt wurden – sofern die fremden Daten eigene
 * Gewohnheiten enthalten oder dasselbe Beispiel kennen. Ohne Löschvermerk: Was der fremde Stand
 * davon noch hat, kommt beim Zusammenführen unverändert zurück.
 */
export function dropUntouchedExamples(local, foreign, seedT, today) {
  if (!seedT) return local;
  const others = Object.values(foreign.habits).some((x) => !x.deleted && !IDS.has(x.id));
  const habits = { ...local.habits };
  for (const id of IDS) {
    const habit = habits[id];
    if (!habit || habit.deleted || habit.t !== seedT || used(local, habit, today)) continue;
    if (others || foreign.habits[id]) delete habits[id];
  }
  if (Object.keys(habits).length === Object.keys(local.habits).length) return local;
  const categories = { ...local.categories };
  const inUse = Object.values(habits).some((x) => x.categoryId === EXAMPLE_CATEGORY.id);
  if (categories[EXAMPLE_CATEGORY.id]?.t === seedT && !inUse) delete categories[EXAMPLE_CATEGORY.id];
  return { ...local, habits, categories };
}
