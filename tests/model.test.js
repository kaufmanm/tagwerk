import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../app/js/model.js';
import { addDays, lastDays, monthGrid } from '../app/js/dates.js';
import { bestStreak, currentStreak } from '../app/js/stats.js';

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
