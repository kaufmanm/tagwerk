import { companionSvg, companionView, createCompanion, isCompanion, showStage } from './companion.js';
import { APP_VERSION, BUILD } from './config.js';
import { addDays, fromKey, lastDays, monthGrid, todayKey } from './dates.js';
import * as dbx from './dropbox.js';
import { dropUntouchedExamples, SEED_T, seedExamples } from './examples.js';
import { dateWithWeekday, dayMonth, dayNumber, monthTitle, timeOrDate, weekdayHeaders, weekdayLong, weekdayShort } from './format.js';
import { categoryName, colorName, firstWeekday, lang, languageChoice, locale, t, tn } from './i18n.js';
import * as M from './model.js';
import { privacySections } from './privacy.js';
import { bestStreak, bestWeekStreak, currentStreak, currentWeekStreak, showsFlame } from './stats.js';
import { commit, getState, hadStoredData, hasNewerData, loadState, onPersistError, subscribe } from './store.js';
import { hasPendingSync, onSyncStatus, POLL_INTERVAL, pollSync, scheduleSync, setSyncPrepare, syncNow, syncStatus } from './sync.js';
import { button, confirmDialog, dragBetween, h, icon, iconButton, sortable, toast, vibrate } from './ui.js';

const root = document.getElementById('app');
M.setWeekStart(firstWeekday);

// ---------- Kleine Helfer ----------

const prefs = {
  get(key) {
    try {
      return JSON.parse(localStorage.getItem('tagwerk:prefs') || '{}')[key];
    } catch {
      return undefined;
    }
  },
  set(key, value) {
    try {
      const all = JSON.parse(localStorage.getItem('tagwerk:prefs') || '{}');
      if (value === undefined) delete all[key];
      else all[key] = value;
      localStorage.setItem('tagwerk:prefs', JSON.stringify(all));
    } catch {
      // ignorieren
    }
  },
};

const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isTouch = () => matchMedia('(pointer: coarse)').matches;
const isAndroid = () => /Android/i.test(navigator.userAgent);
// iPads melden sich als Mac – erkennbar an der Touch-Unterstützung.
const isIOS = () =>
  !isAndroid() &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const ui = {
  today: todayKey(),
  day: todayKey(),
  month: null, // { id, y, m } im Detail-Kalender
  popId: null, // zuletzt abgehakt → kurze Animation
  installPrompt: null,
  suppressRefresh: false,
  habitDraft: null, // Formular „Gewohnheit“ merken, während eine neue Kategorie angelegt wird
  subgoalEdit: null, // { hid, day, sid, text } – Teilziel, das gerade getippt wird
  updateReady: false, // neue App-Version ist aktiv, Neuladen zeigt sie
  flushNote: null, // speichert eine gerade getippte Notiz sofort (z. B. wenn die App in den Hintergrund geht)
  welcome: false, // Erststart: Frage nach Hund oder Katze
};

// Begleiter (Hund/Katze/keiner): Wahl gilt nur auf diesem Gerät.
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pal = createCompanion({ reducedMotion });
pal.setKind(prefs.get('companion'));

function setCompanion(kind) {
  const value = isCompanion(kind) ? kind : 'none';
  prefs.set('companion', value);
  pal.setKind(value);
}

/** Nach bewusstem Abhaken, erreichtem Zählziel oder jedem Eintrag einer Summe: kurze Reaktion über den ganzen Bildschirm, jedes Mal (ersetzt eine laufende). */
function cheer() {
  const started = pal.react({ interrupt: true });
  if (started) showStage(started.kind, started);
}

const TYPE_ICONS = { todo: 'circle', weekly: 'calendar', avoid: 'ban', count: 'hash', subgoals: 'list', sum: 'sigma' };

/** Serie einer Gewohnheit: bei Wochenzielen in Wochen, sonst in Tagen. */
function streakOf(s, habit) {
  if (M.habitType(habit) === 'weekly') {
    const weeks = M.reachedWeeks(s, habit, ui.today);
    return { n: currentWeekStreak(weeks, M.weekOf(ui.today)), best: bestWeekStreak(weeks), unit: 'weeks' };
  }
  const days = M.doneDays(s, habit, ui.today);
  return { n: currentStreak(days, ui.today), best: bestStreak(days), unit: 'days' };
}

/** Menge mit Einheit, z. B. „2,5 dl“. */
function fmtAmount(n, unit) {
  const text = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);
  return unit ? `${text} ${unit}` : text;
}

/** Kurze Zahl für den Fortschrittsring (höchstens 4 Zeichen). */
function ringLabel(n) {
  if (n >= 1000) return `${new Intl.NumberFormat(locale, { maximumFractionDigits: n >= 10000 ? 0 : 1 }).format(n / 1000)}k`;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n);
}

/** Bezeichnung eines Eintrags (Teilziel oder Summe) für Ansagen und Meldungen. */
function entryName(habit, g) {
  if (M.habitType(habit) !== 'sum') return g.text;
  const qty = g.amount ? fmtAmount(g.amount, habit.unit) : '';
  return [g.text, qty].filter(Boolean).join(' ');
}

// ---------- Navigation (Hash-Routen, funktionieren auf GitHub Pages ohne Server-Konfiguration) ----------

const ROUTES = [
  { re: /^\/$/, view: TodayView, live: true },
  { re: /^\/habit\/new$/, view: HabitFormView },
  { re: /^\/habit\/([\w-]+)\/edit$/, view: HabitFormView },
  { re: /^\/habit\/([\w-]+)$/, view: HabitDetailView, live: true },
  { re: /^\/categories$/, view: CategoriesView, live: true },
  { re: /^\/category\/new$/, view: CategoryFormView },
  { re: /^\/category\/([\w-]+)$/, view: CategoryFormView },
  { re: /^\/settings$/, view: SettingsView, live: true },
  { re: /^\/dropbox-code$/, view: DropboxCodeView },
  { re: /^\/privacy$/, view: PrivacyView },
];

let current = { path: null, route: null, params: [], query: new URLSearchParams() };
const scrollMemory = new Map();
const depth = () => history.state?.d ?? 0;

function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const i = raw.indexOf('?');
  return i < 0
    ? { path: raw, query: new URLSearchParams() }
    : { path: raw.slice(0, i), query: new URLSearchParams(raw.slice(i + 1)) };
}

function route(nav) {
  const { path, query } = parseHash();
  for (const r of ROUTES) {
    const m = r.re.exec(path);
    if (!m) continue;
    current = { path, route: r, params: m.slice(1), query };
    ui.suppressRefresh = false;
    ui.subgoalEdit = null;
    draw();
    window.scrollTo(0, nav === 'pop' ? scrollMemory.get(path) ?? 0 : 0);
    if (nav !== 'initial') root.querySelector('h1')?.focus({ preventScroll: true });
    return;
  }
  history.replaceState({ d: depth() }, '', '#/');
  route('replace');
}

function go(path) {
  scrollMemory.set(current.path, window.scrollY);
  history.pushState({ d: depth() + 1 }, '', `#${path}`);
  route('push');
}

function replace(path) {
  history.replaceState({ d: depth() }, '', `#${path}`);
  route('replace');
}

function back(fallback = '/') {
  if (depth() > 0) history.back();
  else replace(fallback);
}

addEventListener('popstate', () => route('pop'));

// Measure sticky UI rather than assuming a fixed text height (Dynamic Type / translations).
function measureStickyUI() {
  const header = root.querySelector('.topbar')?.offsetHeight ?? 0;
  const summary = root.querySelector('.progress')?.offsetHeight ?? 0;
  root.style.setProperty('--header-height', `${header}px`);
  document.documentElement.style.setProperty('--sticky-height', `${header + summary}px`);
}
const stickyResize = typeof ResizeObserver === 'function' ? new ResizeObserver(measureStickyUI) : null;
window.addEventListener('resize', measureStickyUI);

function draw() {
  const focusKey = document.activeElement?.dataset?.k;
  const top = window.scrollY;
  root.replaceChildren(ui.welcome ? WelcomeView() : current.route.view(current.params, current.query));
  stickyResize?.disconnect();
  for (const el of root.querySelectorAll('.topbar, .progress')) stickyResize?.observe(el);
  measureStickyUI();
  window.scrollTo(0, top);
  ui.popId = null;
  if (focusKey) root.querySelector(`[data-k="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}

function refresh() {
  if (current.route?.live && !ui.suppressRefresh) draw();
}

// ---------- Gemeinsame Bausteine ----------

function topbar({ left, title, right }) {
  return h(
    'header',
    { class: 'topbar' },
    h('div', { class: 'tb-left' }, left),
    title ? h('h1', { tabindex: -1 }, title) : h('span'),
    h('div', { class: 'tb-right' }, right),
  );
}

const backButton = (fallback) => iconButton('chevronLeft', t('back'), () => back(fallback), { k: 'back', cls: 'back' });

function group(title, content, hint) {
  return h(
    'section',
    { class: 'group' },
    title ? h('h2', { class: 'group-title' }, title) : null,
    content,
    hint ? h('p', { class: 'group-hint' }, hint) : null,
  );
}

function linkRow(iconName, label, onclick, k, trailing) {
  return h(
    'button',
    { type: 'button', class: 'row link', 'data-k': k, onclick },
    h('span', { class: 'row-icon' }, icon(iconName)),
    h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, label)),
    trailing ?? icon('chevronRight'),
  );
}

function notFoundView(message, fallback) {
  return h(
    'div',
    { class: 'view' },
    topbar({ left: backButton(fallback) }),
    h('section', { class: 'card pad' }, h('p', {}, message), button(t('back'), () => back(fallback), 'primary')),
  );
}

function checkCircle() {
  return h('span', { class: 'check' }, icon('check'));
}

// ---------- Heute ----------

function TodayView() {
  const s = getState();
  const { today } = ui;
  if (ui.day > today || ui.day < addDays(today, -6)) ui.day = today;
  const day = ui.day;
  const habits = M.activeHabits(s);

  const title = day === today ? t('today') : day === addDays(today, -1) ? t('yesterday') : weekdayLong(day);
  const subtitle = day === today || day === addDays(today, -1) ? dateWithWeekday(day) : dayMonth(day);

  const header = topbar({
    right: [
      iconButton('grid', t('categories'), () => go('/categories'), { k: 'categories' }),
      iconButton('plus', t('addHabit'), () => go('/habit/new'), { k: 'add' }),
      iconButton('settings', t('settings'), () => go('/settings'), { k: 'settings' }),
    ],
  });

  const collapsed = collapsedGroups();
  const shownCats = M.activeCategories(s).filter((c) => habits.some((x) => M.categoryOf(s, x).id === c.id));
  const lists = Object.fromEntries(shownCats.map((c) => [c.id, habits.filter((x) => M.categoryOf(s, x).id === c.id).map((x) => x.id)]));
  const sections = shownCats.map((c) => {
    const list = habits.filter((x) => M.categoryOf(s, x).id === c.id);
    const tally = M.dayTally(s, list, day);
    const complete = list.every((x) => M.isDone(s, x, day));
    const closed = collapsed.has(c.id);
    const listId = `list-${c.id}`;
    return h(
      'section',
      { class: `group${closed ? ' collapsed' : ''}${complete ? ' complete' : ''}`, style: { '--c': c.color }, 'data-group': c.id },
      h(
        'h2',
        { class: 'group-title' },
        h(
          'button',
          {
            type: 'button',
            class: 'group-toggle',
            'aria-expanded': String(!closed),
            'aria-controls': listId,
            'data-k': `grp-${c.id}`,
            onclick: () => toggleGroup(c.id),
          },
          h('span', { class: 'emoji', 'aria-hidden': 'true' }, c.icon),
          h('span', { class: 'group-name' }, categoryName(c)),
          tally.total ? h('span', { class: 'count' }, h('span', { 'aria-hidden': 'true' }, `${tally.done}/${tally.total}`), h('span', { class: 'sr-only' }, todoText(tally))) : null,
          tally.avoidTotal
            ? h(
                'span',
                { class: `count avoid-count${tally.slipped ? ' slipped' : ''}` },
                h('span', { 'aria-hidden': 'true' }, icon('ban'), `${tally.avoidTotal - tally.slipped}/${tally.avoidTotal}`),
                h('span', { class: 'sr-only' }, avoidText(tally)),
              )
            : null,
          icon('chevronRight'),
        ),
        closed
          ? null
          : h(
              'button',
              {
                type: 'button',
                class: 'group-add',
                'aria-label': t('addHabitTo', { name: categoryName(c) }),
                'data-k': `grpadd-${c.id}`,
                onclick: () => go(`/habit/new?cat=${c.id}`),
              },
              icon('plus'),
            ),
        shownCats.length > 1 ? gripButton(categoryName(c), `gripc-${c.id}`, 'group-grip') : null,
      ),
      habitList(s, list, day, { id: listId, hidden: closed, 'data-cat': c.id }, habits.length > 1),
    );
  });
  const groupsEl = h('div', { class: 'groups' }, sections);
  if (shownCats.length > 1) {
    sortable(groupsEl, { items: 'section.group', handle: '.group-grip', onMove: (from, to) => moveInList('categories', shownCats.map((c) => c.id), from, to), ...dragHooks });
  }
  if (habits.length > 1) {
    dragBetween(groupsEl, {
      group: 'section.group',
      header: '.group-title',
      list: '.list',
      items: '.item',
      handle: '.habit-grip',
      onDrop: (id, fromCat, toCat, index) => moveHabit(id, fromCat, toCat, index, lists),
      ...dragHooks,
    });
    groupsEl.addEventListener('keydown', (event) => habitGripKey(event, lists, shownCats));
  }

  return h(
    'div',
    { class: 'view' },
    header,
    h('div', { class: 'hero' }, h('h1', { tabindex: -1 }, title), h('p', { class: 'muted' }, subtitle)),
    appNotice(),
    weekStrip(s, habits),
    installHint(),
    habits.length ? [progressCard(M.dayTally(s, habits, day)), groupsEl] : emptyState(),
    h('p', { class: 'footnote' }, syncStatus().connected ? t('syncedFooter') : t('localOnly')),
  );
}

/** Gewohnheiten einer Kategorie; am Griff ≡ verschiebbar, auch in eine andere Kategorie. */
function habitList(s, list, day, attrs, withGrip) {
  return h(
    'div',
    { class: 'card list', ...attrs },
    list.map((x) =>
      h(
        'div',
        { class: 'item', 'data-id': x.id },
        habitRow(s, x, day, withGrip),
        ['subgoals', 'sum'].includes(M.habitType(x)) ? subgoalList(s, x, day) : null,
      ),
    ),
  );
}

/** Gewohnheit an Position `index` der Kategorie `toCat` setzen (ggf. Kategorie wechseln), mit Rückgängig. */
function moveHabit(id, fromCat, toCat, index, lists) {
  const habit = getState().habits[id];
  if (!habit) return;
  const ids = (lists[toCat] || []).filter((x) => x !== id);
  ids.splice(Math.min(index, ids.length), 0, id);
  const oldIndex = (lists[fromCat] || []).indexOf(id);
  commit((s) => M.moveItem(toCat === fromCat ? s : M.updateHabit(s, id, { categoryId: toCat }), 'habits', ids, id));
  vibrate(8);
  if (toCat !== fromCat) {
    const cat = getState().categories[toCat];
    const back = { ...lists, [toCat]: ids };
    toast(t('habitMovedTo', { name: habit.name, category: cat ? categoryName(cat) : '' }), () => moveHabit(id, toCat, fromCat, oldIndex, back));
  }
}

/** Pfeiltasten auf dem Griff: eine Position nach oben/unten, am Rand in die Nachbarkategorie. */
function habitGripKey(event, lists, cats) {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  const grip = event.target.closest?.('.habit-grip');
  const id = grip?.closest('.item')?.dataset.id;
  if (!id) return;
  event.preventDefault();
  const order = cats.map((c) => c.id);
  const cat = order.find((c) => lists[c].includes(id));
  const index = lists[cat].indexOf(id);
  const up = event.key === 'ArrowUp';
  let toCat = cat;
  let to = up ? index - 1 : index + 1;
  if (to < 0 || to >= lists[cat].length) {
    toCat = order[order.indexOf(cat) + (up ? -1 : 1)];
    if (!toCat) return;
    to = up ? lists[toCat].length : 0;
  } else if (!up) {
    to = index + 1; // nach dem Entfernen rückt alles eins nach oben
  }
  // Eingeklappte Zielkategorie aufklappen, damit der Fokus auf dem Griff bleibt
  const closed = collapsedGroups();
  if (closed.delete(toCat)) prefs.set('collapsed', closed.size ? [...closed] : undefined);
  ui.suppressRefresh = true;
  moveHabit(id, cat, toCat, to, lists);
  ui.suppressRefresh = false;
  draw();
}

// ---------- Kategorien ein-/ausklappen (pro Gerät gemerkt) ----------

function collapsedGroups() {
  const ids = prefs.get('collapsed');
  return new Set(Array.isArray(ids) ? ids : []);
}

function toggleGroup(id) {
  const set = collapsedGroups();
  if (set.has(id)) set.delete(id);
  else set.add(id);
  prefs.set('collapsed', set.size ? [...set] : undefined);
  draw();
}

// Summeneinträge können unabhängig von der Kategorie ausgeblendet werden.
function collapsedSums() {
  const ids = prefs.get('collapsedSums');
  return new Set(Array.isArray(ids) ? ids : []);
}

function setSumCollapsed(id, closed) {
  const ids = collapsedSums();
  if (closed) ids.add(id);
  else ids.delete(id);
  prefs.set('collapsedSums', ids.size ? [...ids] : undefined);
}

function toggleSumEntries(id) {
  // Ein offener Editor darf beim Einklappen nicht einfach verloren gehen.
  if (ui.subgoalEdit?.hid === id) {
    finishSubgoalEdit(true, false);
    if (ui.subgoalEdit) return;
  }
  const closed = !collapsedSums().has(id);
  setSumCollapsed(id, closed);
  // Keep the control and neighboring rows in the DOM: replacing the scrolling
  // view on a tap can invalidate WebKit's touch target.
  const toggle = root.querySelector(`[data-k="sum-toggle-${CSS.escape(id)}"]`);
  const panel = document.getElementById(`sum-entries-${id}`);
  if (toggle && panel) {
    panel.hidden = closed;
    toggle.setAttribute('aria-expanded', String(!closed));
  }
}

// Never let a touch that started on one habit control activate a different
// control after a scroll, async redraw or keyboard/layout change. Keyboard
// activations and deliberate subsequent taps keep their ordinary behavior.
let habitTouch = null;
document.addEventListener('pointerdown', (event) => {
  habitTouch = null;
  if (event.pointerType !== 'touch' || !event.isPrimary) return;
  const button = event.target.closest?.('.habit button[data-k], .subs button[data-k]');
  if (!button) return;
  habitTouch = { key: button.dataset.k, pointer: event.pointerId, x: event.clientX, y: event.clientY, cancelled: false, until: Infinity };
}, true);
document.addEventListener('pointermove', (event) => {
  if (habitTouch?.pointer === event.pointerId && Math.hypot(event.clientX - habitTouch.x, event.clientY - habitTouch.y) > 12) habitTouch.cancelled = true;
}, true);
document.addEventListener('pointerup', (event) => {
  if (habitTouch?.pointer === event.pointerId) habitTouch.until = performance.now() + 800;
}, true);
document.addEventListener('pointercancel', (event) => {
  if (habitTouch?.pointer === event.pointerId) {
    habitTouch.cancelled = true;
    habitTouch.until = performance.now() + 800;
  }
}, true);
document.addEventListener('click', (event) => {
  if (!habitTouch || event.detail === 0 || performance.now() > habitTouch.until) return;
  const original = habitTouch;
  habitTouch = null;
  const control = event.target.closest?.('button[data-k]');
  if (original.cancelled || original.key !== control?.dataset.k) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

// ---------- Reihenfolge ändern ----------

function gripButton(name, k, cls) {
  const label = t('moveItem', { name });
  return h('button', { type: 'button', class: `grip ${cls}`, 'aria-label': label, title: label, 'aria-keyshortcuts': 'ArrowUp ArrowDown', 'data-k': k }, icon('grip'));
}

/** Verschiebt in der angezeigten Liste `ids` den Eintrag von Position `from` nach `to`. */
function moveInList(kind, ids, from, to) {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  commit((s) => M.moveItem(s, kind, next, moved));
  vibrate(8);
}

// Während des Ziehens nicht neu zeichnen (z. B. durch Sync), danach mit dem neuen Stand.
const dragHooks = {
  onStart: () => {
    ui.suppressRefresh = true;
  },
  onEnd: () => {
    ui.suppressRefresh = false;
    draw();
  },
};

/** Hinweis auf eine neue App-Version bzw. auf Daten einer neueren Version. */
function appNotice() {
  if (!hasNewerData() && !ui.updateReady) return null;
  const newer = hasNewerData();
  return h(
    'section',
    { class: `card pad hint notice${newer ? ' warn' : ''}`, role: newer ? 'alert' : 'status' },
    h('strong', {}, t(newer ? 'newerDataTitle' : 'updateReady')),
    h('p', { class: 'muted' }, t(newer ? 'newerDataText' : 'updateReadyText')),
    button(t('reloadNow'), () => location.reload(), 'primary', 'refresh', { k: 'reload' }),
  );
}

const todoText = ({ done, total }) => t('doneOf', { done, total });
const avoidText = ({ slipped, avoidTotal }) => t('avoidKeptOf', { kept: avoidTotal - slipped, total: avoidTotal });

/** Kreis pro Tag: außen grün = erledigte To-dos, innen rot = nicht eingehaltene Not-to-dos. */
function weekStrip(s, habits) {
  return h(
    'div',
    { class: 'week', role: 'group', 'aria-label': t('selectDay') },
    lastDays(ui.today, 7).map((d) => {
      const tally = M.dayTally(s, habits, d);
      const pct = tally.total ? Math.round((tally.done / tally.total) * 100) : 0;
      const slippedPct = tally.avoidTotal ? Math.round((tally.slipped / tally.avoidTotal) * 100) : 0;
      const num = h('span', { class: 'num' }, dayNumber(d));
      const selected = d === ui.day;
      const label = [dateWithWeekday(d), tally.total ? todoText(tally) : null, tally.avoidTotal ? avoidText(tally) : null].filter(Boolean).join(', ');
      return h(
        'button',
        {
          type: 'button',
          class: `week-day${selected ? ' selected' : ''}${d === ui.today ? ' today' : ''}`,
          'aria-pressed': String(selected),
          'aria-label': label,
          'data-k': `day-${d}`,
          onclick: () => {
            ui.day = d;
            draw();
          },
        },
        h('span', { class: 'wd', 'aria-hidden': 'true' }, weekdayShort(d)),
        h('span', { class: 'ring', style: { '--p': pct }, 'aria-hidden': 'true' }, tally.avoidTotal ? h('span', { class: 'ring-avoid', style: { '--p': slippedPct } }, num) : num),
      );
    }),
  );
}

/** Balken und Summe zählen nur To-dos; Not-to-dos stehen als eigene Zeile darunter. */
function progressCard(tally) {
  const { done, total, slipped, avoidTotal } = tally;
  if (!total && !avoidTotal) return null;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const text = total ? h('strong', {}, done === total ? t('allDone') : todoText(tally)) : null;
  const avoid = avoidTotal ? h('span', { class: `avoid-line${slipped ? ' slipped' : ''}` }, icon('ban'), avoidText(tally)) : null;
  const bar = total
    ? h(
        'div',
        { class: 'bar', role: 'progressbar', 'aria-label': t('progress'), 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done },
        h('span', { style: { '--p': pct } }),
      )
    : null;
  const kind = pal.kind;
  if (!kind) return h('section', { class: 'card progress' }, text, bar, avoid);
  return h(
    'section',
    { class: 'card progress with-companion' },
    h('div', { class: 'progress-main' }, text, bar, avoid),
    companionView(kind, null, t('companionLabel', { name: t(`companion_${kind}`) })),
  );
}

function streakText(streak, unit = 'days') {
  return streak > 0
    ? h('span', {}, showsFlame(streak, unit) ? h('span', { 'aria-hidden': 'true' }, '🔥 ') : null, h('span', { class: 'sr-only' }, `${t('currentStreak')}: `), tn(unit, streak))
    : null;
}

function counterRing(n, target, done, label = String(n)) {
  const pct = Math.min(100, Math.round((n / target) * 100));
  return h('span', { class: 'counter', style: { '--p': pct }, 'aria-hidden': 'true' }, h('span', { class: 'counter-in' }, done ? icon('check') : label));
}

function habitRow(s, x, day, withGrip = false) {
  const type = M.habitType(x);
  const done = M.isDone(s, x, day);
  // Wochenziel: Kästchen zeigt „heute gemacht“; erledigt für den Tag kann es auch durchs Wochenziel sein.
  const on = type === 'weekly' ? M.isChecked(s, x.id, day) : done;
  const streak = streakOf(s, x);
  const n = type === 'count' ? M.getCount(s, x.id, day) : type === 'weekly' ? M.weekCount(s, x.id, day) : 0;
  const total = type === 'sum' ? M.daySum(s, x.id, day) : 0;
  const target = x.target ?? 1;

  const sub = [];
  if (type === 'count') sub.push(h('span', {}, t('countOf', { n, target })));
  if (type === 'sum') sub.push(h('span', {}, t('sumOf', { total: fmtAmount(total), target: fmtAmount(target, x.unit) })));
  if (type === 'weekly') sub.push(h('span', {}, n >= target ? t('weekReached') : t('weekOf', { n, target })));
  const streakEl = streakText(streak.n, streak.unit);
  if (streakEl) sub.push(streakEl);
  const subLine = sub.length ? h('span', { class: 'row-sub' }, sub.flatMap((el, i) => (i ? [' · ', el] : [el]))) : null;

  const main =
    type === 'sum'
      ? h(
          'button',
          {
            type: 'button',
            class: 'row-main',
            'aria-label': `${t('addEntry', { name: x.name })}, ${t('sumOf', { total: fmtAmount(total), target: fmtAmount(target, x.unit) })}`,
            'data-k': `chk-${x.id}`,
            onclick: () => startSubgoalEdit(x, day, null),
          },
          counterRing(total, target, done, ringLabel(total)),
          h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, x.name), subLine),
        )
      : type === 'count'
      ? h(
          'button',
          {
            type: 'button',
            class: 'row-main',
            'aria-label': t('countAdd', { name: x.name, n: n + 1, target }),
            'data-k': `chk-${x.id}`,
            onclick: () => changeCount(x, day, 1),
          },
          counterRing(n, target, done),
          h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, x.name), sub.length ? h('span', { class: 'row-sub' }, sub.flatMap((el, i) => (i ? [' · ', el] : [el]))) : null),
        )
      : h(
          'button',
          {
            type: 'button',
            class: 'row-main',
            role: 'checkbox',
            'aria-checked': String(on),
            'data-k': `chk-${x.id}`,
            onclick: () => toggleDone(x, day, true),
          },
          checkCircle(),
          h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, x.name), subLine),
        );

  return h(
    'div',
    { class: `row habit type-${type}${on ? ' on' : ''}${type === 'weekly' && done && !on ? ' week-done' : ''}${ui.popId === `${x.id}|${day}` ? ' pop' : ''}` },
    main,
    type === 'count' && n > 0
      ? h('button', { type: 'button', class: 'row-more', 'aria-label': t('countMinus', { name: x.name }), 'data-k': `minus-${x.id}`, onclick: () => changeCount(x, day, -1) }, icon('minus'))
      : null,
    type === 'sum' && M.daySubgoals(s, x.id, day).length > 0
      ? h('button', {
          type: 'button',
          class: 'row-more sum-toggle',
          'aria-label': t('toggleSumEntries', { name: x.name }),
          title: t('toggleSumEntries', { name: x.name }),
          'aria-expanded': String(!collapsedSums().has(x.id)),
          'aria-controls': `sum-entries-${x.id}`,
          'data-k': `sum-toggle-${x.id}`,
          onpointerdown: (event) => { if (ui.subgoalEdit?.hid === x.id) event.preventDefault(); },
          onclick: () => toggleSumEntries(x.id),
        }, icon('chevronRight'))
      : null,
    type === 'subgoals' || type === 'sum'
      ? h(
          'button',
          {
            type: 'button',
            class: 'row-more accent',
            'aria-label': t(type === 'sum' ? 'addEntry' : 'addSubgoal', { name: x.name }),
            'data-k': `addsub-${x.id}`,
            onclick: () => startSubgoalEdit(x, day, null),
          },
          icon('plus'),
        )
      : null,
    h(
      'button',
      { type: 'button', class: 'row-more', 'aria-label': t('editHabitNamed', { name: x.name }), title: t('editHabitNamed', { name: x.name }), 'data-k': `edit-${x.id}`, onclick: () => go(`/habit/${x.id}/edit`) },
      icon('pencil'),
    ),
    withGrip ? gripButton(x.name, `griph-${x.id}`, 'row-grip habit-grip') : null,
  );
}

/** cheerUp: bewusst auf „Heute“ abgehakt → der Begleiter darf sich mitfreuen (nicht bei Not-to-dos). */
function toggleDone(habit, day, cheerUp = false) {
  const type = M.habitType(habit);
  const was = type === 'weekly' ? M.isChecked(getState(), habit.id, day) : M.isDone(getState(), habit, day);
  ui.popId = was ? null : `${habit.id}|${day}`;
  if (cheerUp && !was && type !== 'avoid') cheer();
  commit((s) => M.setCheck(s, habit.id, day, !was));
  vibrate(was ? 8 : 15);
  const undo = () => commit((s) => M.setCheck(s, habit.id, day, was));
  if (type === 'weekly') {
    const n = M.weekCount(getState(), habit.id, day);
    toast(t(was ? 'unchecked' : 'weekChecked', { name: habit.name, n, target: habit.target ?? 1 }), undo);
    return;
  }
  const key = type === 'avoid' ? (was ? 'avoidBroken' : 'avoidKept') : was ? 'unchecked' : 'checked';
  toast(t(key, { name: habit.name }), undo);
}

function changeCount(habit, day, delta) {
  const before = M.getCount(getState(), habit.id, day);
  const n = Math.min(M.MAX_COUNT, Math.max(0, before + delta));
  if (n === before) return;
  setCountWithUndo(habit, day, before, n, true);
}

/** Kalender bei „Summe“: Einträge werden auf „Heute“ erfasst (die letzten 7 Tage). */
function openSumDay(day) {
  if (day < addDays(ui.today, -6)) {
    toast(t('sumOlderDay'));
    return;
  }
  ui.day = day;
  go('/');
}

/** Kalender: Tag als erreicht markieren bzw. auf 0 setzen. */
function toggleCountDay(habit, day) {
  const before = M.getCount(getState(), habit.id, day);
  const target = habit.target ?? 1;
  setCountWithUndo(habit, day, before, before >= target ? 0 : target);
}

/** cheerUp: auf „Heute“ gezählt → beim Erreichen des Ziels freut sich der Begleiter mit. */
function setCountWithUndo(habit, day, before, n, cheerUp = false) {
  const target = habit.target ?? 1;
  const reached = n >= target && before < target;
  if (cheerUp && reached) cheer();
  ui.popId = reached ? `${habit.id}|${day}` : null;
  commit((s) => M.setCount(s, habit.id, day, n));
  vibrate(reached ? 15 : 8);
  toast(t('counted', { name: habit.name, n, target }), () => commit((s) => M.setCount(s, habit.id, day, before)));
}

// ---------- Teilziele ----------

function subgoalList(s, x, day) {
  const items = M.daySubgoals(s, x.id, day);
  const edit = ui.subgoalEdit?.hid === x.id && ui.subgoalEdit.day === day ? ui.subgoalEdit : null;
  const isSum = M.habitType(x) === 'sum';
  if (!items.length && !edit && !isSum) return null;
  const lines = items.map((g) => {
    if (edit?.sid === g.id) return isSum ? sumEditor(s, x, edit) : subgoalEditor(s, x, edit);
    const name = entryName(x, g);
    return h(
      'div',
      { class: 'sub' },
      h('span', { class: 'sub-dot', 'aria-hidden': 'true' }),
      h(
        'button',
        { type: 'button', class: 'sub-text', 'aria-label': t(isSum ? 'entryEdit' : 'subgoalEdit', { text: name }), 'data-k': `sub-${g.id}`, onclick: () => startSubgoalEdit(x, day, g) },
        isSum ? [h('span', { class: 'sub-label' }, g.text || '–'), h('span', { class: 'sub-amount' }, g.amount ? fmtAmount(g.amount, x.unit) : '–')] : g.text,
      ),
      h('button', { type: 'button', class: 'sub-del', 'aria-label': t(isSum ? 'entryDelete' : 'subgoalDelete', { text: name }), 'data-k': `subdel-${g.id}`, onclick: () => deleteSubgoal(x, day, g) }, icon('x')),
    );
  });
  if (edit && !edit.sid) lines.push(isSum ? sumEditor(s, x, edit) : subgoalEditor(s, x, edit));
  return h('div', { class: 'subs', id: isSum ? `sum-entries-${x.id}` : null, hidden: isSum && collapsedSums().has(x.id) && !edit }, lines);
}

/** Menge eines neuen Eintrags, solange nichts anderes eingegeben ist. */
const DEFAULT_AMOUNT = '1';

/** Eingabezeile für „Summe“: Menge (ohne Eingabe 1), Bezeichnung (optional) und bisherige Eingaben. */
function sumEditor(s, habit, edit) {
  const amountInput = h('input', {
    type: 'text',
    class: 'sub-input sub-amount-input',
    inputmode: 'decimal',
    autocomplete: 'off',
    enterkeyhint: 'done',
    placeholder: edit.sid ? '0' : DEFAULT_AMOUNT,
    'aria-label': habit.unit ? `${t('amount')} (${habit.unit})` : t('amount'),
    value: edit.amount,
    'data-k': 'sub-amount',
  });
  const textInput = h('input', {
    type: 'text',
    class: 'sub-input',
    maxlength: M.MAX_SUBGOAL_TEXT,
    autocomplete: 'off',
    enterkeyhint: 'done',
    placeholder: t('entryTextPlaceholder'),
    'aria-label': t('entryTextPlaceholder'),
    value: edit.text,
    'data-k': 'sub-input',
  });
  const box = h('div', { class: 'sub editing sum-edit' });
  const list = suggestionList(s, habit, edit, [amountInput, textInput], (g) => {
    edit.text = g.text;
    textInput.value = g.text;
    if (M.cleanAmount(edit.amount)) {
      finishSubgoalEdit(true, false);
      return;
    }
    // Menge mit 1 vorbelegen und markieren: ✓ übernimmt sie, Tippen ersetzt sie
    edit.amount = DEFAULT_AMOUNT;
    amountInput.value = DEFAULT_AMOUNT;
    amountInput.focus();
    amountInput.select();
  });
  for (const input of [amountInput, textInput]) {
    input.addEventListener('focus', () => {
      ui.suppressRefresh = true;
    });
    input.addEventListener('keydown', (event) => {
      if (list?.onKey(event)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        finishSubgoalEdit(false, false);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        finishSubgoalEdit(true, false);
      }
    });
  }
  amountInput.addEventListener('input', () => {
    edit.amount = amountInput.value;
  });
  textInput.addEventListener('input', () => {
    edit.text = textInput.value;
    list?.update();
  });
  // Nur speichern, wenn der Fokus die ganze Eingabezeile verlässt (nicht beim Wechsel Menge → Text).
  box.addEventListener('focusout', (event) => {
    if (event.relatedTarget && box.contains(event.relatedTarget)) return;
    setTimeout(() => {
      if (box.isConnected && ui.subgoalEdit === edit && !box.contains(document.activeElement)) finishSubgoalEdit(true, true);
    }, 0);
  });
  const keepFocus = (event) => event.preventDefault();
  box.append(
    h(
      'div',
      { class: 'sum-fields' },
      h('span', { class: 'sub-dot', 'aria-hidden': 'true' }),
      amountInput,
      habit.unit ? h('span', { class: 'sub-unit', 'aria-hidden': 'true' }, habit.unit) : null,
      textInput,
      h('button', { type: 'button', class: 'sub-save', 'aria-label': t('subgoalSave'), onpointerdown: keepFocus, onclick: () => finishSubgoalEdit(true, false) }, icon('check')),
    ),
    list?.node ?? null,
  );
  return box;
}

function subgoalEditor(s, habit, edit) {
  const input = h('input', {
    type: 'text',
    class: 'sub-input',
    maxlength: M.MAX_SUBGOAL_TEXT,
    autocomplete: 'off',
    enterkeyhint: 'done',
    placeholder: t('subgoalPlaceholder'),
    'aria-label': t('subgoalPlaceholder'),
    value: edit.text,
    'data-k': 'sub-input',
  });
  const list = suggestionList(s, habit, edit, [input], (g) => {
    edit.text = g.hadQuantity ? `${g.text} ` : g.text;
    if (g.hadQuantity) {
      input.value = edit.text; // Menge selbst ergänzen
      input.focus();
    } else finishSubgoalEdit(true, false);
  });
  input.addEventListener('focus', () => {
    ui.suppressRefresh = true;
  });
  input.addEventListener('input', () => {
    edit.text = input.value;
    list?.update();
  });
  input.addEventListener('keydown', (event) => {
    if (list?.onKey(event)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      finishSubgoalEdit(true, false);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finishSubgoalEdit(false, false);
    }
  });
  input.addEventListener('blur', () => finishSubgoalEdit(true, true));
  return h(
    'div',
    { class: 'sub editing with-suggest' },
    h(
      'div',
      { class: 'sub-fields' },
      h('span', { class: 'sub-dot', 'aria-hidden': 'true' }),
      input,
      h(
        'button',
        {
          type: 'button',
          class: 'sub-save',
          'aria-label': t('subgoalSave'),
          onpointerdown: (event) => event.preventDefault(), // Fokus im Eingabefeld lassen
          onclick: () => finishSubgoalEdit(true, false),
        },
        icon('check'),
      ),
    ),
    list?.node ?? null,
  );
}

/**
 * Aufklappliste mit den bisherigen Bezeichnungen dieses Ziels (ohne Mengen), nur bei neuen Einträgen.
 * Ein Tipp (oder Pfeiltasten und Enter) ruft `onPick` auf; Tippen filtert die Liste.
 */
function suggestionList(s, habit, edit, inputs, onPick) {
  if (edit.sid) return null;
  let items = [];
  let active = -1;
  const node = h('div', { class: 'suggest', id: 'sub-suggest', role: 'listbox', 'aria-label': t('previousEntries') });
  const keepFocus = (event) => event.preventDefault();
  node.addEventListener('mousedown', keepFocus); // auch beim Ziehen am Rollbalken
  const pick = (g) => {
    show([]);
    onPick(g);
  };
  const mark = (index) => {
    active = index;
    [...node.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === active)));
    for (const input of inputs) {
      if (active < 0) input.removeAttribute('aria-activedescendant');
      else input.setAttribute('aria-activedescendant', `sub-suggest-${active}`);
    }
    node.children[active]?.scrollIntoView({ block: 'nearest' });
  };
  const show = (entries) => {
    items = entries;
    node.replaceChildren(
      ...items.map((g, i) =>
        h(
          'button',
          { type: 'button', class: 'suggest-item', id: `sub-suggest-${i}`, role: 'option', tabindex: '-1', 'aria-selected': 'false', onpointerdown: keepFocus, onclick: () => pick(g) },
          g.text,
        ),
      ),
    );
    node.hidden = !items.length;
    node.scrollTop = 0;
    for (const input of inputs) input.setAttribute('aria-expanded', String(items.length > 0));
    mark(-1);
  };
  const update = () => show(M.previousEntries(s, habit.id, { query: edit.text }));
  for (const input of inputs) {
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'sub-suggest');
  }
  update();
  return {
    node,
    update,
    onKey(event) {
      if (event.isComposing || !items.length) return false;
      if (event.key === 'ArrowDown') mark((active + 1) % items.length);
      else if (event.key === 'ArrowUp') mark(active <= 0 ? items.length - 1 : active - 1);
      else if (event.key === 'Enter' && active >= 0) pick(items[active]);
      else return false;
      event.preventDefault();
      return true;
    },
  };
}

function startSubgoalEdit(habit, day, g) {
  if (M.habitType(habit) === 'sum' && collapsedSums().has(habit.id)) setSumCollapsed(habit.id, false);
  ui.subgoalEdit = {
    hid: habit.id,
    day,
    sid: g?.id ?? null,
    text: g?.text ?? '',
    amount: g?.amount ? String(g.amount).replace('.', lang === 'de' ? ',' : '.') : '',
  };
  draw();
  const input = root.querySelector('.sub-input');
  if (input) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
  revealEditor();
}

/** Eingabezeile samt Vorschlagsliste ins Bild holen – auch über die eingeblendete Tastatur. */
function revealEditor() {
  const box = root.querySelector('.sub.editing');
  if (!box) return;
  const view = window.visualViewport;
  const top = view?.offsetTop ?? 0;
  const bottom = top + (view?.height ?? innerHeight);
  const rect = box.getBoundingClientRect();
  const bar = root.querySelector('.topbar')?.offsetHeight ?? 0;
  const progress = root.querySelector('.progress');
  const overlay = progress && progress.getBoundingClientRect().top <= top + bar + 1 ? progress.offsetHeight : 0;
  const by = Math.min(rect.bottom + 12 - bottom, rect.top - top - bar - overlay - 12); // Eingabefeld bleibt sichtbar
  if (by > 0) window.scrollBy({ top: by });
}
window.visualViewport?.addEventListener('resize', revealEditor);

function finishSubgoalEdit(save, fromBlur) {
  const edit = ui.subgoalEdit;
  if (!edit) return;
  ui.subgoalEdit = null;
  ui.suppressRefresh = true;
  const habit = getState().habits[edit.hid];
  if (habit && M.habitType(habit) === 'sum') {
    finishSumEntry(habit, edit, save, fromBlur);
    return;
  }
  const text = edit.text.trim();
  if (save && text) {
    commit((s) => (edit.sid ? M.updateSubgoal(s, edit.hid, edit.day, edit.sid, text) : M.addSubgoal(s, edit.hid, edit.day, { text })));
  } else if (save && edit.sid) {
    const g = getState().subgoals?.[edit.hid]?.[edit.day]?.[edit.sid];
    const habit = getState().habits[edit.hid];
    if (g && habit) deleteSubgoal(habit, edit.day, g);
  }
  if (fromBlur) redrawAfterTap();
  else {
    ui.suppressRefresh = false;
    draw();
  }
}

/** Menge aus dem Feld, sonst die erste Zahl im Text („Kaffee 1,5 dl“), bei neuen Einträgen sonst 1. */
function parseEntry(edit, unit) {
  let text = edit.text.trim();
  let amount = M.cleanAmount(edit.amount);
  if (amount === null && text) {
    const m = text.match(/(\d+(?:[.,]\d+)?)\s*([^\s\d]*)/);
    if (m) {
      amount = M.cleanAmount(m[1]);
      const rest = unit && m[2].toLowerCase() === unit.toLowerCase() ? m[0] : m[1];
      text = text.replace(rest, '').replace(/\s+/g, ' ').trim();
    }
  }
  if (!amount && text && !edit.sid && !edit.amount.trim()) amount = Number(DEFAULT_AMOUNT);
  return { text, amount: amount || null };
}

function finishSumEntry(habit, edit, save, fromBlur) {
  const redraw = () => {
    if (fromBlur) redrawAfterTap();
    else {
      ui.suppressRefresh = false;
      draw();
    }
  };
  const { text, amount } = parseEntry(edit, habit.unit);
  if (save && !amount && !fromBlur && (text || edit.amount.trim())) {
    // Enter oder ✓ ohne gültige Menge: Zeile offen lassen
    ui.subgoalEdit = edit;
    ui.suppressRefresh = false;
    draw();
    root.querySelector('.sub-amount-input')?.focus();
    toast(t('enterAmount'));
    return;
  }
  if (!save || (!amount && !text)) {
    if (save && edit.sid) {
      const g = getState().subgoals?.[edit.hid]?.[edit.day]?.[edit.sid];
      if (g) deleteSubgoal(habit, edit.day, g);
    }
    redraw();
    return;
  }
  const before = M.daySum(getState(), habit.id, edit.day);
  const target = habit.target ?? 1;
  if (edit.sid) {
    commit((s) => M.updateSubgoal(s, habit.id, edit.day, edit.sid, { text, amount: amount ?? '' }));
    if (M.daySum(getState(), habit.id, edit.day) >= target && before < target) cheer();
  } else {
    const id = M.newId();
    commit((s) => M.addSubgoal(s, habit.id, edit.day, { id, text, amount: amount ?? undefined }));
    const total = M.daySum(getState(), habit.id, edit.day);
    const reached = total >= target && before < target;
    ui.popId = reached ? `${habit.id}|${edit.day}` : null;
    if (amount) cheer(); // jeder Eintrag zählt, nicht erst das erreichte Ziel
    vibrate(reached ? 15 : 8);
    toast(t('entryAdded', { name: habit.name, total: fmtAmount(total), target: fmtAmount(target, habit.unit) }), () =>
      commit((s) => M.setSubgoalDeleted(s, habit.id, edit.day, id, true)),
    );
  }
  redraw();
}

/**
 * Nach dem Verlassen eines Eingabefelds erst neu zeichnen, wenn der auslösende Tipp
 * (z. B. auf ein anderes Kästchen) angekommen ist – sonst ginge er ins Leere.
 */
function redrawAfterTap() {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    if (ui.subgoalEdit) return; // ein neues Teilziel ist schon offen und gezeichnet
    ui.suppressRefresh = false;
    draw();
  };
  addEventListener('click', () => setTimeout(run, 0), { once: true });
  setTimeout(run, 450);
}

function deleteSubgoal(habit, day, g) {
  commit((s) => M.setSubgoalDeleted(s, habit.id, day, g.id, true));
  vibrate(8);
  const key = M.habitType(habit) === 'sum' ? 'entryDeleted' : 'subgoalDeleted';
  toast(t(key, { text: entryName(habit, g) }), () => commit((s) => M.setSubgoalDeleted(s, habit.id, day, g.id, false)));
}

function emptyState() {
  return h(
    'section',
    { class: 'card empty' },
    h('div', { class: 'empty-emoji', 'aria-hidden': 'true' }, '🌱'),
    h('h2', {}, t('emptyTitle')),
    h('p', { class: 'muted' }, t('emptyText')),
    button(t('addHabit'), () => go('/habit/new'), 'primary', 'plus', { k: 'empty-add' }),
  );
}

function installInstructions() {
  if (ui.installPrompt) {
    return [
      h('p', { class: 'muted' }, t('installPrompt')),
      button(t('installButton'), async () => {
        const promptEvent = ui.installPrompt;
        ui.installPrompt = null;
        promptEvent.prompt();
        await promptEvent.userChoice.catch(() => {});
        refresh();
      }, 'primary', 'phone', { k: 'install' }),
    ];
  }
  const how = isIOS() ? t('installIos') : isAndroid() ? t('installAndroid') : t('installDesktop');
  return [h('p', {}, how), isIOS() ? h('p', { class: 'muted small' }, t('installIosStorage')) : null];
}

function installHint() {
  if (isStandalone() || !isTouch() || prefs.get('installHintDismissed')) return null;
  return h(
    'section',
    { class: 'card pad hint' },
    h(
      'div',
      { class: 'hint-head' },
      h('strong', {}, t('installHintTitle')),
      iconButton('x', t('dismiss'), () => {
        prefs.set('installHintDismissed', true);
        draw();
      }, { k: 'dismiss-install' }),
    ),
    installInstructions(),
  );
}

// ---------- Gewohnheit: Details ----------

function HabitDetailView([id]) {
  const s = getState();
  const habit = s.habits[id];
  if (!habit || habit.deleted) return notFoundView(t('notFound'), '/');
  const c = M.categoryOf(s, habit);
  const type = M.habitType(habit);
  const days = M.doneDays(s, habit, ui.today);
  const streak = streakOf(s, habit);
  const now = fromKey(ui.today);
  if (ui.month?.id !== id) ui.month = { id, y: now.getFullYear(), m: now.getMonth() };
  const { y, m } = ui.month;
  const atCurrentMonth = y === now.getFullYear() && m === now.getMonth();

  const shiftMonth = (delta) => {
    const d = new Date(y, m + delta, 1);
    ui.month = { id, y: d.getFullYear(), m: d.getMonth() };
    draw();
  };

  const stat = (label, value) =>
    h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, value), h('div', { class: 'stat-label' }, label));

  const calendar = h(
    'section',
    { class: 'card calendar', style: { '--c': c.color } },
    h(
      'div',
      { class: 'cal-head' },
      iconButton('chevronLeft', t('prevMonth'), () => shiftMonth(-1), { k: 'prev' }),
      h('h2', { 'aria-live': 'polite' }, monthTitle(y, m)),
      iconButton('chevronRight', t('nextMonth'), () => shiftMonth(1), { k: 'next', disabled: atCurrentMonth }),
    ),
    h('div', { class: 'cal-grid cal-weekdays', 'aria-hidden': 'true' }, weekdayHeaders(firstWeekday).map((d) => h('span', {}, d))),
    h(
      'div',
      { class: 'cal-grid' },
      monthGrid(y, m, firstWeekday).map((d) => {
        if (!d) return h('span');
        const on = d <= ui.today && days.has(d);
        const n = type === 'count' ? M.getCount(s, id, d) : type === 'sum' ? M.daySum(s, id, d) : 0;
        const partial = !on && n > 0;
        const label =
          type === 'count'
            ? `${dateWithWeekday(d)}, ${t('countOf', { n, target: habit.target ?? 1 })}`
            : type === 'sum'
              ? `${dateWithWeekday(d)}, ${t('sumOf', { total: fmtAmount(n), target: fmtAmount(habit.target ?? 1, habit.unit) })}`
              : dateWithWeekday(d);
        return h(
          'button',
          {
            type: 'button',
            class: `cal-day${on ? ' on' : ''}${partial ? ' partial' : ''}${d === ui.today ? ' today' : ''}`,
            role: 'checkbox',
            'aria-checked': String(on),
            'aria-label': label,
            disabled: d > ui.today,
            'data-k': `cal-${d}`,
            onclick: () => (type === 'count' ? toggleCountDay(habit, d) : type === 'sum' ? openSumDay(d) : toggleDone(habit, d)),
          },
          dayNumber(d),
        );
      }),
    ),
  );

  return h(
    'div',
    { class: 'view' },
    topbar({
      left: backButton('/'),
      right: iconButton('pencil', t('edit'), () => go(`/habit/${id}/edit?from=details`), { k: 'edit' }),
    }),
    h(
      'div',
      { class: 'hero' },
      h('h1', { tabindex: -1, class: 'habit-title' }, habit.name),
      h(
        'div',
        { class: 'chip-row' },
        h('span', { class: 'cat-chip', style: { '--c': c.color } }, h('span', { 'aria-hidden': 'true' }, c.icon), categoryName(c)),
        h(
          'span',
          { class: 'cat-chip type-chip' },
          icon(TYPE_ICONS[type]),
          type === 'count'
            ? `${t('type_count')} · ${t('perDay', { n: habit.target ?? 1 })}`
            : type === 'weekly'
              ? `${t('type_weekly')} · ${t('timesPerWeek', { n: habit.target ?? 1 })}`
              : type === 'sum'
              ? `${t('type_sum')} · ${t('perDay', { n: fmtAmount(habit.target ?? 1, habit.unit) })}`
              : t(`type_${type}`),
        ),
      ),
      type === 'avoid' ? h('p', { class: 'muted small type-note' }, t('avoidHint')) : null,
    ),
    group(t('note'), h('div', { class: 'card note-card' }, noteField(habit)), t('noteHint')),
    h(
      'div',
      { class: 'stats' },
      stat(t('currentStreak'), tn(streak.unit, streak.n)),
      stat(t('bestStreak'), tn(streak.unit, streak.best)),
      stat(t('total'), String(days.size)),
    ),
    group(t('history'), calendar, t(type === 'count' ? 'historyHintCount' : type === 'sum' ? 'historyHintSum' : 'historyHint')),
  );
}

/** Textfeld wächst mit dem Inhalt; liefert die Funktion zum Nachmessen. */
function autoGrow(field) {
  const grow = () => {
    field.style.setProperty('height', 'auto');
    field.style.setProperty('height', `${field.scrollHeight + 2}px`);
  };
  field.addEventListener('input', grow);
  requestAnimationFrame(grow);
  return grow;
}

/** Notizfeld: speichert beim Tippen (kurz verzögert) und beim Verlassen. */
function noteField(habit) {
  const field = h('textarea', {
    id: 'habit-note',
    class: 'note-input',
    rows: 3,
    maxlength: M.MAX_NOTE,
    placeholder: t('notePlaceholder'),
    'aria-label': t('note'),
    'data-k': 'note',
  });
  field.value = M.getNote(getState(), habit.id);
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = null;
    commit((s) => M.setNote(s, habit.id, field.value));
  };
  autoGrow(field);
  field.addEventListener('focus', () => {
    ui.suppressRefresh = true;
    ui.flushNote = save;
  });
  field.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  });
  field.addEventListener('blur', () => {
    save();
    ui.flushNote = null;
    ui.suppressRefresh = false;
  });
  return field;
}

/** steps: so viele Seiten zurück bis „Heute“ (2, wenn das Formular über die Details geöffnet wurde). */
function deleteHabit(habit, steps) {
  ui.suppressRefresh = true;
  commit((s) => M.setHabitDeleted(s, habit.id, true));
  if (depth() >= steps) history.go(-steps);
  else replace('/');
  toast(t('habitDeleted', { name: habit.name }), () => commit((s) => M.setHabitDeleted(s, habit.id, false)));
}

// ---------- Gewohnheit: Formular ----------

function HabitFormView([id], query) {
  const s = getState();
  const editing = id ? s.habits[id] : null;
  if (id && (!editing || editing.deleted)) return notFoundView(t('notFound'), '/');
  const fromDetails = query.get('from') === 'details';
  const cancelTo = editing && fromDetails ? `/habit/${id}` : '/';

  const wanted = query.get('cat');
  let selected = editing
    ? M.categoryOf(s, editing).id
    : [wanted, prefs.get('lastCategory')].find((c) => M.isActiveCategory(s, c)) ?? M.OTHER_ID;

  // Zurück vom Anlegen einer Kategorie: Eingaben wiederherstellen, neue Kategorie auswählen.
  const draft = ui.habitDraft?.habitId === (id ?? null) ? ui.habitDraft : null;
  ui.habitDraft = null;
  if (draft && M.isActiveCategory(s, draft.categoryId)) selected = draft.categoryId;
  let type = draft?.type ?? (editing ? M.habitType(editing) : 'todo');
  let target = draft?.target ?? editing?.target ?? 3;
  const hasTarget = (kind) => kind === 'count' || kind === 'sum' || kind === 'weekly';

  const nameInput = h('input', {
    type: 'text',
    id: 'habit-name',
    maxlength: M.MAX_HABIT_NAME,
    autocomplete: 'off',
    enterkeyhint: 'done',
    placeholder: t('habitNamePlaceholder'),
    value: draft ? draft.name : editing?.name ?? '',
    required: true,
  });
  const noteInput = h('textarea', {
    id: 'habit-form-note',
    class: 'form-note',
    rows: 2,
    maxlength: M.MAX_NOTE,
    placeholder: t('notePlaceholder'),
    'data-k': 'form-note',
  });
  noteInput.value = draft ? draft.note ?? '' : editing ? M.getNote(s, id) : '';
  autoGrow(noteInput);
  const saveTop = h('button', { type: 'submit', form: 'habit-form', class: 'text-btn strong' }, t('save'));
  const saveBottom = button(t('save'), null, 'primary', 'check', { type: 'submit' });
  const updateButtons = () => {
    const empty = !nameInput.value.trim();
    saveTop.disabled = empty;
    saveBottom.disabled = empty;
  };
  nameInput.addEventListener('input', updateButtons);
  updateButtons();

  function save(event) {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) return;
    const goal = { type, target: hasTarget(type) ? target : undefined, unit: type === 'sum' ? unitInput.value : undefined };
    const note = noteInput.value;
    if (editing) {
      commit((st) => M.setNote(M.updateHabit(st, id, { name, categoryId: selected, ...goal }), id, note));
    } else {
      const newHabitId = M.newId();
      commit((st) => M.setNote(M.addHabit(st, { id: newHabitId, name, categoryId: selected, ...goal }), newHabitId, note));
      prefs.set('lastCategory', selected);
    }
    back(cancelTo);
  }

  function newCategory() {
    ui.habitDraft = { habitId: id ?? null, name: nameInput.value, note: noteInput.value, categoryId: selected, type, target, unit: unitInput.value };
    go('/category/new?for=habit');
  }

  // Textfeld statt type=number: akzeptiert „2,5“ auf deutschen Tastaturen zuverlässig.
  const targetInput = h('input', {
    type: 'text',
    id: 'habit-target',
    class: 'target-input',
    inputmode: 'decimal',
    autocomplete: 'off',
  });
  const showNumber = (n) => String(n).replace('.', lang === 'de' ? ',' : '.');
  const clampTarget = (value) => {
    const n = M.cleanAmount(value) ?? 0;
    if (type === 'sum') return n > 0 ? n : 1;
    const max = type === 'weekly' ? M.MAX_PER_WEEK : M.MAX_TARGET;
    return Math.min(max, Math.max(1, Math.round(n) || 1));
  };
  const setTarget = (value) => {
    target = clampTarget(value);
    targetInput.value = showNumber(target);
  };
  setTarget(target);
  targetInput.addEventListener('input', () => {
    const n = M.cleanAmount(targetInput.value);
    if (n && n > 0) target = clampTarget(n);
  });
  targetInput.addEventListener('blur', () => setTarget(target));
  const unitInput = h('input', {
    type: 'text',
    id: 'habit-unit',
    maxlength: M.MAX_UNIT,
    autocomplete: 'off',
    placeholder: t('unitPlaceholder'),
    value: draft?.unit ?? editing?.unit ?? '',
  });
  const unitField = h('div', { class: 'unit-field', hidden: type !== 'sum' }, h('label', { class: 'field-label', for: 'habit-unit' }, t('unit')), unitInput);
  const targetLabelText = () => t(type === 'weekly' ? 'timesPerWeekLabel' : 'dailyTarget');
  const targetLabel = h('label', { class: 'field-label', for: 'habit-target' }, targetLabelText());
  const targetField = h(
    'div',
    { class: 'target-field', hidden: !hasTarget(type) },
    targetLabel,
    h(
      'div',
      { class: 'stepper' },
      iconButton('minus', t('decrease'), () => setTarget(target - 1), { k: 'target-minus' }),
      targetInput,
      iconButton('plus', t('increase'), () => setTarget(target + 1), { k: 'target-plus' }),
    ),
  );

  const typePicker = h(
    'div',
    { class: 'type-options' },
    M.HABIT_TYPES.filter((value) => M.SELECTABLE_TYPES.includes(value) || (editing && value === M.habitType(editing))).map((value) =>
      h(
        'label',
        { class: 'type-opt' },
        h('input', {
          type: 'radio',
          name: 'goal-type',
          value,
          checked: value === type,
          onchange: () => {
            type = value;
            targetField.hidden = !hasTarget(type);
            unitField.hidden = type !== 'sum';
            targetLabel.textContent = targetLabelText();
            setTarget(target);
          },
        }),
        h(
          'span',
          { class: 'type-body' },
          h('span', { class: 'type-icon' }, icon(TYPE_ICONS[value])),
          h('span', { class: 'type-text' }, h('strong', {}, t(`type_${value}`)), h('span', { class: 'type-hint' }, t(`type_${value}_hint`))),
        ),
      ),
    ),
  );

  const picker = h(
    'div',
    { class: 'chips' },
    M.activeCategories(s).map((c) =>
      h(
        'label',
        { class: 'chip', style: { '--c': c.color } },
        h('input', { type: 'radio', name: 'category', value: c.id, checked: c.id === selected, onchange: () => { selected = c.id; } }),
        h('span', {}, h('span', { 'aria-hidden': 'true' }, c.icon), categoryName(c)),
      ),
    ),
    h('button', { type: 'button', class: 'chip-add', 'data-k': 'new-category', onclick: newCategory }, icon('plus'), t('newCategory')),
  );

  // Ersetzt das Formular im Verlauf: „Zurück“ und Löschen führen von den Details direkt zu „Heute“.
  let dirty = Boolean(draft);
  async function openDetails() {
    if (dirty) {
      const ok = await confirmDialog({
        title: t('discardTitle'),
        text: t('discardText'),
        actions: [
          { label: t('keepEditing'), value: false },
          { label: t('discard'), value: true, kind: 'danger' },
        ],
      });
      if (!ok) return;
    }
    replace(`/habit/${id}`);
  }
  const markDirty = () => {
    dirty = true;
  };

  if (!editing && !draft) setTimeout(() => nameInput.focus(), 60);

  return h(
    'div',
    { class: 'view' },
    topbar({
      left: h('button', { type: 'button', class: 'text-btn', onclick: () => back(cancelTo) }, t('cancel')),
      title: editing ? t('editHabit') : t('newHabit'),
      right: saveTop,
    }),
    editing && !fromDetails ? h('div', { class: 'card list' }, linkRow('calendar', t('habitDetails'), openDetails, 'details')) : null,
    h(
      'form',
      // Klick deckt auch die Plus-/Minus-Knöpfe beim Ziel ab, die kein input-Ereignis auslösen.
      { id: 'habit-form', class: 'form', onsubmit: save, oninput: markDirty, onclick: (event) => event.target.closest('.stepper button') && markDirty() },
      h('label', { class: 'field-label', for: 'habit-name' }, t('name')),
      nameInput,
      h('label', { class: 'field-label', for: 'habit-form-note' }, t('note')),
      noteInput,
      h('fieldset', {}, h('legend', { class: 'field-label' }, t('goalType')), typePicker),
      targetField,
      unitField,
      h('fieldset', {}, h('legend', { class: 'field-label' }, t('category')), picker),
      h('div', { class: 'form-actions' }, saveBottom),
    ),
    editing ? h('div', { class: 'danger-zone' }, button(t('deleteHabit'), () => deleteHabit(editing, fromDetails ? 2 : 1), 'danger', 'trash', { k: 'delete' })) : null,
  );
}

// ---------- Kategorien ----------

function CategoriesView() {
  const s = getState();
  const habits = M.activeHabits(s);
  const cats = M.activeCategories(s);
  const listEl = h(
      'div',
      { class: 'card list spaced' },
      cats.map((c) => {
        const n = habits.filter((x) => M.categoryOf(s, x).id === c.id).length;
        const name = categoryName(c);
        return h(
          'div',
          { class: 'row' },
          h(
            'button',
            { type: 'button', class: 'row-main', 'data-k': `cat-${c.id}`, onclick: () => go(`/category/${c.id}`) },
            h('span', { class: 'badge', style: { '--c': c.color }, 'aria-hidden': 'true' }, c.icon),
            h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, name), h('span', { class: 'row-sub' }, tn('habits', n))),
          ),
          c.id === M.OTHER_ID
            ? h('span', { class: 'row-more placeholder', 'aria-hidden': 'true' })
            : h(
                'button',
                { type: 'button', class: 'row-more danger', 'aria-label': t('deleteCategoryNamed', { name }), title: t('deleteCategoryNamed', { name }), 'data-k': `del-${c.id}`, onclick: () => deleteCategoryWithUndo(c.id) },
                icon('trash'),
              ),
          gripButton(name, `grip-${c.id}`, 'row-grip'),
        );
      }),
    );
  sortable(listEl, { items: '.row', handle: '.row-grip', onMove: (from, to) => moveInList('categories', cats.map((c) => c.id), from, to), ...dragHooks });
  return h(
    'div',
    { class: 'view' },
    topbar({
      left: backButton('/'),
      title: t('categories'),
      right: iconButton('plus', t('newCategory'), () => go('/category/new'), { k: 'add' }),
    }),
    listEl,
    h('p', { class: 'group-hint' }, t('categoriesHint', { other: categoryName(s.categories[M.OTHER_ID]) })),
    h('div', { class: 'form-actions' }, button(t('newCategory'), () => go('/category/new'), 'secondary', 'plus', { k: 'add-bottom' })),
  );
}

function deleteCategoryWithUndo(id) {
  const c = getState().categories[id];
  if (!c || c.deleted || id === M.OTHER_ID) return;
  const name = categoryName(c);
  let moved = [];
  commit((st) => {
    const result = M.deleteCategory(st, id);
    moved = result.moved;
    return result.state;
  });
  vibrate(15);
  toast(t('categoryDeleted', { name }), () => commit((st) => M.restoreCategory(st, id, moved)));
}

function firstGrapheme(text) {
  const s = text.trim();
  if (!s) return '';
  if (typeof Intl.Segmenter === 'function') {
    const first = new Intl.Segmenter(lang, { granularity: 'grapheme' }).segment(s)[Symbol.iterator]().next();
    return first.value?.segment ?? '';
  }
  return Array.from(s)[0];
}

function CategoryFormView([id], query) {
  const s = getState();
  const forHabit = !id && query.get('for') === 'habit';
  const leave = () => back(forHabit ? '/habit/new' : '/categories');
  const editing = id ? s.categories[id] : null;
  if (id && (!editing || editing.deleted)) return notFoundView(t('notFoundCategory'), '/categories');
  const isDefault = !!editing?.nameKey;

  let color = editing?.color ?? M.CATEGORY_COLORS[5];
  let emoji = editing?.icon ?? '🎯';

  const nameInput = h('input', {
    type: 'text',
    id: 'cat-name',
    maxlength: M.MAX_CATEGORY_NAME,
    autocomplete: 'off',
    enterkeyhint: 'done',
    placeholder: isDefault ? t(editing.nameKey) : t('categoryNamePlaceholder'),
    value: editing ? categoryName(editing) : '',
  });

  const preview = h('div', { class: 'card preview' });
  const saveTop = h('button', { type: 'submit', form: 'cat-form', class: 'text-btn strong' }, t('save'));
  const saveBottom = button(t('save'), null, 'primary', 'check', { type: 'submit' });

  function update() {
    const name = nameInput.value.trim() || (isDefault ? t(editing.nameKey) : t('categoryNamePlaceholder'));
    preview.replaceChildren(
      h('span', { class: 'badge', style: { '--c': color }, 'aria-hidden': 'true' }, emoji),
      h('span', { class: 'row-title' }, name),
    );
    const invalid = !isDefault && !nameInput.value.trim();
    saveTop.disabled = invalid;
    saveBottom.disabled = invalid;
  }
  nameInput.addEventListener('input', update);

  const swatches = h(
    'div',
    { class: 'swatches' },
    M.CATEGORY_COLORS.map((value, i) =>
      h(
        'label',
        { class: 'swatch', style: { '--c': value } },
        h('input', { type: 'radio', name: 'color', value, checked: value === color, 'aria-label': colorName(i), onchange: () => { color = value; update(); } }),
        h('span', {}, icon('check')),
      ),
    ),
  );

  const emojiRadios = [];
  const customInput = h('input', {
    type: 'text',
    id: 'cat-emoji',
    class: 'emoji-input',
    maxlength: 16,
    autocomplete: 'off',
    placeholder: t('customEmojiPlaceholder'),
    value: M.CATEGORY_EMOJIS.includes(emoji) ? '' : emoji,
  });
  customInput.addEventListener('input', () => {
    const g = firstGrapheme(customInput.value);
    if (!g) return;
    emoji = g;
    for (const r of emojiRadios) r.checked = r.value === g;
    update();
  });
  const emojis = h(
    'div',
    { class: 'emojis' },
    M.CATEGORY_EMOJIS.map((value) => {
      const radio = h('input', {
        type: 'radio',
        name: 'emoji',
        value,
        checked: value === emoji,
        onchange: () => {
          emoji = value;
          customInput.value = '';
          update();
        },
      });
      emojiRadios.push(radio);
      return h('label', { class: 'emoji-opt' }, radio, h('span', {}, value));
    }),
  );

  function save(event) {
    event.preventDefault();
    const typed = nameInput.value.trim();
    if (editing) {
      const name = isDefault && (!typed || typed === t(editing.nameKey)) ? undefined : typed;
      if (!name && !isDefault) return;
      commit((st) => M.updateCategory(st, id, { name, color, icon: emoji }));
    } else {
      if (!typed) return;
      const newId = M.newId();
      commit((st) => M.addCategory(st, { id: newId, name: typed, color, icon: emoji }));
      if (forHabit && ui.habitDraft) ui.habitDraft.categoryId = newId;
    }
    leave();
  }

  function remove() {
    back('/categories');
    deleteCategoryWithUndo(id);
  }

  update();
  if (!editing) setTimeout(() => nameInput.focus(), 60);
  const otherName = categoryName(s.categories[M.OTHER_ID]);

  return h(
    'div',
    { class: 'view' },
    topbar({
      left: h('button', { type: 'button', class: 'text-btn', onclick: leave }, t('cancel')),
      title: editing ? t('editCategory') : t('newCategory'),
      right: saveTop,
    }),
    h(
      'form',
      { id: 'cat-form', class: 'form', onsubmit: save },
      preview,
      h('label', { class: 'field-label', for: 'cat-name' }, t('name')),
      nameInput,
      h('fieldset', {}, h('legend', { class: 'field-label' }, t('color')), swatches),
      h(
        'fieldset',
        {},
        h('legend', { class: 'field-label' }, t('icon')),
        emojis,
        h('label', { class: 'field-label small', for: 'cat-emoji' }, t('customEmoji')),
        customInput,
      ),
      h('div', { class: 'form-actions' }, saveBottom),
    ),
    editing && id === M.OTHER_ID ? h('p', { class: 'group-hint' }, t('otherCategoryHint')) : null,
    editing && id !== M.OTHER_ID
      ? h(
          'div',
          { class: 'danger-zone' },
          button(t('deleteCategory'), remove, 'danger', 'trash', { k: 'delete' }),
          h('p', { class: 'group-hint' }, t('deleteCategoryHint', { other: otherName })),
        )
      : null,
  );
}

// ---------- Begleiter ----------

/** Erststart: einmal fragen, nichts erzwingen. Jede Antwort führt direkt zu „Heute“. */
function WelcomeView() {
  const choose = (kind) => {
    setCompanion(kind);
    prefs.set('welcomeDone', true);
    prefs.set('welcomePending', undefined);
    ui.welcome = false;
    replace('/');
    root.querySelector('h1')?.focus({ preventScroll: true });
  };
  const pick = (kind) =>
    h(
      'button',
      { type: 'button', class: `welcome-pick companion-opt companion-opt-${kind}`, 'data-k': `welcome-${kind}`, onclick: () => choose(kind) },
      companionSvg(kind),
      h('span', {}, t(`companion_${kind}`)),
    );
  setTimeout(() => root.querySelector('.welcome h1')?.focus({ preventScroll: true }), 0);
  return h(
    'div',
    { class: 'view welcome' },
    h('h1', { tabindex: -1 }, t('appName')),
    h(
      'ul',
      { class: 'welcome-usps' },
      [['german', '💬'], ['pet', '🐾'], ['template', '🌱']].map(([key, emoji]) =>
        h(
          'li',
          {},
          h('span', { class: 'welcome-usp-icon', 'aria-hidden': 'true' }, emoji),
          h('span', {}, h('strong', {}, t(`usp_${key}`)), h('span', { class: 'muted' }, t(`usp_${key}_text`))),
        ),
      ),
    ),
    h('h2', {}, t('welcomeQuestion')),
    h('p', { class: 'muted' }, t('welcomeText')),
    h('div', { class: 'welcome-picks' }, pick('dog'), pick('cat')),
    h('button', { type: 'button', class: 'text-btn welcome-skip', 'data-k': 'welcome-skip', onclick: () => choose('none') }, t('welcomeSkip')),
  );
}

function companionPicker() {
  const selected = pal.kind ?? 'none';
  return h(
    'div',
    { class: 'type-options companion-options', role: 'radiogroup', 'aria-label': t('companion') },
    ['none', 'dog', 'cat'].map((kind) =>
      h(
        'label',
        { class: `type-opt companion-opt companion-opt-${kind}` },
        h('input', {
          type: 'radio',
          name: 'companion',
          value: kind,
          checked: kind === selected,
          'data-k': `companion-${kind}`,
          onchange: () => {
            setCompanion(kind);
            draw();
          },
        }),
        h(
          'span',
          { class: 'type-body' },
          kind === 'none' ? h('span', { class: 'companion-none', 'aria-hidden': 'true' }, icon('ban')) : companionSvg(kind),
          h('strong', {}, t(`companion_${kind}`)),
        ),
      ),
    ),
  );
}

/** Neues Profil: Beispiele anlegen und einmal nach dem Begleiter fragen. */
function startFresh() {
  if (hadStoredData() || hasNewerData() || dbx.isConnected() || prefs.get('examplesSeeded')) return;
  commit((s) => seedExamples(s, (key) => t(key), M.stamp()));
  prefs.set('examplesSeeded', SEED_T);
  if (!prefs.get('welcomeDone') && prefs.get('companion') === undefined) prefs.set('welcomePending', true);
}

/** Kommen fremde Daten dazu (Import, Dropbox), weichen unberührte Beispiele. */
function withoutExamples(local, foreign) {
  return dropUntouchedExamples(local, foreign, prefs.get('examplesSeeded'), ui.today);
}

// ---------- Einstellungen ----------

function SettingsView() {
  const st = syncStatus();
  const version = `${APP_VERSION} (${BUILD.startsWith('__') ? 'dev' : BUILD})`;
  return h(
    'div',
    { class: 'view' },
    topbar({ left: backButton('/'), title: t('settings') }),
    appNotice(),
    group(null, h('div', { class: 'card list' }, linkRow('grid', t('manageCategories'), () => go('/categories'), 'categories'))),
    group(
      t('language'),
      h('div', { class: 'card pad' }, h('select', {
        class: 'language-selector', 'aria-label': t('language'), 'data-k': 'language',
        onchange: (event) => {
          const choice = event.target.value;
          if (choice === languageChoice) return;
          ui.flushNote?.();
          prefs.set('language', choice === 'auto' ? undefined : choice);
          if ((prefs.get('language') ?? 'auto') === choice) location.reload();
          else event.target.value = languageChoice;
        },
      }, [['auto', t('languageAuto')], ['gsw', t('languageLabel')], ['de', 'Deutsch'], ['en', 'English']]
        .map(([value, label]) => h('option', { value, selected: value === languageChoice }, label)))),
      t('languageHint'),
    ),
    group(t('companion'), companionPicker(), t('companionHint')),
    group(t('dropbox'), dropboxCard(st)),
    group(
      t('data'),
      h(
        'div',
        { class: 'card list' },
        linkRow('download', t('exportData'), exportData, 'export', h('span')),
        linkRow('upload', t('importData'), pickImportFile, 'import', h('span')),
      ),
      t('exportHint'),
    ),
    isStandalone() ? null : group(t('installApp'), h('div', { class: 'card pad' }, installInstructions())),
    group(
      t('about'),
      h(
        'div',
        { class: 'card list' },
        linkRow('shield', t('privacy'), () => go('/privacy'), 'privacy'),
        h('div', { class: 'row static' }, h('span', { class: 'row-icon' }, icon('info')), h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, t('version'))), h('span', { class: 'muted' }, version)),
      ),
    ),
    h('div', { class: 'danger-zone' }, button(t('deleteAllData'), deleteAllData, 'danger', 'trash', { k: 'delete-all' })),
  );
}

function syncErrorText(err) {
  if (!err) return '';
  if (err.invalidRemote) return t('dropboxRemoteInvalid');
  if (err.auth) return t('dropboxExpired');
  if (err instanceof TypeError) return t('dropboxNetwork');
  return err.message;
}

function dropboxCard(st) {
  if (!st.configured) {
    const dev = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    return h('div', { class: 'card pad' }, h('p', { class: 'muted' }, t(dev ? 'dropboxNotConfiguredDev' : 'dropboxNotConfigured')));
  }
  if (!st.connected) {
    return h(
      'div',
      { class: 'card pad' },
      h('p', {}, t('dropboxIntro')),
      button(t('dropboxConnect'), async () => location.assign(await dbx.authUrl()), 'primary', 'cloud', { k: 'dbx-connect' }),
      h('button', { type: 'button', class: 'text-btn small', 'data-k': 'dbx-manual', onclick: () => go('/dropbox-code') }, t('dropboxManualLink')),
    );
  }
  const status =
    st.phase === 'syncing'
      ? t('dropboxSyncing')
      : st.phase === 'offline'
        ? t('dropboxOffline')
        : st.phase === 'error'
          ? t('dropboxError', { error: syncErrorText(st.error) })
          : st.lastSync
            ? t('dropboxLastSync', { time: timeOrDate(st.lastSync) })
            : '';
  return h(
    'div',
    { class: 'card pad' },
    h('p', { class: 'sync-who' }, icon('cloud'), h('strong', {}, st.account ? t('dropboxConnectedAs', { name: st.account }) : t('dropboxConnectedPlain'))),
    h('p', { class: `muted${st.phase === 'error' ? ' error' : ''}`, role: 'status' }, status),
    h('p', { class: 'muted small sync-auto' }, t('dropboxAutoHint')),
    h(
      'div',
      { class: 'btn-row' },
      button(t('dropboxSyncNow'), manualSync, 'tinted', 'refresh', { k: 'dbx-sync', disabled: st.phase === 'syncing' }),
      button(t('dropboxDisconnect'), disconnectDropbox, 'tinted', null, { k: 'dbx-disconnect' }),
    ),
  );
}

async function manualSync() {
  const ok = await syncNow();
  toast(ok ? t('dropboxSynced') : t('dropboxError', { error: syncErrorText(syncStatus().error) || '–' }));
}

async function disconnectDropbox() {
  const ok = await confirmDialog({
    title: t('dropboxDisconnectTitle'),
    text: t('dropboxDisconnectText'),
    actions: [
      { label: t('cancel'), value: false },
      { label: t('dropboxDisconnect'), value: true, kind: 'danger' },
    ],
  });
  if (!ok) return;
  await dbx.disconnect();
  toast(t('dropboxDisconnected'));
  refresh();
}

async function afterConnect() {
  toast(t('dropboxConnected'));
  try {
    const name = await dbx.fetchAccountName();
    if (name) dbx.updateAuth({ name });
  } catch {
    // Name ist nur Komfort
  }
  refresh();
  await syncNow();
  refresh();
}

function DropboxCodeView() {
  const link = h('a', { class: 'btn primary', target: '_blank', rel: 'noopener', 'aria-disabled': 'true' }, icon('cloud'), h('span', {}, t('dropboxOpenLogin')));
  dbx.authUrl({ manual: true }).then((url) => {
    link.href = url;
    link.removeAttribute('aria-disabled');
  });
  const codeInput = h('input', { type: 'text', id: 'dbx-code', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' });
  const submit = button(t('dropboxCodeSubmit'), null, 'primary', 'check', { type: 'submit' });
  async function onSubmit(event) {
    event.preventDefault();
    if (!codeInput.value.trim()) return;
    submit.disabled = true;
    try {
      await dbx.completeManual(codeInput.value);
      replace('/settings');
      await afterConnect();
    } catch (err) {
      submit.disabled = false;
      toast(t('dropboxAuthFailed', { error: err.message }));
    }
  }
  return h(
    'div',
    { class: 'view' },
    topbar({ left: backButton('/settings'), title: t('dropboxManualTitle') }),
    h('section', { class: 'card pad' }, h('p', {}, t('dropboxManualSteps')), link),
    h(
      'form',
      { class: 'form', onsubmit: onSubmit },
      h('label', { class: 'field-label', for: 'dbx-code' }, t('dropboxCode')),
      codeInput,
      h('div', { class: 'form-actions' }, submit),
    ),
  );
}

// ---------- Export / Import ----------

async function exportData() {
  const text = JSON.stringify({ ...getState(), exportedAt: new Date().toISOString() }, null, 1);
  const name = `lebenswerk-backup-${todayKey()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  if (isTouch() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
      // sonst: normaler Download
    }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name, class: 'sr-only' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast(t('exportDone'));
}

function pickImportFile() {
  document.querySelectorAll('input.import-picker').forEach((el) => el.remove());
  const input = h('input', { type: 'file', accept: '.json,application/json', class: 'import-picker sr-only' });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.remove();
    if (file) file.text().then(importText);
  });
  document.body.append(input);
  input.click();
}

async function importText(text) {
  let data;
  try {
    data = M.sanitize(JSON.parse(text));
  } catch {
    toast(t('importFailed'));
    return;
  }
  const choice = await confirmDialog({
    title: t('importTitle'),
    text: [t('importText', { habits: tn('habits', M.activeHabits(data).length) }), t('importChoice')],
    actions: [
      { label: t('cancel'), value: null },
      { label: t('replace'), value: 'replace', kind: 'danger-soft' },
      { label: t('merge'), value: 'merge', kind: 'primary' },
    ],
  });
  if (!choice) return;
  commit((s) => (choice === 'merge' ? M.merge(withoutExamples(s, data), data) : M.importReplace(data)));
  toast(t('importDone'));
}

async function deleteAllData() {
  const ok = await confirmDialog({
    title: t('deleteAllConfirmTitle'),
    text: [t('deleteAllConfirmText'), dbx.isConnected() ? t('deleteAllSyncNote') : null],
    actions: [
      { label: t('cancel'), value: false },
      { label: t('deleteAllData'), value: true, kind: 'danger' },
    ],
  });
  if (!ok) return;
  commit(() => M.resetAll());
  prefs.set('lastCategory', undefined);
  prefs.set('collapsed', undefined);
  ui.day = ui.today;
  toast(t('dataDeleted'));
  replace('/');
}

// ---------- Datenschutz ----------

function PrivacyView() {
  return h(
    'div',
    { class: 'view' },
    topbar({ left: backButton('/settings'), title: t('privacy') }),
    h(
      'article',
      { class: 'card pad prose' },
      privacySections().map(([title, text, link]) => [
        h('h2', {}, title),
        h('p', {}, text),
        link ? h('p', {}, h('a', { href: link.href, target: '_blank', rel: 'noopener' }, link.label)) : null,
      ]),
    ),
  );
}

// ---------- Start ----------

function checkDay() {
  const now = todayKey();
  if (now === ui.today) return;
  if (ui.day === ui.today) ui.day = now;
  ui.today = now;
  refresh();
}

function start() {
  document.documentElement.lang = lang;
  loadState();
  startFresh();
  setSyncPrepare(withoutExamples);
  ui.welcome = !!prefs.get('welcomePending') && !prefs.get('welcomeDone') && prefs.get('companion') === undefined;
  onPersistError(() => toast(t('storageFull')));
  subscribe((source) => {
    if (source === 'local') scheduleSync();
    refresh();
  });
  onSyncStatus(() => {
    if (current.path === '/settings') refresh();
  });

  const redirect = dbx.pendingRedirect();
  if (redirect) history.replaceState(null, '', `${location.pathname}#/settings`);
  route('initial');

  if (redirect) {
    dbx.completeRedirect(redirect).then(afterConnect, (err) =>
      toast(err.cancelled ? t('dropboxCancelled') : t('dropboxAuthFailed', { error: err.message })),
    );
  } else {
    syncNow();
  }

  setInterval(checkDay, 60_000);
  setInterval(() => {
    if (document.visibilityState === 'visible') pollSync();
  }, POLL_INTERVAL);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkDay();
      syncNow();
    } else {
      ui.flushNote?.();
      if (hasPendingSync()) syncNow();
    }
  });
  addEventListener('online', () => syncNow());
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    ui.installPrompt = event;
    refresh();
  });
  addEventListener('appinstalled', () => {
    ui.installPrompt = null;
    refresh();
  });

  registerServiceWorker();
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Beim allerersten Besuch übernimmt der Service Worker die Seite ebenfalls – das ist kein Update.
  const hadController = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (!hadController) return;
    ui.updateReady = true;
    refresh();
  });
  try {
    const registration = await sw.register('sw.js');
    // Installierte Apps laufen oft tagelang im Hintergrund weiter: beim Zurückkehren nach Updates sehen.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {});
    });
  } catch {
    // ohne Service Worker: App funktioniert, nur nicht offline
  }
}

start();
