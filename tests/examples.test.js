import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropUntouchedExamples, EXAMPLES, seedExamples } from '../app/js/examples.js';
import * as M from '../app/js/model.js';

const name = (key) => `«${key}»`;

test('Drei Beispiele mit festen IDs in Fitness, Ernährung, Achtsamkeit', () => {
  const s = seedExamples(M.emptyState(), name, 100);
  const list = M.activeHabits(s);
  assert.deepEqual(list.map((x) => [x.id, x.categoryId, M.habitType(x)]), [
    ['example-strength', 'fitness', 'todo'],
    ['example-water', 'nutrition', 'todo'],
    ['example-walk', 'mind', 'todo'],
  ]);
  assert.equal(Object.keys(s.categories).length, Object.keys(M.emptyState().categories).length, 'keine neuen Kategorien');
  assert.deepEqual(M.sanitize(JSON.parse(JSON.stringify(s))).habits, s.habits, 'gültiges Datenformat');
});

test('Gelöschtes Beispiel wird nicht wieder angelegt', () => {
  let s = seedExamples(M.emptyState(), name, 100);
  s = M.setHabitDeleted(s, 'example-water', true, 200);
  s = seedExamples(s, name, 300);
  assert.ok(s.habits['example-water'].deleted);
  assert.equal(M.activeHabits(s).length, 2);
});

test('Zwei neue Geräte: Zusammenführen ergibt keine Doppelten', () => {
  const a = seedExamples(M.emptyState(), name, 100);
  const b = seedExamples(M.emptyState(), name, 150);
  assert.equal(M.activeHabits(M.merge(a, b)).length, 3);
});

test('Fremde Daten dazu: unberührte Beispiele verschwinden, benutzte bleiben', () => {
  let s = seedExamples(M.emptyState(), name, 100);
  s = M.setCheck(s, 'example-strength', '2026-12-19', true, 120);
  s = M.updateHabit(s, 'example-water', { name: 'Zwei Liter' }, 130);
  const alone = dropUntouchedExamples(s, 100, 500);
  assert.equal(alone, s, 'ohne fremde Gewohnheiten bleibt alles');
  const imported = M.addHabit(M.emptyState(), { id: 'x1', name: 'Lesen', categoryId: 'learning' }, 50);
  const merged = dropUntouchedExamples(M.merge(s, imported), 100, 500);
  assert.deepEqual(M.activeHabits(merged).map((x) => x.id).sort(), ['example-strength', 'example-water', 'x1']);
  assert.ok(merged.habits['example-walk'].deleted);
});

test('Beispieltexte in DE und EN vorhanden', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../app/js/i18n.js', import.meta.url), 'utf8');
  for (const { nameKey } of EXAMPLES) assert.equal(src.split(`${nameKey}:`).length - 1, 2, nameKey);
  assert.match(src, /example_water: 'Genug Wasser trinken'/);
});
