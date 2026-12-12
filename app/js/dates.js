// Tage werden als lokale Schlüssel "YYYY-MM-DD" gespeichert (keine Zeitzonen-Verschiebung).

const pad = (n) => String(n).padStart(2, '0');

export function toKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Mittag statt Mitternacht, damit Sommerzeit-Wechsel keinen Tag verschieben. */
export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function todayKey(now = new Date()) {
  return toKey(now);
}

/** Die letzten `count` Tage bis einschließlich `endKey`, ältester zuerst. */
export function lastDays(endKey, count) {
  return Array.from({ length: count }, (_, i) => addDays(endKey, i - count + 1));
}

/**
 * Kalenderraster eines Monats (month: 0–11). Leere Zellen sind `null`,
 * die Länge ist immer ein Vielfaches von 7.
 */
export function monthGrid(year, month, firstWeekday) {
  const first = new Date(year, month, 1, 12);
  const offset = (first.getDay() - firstWeekday + 7) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Array(offset).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(toKey(new Date(year, month, d, 12)));
  while (cells.length % 7) cells.push(null);
  return cells;
}
