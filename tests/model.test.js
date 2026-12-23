import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../app/js/model.js';
import { addDays, lastDays, monthGrid } from '../app/js/dates.js';
import { bestStreak, currentStreak, showsFlame } from '../app/js/stats.js';

const C = M.canonical;
const same = (a, b) => assert.equal(C(a), C(b));

test('leerer Zustand enthält alle Standard-Kategorien', () => {
  const s = M.emptyState();
  assert.equal(M.activeCategories(s).length, 11);
  assert.equal(M.activeCategories(s).at(-1).id, M.OTHER_ID);
  same(M.emptyState(), M.emptyState());
});

test('Gewohnheit anlegen, abhaken, Haken entfernen', () => {
  let s = M.emptyState();
  s = M.addHabit(s, { id: 'h1', name: '  Lesen  ', categoryId: 'learning' }, 100);
  assert.equal(s.habits.h1.name, 'Lesen');
  s = M.setCheck(s, 'h1', '2026-12-01', true, 101);
  assert.equal(M.isChecked(s, 'h1', '2026-12-01'), true);
  s = M.setCheck(s, 'h1', '2026-12-01', false, 102);
  assert.equal(M.isChecked(s, 'h1', '2026-12-01'), false);
  assert.equal(M.checkedDays(s, 'h1').size, 0);
});

test('Löschen und Wiederherstellen behält den Verlauf', () => {
  let s = M.emptyState();
  s = M.addHabit(s, { id: 'h1', name: 'A', categoryId: 'health' }, 1);
  s = M.setCheck(s, 'h1', '2026-12-01', true, 2);
  s = M.setHabitDeleted(s, 'h1', true, 3);
  assert.equal(M.activeHabits(s).length, 0);
  s = M.setHabitDeleted(s, 'h1', false, 4);
  assert.equal(M.activeHabits(s).length, 1);
  assert.equal('deleted' in s.habits.h1, false);
  assert.equal(M.isChecked(s, 'h1', '2026-12-01'), true);
});

test('Kategorie löschen verschiebt Gewohnheiten, Rückgängig holt sie zurück', () => {
  let s = M.emptyState();
  s = M.addCategory(s, { id: 'c1', name: 'Musik', color: '#E5484D', icon: '🎵' }, 1);
  s = M.addHabit(s, { id: 'h1', name: 'Üben', categoryId: 'c1' }, 2);
  const { state, moved } = M.deleteCategory(s, 'c1', 3);
  assert.deepEqual(moved, ['h1']);
  assert.equal(state.habits.h1.categoryId, M.OTHER_ID);
  assert.equal(M.activeCategories(state).some((c) => c.id === 'c1'), false);
  const back = M.restoreCategory(state, 'c1', moved, 4);
  assert.equal(back.habits.h1.categoryId, 'c1');
  assert.equal(M.activeCategories(back).some((c) => c.id === 'c1'), true);
  assert.equal(M.deleteCategory(s, M.OTHER_ID).state, s, '„Sonstiges“ ist nicht löschbar');
});

test('Standard-Kategorie umbenennen und zurücksetzen', () => {
  let s = M.emptyState();
  s = M.updateCategory(s, 'health', { name: 'Körper' }, 5);
  assert.equal(s.categories.health.name, 'Körper');
  s = M.updateCategory(s, 'health', { name: undefined }, 6);
  assert.equal('name' in s.categories.health, false);
  assert.equal(s.categories.health.nameKey, 'cat_health');
});

test('merge: neuere Änderung gewinnt, kommutativ und idempotent', () => {
  const base = M.addHabit(M.emptyState(), { id: 'h1', name: 'Alt', categoryId: 'health' }, 10);
  const a = M.updateHabit(base, 'h1', { name: 'Gerät A' }, 20);
  const b = M.setCheck(M.updateHabit(base, 'h1', { name: 'Gerät B' }, 30), 'h1', '2026-12-02', true, 31);
  const ab = M.merge(a, b);
  const ba = M.merge(b, a);
  same(ab, ba);
  same(M.merge(ab, ab), ab);
  same(M.merge(M.merge(a, b), base), M.merge(a, M.merge(b, base)));
  assert.equal(ab.habits.h1.name, 'Gerät B');
  assert.equal(M.isChecked(ab, 'h1', '2026-12-02'), true);
});

test('merge: Haken und Entfernen auf zwei Geräten', () => {
  const base = M.addHabit(M.emptyState(), { id: 'h1', name: 'A', categoryId: 'health' }, 1);
  const on = M.setCheck(base, 'h1', '2026-12-03', true, 50);
  const off = M.setCheck(on, 'h1', '2026-12-03', false, 60);
  assert.equal(M.isChecked(M.merge(on, off), 'h1', '2026-12-03'), false);
  const reOn = M.setCheck(off, 'h1', '2026-12-03', true, 70);
  assert.equal(M.isChecked(M.merge(off, reOn), 'h1', '2026-12-03'), true);
});

test('merge: Löschung überträgt sich, spätere Wiederherstellung auch', () => {
  const base = M.addHabit(M.emptyState(), { id: 'h1', name: 'A', categoryId: 'health' }, 1);
  const deleted = M.setHabitDeleted(base, 'h1', true, 5);
  assert.equal(M.activeHabits(M.merge(base, deleted)).length, 0);
  const restored = M.setHabitDeleted(deleted, 'h1', false, 9);
  assert.equal(M.activeHabits(M.merge(deleted, restored)).length, 1);
});

test('merge: „Alle Daten löschen“ verdrängt ältere Daten anderer Geräte', () => {
  let other = M.addHabit(M.emptyState(), { id: 'h1', name: 'A', categoryId: 'health' }, 10);
  other = M.setCheck(other, 'h1', '2026-12-01', true, 11);
  other = M.updateCategory(other, 'health', { name: 'Körper' }, 12);
  const wiped = M.resetAll(100);
  const merged = M.merge(other, wiped);
  assert.equal(M.activeHabits(merged).length, 0);
  assert.deepEqual(merged.checks, {});
  assert.equal(merged.categories.health.name, undefined);
  same(merged, M.merge(wiped, other));
  const later = M.addHabit(other, { id: 'h2', name: 'Neu', categoryId: 'health' }, 200);
  assert.deepEqual(M.activeHabits(M.merge(later, wiped)).map((h) => h.id), ['h2']);
});

test('Import „Ersetzen“ verdrängt den alten Stand', () => {
  let mine = M.addHabit(M.emptyState(), { id: 'old', name: 'Alt', categoryId: 'health' }, 10);
  let file = M.addHabit(M.emptyState(), { id: 'new', name: 'Neu', categoryId: 'sleep' }, 5);
  file = M.setCheck(file, 'new', '2026-11-30', true, 6);
  const replaced = M.importReplace(file, 1000);
  const merged = M.merge(mine, replaced);
  assert.deepEqual(M.activeHabits(merged).map((h) => h.id), ['new']);
  assert.equal(M.isChecked(merged, 'new', '2026-11-30'), true);
});

test('sanitize: akzeptiert gültige Daten unverändert und verwirft Müll', () => {
  let s = M.addHabit(M.emptyState(), { id: 'h1', name: 'A', categoryId: 'health' }, 1);
  s = M.setCheck(s, 'h1', '2026-12-01', true, 2);
  s = M.addCategory(s, { id: 'c1', name: 'Musik', color: '#0090FF', icon: '🎵' }, 3);
  same(M.sanitize(JSON.parse(JSON.stringify(s))), s);

  const dirty = {
    app: 'tagwerk',
    version: 2,
    resetAt: 'x',
    categories: { 'bad id!': {}, c2: { color: 'red', icon: 42, t: 1 } },
    habits: { h1: { name: '', t: 1 }, h2: { name: 'X'.repeat(200), categoryId: '../x', t: 2 } },
    checks: { h2: { '2026-1-1': 1, '2026-12-01': 0, '2026-12-02': 5 }, 'x y': { '2026-12-01': 1 } },
  };
  const clean = M.sanitize(dirty);
  assert.equal(clean.resetAt, 0);
  assert.equal(clean.categories.c2.color, '#8B8D98');
  assert.equal(clean.categories.c2.icon, '⭐');
  assert.equal(clean.habits.h1, undefined);
  assert.equal(clean.habits.h2.name.length, M.MAX_HABIT_NAME);
  assert.equal(clean.habits.h2.categoryId, M.OTHER_ID);
  assert.deepEqual(clean.checks, { h2: { '2026-12-02': 5 } });
  assert.throws(() => M.sanitize({ app: 'andere-app' }));
  assert.throws(() => M.sanitize(null));
  assert.throws(() => M.sanitize({ app: 'tagwerk', version: 99 }));
});

test('stamp() ist streng steigend', () => {
  const a = M.stamp();
  const b = M.stamp();
  assert.ok(b > a);
});

test('Datumshilfen', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-29', 1), '2026-03-30', 'Sommerzeit-Wechsel');
  assert.deepEqual(lastDays('2026-12-12', 3), ['2026-12-10', '2026-12-11', '2026-12-12']);
  const grid = monthGrid(2026, 11, 1); // Dezember 2026 beginnt an einem Dienstag
  assert.equal(grid[0], null);
  assert.equal(grid[1], '2026-12-01');
  assert.equal(grid.length % 7, 0);
  assert.equal(grid.filter(Boolean).length, 31);
  assert.equal(monthGrid(2026, 11, 0)[2], '2026-12-01', 'Woche beginnt am Sonntag');
});

test('Serien', () => {
  const days = new Set(['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-01', '2026-12-02']);
  assert.equal(currentStreak(days, '2026-12-12'), 4, 'heute offen: Serie zählt ab gestern');
  assert.equal(currentStreak(new Set([...days, '2026-12-12']), '2026-12-12'), 5);
  assert.equal(currentStreak(days, '2026-12-14'), 0);
  assert.equal(bestStreak(days), 4);
  assert.equal(bestStreak(new Set()), 0);
});

test('Reihenfolge: Kategorien und Gewohnheiten verschieben, sync-sicher', () => {
  let s = M.emptyState();
  for (const [id, n] of [['a', 1], ['b', 2], ['c', 3], ['d', 4]]) s = M.addHabit(s, { id, name: id, categoryId: 'health' }, n);
  const ids = (st) => M.activeHabits(st).map((h) => h.id);
  // d nach ganz oben: nur d ändert sich
  const before = s;
  s = M.moveItem(s, 'habits', ['d', 'a', 'b', 'c'], 'd', 10);
  assert.deepEqual(ids(s), ['d', 'a', 'b', 'c']);
  for (const id of ['a', 'b', 'c']) assert.equal(s.habits[id], before.habits[id], `${id} unverändert`);
  // a zwischen b und c
  s = M.moveItem(s, 'habits', ['d', 'b', 'a', 'c'], 'a', 11);
  assert.deepEqual(ids(s), ['d', 'b', 'a', 'c']);
  // b ans Ende
  s = M.moveItem(s, 'habits', ['d', 'a', 'c', 'b'], 'b', 12);
  assert.deepEqual(ids(s), ['d', 'a', 'c', 'b']);
  // Viele Verschiebungen auf engem Raum: irgendwann wird neu nummeriert, Reihenfolge stimmt trotzdem
  for (let k = 0; k < 80; k++) {
    const cur = ids(s);
    const want = k % 2 ? ['d', 'c', 'a', 'b'] : ['d', 'a', 'c', 'b'];
    const moved = cur[1] === want[1] ? cur[2] : cur[1];
    s = M.moveItem(s, 'habits', want, moved, 100 + k);
    assert.deepEqual(ids(s), want);
  }
  // Gleiche Werte (z. B. nach gleichzeitigem Anlegen auf zwei Geräten)
  let tie = M.emptyState();
  tie = M.addHabit(tie, { id: 'x', name: 'x', categoryId: 'health' }, 1);
  tie = M.addHabit(tie, { id: 'y', name: 'y', categoryId: 'health' }, 2);
  tie = M.addHabit(tie, { id: 'z', name: 'z', categoryId: 'health' }, 3);
  tie = { ...tie, habits: { ...tie.habits, y: { ...tie.habits.y, order: tie.habits.x.order } } };
  tie = M.moveItem(tie, 'habits', ['x', 'z', 'y'], 'z', 9);
  assert.deepEqual(M.activeHabits(tie).map((h) => h.id), ['x', 'z', 'y']);
  // Kategorien
  let c = M.emptyState();
  c = M.moveItem(c, 'categories', ['other', ...M.activeCategories(c).map((x) => x.id).filter((id) => id !== 'other')], 'other', 5);
  assert.equal(M.activeCategories(c)[0].id, 'other');
  // Sync: Verschieben auf Gerät A, Umbenennen auf Gerät B – beides bleibt (verschiedene Einträge)
  let base = M.emptyState();
  for (const [id, n] of [['a', 1], ['b', 2]]) base = M.addHabit(base, { id, name: id, categoryId: 'health' }, n);
  const A = M.moveItem(base, 'habits', ['b', 'a'], 'b', 20);
  const B = M.updateHabit(base, 'a', { name: 'A neu' }, 21);
  const AB = M.merge(A, B);
  assert.deepEqual(M.activeHabits(AB).map((h) => h.name), ['b', 'A neu']);
});

test('Feuer erst ab einer Woche Serie', () => {
  assert.equal(showsFlame(0), false);
  assert.equal(showsFlame(6), false);
  assert.equal(showsFlame(7), true);
  assert.equal(showsFlame(0, 'weeks'), false);
  assert.equal(showsFlame(1, 'weeks'), true);
});
