import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dropUntouchedExamples, EXAMPLE_CATEGORY, EXAMPLES, SEED_T, seedExamples } from '../app/js/examples.js';
import * as M from '../app/js/model.js';
import { syncOnce } from '../app/js/sync-core.js';

const name = (key) => `«${key}»`;
const at = (day) => new Date(`${day}T12:00:00`).getTime();
const NOW = at('2026-12-19');
const TODAY = '2026-12-19';
const fresh = (now = NOW) => seedExamples(M.emptyState(), name, now);
const join = (local, foreign, today = TODAY) => M.merge(dropUntouchedExamples(local, foreign, SEED_T, today), foreign);
const ids = (s) => M.activeHabits(s).map((x) => x.id);

test('Vorlage: zwölf Gewohnheiten in fünf Kategorien mit den richtigen Ziel-Typen', () => {
  const s = fresh();
  const by = (cat) => M.activeHabits(s).filter((x) => x.categoryId === cat).map((x) => [x.id.replace('example-', ''), M.habitType(x)]);
  assert.deepEqual(by('mind'), [['breathing', 'todo'], ['bodyscan', 'todo']]);
  assert.deepEqual(by('fitness'), [['pushups', 'todo'], ['squats', 'todo']]);
  assert.deepEqual(by('nutrition'), [['water2l', 'sum'], ['veggies', 'count'], ['oliveoil', 'todo']]);
  assert.deepEqual(by('health'), [['sleep', 'todo'], ['alcohol', 'avoid'], ['smoking', 'avoid']]);
  assert.deepEqual(by(EXAMPLE_CATEGORY.id), [['omega3', 'todo'], ['magnesium', 'todo']]);
  assert.equal(s.habits['example-water2l'].target, 2);
  assert.equal(s.habits['example-water2l'].unit, 'l');
  assert.equal(s.habits['example-veggies'].target, 5);
  assert.deepEqual(M.sanitize(JSON.parse(JSON.stringify(s))), s, 'gültiges Datenformat, auch die Kategorie');
});

test('Not-to-dos der Vorlage gelten ab dem Anlegen, nicht seit 1970', () => {
  const s = fresh();
  assert.equal(M.doneDays(s, s.habits['example-alcohol'], TODAY).size, 1);
});

test('Gelöschtes Beispiel wird nicht wieder angelegt', () => {
  let s = M.setHabitDeleted(fresh(), 'example-sleep', true, 200);
  s = seedExamples(s, name, 300);
  assert.ok(s.habits['example-sleep'].deleted);
  assert.equal(M.activeHabits(s).length, EXAMPLES.length - 1);
});

test('Zwei neue Geräte: Zusammenführen ergibt keine Doppelten', () => {
  const merged = join(fresh(NOW), fresh(NOW + 5));
  assert.equal(M.activeHabits(merged).length, EXAMPLES.length);
  assert.ok(M.isActiveCategory(merged, EXAMPLE_CATEGORY.id));
});

test('Neues Gerät überschreibt keine Änderungen an der Vorlage und löscht nichts beim anderen', () => {
  let phone = fresh(at('2026-12-01'));
  phone = M.updateHabit(phone, 'example-water2l', { target: 3 }, at('2026-12-02'));
  phone = M.setHabitDeleted(phone, 'example-smoking', true, at('2026-12-02'));
  phone = M.updateCategory(phone, EXAMPLE_CATEGORY.id, { name: 'Vitamine' }, at('2026-12-02'));
  phone = M.addHabit(phone, { id: 'x1', name: 'Lesen', categoryId: 'learning' }, at('2026-12-03'));
  const merged = join(fresh(), phone);
  assert.equal(M.canonical(merged), M.canonical(phone), 'Stand des Handys bleibt genau so');
  assert.equal(M.canonical(join(phone, merged)), M.canonical(phone));
});

test('Fremde Daten dazu: unberührte Beispiele verschwinden, benutzte bleiben', () => {
  let s = M.setCheck(fresh(), 'example-pushups', TODAY, true, NOW + 1);
  s = M.updateHabit(s, 'example-squats', { name: '50 Kniebeugen' }, NOW + 2);
  assert.equal(dropUntouchedExamples(s, M.emptyState(), SEED_T, TODAY), s, 'ohne fremde Gewohnheiten bleibt alles');
  const imported = M.addHabit(M.emptyState(), { id: 'x1', name: 'Lesen', categoryId: 'learning' }, 50);
  const merged = join(s, imported);
  assert.deepEqual(ids(merged).sort(), ['example-pushups', 'example-squats', 'x1']);
  assert.equal(merged.categories[EXAMPLE_CATEGORY.id], undefined, 'leere Vorlagen-Kategorie verschwindet mit');
  assert.ok(ids(join(s, imported, '2026-12-25')).includes('example-alcohol'), 'Not-to-do mit laufender Serie bleibt');
});

test('Beispiele von Version 1.7 werden weiter erkannt', () => {
  let old = M.addHabit(M.emptyState(), { id: 'example-walk', name: 'Spaziergang', categoryId: 'mind' }, 700);
  old = M.addHabit(old, { id: 'example-water', name: 'Wasser', categoryId: 'nutrition' }, 700);
  old = M.setCheck(old, 'example-water', TODAY, true, 800);
  const foreign = M.addHabit(M.emptyState(), { id: 'x1', name: 'Lesen', categoryId: 'learning' }, 50);
  assert.deepEqual(Object.keys(dropUntouchedExamples(old, foreign, 700, TODAY).habits), ['example-water']);
});

test('Erster Dropbox-Sync lädt keine unberührten Beispiele hoch', async () => {
  let local = fresh();
  const remote = M.addHabit(M.emptyState(), { id: 'x1', name: 'Lesen', categoryId: 'learning' }, 50);
  const result = await syncOnce({
    download: async () => ({ text: JSON.stringify(remote), rev: 'r1' }),
    upload: async () => assert.fail('nichts hochzuladen'),
    getState: () => local,
    setState: (s) => (local = s),
    prepare: (a, b) => dropUntouchedExamples(a, b, SEED_T, TODAY),
  });
  assert.equal(result.uploaded, false);
  assert.deepEqual(ids(local), ['x1']);
});

test('Texte der Vorlage in DE und EN vorhanden', () => {
  const src = readFileSync(new URL('../app/js/i18n.js', import.meta.url), 'utf8');
  for (const { nameKey } of [...EXAMPLES, EXAMPLE_CATEGORY]) assert.equal(src.split(`  ${nameKey}:`).length - 1, 2, nameKey);
});

test('Teilziele ohne Summe: nicht mehr wählbar, bestehende bleiben lesbar', () => {
  assert.ok(!M.SELECTABLE_TYPES.includes('subgoals'));
  assert.equal(M.SELECTABLE_TYPES.length, 5);
  const s = M.addHabit(M.emptyState(), { id: 'h', name: 'Protein', categoryId: 'nutrition', type: 'subgoals' }, 1);
  assert.equal(M.sanitize(JSON.parse(JSON.stringify(s))).habits.h.type, 'subgoals');
});
