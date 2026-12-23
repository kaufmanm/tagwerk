import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../app/js/model.js';
import { currentStreak } from '../app/js/stats.js';

const C = M.canonical;
const same = (a, b) => assert.equal(C(a), C(b));
const at = (day, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime();

test('To-do: wie bisher, Standard-Typ', () => {
  let s = M.addHabit(M.emptyState(), { id: 'h', name: 'Zahnseide', categoryId: 'health' }, at('2026-12-01'));
  assert.equal(M.habitType(s.habits.h), 'todo');
  assert.equal(M.isDone(s, s.habits.h, '2026-12-02'), false);
  s = M.setCheck(s, 'h', '2026-12-02', true, at('2026-12-02'));
  assert.equal(M.isDone(s, s.habits.h, '2026-12-02'), true);
});

test('Not-to-do: ab dem Anlegen abgehakt, Haken entfernen = nicht eingehalten', () => {
  const created = at('2026-12-01', 9);
  let s = M.addHabit(M.emptyState(), { id: 'h', name: 'Kein rotes Fleisch', categoryId: 'nutrition', type: 'avoid' }, created);
  const habit = () => s.habits.h;
  assert.equal(M.isDone(s, habit(), '2026-11-30'), false, 'vor dem Anlegen nicht automatisch');
  assert.equal(M.isDone(s, habit(), '2026-12-01'), true);
  assert.equal(M.isDone(s, habit(), '2026-12-05'), true);
  s = M.setCheck(s, 'h', '2026-12-03', false, created + 10);
  assert.equal(M.isDone(s, habit(), '2026-12-03'), false);
  const days = M.doneDays(s, habit(), '2026-12-05');
  assert.deepEqual([...days].sort(), ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05']);
  assert.equal(currentStreak(days, '2026-12-05'), 2);
  s = M.setCheck(s, 'h', '2026-12-03', true, created + 20);
  assert.equal(currentStreak(M.doneDays(s, habit(), '2026-12-05'), '2026-12-05'), 5);
});

test('Tagesstand: To-dos und Not-to-dos getrennt gezählt', () => {
  const created = at('2026-12-02', 9);
  let s = M.emptyState();
  s = M.addHabit(s, { id: 'a', name: 'Zahnseide', categoryId: 'health' }, created);
  s = M.addHabit(s, { id: 'b', name: 'Früchte', categoryId: 'nutrition', type: 'count', target: 2 }, created + 1);
  s = M.addHabit(s, { id: 'x', name: 'Kein Fleisch', categoryId: 'nutrition', type: 'avoid' }, created + 2);
  s = M.addHabit(s, { id: 'y', name: 'Kein Alkohol', categoryId: 'health', type: 'avoid' }, created + 3);
  const tally = (day) => M.dayTally(s, Object.values(s.habits), day);
  assert.deepEqual(tally('2026-12-03'), { done: 0, total: 2, slipped: 0, avoidTotal: 2 }, 'eingehaltene Not-to-dos erhöhen den Fortschritt nicht');
  s = M.setCheck(s, 'a', '2026-12-03', true, created + 10);
  s = M.setCheck(s, 'x', '2026-12-03', false, created + 11);
  assert.deepEqual(tally('2026-12-03'), { done: 1, total: 2, slipped: 1, avoidTotal: 2 });
  assert.deepEqual(tally('2026-12-01'), { done: 0, total: 2, slipped: 0, avoidTotal: 0 }, 'vor dem Anlegen nicht als verfehlt');
  assert.deepEqual(M.dayTally(s, [], '2026-12-03'), { done: 0, total: 0, slipped: 0, avoidTotal: 0 });
});

test('Anzahl: hochzählen bis zum Ziel, darüber hinaus erlaubt', () => {
  let s = M.addHabit(M.emptyState(), { id: 'h', name: 'Früchte & Gemüse', categoryId: 'nutrition', type: 'count', target: 5 }, 1);
  assert.equal(s.habits.h.target, 5);
  const d = '2026-12-02';
  for (let i = 1; i <= 4; i++) s = M.setCount(s, 'h', d, M.getCount(s, 'h', d) + 1, 10 + i);
  assert.equal(M.getCount(s, 'h', d), 4);
  assert.equal(M.isDone(s, s.habits.h, d), false);
  s = M.setCount(s, 'h', d, 5, 20);
  assert.equal(M.isDone(s, s.habits.h, d), true);
  s = M.setCount(s, 'h', d, 6, 21);
  assert.equal(M.isDone(s, s.habits.h, d), true);
  s = M.setCount(s, 'h', d, -3, 22);
  assert.equal(M.getCount(s, 'h', d), 0);
  s = M.setCount(s, 'h', '2026-12-03', 5, 23);
  assert.deepEqual([...M.doneDays(s, s.habits.h, '2026-12-05')], ['2026-12-03']);
  // Ziel ändern wirkt auf die Auswertung
  s = M.updateHabit(s, 'h', { target: 3 }, 30);
  assert.equal(s.habits.h.target, 3);
  assert.equal(M.isDone(s, s.habits.h, '2026-12-03'), true);
  // Typ wechseln entfernt das Ziel
  s = M.updateHabit(s, 'h', { type: 'todo' }, 31);
  assert.equal('target' in s.habits.h, false);
  s = M.updateHabit(s, 'h', { type: 'count' }, 32);
  assert.equal(s.habits.h.target, 1);
});

test('Teilziele: Zeilen hinzufügen, ändern, löschen, Gesamtziel abhaken', () => {
  let s = M.addHabit(M.emptyState(), { id: 'h', name: '100 g Protein', categoryId: 'nutrition', type: 'subgoals' }, 1);
  const d = '2026-12-02';
  s = M.addSubgoal(s, 'h', d, { id: 'a', text: ' Frühstück  25 g ' }, 10);
  s = M.addSubgoal(s, 'h', d, { id: 'b', text: 'Mittag 40 g' }, 11);
  s = M.addSubgoal(s, 'h', d, { id: 'c', text: '   ' }, 12);
  assert.deepEqual(M.daySubgoals(s, 'h', d).map((g) => g.text), ['Frühstück 25 g', 'Mittag 40 g']);
  s = M.updateSubgoal(s, 'h', d, 'a', 'Frühstück 30 g', 13);
  s = M.setSubgoalDeleted(s, 'h', d, 'b', true, 14);
  assert.deepEqual(M.daySubgoals(s, 'h', d).map((g) => g.text), ['Frühstück 30 g']);
  s = M.setSubgoalDeleted(s, 'h', d, 'b', false, 15);
  assert.deepEqual(M.daySubgoals(s, 'h', d).map((g) => g.id), ['a', 'b'], 'Reihenfolge bleibt');
  assert.equal(M.isDone(s, s.habits.h, d), false, 'Teilziele allein erfüllen das Ziel nicht');
  s = M.setCheck(s, 'h', d, true, 16);
  assert.equal(M.isDone(s, s.habits.h, d), true);
});

test('Sync: Zähler und Teilziele werden pro Eintrag zusammengeführt', () => {
  let base = M.addHabit(M.emptyState(), { id: 'h', name: 'P', categoryId: 'nutrition', type: 'subgoals' }, 1);
  base = M.addHabit(base, { id: 'k', name: 'K', categoryId: 'nutrition', type: 'count', target: 5 }, 2);
  const d = '2026-12-02';
  let phone = M.addSubgoal(base, 'h', d, { id: 'p1', text: 'Handy' }, 10);
  phone = M.setCount(phone, 'k', d, 2, 11);
  let laptop = M.addSubgoal(base, 'h', d, { id: 'l1', text: 'Laptop' }, 12);
  laptop = M.setCount(laptop, 'k', d, 3, 13);
  laptop = M.setSubgoalDeleted(M.merge(laptop, phone), 'h', d, 'p1', true, 14);
  const ab = M.merge(phone, laptop);
  same(ab, M.merge(laptop, phone));
  same(M.merge(ab, ab), ab);
  assert.deepEqual(M.daySubgoals(ab, 'h', d).map((g) => g.text), ['Laptop']);
  assert.equal(M.getCount(ab, 'k', d), 3, 'neuerer Zähler gewinnt');
});

test('sanitize: liest Version 2, prüft neue Felder, Import „Ersetzen“ übernimmt alles', () => {
  const v2 = {
    app: 'tagwerk',
    version: 2,
    resetAt: 0,
    categories: {},
    habits: { h: { name: 'Alt', categoryId: 'health', t: 1 } },
    checks: { h: { '2026-12-01': 5 } },
  };
  const up = M.sanitize(v2);
  assert.equal(up.version, M.FORMAT_VERSION);
  assert.equal(M.habitType(up.habits.h), 'todo');
  assert.deepEqual(up.counts, {});
  assert.deepEqual(up.subgoals, {});

  const dirty = {
    ...v2,
    version: 3,
    habits: { h: { name: 'X', t: 1, type: 'count', target: 1e9 }, j: { name: 'Y', t: 1, type: 'magic', target: 5 } },
    counts: { h: { '2026-12-01': { n: -4, t: 3 }, nope: { n: 1, t: 1 } }, 'x y': {} },
    subgoals: { h: { '2026-12-01': { a: { text: 'ok', t: 2 }, 'b c': { text: 'x', t: 2 }, e: { text: '', t: 2 } } } },
  };
  const clean = M.sanitize(dirty);
  assert.equal(clean.habits.h.target, M.MAX_TARGET);
  assert.equal(clean.habits.j.type, 'todo');
  assert.equal('target' in clean.habits.j, false);
  assert.deepEqual(clean.counts, { h: { '2026-12-01': { n: 0, t: 3 } } });
  assert.deepEqual(Object.keys(clean.subgoals.h['2026-12-01']).sort(), ['a', 'e']);
  assert.equal(clean.subgoals.h['2026-12-01'].e.deleted, true);
  same(M.sanitize(JSON.parse(JSON.stringify(clean))), clean);

  const replaced = M.importReplace(clean, 1000);
  assert.equal(replaced.counts.h['2026-12-01'].t, 1000);
  assert.equal(replaced.subgoals.h['2026-12-01'].a.t, 1000);
  assert.throws(() => M.sanitize({ ...v2, version: M.FORMAT_VERSION + 1 }));
});

test('Notizen: setzen, ändern, Sync unabhängig von Umbenennen/Verschieben', () => {
  let base = M.addHabit(M.emptyState(), { id: 'h', name: 'Lesen', categoryId: 'learning' }, 1);
  base = M.addHabit(base, { id: 'k', name: 'K', categoryId: 'learning' }, 2);
  assert.equal(M.getNote(base, 'h'), '');
  assert.equal(M.setNote(base, 'h', ''), base, 'leer bleibt leer, keine Änderung');
  const phone = M.setNote(base, 'h', 'Zeile 1\r\nZeile 2', 10);
  assert.equal(M.getNote(phone, 'h'), 'Zeile 1\nZeile 2');
  // anderes Gerät benennt um und verschiebt gleichzeitig
  let laptop = M.updateHabit(base, 'h', { name: 'Lesen 20 min' }, 11);
  laptop = M.moveItem(laptop, 'habits', ['k', 'h'], 'k', 12);
  const merged = M.merge(phone, laptop);
  M.merge(laptop, phone);
  assert.equal(M.canonical(merged), M.canonical(M.merge(laptop, phone)));
  assert.equal(M.getNote(merged, 'h'), 'Zeile 1\nZeile 2');
  assert.equal(merged.habits.h.name, 'Lesen 20 min');
  assert.equal(M.getNote(M.setNote(phone, 'h', 'x'.repeat(5000), 13), 'h').length, M.MAX_NOTE);
  const cleaned = M.sanitize({ ...JSON.parse(JSON.stringify(phone)), notes: { h: { text: 42, t: 1 }, 'x y': { text: 'a', t: 1 } } });
  assert.deepEqual(cleaned.notes, { h: { text: '', t: 1 } });
});

test('Summe: Mengen addieren, Einheit, Ziel, Bearbeiten, letzte Einträge, Sync', () => {
  const day = '2026-12-15';
  let s = M.addHabit(M.emptyState(), { id: 'h', name: 'Flüssigkeit', categoryId: 'health', type: 'sum', target: '30', unit: '  dl ' }, 1);
  assert.equal(s.habits.h.target, 30);
  assert.equal(s.habits.h.unit, 'dl');
  assert.equal(M.addSubgoal(s, 'h', day, { text: '  ' }), s, 'leer: nichts');
  s = M.addSubgoal(s, 'h', day, { id: 'a', text: 'Kaffee', amount: 1 }, 10);
  s = M.addSubgoal(s, 'h', day, { id: 'b', text: 'Wasser', amount: '2,5' }, 11);
  s = M.addSubgoal(s, 'h', day, { id: 'c', text: '', amount: 0.1 }, 12);
  s = M.addSubgoal(s, 'h', day, { id: 'd', text: 'Tee', amount: 0.2 }, 13);
  assert.equal(M.daySum(s, 'h', day), 3.8, 'keine Rundungsfehler (0.1 + 0.2)');
  assert.equal(M.isDone(s, s.habits.h, day), false);
  s = M.updateSubgoal(s, 'h', day, 'b', { amount: 26.2 }, 14);
  assert.equal(M.daySubgoals(s, 'h', day).find((g) => g.id === 'b').text, 'Wasser', 'Text bleibt');
  assert.equal(M.daySum(s, 'h', day), 27.5);
  s = M.updateSubgoal(s, 'h', day, 'c', { amount: 2.6 }, 15);
  assert.equal(M.daySum(s, 'h', day), 30);
  assert.equal(M.isDone(s, s.habits.h, day), true);
  assert.deepEqual([...M.doneDays(s, s.habits.h, day)], [day]);
  assert.deepEqual(M.previousEntries(s, 'h').map((g) => g.text), ['Tee', 'Wasser', 'Kaffee'], 'nach Zeitpunkt des Eintrags');
  // Typwechsel entfernt Einheit, zurück auf Summe behält Ziel
  const asTodo = M.updateHabit(s, 'h', { type: 'todo' }, 20);
  assert.equal(asTodo.habits.h.unit, undefined);
  assert.equal(asTodo.habits.h.target, undefined);
  assert.equal(M.updateHabit(s, 'h', { unit: 'Liter', target: 3 }, 21).habits.h.unit, 'Liter');
  // Werte prüfen
  assert.equal(M.cleanAmount('-1'), null);
  assert.equal(M.cleanAmount('abc'), null);
  assert.equal(M.cleanAmount('  '), null, 'leeres Feld ist keine 0');
  assert.equal(M.cleanAmount(1e9), M.MAX_AMOUNT);
  assert.equal(M.cleanAmount('1.234'), 1.23);
  // Sync: zwei Geräte tragen gleichzeitig ein
  const phone = M.addSubgoal(s, 'h', '2026-12-16', { id: 'p', text: 'Kaffee', amount: 1 }, 30);
  const mac = M.addSubgoal(s, 'h', '2026-12-16', { id: 'm', text: 'Wasser', amount: 2 }, 31);
  const merged = M.merge(phone, mac);
  assert.equal(M.canonical(merged), M.canonical(M.merge(mac, phone)));
  assert.equal(M.daySum(merged, 'h', '2026-12-16'), 3);
  // sanitize: Menge bleibt, Eintrag ohne Text und ohne Menge gilt als gelöscht
  const raw = JSON.parse(JSON.stringify(merged));
  raw.subgoals.h['2026-12-16'].z = { id: 'z', text: '', amount: 0, at: 40, t: 40 };
  raw.habits.h.unit = 'x'.repeat(50);
  const clean = M.sanitize(raw);
  assert.equal(M.daySum(clean, 'h', '2026-12-16'), 3);
  assert.equal(clean.subgoals.h['2026-12-16'].z.deleted, true);
  assert.equal(clean.habits.h.unit.length, M.MAX_UNIT);
});

test('Wochenziel: x-mal pro Woche, Wochenbeginn, Tagesstatus, Wochenserie', async () => {
  const { currentWeekStreak, bestWeekStreak } = await import('../app/js/stats.js');
  M.setWeekStart(1); // Montag
  assert.equal(M.weekOf('2026-12-16'), '2026-12-14', 'Mittwoch → Montag');
  assert.equal(M.weekOf('2026-12-14'), '2026-12-14');
  assert.equal(M.weekOf('2026-12-13'), '2026-12-07', 'Sonntag gehört zur Vorwoche');
  let s = M.addHabit(M.emptyState(), { id: 'h', name: 'Sport', categoryId: 'fitness', type: 'weekly', target: 9 }, 1);
  assert.equal(s.habits.h.target, M.MAX_PER_WEEK, 'höchstens 7');
  s = M.updateHabit(s, 'h', { target: 2 }, 2);
  const h = () => s.habits.h;
  s = M.setCheck(s, 'h', '2026-12-14', true, 3);
  assert.equal(M.isDone(s, h(), '2026-12-14'), true, 'heute gemacht');
  assert.equal(M.isDone(s, h(), '2026-12-15'), false, 'Ziel noch nicht erreicht, heute nicht gemacht');
  s = M.setCheck(s, 'h', '2026-12-16', true, 4);
  assert.equal(M.weekCount(s, 'h', '2026-12-16'), 2);
  assert.equal(M.isDone(s, h(), '2026-12-17'), true, 'Wochenziel erreicht → restliche Tage erledigt');
  assert.equal(M.isDone(s, h(), '2026-12-15'), false, 'zählt nur bis zum jeweiligen Tag');
  assert.equal(M.isDone(s, h(), '2026-12-21'), false, 'neue Woche beginnt bei 0');
  // Vorwochen: 30.11. erreicht, 7.12. erreicht, laufende Woche erreicht
  for (const d of ['2026-11-30', '2026-12-02', '2026-12-08', '2026-12-13']) s = M.setCheck(s, 'h', d, true, 5);
  const weeks = M.reachedWeeks(s, h(), '2026-12-17');
  assert.deepEqual([...weeks].sort(), ['2026-11-30', '2026-12-07', '2026-12-14']);
  assert.equal(currentWeekStreak(weeks, '2026-12-14'), 3);
  assert.equal(currentWeekStreak(M.reachedWeeks(s, h(), '2026-12-15'), '2026-12-14'), 2, 'laufende Woche noch offen: Serie hält');
  assert.equal(bestWeekStreak(weeks), 3);
  // Sonntag als Wochenbeginn
  M.setWeekStart(0);
  assert.equal(M.weekOf('2026-12-16'), '2026-12-13');
  M.setWeekStart(1);
  // Typwechsel: Ziel bleibt in Grenzen
  assert.equal(M.updateHabit(s, 'h', { type: 'count' }, 9).habits.h.target, 2);
  assert.equal(M.sanitize({ ...JSON.parse(JSON.stringify(s)), habits: { h: { ...h(), target: 99 } } }).habits.h.target, 7);
});

test('Vorschlagsliste: bisherige Bezeichnungen pro Ziel, ohne Mengen und Doppelte, filterbar', () => {
  let s = M.addHabit(M.emptyState(), { id: 'p', name: 'Protein', categoryId: 'health', type: 'subgoals' }, 1);
  s = M.addHabit(s, { id: 'f', name: 'Flüssigkeit', categoryId: 'health', type: 'sum', target: 30, unit: 'Tassen' }, 2);
  s = M.addSubgoal(s, 'p', '2026-12-13', { id: 'a', text: 'Frühstück 25 g' }, 10);
  s = M.addSubgoal(s, 'p', '2026-12-14', { id: 'b', text: 'Quark' }, 11);
  s = M.addSubgoal(s, 'p', '2026-12-15', { id: 'c', text: 'frühstück 30g' }, 12);
  s = M.addSubgoal(s, 'p', '2026-12-15', { id: 'd', text: 'Vertippt' }, 13);
  s = M.addSubgoal(s, 'p', '2026-12-15', { id: 'e', text: 'Zweites Frühstück' }, 14);
  s = M.addSubgoal(s, 'p', '2026-12-15', { id: 'x', text: '20 g' }, 15);
  s = M.setSubgoalDeleted(s, 'p', '2026-12-15', 'd', true, 16);
  const texts = (options) => M.previousEntries(s, 'p', options).map((g) => g.text);
  assert.deepEqual(texts(), ['Zweites Frühstück', 'frühstück', 'Quark'], 'neueste zuerst, Gelöschtes und reine Mengen fehlen');
  assert.deepEqual(M.previousEntries(s, 'p').map((g) => g.hadQuantity), [false, true, false]);
  assert.deepEqual(texts({ query: ' FRÜH' }), ['frühstück', 'Zweites Frühstück'], 'Treffer am Anfang zuerst');
  assert.deepEqual(texts({ query: 'xyz' }), []);
  assert.deepEqual(texts({ limit: 1 }), ['Zweites Frühstück']);
  assert.deepEqual(M.previousEntries(s, 'f'), [], 'jedes Ziel hat seine eigene Liste');
  s = M.addSubgoal(s, 'f', '2026-12-14', { id: 'g', text: 'Kaffee', amount: 1 }, 20);
  s = M.addSubgoal(s, 'f', '2026-12-14', { id: 'h', text: 'Kaffee', amount: 2 }, 21);
  s = M.addSubgoal(s, 'f', '2026-12-15', { id: 'i', amount: 3 }, 22);
  assert.deepEqual(M.previousEntries(s, 'f').map((g) => g.text), ['Kaffee']);
  const strip = { 'Wasser 3dl': 'Wasser', '3 dl Wasser': 'Wasser', 'Suppe (18,5 g)': 'Suppe', 'Quark, 24 g': 'Quark', 'Kapitel 3': 'Kapitel 3', '2 Eier': '2 Eier', 'Vitamin B12': 'Vitamin B12', '5 Minutensuppe': '5 Minutensuppe', 'Omega-3 g': 'Omega-3 g' };
  for (const [from, to] of Object.entries(strip)) assert.equal(M.withoutQuantity(from), to);
  assert.equal(M.withoutQuantity('Tee 2 Tassen', 'Tassen'), 'Tee', 'eigene Einheit des Ziels');
});
