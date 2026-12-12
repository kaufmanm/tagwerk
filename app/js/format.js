import { locale } from './i18n.js';
import { fromKey, toKey } from './dates.js';

const fmt = (options) => new Intl.DateTimeFormat(locale, options);

const F = {
  weekdayLong: fmt({ weekday: 'long' }),
  weekdayShort: fmt({ weekday: 'short' }),
  withWeekday: fmt({ weekday: 'long', day: 'numeric', month: 'long' }),
  dayMonth: fmt({ day: 'numeric', month: 'long' }),
  monthYear: fmt({ month: 'long', year: 'numeric' }),
  time: fmt({ hour: '2-digit', minute: '2-digit' }),
  dateTime: fmt({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
};

export const weekdayLong = (key) => F.weekdayLong.format(fromKey(key));
export const weekdayShort = (key) => F.weekdayShort.format(fromKey(key));
export const dateWithWeekday = (key) => F.withWeekday.format(fromKey(key));
export const dayMonth = (key) => F.dayMonth.format(fromKey(key));
export const monthTitle = (year, month) => F.monthYear.format(new Date(year, month, 1, 12));
export const dayNumber = (key) => String(fromKey(key).getDate());

/** Kurze Wochentagsnamen ab `firstWeekday` (0 = Sonntag). 1.1.2023 war ein Sonntag. */
export function weekdayHeaders(firstWeekday) {
  return Array.from({ length: 7 }, (_, i) => F.weekdayShort.format(new Date(2023, 0, 1 + ((firstWeekday + i) % 7), 12)));
}

export function timeOrDate(ms) {
  const d = new Date(ms);
  return toKey(d) === toKey(new Date()) ? F.time.format(d) : F.dateTime.format(d);
}
