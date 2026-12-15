// Kompatibilität: Jede neue Version muss die Daten aller früheren Versionen lesen können.
// Für jede Version des Datenformats liegt ein Beispiel-Backup in tests/fixtures/ (backup-v<N>.json).
// Diese Dateien niemals ändern oder löschen – bei einem neuen Format eine neue Datei hinzufügen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as M from '../app/js/model.js';

const dir = new URL('./fixtures/', import.meta.url);
const fixtures = readdirSync(dir).filter((f) => /^backup-v\d+\.json$/.test(f));
const load = (file) => M.sanitize(JSON.parse(readFileSync(new URL(file, dir), 'utf8')));
const names = (s) => M.activeHabits(s).map((h) => h.name);

test('für das aktuelle Datenformat gibt es ein Beispiel-Backup', () => {
  assert.ok(fixtures.includes(`backup-v${M.FORMAT_VERSION}.json`), `tests/fixtures/backup-v${M.FORMAT_VERSION}.json anlegen`);
});

for (const file of fixtures) {
  test(`${file}: wird gelesen, ins aktuelle Format gebracht und bleibt stabil`, () => {
    const s = load(file);
    assert.equal(s.version, M.FORMAT_VERSION);
    const again = M.sanitize(JSON.parse(JSON.stringify(s)));
    assert.equal(M.canonical(again), M.canonical(s), 'Speichern und erneut Laden ändert nichts');
    const merged = M.merge(M.emptyState(), s);
    assert.deepEqual(names(merged), names(s), 'Zusammenführen mit leerem Gerät verliert nichts');
  });
}

test('backup-v2.json (App 1.0): Gewohnheiten, Kategorien und Haken bleiben erhalten', () => {
  const s = load('backup-v2.json');
  assert.deepEqual(names(s), ['10 Minuten lesen', 'Gitarre üben']);
  assert.equal(s.categories.musik.name, 'Musik');
  assert.equal(s.categories.health.name, 'Körper');
  assert.equal(s.habits.alt.deleted, true);
  for (const h of M.activeHabits(s)) assert.equal(M.habitType(h), 'todo');
  assert.deepEqual([...M.checkedDays(s, 'lesen')].sort(), ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.equal(M.isChecked(s, 'gitarre', '2026-12-02'), false);
});

test('backup-v3.json (App 1.1): Ziel-Typen, Zähler und Teilziele bleiben erhalten', () => {
  const s = load('backup-v3.json');
  assert.deepEqual(names(s), ['10 Minuten lesen', 'Gitarre üben', 'Kein rotes Fleisch', 'Früchte & Gemüse', '100 g Protein']);
  const { fleisch, obst, protein } = s.habits;
  assert.equal(M.habitType(fleisch), 'avoid');
  assert.equal(M.isDone(s, fleisch, '2026-12-11'), false);
  assert.equal(M.isDone(s, fleisch, '2026-12-12'), true);
  assert.equal(obst.target, 5);
  assert.equal(M.getCount(s, 'obst', '2026-12-11'), 5);
  assert.equal(M.isDone(s, obst, '2026-12-11'), true);
  assert.equal(M.getCount(s, 'obst', '2026-12-12'), 2);
  assert.deepEqual(M.daySubgoals(s, 'protein', '2026-12-11').map((g) => g.text), ['Frühstück 25 g', 'Mittag 40 g']);
  assert.equal(M.isDone(s, protein, '2026-12-11'), true);
  assert.equal(M.isChecked(s, 'lesen', '2026-12-03'), true, 'Daten aus Version 2 sind noch da');
});

test('backup-v4.json (App 1.4): Notizen und Reihenfolge bleiben erhalten', () => {
  const s = load('backup-v4.json');
  assert.equal(M.getNote(s, 'lesen'), 'Abends statt Handy.\nZiel: 12 Bücher im Jahr.');
  assert.equal(M.getNote(s, 'protein'), 'Quark, Eier, Linsen');
  assert.equal(M.getNote(s, 'gitarre'), '');
  assert.equal(M.activeHabits(s)[0].id, 'obst');
  assert.equal(M.getCount(s, 'obst', '2026-12-11'), 5, 'Daten aus Version 3 sind noch da');
});

test('backup-v5.json (App 1.6): Ziel-Typ „Summe“ mit Mengen und Einheit', () => {
  const s = load('backup-v5.json');
  const h = s.habits.trinken;
  assert.equal(M.habitType(h), 'sum');
  assert.equal(h.target, 30);
  assert.equal(h.unit, 'dl');
  assert.equal(M.daySum(s, 'trinken', '2026-12-14'), 30.5);
  assert.equal(M.isDone(s, h, '2026-12-14'), true);
  assert.equal(M.daySum(s, 'trinken', '2026-12-15'), 1, 'gelöschter Eintrag zählt nicht');
  assert.equal(M.isDone(s, h, '2026-12-15'), false);
  assert.deepEqual([...M.doneDays(s, h, '2026-12-15')], ['2026-12-14']);
  assert.equal(M.getNote(s, 'lesen'), 'Abends statt Handy.\nZiel: 12 Bücher im Jahr.', 'Daten aus Version 4 sind noch da');
});

test('backup-v6.json (App 1.7): Ziel-Typ „Wochenziel“', () => {
  const s = load('backup-v6.json');
  M.setWeekStart(1);
  const h = s.habits.sport;
  assert.equal(M.habitType(h), 'weekly');
  assert.equal(h.target, 3);
  assert.deepEqual([...M.reachedWeeks(s, h, '2026-12-16')].sort(), ['2026-11-30', '2026-12-07']);
  assert.equal(M.weekCount(s, 'sport', '2026-12-16'), 1);
  assert.equal(M.daySum(s, 'trinken', '2026-12-14'), 30.5, 'Daten aus Version 5 sind noch da');
});
