import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALM, CALM_DURATION, COMPANIONS, createCompanion, REACTIONS, REST, shuffleBag } from '../app/js/companion.js';

test('Je genau sieben Reaktionen für Hund und Katze', () => {
  assert.deepEqual(COMPANIONS, ['dog', 'cat']);
  assert.deepEqual(Object.keys(REACTIONS.dog), ['wag', 'tilt', 'paw', 'bow', 'hop', 'walk', 'lie']);
  assert.deepEqual(Object.keys(REACTIONS.cat), ['blink', 'bump', 'curl', 'tap', 'stretch', 'pounce', 'cuddle']);
  for (const k of COMPANIONS) for (const ms of Object.values(REACTIONS[k])) assert.ok(ms >= 1000 && ms <= 3000, 'kurz');
});

test('Shuffle-Bag: jede Reaktion einmal pro Runde, nie direkt wiederholt', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const items = Object.keys(REACTIONS.dog);
  const bag = shuffleBag(items, random);
  const seq = Array.from({ length: 7 * 200 }, () => bag.next());
  for (let r = 0; r < 200; r++) assert.deepEqual([...seq.slice(r * 7, r * 7 + 7)].sort(), [...items].sort());
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1]);
});

test('Kein Begleiter: keine Reaktion', () => {
  const c = createCompanion();
  assert.equal(c.react(), null);
  c.setKind('none');
  assert.equal(c.kind, null);
  assert.equal(c.react(), null);
  c.setKind('hamster');
  assert.equal(c.kind, null);
});

test('Höchstens eine Reaktion gleichzeitig, keine Warteschlange', () => {
  let now = 1000;
  const c = createCompanion({ now: () => now });
  c.setKind('dog');
  const first = c.react();
  assert.ok(first);
  now += 100;
  assert.equal(c.react(), null, 'während einer Reaktion wird nichts gestartet');
  now += 100;
  assert.equal(c.react(), null);
  assert.equal(c.current().name, first.name);
  assert.equal(c.current().elapsed, 200);
  now = first.start + first.duration;
  assert.equal(c.current(), null, 'danach Grundpose');
  assert.equal(c.react(), null, 'kurze Pause');
  now += REST;
  const second = c.react();
  assert.ok(second && second.name !== first.name);
});

test('Bewegung reduzieren: ruhige statische Reaktion', () => {
  let now = 0;
  const c = createCompanion({ now: () => now, reducedMotion: () => true });
  c.setKind('cat');
  const r = c.react();
  assert.equal(r.name, CALM);
  assert.equal(r.duration, CALM_DURATION);
});

test('Wechsel des Tiers beendet die laufende Reaktion', () => {
  const c = createCompanion({ now: () => 0 });
  c.setKind('dog');
  c.react();
  c.setKind('cat');
  assert.equal(c.current(), null);
});

test('interrupt: jedes Abhaken startet sofort eine neue, andere Reaktion', () => {
  let now = 0;
  const c = createCompanion({ now: () => now });
  c.setKind('cat');
  const seen = [];
  for (let i = 0; i < 20; i++) {
    const r = c.react({ interrupt: true });
    assert.ok(r, 'nie übergangen');
    assert.equal(c.current().name, r.name, 'nur eine läuft');
    seen.push(r.name);
    now += 80;
  }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
});
