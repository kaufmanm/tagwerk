// Datenmodell von Lebenswerk. Reine Funktionen ohne Browser-Abhängigkeiten (in Node testbar).
//
// Sync-Prinzip: Jeder Eintrag trägt einen Zeitstempel `t` (ms). Beim Zusammenführen zweier
// Stände gewinnt pro Eintrag der neuere ("last writer wins"). Gelöschte Einträge bleiben als
// Grabstein (`deleted: true`) erhalten, damit sich Löschungen auf andere Geräte übertragen.
// `resetAt` markiert "Alle Daten löschen": Einträge, die älter sind, fallen weg.
//
// Haken: checks[habitId][tag] = +t (abgehakt) oder -t (Haken entfernt).
// Zähler: counts[habitId][tag] = { n, t }.
// Teilziele: subgoals[habitId][tag][id] = { text, at, t, deleted? } (at = Reihenfolge).
// Summe (Typ „sum“): dieselben Einträge mit Menge `amount`; Ziel = habit.target in habit.unit.
// Wochenziel (Typ „weekly“): Haken wie bei To-do; erreicht, wenn habit.target Haken in der Woche.
// Notizen: notes[habitId] = { text, t } – getrennt von der Gewohnheit, damit gleichzeitiges
// Umbenennen oder Verschieben auf einem anderen Gerät die Notiz nicht überschreibt.
//
// Ziel-Typen einer Gewohnheit (habit.type):
//   todo     – leeres Kästchen, abhaken = erledigt
//   avoid    – ab dem Anlegen täglich abgehakt; Haken entfernen = nicht eingehalten
//   count    – pro Tag hochzählen bis habit.target
//   subgoals – (nur noch bestehende) Teilziele als Textzeilen festhalten, Haken = Gesamtziel erreicht

export const FORMAT = 'tagwerk';
export const FORMAT_VERSION = 6;
const READABLE_VERSIONS = new Set([2, 3, 4, 5, 6]);
export const OTHER_ID = 'other';
export const MAX_HABIT_NAME = 80;
export const MAX_CATEGORY_NAME = 40;
export const MAX_SUBGOAL_TEXT = 120;
export const MAX_NOTE = 4000;
export const HABIT_TYPES = ['todo', 'weekly', 'avoid', 'count', 'subgoals', 'sum'];
/** Wählbar beim Anlegen. „subgoals“ (Teilziele ohne Summe) gibt es nur noch für bestehende Gewohnheiten. */
export const SELECTABLE_TYPES = HABIT_TYPES.filter((type) => type !== 'subgoals');
export const MAX_PER_WEEK = 7;
export const MAX_TARGET = 999;
export const MAX_AMOUNT = 99999;
export const MAX_UNIT = 12;
export const MAX_COUNT = 9999;

export const CATEGORY_COLORS = [
  '#E5484D', '#F76B15', '#D4A20B', '#30A46C', '#12A594', '#0090FF',
  '#3E63DD', '#8E4EC6', '#D6409F', '#A07553', '#6E7D8C', '#8B8D98',
];

export const CATEGORY_EMOJIS = [
  '❤️', '🏃', '🥗', '🧘', '🌙', '📚', '💼', '💰', '👥', '🏠', '⭐', '💧',
  '🍎', '🚶', '🚴', '🏋️', '🧠', '✍️', '🎵', '🎨', '🌱', '☀️', '🐶', '🧹',
  '💊', '🦷', '🚭', '📵', '🙏', '😊', '🎯', '✅',
];

const DEFAULT_CATEGORIES = [
  { id: 'health', nameKey: 'cat_health', color: '#E5484D', icon: '❤️' },
  { id: 'fitness', nameKey: 'cat_fitness', color: '#F76B15', icon: '🏃' },
  { id: 'nutrition', nameKey: 'cat_nutrition', color: '#30A46C', icon: '🥗' },
  { id: 'mind', nameKey: 'cat_mind', color: '#12A594', icon: '🧘' },
  { id: 'sleep', nameKey: 'cat_sleep', color: '#3E63DD', icon: '🌙' },
  { id: 'learning', nameKey: 'cat_learning', color: '#0090FF', icon: '📚' },
  { id: 'work', nameKey: 'cat_work', color: '#8E4EC6', icon: '💼' },
  { id: 'finance', nameKey: 'cat_finance', color: '#D4A20B', icon: '💰' },
  { id: 'social', nameKey: 'cat_social', color: '#D6409F', icon: '👥' },
  { id: 'home', nameKey: 'cat_home', color: '#A07553', icon: '🏠' },
  { id: OTHER_ID, nameKey: 'cat_other', color: '#8B8D98', icon: '⭐' },
];

const NAME_KEYS = new Set(DEFAULT_CATEGORIES.map((c) => c.nameKey));
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

// ---------- Hilfen ----------

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

let lastStamp = 0;
/** Streng steigender Zeitstempel, auch bei mehreren Änderungen in derselben Millisekunde. */
export function stamp() {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

export function cleanName(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Menge eines Eintrags: Zahl ≥ 0, höchstens zwei Nachkommastellen; sonst null. */
export function cleanAmount(value) {
  if (typeof value === 'string' && !value.trim()) return null;
  const n = typeof value === 'string' ? Number(value.trim().replace(',', '.')) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
  return Math.min(MAX_AMOUNT, Math.round(n * 100) / 100);
}

function cleanSumTarget(value) {
  const n = cleanAmount(value);
  return n && n > 0 ? n : 1;
}

function cleanUnit(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_UNIT) : '';
}

/** Notiztext: Zeilenumbrüche bleiben, Länge begrenzt. */
function cleanNote(value) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').slice(0, MAX_NOTE) : '';
}

function cleanIcon(value) {
  const s = typeof value === 'string' ? value.trim() : '';
  return s && s.length <= 16 ? s : '⭐';
}

/** JSON mit sortierten Schlüsseln, um Stände unabhängig von der Reihenfolge zu vergleichen. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const clampInt = (v, min, max, fallback) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

const pad2 = (n) => String(n).padStart(2, '0');
/** Lokaler Kalendertag eines Zeitstempels als "YYYY-MM-DD". */
export function dayOfStamp(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function shiftDay(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayOfStamp(new Date(y, m - 1, d + n, 12).getTime());
}

const nextDay = (key) => shiftDay(key, 1);

let weekStart = 1; // erster Wochentag wie Date#getDay (0 = Sonntag, 1 = Montag)

/** Wochenbeginn für Wochenziele festlegen (aus den Spracheinstellungen). */
export function setWeekStart(n) {
  if (Number.isInteger(n) && n >= 0 && n <= 6) weekStart = n;
}

/** Erster Tag der Woche, in der `day` liegt. */
export function weekOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  const wd = new Date(y, m - 1, d, 12).getDay();
  return shiftDay(day, -((wd - weekStart + 7) % 7));
}

const nextOrder = (map) => Object.values(map).reduce((max, x) => Math.max(max, x.order ?? 0), -1) + 1;
const withCategory = (s, c) => ({ ...s, categories: { ...s.categories, [c.id]: c } });
const withHabit = (s, h) => ({ ...s, habits: { ...s.habits, [h.id]: h } });
const withoutDeleted = ({ deleted, ...rest }) => rest;

// ---------- Zustand ----------

export function emptyState(resetAt = 0) {
  return ensureDefaults({
    app: FORMAT,
    version: FORMAT_VERSION,
    resetAt,
    categories: {},
    habits: {},
    checks: {},
    counts: {},
    subgoals: {},
    notes: {},
  });
}

/**
 * Ergänzt fehlende Standard-Kategorien mit Zeitstempel `resetAt`. Das Ergebnis ist auf allen
 * Geräten gleich, deshalb entstehen dadurch keine Sync-Konflikte. „Sonstiges“ bleibt immer erhalten.
 */
export function ensureDefaults(s) {
  let categories = s.categories;
  const edit = () => {
    if (categories === s.categories) categories = { ...categories };
  };
  DEFAULT_CATEGORIES.forEach((d, i) => {
    const cur = categories[d.id];
    if (!cur) {
      edit();
      categories[d.id] = { ...d, order: i, t: s.resetAt };
    } else if (d.id === OTHER_ID && cur.deleted) {
      edit();
      categories[d.id] = withoutDeleted(cur);
    }
  });
  return categories === s.categories ? s : { ...s, categories };
}

/**
 * Prüft importierte oder geladene Daten und verwirft ungültige Einträge.
 * Wirft einen Fehler, wenn es kein Lebenswerk-Datensatz ist.
 */
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || raw.app !== FORMAT) throw new Error('not-tagwerk');
  if (!READABLE_VERSIONS.has(raw.version)) throw new Error('unsupported-version');
  const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const entries = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : []);

  const categories = {};
  for (const [id, c] of entries(raw.categories)) {
    if (!ID_RE.test(id) || !c || typeof c !== 'object') continue;
    const item = {
      id,
      color: COLOR_RE.test(c.color) ? c.color : '#8B8D98',
      icon: cleanIcon(c.icon),
      order: num(c.order),
      t: num(c.t),
    };
    const name = cleanName(c.name, MAX_CATEGORY_NAME);
    if (name) item.name = name;
    if (NAME_KEYS.has(c.nameKey)) item.nameKey = c.nameKey;
    if (!item.name && !item.nameKey) item.name = '?';
    if (c.deleted === true) item.deleted = true;
    categories[id] = item;
  }

  const habits = {};
  for (const [id, h] of entries(raw.habits)) {
    if (!ID_RE.test(id) || !h || typeof h !== 'object') continue;
    const name = cleanName(h.name, MAX_HABIT_NAME);
    if (!name) continue;
    const t = num(h.t);
    const item = {
      id,
      name,
      categoryId: typeof h.categoryId === 'string' && ID_RE.test(h.categoryId) ? h.categoryId : OTHER_ID,
      createdAt: num(h.createdAt, t),
      order: num(h.order),
      type: HABIT_TYPES.includes(h.type) ? h.type : 'todo',
      t,
    };
    if (item.type === 'count') item.target = clampInt(h.target, 1, MAX_TARGET, 1);
    if (item.type === 'weekly') item.target = clampInt(h.target, 1, MAX_PER_WEEK, 1);
    if (item.type === 'sum') {
      item.target = cleanSumTarget(h.target);
      item.unit = cleanUnit(h.unit);
    }
    if (h.deleted === true) item.deleted = true;
    habits[id] = item;
  }

  const checks = {};
  for (const [hid, days] of entries(raw.checks)) {
    if (!ID_RE.test(hid)) continue;
    const clean = {};
    for (const [day, v] of entries(days)) {
      if (DAY_RE.test(day) && typeof v === 'number' && Number.isFinite(v) && v !== 0) clean[day] = v;
    }
    if (Object.keys(clean).length) checks[hid] = clean;
  }

  const counts = {};
  for (const [hid, days] of entries(raw.counts)) {
    if (!ID_RE.test(hid)) continue;
    const clean = {};
    for (const [day, v] of entries(days)) {
      if (!DAY_RE.test(day) || !v || typeof v !== 'object') continue;
      clean[day] = { n: clampInt(v.n, 0, MAX_COUNT, 0), t: num(v.t) };
    }
    if (Object.keys(clean).length) counts[hid] = clean;
  }

  const subgoals = {};
  for (const [hid, days] of entries(raw.subgoals)) {
    if (!ID_RE.test(hid)) continue;
    const cleanDays = {};
    for (const [day, list] of entries(days)) {
      if (!DAY_RE.test(day)) continue;
      const cleanList = {};
      for (const [sid, g] of entries(list)) {
        if (!ID_RE.test(sid) || !g || typeof g !== 'object') continue;
        const text = cleanName(g.text, MAX_SUBGOAL_TEXT);
        const t = num(g.t);
        const item = { id: sid, text, at: num(g.at, t), t };
        const amount = cleanAmount(g.amount);
        if (amount !== null) item.amount = amount;
        if (g.deleted === true || (!text && !item.amount)) item.deleted = true;
        cleanList[sid] = item;
      }
      if (Object.keys(cleanList).length) cleanDays[day] = cleanList;
    }
    if (Object.keys(cleanDays).length) subgoals[hid] = cleanDays;
  }

  const notes = {};
  for (const [hid, n] of entries(raw.notes)) {
    if (!ID_RE.test(hid) || !n || typeof n !== 'object') continue;
    notes[hid] = { text: cleanNote(n.text), t: num(n.t) };
  }

  return ensureDefaults({
    app: FORMAT,
    version: FORMAT_VERSION,
    resetAt: Math.max(0, num(raw.resetAt)),
    categories,
    habits,
    checks,
    counts,
    subgoals,
    notes,
  });
}

// ---------- Zusammenführen (Sync, Import) ----------

function pickItem(x, y) {
  if (!x) return y;
  if (!y) return x;
  if (x.t !== y.t) return x.t > y.t ? x : y;
  return canonical(x) >= canonical(y) ? x : y;
}

function pickCheck(x, y) {
  if (x === undefined) return y;
  if (y === undefined) return x;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax !== ay) return ax > ay ? x : y;
  return Math.max(x, y);
}

function mergeMap(a, b, resetAt) {
  const out = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const item = pickItem(a[id], b[id]);
    if (item && item.t >= resetAt) out[id] = item;
  }
  return out;
}

const keysOf = (x, y) => new Set([...Object.keys(x || {}), ...Object.keys(y || {})]);

/** Kommutativ, assoziativ und idempotent: Reihenfolge und Wiederholung spielen keine Rolle. */
export function merge(a, b) {
  const resetAt = Math.max(a.resetAt || 0, b.resetAt || 0);
  const checks = {};
  for (const hid of keysOf(a.checks, b.checks)) {
    const x = a.checks?.[hid] || {};
    const y = b.checks?.[hid] || {};
    const days = {};
    for (const day of keysOf(x, y)) {
      const v = pickCheck(x[day], y[day]);
      if (v !== undefined && Math.abs(v) >= resetAt) days[day] = v;
    }
    if (Object.keys(days).length) checks[hid] = days;
  }

  const counts = {};
  for (const hid of keysOf(a.counts, b.counts)) {
    const days = mergeMap(a.counts?.[hid] || {}, b.counts?.[hid] || {}, resetAt);
    if (Object.keys(days).length) counts[hid] = days;
  }

  const subgoals = {};
  for (const hid of keysOf(a.subgoals, b.subgoals)) {
    const x = a.subgoals?.[hid] || {};
    const y = b.subgoals?.[hid] || {};
    const days = {};
    for (const day of keysOf(x, y)) {
      const list = mergeMap(x[day] || {}, y[day] || {}, resetAt);
      if (Object.keys(list).length) days[day] = list;
    }
    if (Object.keys(days).length) subgoals[hid] = days;
  }

  return ensureDefaults({
    app: FORMAT,
    version: FORMAT_VERSION,
    resetAt,
    categories: mergeMap(a.categories, b.categories, resetAt),
    habits: mergeMap(a.habits, b.habits, resetAt),
    checks,
    counts,
    subgoals,
    notes: mergeMap(a.notes || {}, b.notes || {}, resetAt),
  });
}

/** Import „Ersetzen“: alle bisherigen Daten (auch auf verbundenen Geräten) werden verdrängt. */
export function importReplace(data, t = stamp()) {
  const restamp = (map) => Object.fromEntries(Object.entries(map || {}).map(([k, v]) => [k, { ...v, t }]));
  const perHabit = (map, fn) => Object.fromEntries(Object.entries(map || {}).map(([hid, days]) => [hid, fn(days)]));
  const perDay = (days, fn) => Object.fromEntries(Object.entries(days).map(([day, v]) => [day, fn(v)]));
  return ensureDefaults({
    app: FORMAT,
    version: FORMAT_VERSION,
    resetAt: t,
    categories: restamp(data.categories),
    habits: restamp(data.habits),
    checks: perHabit(data.checks, (days) => perDay(days, (v) => (v > 0 ? t : -t))),
    counts: perHabit(data.counts, (days) => restamp(days)),
    subgoals: perHabit(data.subgoals, (days) => perDay(days, (list) => restamp(list))),
    notes: restamp(data.notes),
  });
}

export function resetAll(t = stamp()) {
  return emptyState(t);
}

// ---------- Gewohnheiten ----------

function withType(habit, type, target, unit) {
  const next = { ...habit, type: HABIT_TYPES.includes(type) ? type : 'todo' };
  if (next.type === 'count') next.target = clampInt(target ?? habit.target, 1, MAX_TARGET, 1);
  else if (next.type === 'weekly') next.target = clampInt(target ?? habit.target, 1, MAX_PER_WEEK, 1);
  else if (next.type === 'sum') next.target = cleanSumTarget(target ?? habit.target);
  else delete next.target;
  if (next.type === 'sum') next.unit = cleanUnit(unit ?? habit.unit);
  else delete next.unit;
  return next;
}

export function addHabit(s, { id = newId(), name, categoryId, type = 'todo', target, unit }, t = stamp()) {
  const habit = {
    id,
    name: cleanName(name, MAX_HABIT_NAME),
    categoryId,
    createdAt: t,
    order: nextOrder(s.habits),
    t,
  };
  return withHabit(s, withType(habit, type, target, unit));
}

export function updateHabit(s, id, patch, t = stamp()) {
  const h = s.habits[id];
  if (!h) return s;
  let next = { ...h, t };
  if (patch.name !== undefined) next.name = cleanName(patch.name, MAX_HABIT_NAME) || h.name;
  if (patch.categoryId !== undefined) next.categoryId = patch.categoryId;
  if (patch.type !== undefined || patch.target !== undefined || patch.unit !== undefined) {
    next = withType(next, patch.type ?? habitType(h), patch.target, patch.unit);
  }
  return withHabit(s, next);
}

export const habitType = (habit) => habit?.type ?? 'todo';

export function setHabitDeleted(s, id, deleted, t = stamp()) {
  const h = s.habits[id];
  if (!h) return s;
  const base = withoutDeleted(h);
  return withHabit(s, deleted ? { ...base, deleted: true, t } : { ...base, t });
}

export function setCheck(s, habitId, day, on, t = stamp()) {
  const days = { ...(s.checks[habitId] || {}), [day]: on ? t : -t };
  return { ...s, checks: { ...s.checks, [habitId]: days } };
}

export function isChecked(s, habitId, day) {
  return (s.checks[habitId]?.[day] ?? 0) > 0;
}

export function checkedDays(s, habitId) {
  const set = new Set();
  for (const [day, v] of Object.entries(s.checks[habitId] || {})) if (v > 0) set.add(day);
  return set;
}

/** Erster Tag, ab dem eine „Vermeiden“-Gewohnheit automatisch als eingehalten gilt. */
export const startDay = (habit) => dayOfStamp(habit.createdAt ?? habit.t ?? 0);

export function getCount(s, habitId, day) {
  return s.counts?.[habitId]?.[day]?.n ?? 0;
}

export function setCount(s, habitId, day, n, t = stamp()) {
  const counts = s.counts || {};
  const days = { ...(counts[habitId] || {}), [day]: { n: clampInt(n, 0, MAX_COUNT, 0), t } };
  return { ...s, counts: { ...counts, [habitId]: days } };
}

/** Ist das Tagesziel erreicht? Berücksichtigt den Ziel-Typ der Gewohnheit. */
export function isDone(s, habit, day) {
  switch (habitType(habit)) {
    case 'avoid': {
      const v = s.checks[habit.id]?.[day];
      return v === undefined ? day >= startDay(habit) : v > 0;
    }
    case 'count':
      return getCount(s, habit.id, day) >= (habit.target ?? 1);
    case 'sum':
      return daySum(s, habit.id, day) >= (habit.target ?? 1);
    case 'weekly':
      // Für den Tag erledigt: heute gemacht oder das Wochenziel ist schon erreicht.
      return isChecked(s, habit.id, day) || weekCount(s, habit.id, day) >= (habit.target ?? 1);
    default:
      return isChecked(s, habit.id, day);
  }
}

/**
 * Tagesstand, To-dos und Not-to-dos getrennt gezählt. To-dos sind alle Ziel-Typen außer „avoid“.
 * `slipped` = nicht eingehaltene Not-to-dos (Haken entfernt). Tage vor dem Anlegen eines
 * Not-to-dos zählen dafür nicht, außer es wurde dort nachträglich abgehakt.
 */
export function dayTally(s, habits, day) {
  const tally = { done: 0, total: 0, slipped: 0, avoidTotal: 0 };
  for (const habit of habits) {
    const ok = isDone(s, habit, day);
    if (habitType(habit) !== 'avoid') {
      tally.total++;
      if (ok) tally.done++;
    } else if (ok || day >= startDay(habit)) {
      tally.avoidTotal++;
      if (!ok) tally.slipped++;
    }
  }
  return tally;
}

/** Alle Tage bis einschließlich `today`, an denen das Ziel erreicht war (für Serien und Statistik). */
export function doneDays(s, habit, today) {
  const set = new Set();
  const type = habitType(habit);
  if (type === 'count') {
    for (const [day, v] of Object.entries(s.counts?.[habit.id] || {})) {
      if (day <= today && v.n >= (habit.target ?? 1)) set.add(day);
    }
    return set;
  }
  if (type === 'sum') {
    for (const day of Object.keys(s.subgoals?.[habit.id] || {})) {
      if (day <= today && daySum(s, habit.id, day) >= (habit.target ?? 1)) set.add(day);
    }
    return set;
  }
  for (const [day, v] of Object.entries(s.checks[habit.id] || {})) if (v > 0 && day <= today) set.add(day);
  if (type === 'avoid') {
    const marks = s.checks[habit.id] || {};
    let day = startDay(habit);
    for (let i = 0; day <= today && i < 40000; i++, day = nextDay(day)) {
      if (!(marks[day] < 0)) set.add(day);
    }
  }
  return set;
}

// ---------- Wochenziele ----------

/** Haken in der Woche von `day`, bis einschließlich `day`. */
export function weekCount(s, habitId, day) {
  const start = weekOf(day);
  let n = 0;
  for (const [d, v] of Object.entries(s.checks[habitId] || {})) if (v > 0 && d >= start && d <= day) n++;
  return n;
}

/** Wochen (als Wochenbeginn), in denen das Wochenziel bis `today` erreicht wurde. */
export function reachedWeeks(s, habit, today) {
  const perWeek = new Map();
  for (const [d, v] of Object.entries(s.checks[habit.id] || {})) {
    if (v > 0 && d <= today) {
      const w = weekOf(d);
      perWeek.set(w, (perWeek.get(w) ?? 0) + 1);
    }
  }
  const target = habit.target ?? 1;
  return new Set([...perWeek].filter(([, n]) => n >= target).map(([w]) => w));
}

// ---------- Notizen ----------

export function getNote(s, habitId) {
  return s.notes?.[habitId]?.text ?? '';
}

export function setNote(s, habitId, text, t = stamp()) {
  const clean = cleanNote(text);
  if (clean === getNote(s, habitId)) return s;
  return { ...s, notes: { ...(s.notes || {}), [habitId]: { text: clean, t } } };
}

// ---------- Teilziele ----------

export function daySubgoals(s, habitId, day) {
  return Object.values(s.subgoals?.[habitId]?.[day] || {})
    .filter((g) => !g.deleted)
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}

function withSubgoal(s, habitId, day, item) {
  const all = s.subgoals || {};
  const days = all[habitId] || {};
  const list = { ...(days[day] || {}), [item.id]: item };
  return { ...s, subgoals: { ...all, [habitId]: { ...days, [day]: list } } };
}

/** Neuer Eintrag: Text und/oder Menge (Typ „Summe“). Ohne beides passiert nichts. */
export function addSubgoal(s, habitId, day, { id = newId(), text, amount }, t = stamp()) {
  const clean = cleanName(text ?? '', MAX_SUBGOAL_TEXT);
  const qty = amount === undefined ? null : cleanAmount(amount);
  if (!clean && !qty) return s;
  const item = { id, text: clean, at: t, t };
  if (qty !== null) item.amount = qty;
  return withSubgoal(s, habitId, day, item);
}

/** Eintrag ändern; `change` ist der neue Text oder { text, amount }. */
export function updateSubgoal(s, habitId, day, id, change, t = stamp()) {
  const g = s.subgoals?.[habitId]?.[day]?.[id];
  if (!g) return s;
  const patch = typeof change === 'object' && change ? change : { text: change };
  const text = patch.text === undefined ? g.text : cleanName(patch.text, MAX_SUBGOAL_TEXT);
  const next = { ...withoutDeleted(g), text, t };
  if (patch.amount !== undefined) {
    const qty = cleanAmount(patch.amount);
    if (qty === null) delete next.amount;
    else next.amount = qty;
  }
  if (!next.text && !next.amount) return s;
  return withSubgoal(s, habitId, day, next);
}

/** Summe der Mengen eines Tages (Typ „Summe“), auf zwei Nachkommastellen gerundet. */
export function daySum(s, habitId, day) {
  const total = daySubgoals(s, habitId, day).reduce((sum, g) => sum + (g.amount ?? 0), 0);
  return Math.round(total * 100) / 100;
}

// Menge am Anfang oder Ende eines Textes: Zahl mit Einheit („Quark 24 g“, „3dl Wasser“, „Suppe (18 g)“).
// Zahlen ohne Einheit bleiben stehen („Kapitel 3“, „2 Eier“).
const UNITS = 'mg|g|gr|gramm|kg|ml|cl|dl|l|liter|m|km|min|minuten|h|std|stunden|kcal|cal|kj|%';
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Nur die Bezeichnung eines Eintrags, ohne Menge; leer, wenn der Text nur aus einer Menge besteht. */
export function withoutQuantity(text, unit = '') {
  const units = unit ? `${escapeRe(unit)}|${UNITS}` : UNITS;
  const qty = `\\(?(?:ca\\.?\\s*)?\\d+(?:[.,]\\d+)?\\s*(?:${units})\\)?`;
  const gap = '\\s*[,:;]\\s*|\\s+[–-]\\s+|\\s+';
  return text
    .replace(new RegExp(`(?:^|${gap})${qty}\\s*$`, 'i'), '')
    .replace(new RegExp(`^${qty}(?:${gap}|$)`, 'i'), '')
    .trim();
}

/**
 * Bisherige Bezeichnungen eines Ziels für die Vorschlagsliste: ohne Mengen, jede nur einmal,
 * zuletzt erfasste zuerst. `query` filtert (Treffer am Anfang zuerst).
 * `hadQuantity`: im Text stand schon einmal eine Menge, sie fehlt also noch.
 */
export function previousEntries(s, habitId, { query = '', limit = 50 } = {}) {
  const all = [];
  for (const list of Object.values(s.subgoals?.[habitId] || {})) {
    for (const g of Object.values(list)) if (!g.deleted && g.text) all.push(g);
  }
  all.sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
  const unit = s.habits[habitId]?.unit;
  const byText = new Map();
  for (const g of all) {
    const text = withoutQuantity(g.text, unit);
    const key = text.toLowerCase();
    if (!text) continue;
    if (!byText.has(key)) byText.set(key, { text, hadQuantity: false });
    if (text !== g.text) byText.get(key).hadQuantity = true;
  }
  const q = query.trim().toLowerCase();
  const hits = [...byText].filter(([key]) => key.includes(q));
  const starts = hits.filter(([key]) => key.startsWith(q));
  const contains = hits.filter(([key]) => !key.startsWith(q));
  return [...starts, ...contains].slice(0, limit).map(([, entry]) => entry);
}

export function setSubgoalDeleted(s, habitId, day, id, deleted, t = stamp()) {
  const g = s.subgoals?.[habitId]?.[day]?.[id];
  if (!g) return s;
  const base = withoutDeleted(g);
  return withSubgoal(s, habitId, day, deleted ? { ...base, deleted: true, t } : { ...base, t });
}

// ---------- Kategorien ----------

export function addCategory(s, { id = newId(), name, color, icon }, t = stamp()) {
  return withCategory(s, {
    id,
    name: cleanName(name, MAX_CATEGORY_NAME),
    color,
    icon: cleanIcon(icon),
    order: nextOrder(s.categories),
    t,
  });
}

/** `name: undefined` setzt eine Standard-Kategorie auf ihren übersetzten Namen zurück. */
export function updateCategory(s, id, { name, color, icon }, t = stamp()) {
  const c = s.categories[id];
  if (!c) return s;
  const next = { ...c, t };
  const clean = cleanName(name, MAX_CATEGORY_NAME);
  if (clean) next.name = clean;
  else if (c.nameKey) delete next.name;
  if (color) next.color = color;
  if (icon) next.icon = cleanIcon(icon);
  return withCategory(s, next);
}

/** Löscht eine Kategorie; ihre Gewohnheiten wandern nach „Sonstiges“. */
export function deleteCategory(s, id, t = stamp()) {
  const c = s.categories[id];
  if (id === OTHER_ID || !c) return { state: s, moved: [] };
  let next = withCategory(s, { ...c, deleted: true, t });
  const moved = [];
  for (const h of Object.values(s.habits)) {
    if (!h.deleted && h.categoryId === id) {
      moved.push(h.id);
      next = withHabit(next, { ...h, categoryId: OTHER_ID, t });
    }
  }
  return { state: next, moved };
}

export function restoreCategory(s, id, moved, t = stamp()) {
  const c = s.categories[id];
  if (!c) return s;
  let next = withCategory(s, { ...withoutDeleted(c), t });
  for (const hid of moved) {
    const h = next.habits[hid];
    if (h && h.categoryId === OTHER_ID) next = withHabit(next, { ...h, categoryId: id, t });
  }
  return next;
}

// ---------- Reihenfolge ----------

/**
 * Verschiebt einen Eintrag (`kind`: 'categories' | 'habits') an seine Stelle in `orderedIds`,
 * der gewünschten Reihenfolge der angezeigten Liste. Nur der verschobene Eintrag bekommt einen
 * neuen Wert (zwischen seinen Nachbarn) – so kollidiert der Sync nicht mit Änderungen an anderen.
 * Nur wenn kein Platz mehr ist (z. B. gleiche Werte), wird die ganze Liste neu nummeriert.
 */
export function moveItem(s, kind, orderedIds, movedId, t = stamp()) {
  const map = s[kind];
  const i = orderedIds.indexOf(movedId);
  if (!map?.[movedId] || i < 0) return s;
  const prev = map[orderedIds[i - 1]];
  const next = map[orderedIds[i + 1]];
  let order;
  if (prev && next) order = (prev.order + next.order) / 2;
  else if (prev) order = prev.order + 1;
  else if (next) order = next.order - 1;
  else return s;
  const fits = (!prev || order > prev.order) && (!next || order < next.order);
  if (fits) return { ...s, [kind]: { ...map, [movedId]: { ...map[movedId], order, t } } };
  const base = Math.min(...orderedIds.map((id) => map[id]?.order ?? 0));
  const out = { ...map };
  orderedIds.forEach((id, k) => {
    if (out[id] && out[id].order !== base + k) out[id] = { ...out[id], order: base + k, t };
  });
  return { ...s, [kind]: out };
}

// ---------- Abfragen für die Oberfläche ----------

const byOrder = (a, b) =>
  a.order - b.order || (a.createdAt ?? 0) - (b.createdAt ?? 0) || (a.id < b.id ? -1 : 1);

export function activeCategories(s) {
  return Object.values(s.categories).filter((c) => !c.deleted).sort(byOrder);
}

export function activeHabits(s) {
  return Object.values(s.habits).filter((h) => !h.deleted).sort(byOrder);
}

/** Gewohnheiten einer gelöschten oder unbekannten Kategorie erscheinen unter „Sonstiges“. */
export function categoryOf(s, habit) {
  const c = s.categories[habit.categoryId];
  return c && !c.deleted ? c : s.categories[OTHER_ID];
}

export function isActiveCategory(s, id) {
  return !!id && !!s.categories[id] && !s.categories[id].deleted;
}
