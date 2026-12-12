// Datenmodell von Tagwerk. Reine Funktionen ohne Browser-Abhängigkeiten (in Node testbar).
//
// Sync-Prinzip: Jeder Eintrag trägt einen Zeitstempel `t` (ms). Beim Zusammenführen zweier
// Stände gewinnt pro Eintrag der neuere ("last writer wins"). Gelöschte Einträge bleiben als
// Grabstein (`deleted: true`) erhalten, damit sich Löschungen auf andere Geräte übertragen.
// `resetAt` markiert "Alle Daten löschen": Einträge, die älter sind, fallen weg.
//
// Haken: checks[habitId][tag] = +t (abgehakt) oder -t (Haken entfernt).

export const FORMAT = 'tagwerk';
export const FORMAT_VERSION = 2;
export const OTHER_ID = 'other';
export const MAX_HABIT_NAME = 80;
export const MAX_CATEGORY_NAME = 40;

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
 * Wirft einen Fehler, wenn es kein Tagwerk-Datensatz ist.
 */
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || raw.app !== FORMAT) throw new Error('not-tagwerk');
  if (raw.version !== FORMAT_VERSION) throw new Error('unsupported-version');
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
      t,
    };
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

  return ensureDefaults({
    app: FORMAT,
    version: FORMAT_VERSION,
    resetAt: Math.max(0, num(raw.resetAt)),
    categories,
    habits,
    checks,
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

/** Kommutativ, assoziativ und idempotent: Reihenfolge und Wiederholung spielen keine Rolle. */
export function merge(a, b) {
  const resetAt = Math.max(a.resetAt || 0, b.resetAt || 0);
  const checks = {};
  for (const hid of new Set([...Object.keys(a.checks), ...Object.keys(b.checks)])) {
    const x = a.checks[hid] || {};
    const y = b.checks[hid] || {};
    const days = {};
    for (const day of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const v = pickCheck(x[day], y[day]);
      if (v !== undefined && Math.abs(v) >= resetAt) days[day] = v;
    }
    if (Object.keys(days).length) checks[hid] = days;
  }
  return ensureDefaults({
    app: FORMAT,
    version: FORMAT_VERSION,
    resetAt,
    categories: mergeMap(a.categories, b.categories, resetAt),
    habits: mergeMap(a.habits, b.habits, resetAt),
    checks,
  });
}

/** Import „Ersetzen“: alle bisherigen Daten (auch auf verbundenen Geräten) werden verdrängt. */
export function importReplace(data, t = stamp()) {
  const restamp = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { ...v, t }]));
  const checks = Object.fromEntries(
    Object.entries(data.checks).map(([hid, days]) => [
      hid,
      Object.fromEntries(Object.entries(days).map(([day, v]) => [day, v > 0 ? t : -t])),
    ]),
  );
  return ensureDefaults({
    app: FORMAT,
    version: FORMAT_VERSION,
    resetAt: t,
    categories: restamp(data.categories),
    habits: restamp(data.habits),
    checks,
  });
}

export function resetAll(t = stamp()) {
  return emptyState(t);
}

// ---------- Gewohnheiten ----------

export function addHabit(s, { id = newId(), name, categoryId }, t = stamp()) {
  return withHabit(s, {
    id,
    name: cleanName(name, MAX_HABIT_NAME),
    categoryId,
    createdAt: t,
    order: nextOrder(s.habits),
    t,
  });
}

export function updateHabit(s, id, patch, t = stamp()) {
  const h = s.habits[id];
  if (!h) return s;
  const next = { ...h, t };
  if (patch.name !== undefined) next.name = cleanName(patch.name, MAX_HABIT_NAME) || h.name;
  if (patch.categoryId !== undefined) next.categoryId = patch.categoryId;
  return withHabit(s, next);
}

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
