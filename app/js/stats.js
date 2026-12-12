import { addDays } from './dates.js';

/**
 * Aktuelle Serie: zählt ab heute rückwärts. Ist heute noch nicht abgehakt,
 * zählt die Serie ab gestern (sie ist dann noch nicht gerissen).
 */
export function currentStreak(days, today) {
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function bestStreak(days) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of [...days].sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    if (run > best) best = run;
    prev = day;
  }
  return best;
}
