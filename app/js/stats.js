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

/**
 * Wochenserie: zählt erreichte Wochen rückwärts. Ist die laufende Woche noch nicht
 * erreicht, zählt die Serie ab der Vorwoche (sie ist dann noch nicht gerissen).
 */
export function currentWeekStreak(weeks, thisWeek) {
  let week = weeks.has(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  let n = 0;
  while (weeks.has(week)) {
    n++;
    week = addDays(week, -7);
  }
  return n;
}

export function bestWeekStreak(weeks) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const week of [...weeks].sort()) {
    run = prev && addDays(prev, 7) === week ? run + 1 : 1;
    if (run > best) best = run;
    prev = week;
  }
  return best;
}

/** Das Feuer erscheint erst ab einer Woche Serie: 7 Tage bzw. 1 erreichte Woche. */
export function showsFlame(streak, unit = 'days') {
  return streak >= (unit === 'weeks' ? 1 : 7);
}
