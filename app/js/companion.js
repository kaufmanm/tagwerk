// Begleiter: ein Hund oder eine Katze freut sich mit, wenn eine Aufgabe bewusst abgehakt wird.
//
// Bewusst schlicht: kein Hunger, keine Traurigkeit, keine Punkte, kein Ton. Der Begleiter ist immer
// gleich zufrieden – egal wie viel offen ist. Die Wahl gilt nur auf diesem Gerät (Einstellungen),
// gehört nicht zu den Daten und wird nicht synchronisiert.
//
// Animiert wird mit CSS (app.css, Abschnitt „Begleiter“). Weil „Heute“ bei jeder Änderung neu
// gezeichnet wird, läuft eine Reaktion über eine negative animation-delay (--t) einfach weiter.

export const COMPANIONS = ['dog', 'cat'];

/** Je sieben Reaktionen mit Dauer in ms. */
export const REACTIONS = {
  dog: { wag: 1400, tilt: 1500, paw: 1600, bow: 1500, hop: 1300, walk: 2600, lie: 2600 },
  cat: { blink: 2000, bump: 1600, curl: 1800, tap: 1400, stretch: 2200, pounce: 1500, cuddle: 2600 },
};

/** Ruhige, unbewegte Reaktion bei „Bewegung reduzieren“. */
export const CALM = 'calm';
export const CALM_DURATION = 1800;

/** Kurze Pause nach einer Reaktion, bevor die nächste beginnen darf. */
export const REST = 250;

export function isCompanion(value) {
  return COMPANIONS.includes(value);
}

/**
 * Shuffle-Bag: jede Reaktion kommt einmal pro Runde, in zufälliger Reihenfolge,
 * und nie zweimal direkt hintereinander (auch nicht über die Rundengrenze).
 */
export function shuffleBag(items, random = Math.random) {
  let bag = [];
  let last = null;
  return {
    next() {
      if (!bag.length) {
        bag = [...items];
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
        // gezogen wird von hinten
        if (bag.length > 1 && bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
      last = bag.pop();
      return last;
    },
  };
}

/**
 * Zustand des Begleiters. Höchstens eine Reaktion gleichzeitig, nie eine Warteschlange.
 * Standard: Haken während einer laufenden Reaktion werden übergangen. Mit { interrupt: true }
 * löst jedes Abhaken eine neue Reaktion aus und beendet die vorige.
 */
export function createCompanion({ now = () => Date.now(), random = Math.random, reducedMotion = () => false } = {}) {
  let kind = null;
  let active = null; // { kind, name, start, duration }
  const bags = Object.fromEntries(COMPANIONS.map((k) => [k, shuffleBag(Object.keys(REACTIONS[k]), random)]));

  return {
    get kind() {
      return kind;
    },
    setKind(value) {
      const next = isCompanion(value) ? value : null;
      if (next !== kind) active = null;
      kind = next;
    },
    /** Nach bewusstem Abhaken aufrufen. Gibt die gestartete Reaktion zurück oder null. */
    react({ interrupt = false } = {}) {
      if (!kind) return null;
      const t = now();
      if (!interrupt && active && t < active.start + active.duration + REST) return null;
      const calm = reducedMotion();
      const name = calm ? CALM : bags[kind].next();
      active = { kind, name, start: t, duration: calm ? CALM_DURATION : REACTIONS[kind][name] };
      return active;
    },
    /** Laufende Reaktion mit bereits vergangener Zeit, sonst null. */
    current() {
      if (!active || active.kind !== kind) return null;
      const elapsed = now() - active.start;
      if (elapsed >= active.duration) return null;
      return { ...active, elapsed };
    },
  };
}

// ---------- Zeichnung ----------

const SVG = 'http://www.w3.org/2000/svg';

function el(tag, attrs, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs ?? {})) node.setAttribute(k, String(v));
  for (const c of children) if (c) node.append(c);
  return node;
}

const g = (cls, ...children) => el('g', { class: cls }, ...children);

/** Kleines Herz über dem Kopf – nur bei der ruhigen Reaktion sichtbar. */
function heart(x, y) {
  return el('path', {
    class: 'heart',
    d: `M${x} ${y + 3.2}c-2.6-1.9-4.2-3.3-4.2-5a2.1 2.1 0 0 1 4.2-.6 2.1 2.1 0 0 1 4.2.6c0 1.7-1.6 3.1-4.2 5Z`,
  });
}

function dog() {
  return g(
    'whole',
    g('tail', el('path', { class: 'fur-line', d: 'M24 39C17 35 15 28 17 22', 'stroke-width': 4.5 })),
    g('leg leg-bf', el('rect', { class: 'far', x: 31, y: 43, width: 6, height: 21, rx: 3 })),
    g('leg leg-ff', el('rect', { class: 'far', x: 58, y: 45, width: 6, height: 19, rx: 3 })),
    g('leg leg-bn', el('rect', { class: 'fur', x: 25.5, y: 43, width: 6.5, height: 21, rx: 3.2 })),
    g('leg leg-fn', el('rect', { class: 'fur', x: 52.5, y: 45, width: 6.5, height: 19, rx: 3.2 })),
    g(
      'upper',
      g('body', el('ellipse', { class: 'fur', cx: 42, cy: 43, rx: 20, ry: 11 }), el('ellipse', { class: 'light', cx: 49, cy: 48, rx: 11, ry: 4.5 })),
      el('path', { class: 'collar', d: 'M58.5 31.5q4 6 2 13' }),
      g(
        'head',
        el('circle', { class: 'fur', cx: 64, cy: 28, r: 11 }),
        el('ellipse', { class: 'light', cx: 74, cy: 32, rx: 8, ry: 5.5 }),
        el('ellipse', { class: 'ink', cx: 81, cy: 29.5, rx: 2.6, ry: 2 }),
        el('path', { class: 'ink-line', d: 'M75.5 35q2.2 1.6 4.4 0' }),
        g('eye', el('circle', { class: 'ink', cx: 67, cy: 25, r: 1.9 }), el('circle', { class: 'shine', cx: 67.6, cy: 24.4, r: 0.6 })),
        el('path', { class: 'eye-closed ink-line', d: 'M65 25.4q2 1.8 4 0' }),
        g('ear', el('path', { class: 'dark', d: 'M57 19C52 21 51 31 55 35C59 34 61 26 60.5 20Z' })),
      ),
    ),
    heart(64, 10),
  );
}

function cat() {
  return g(
    'whole',
    g(
      'tail',
      el('path', { class: 'fur-line', d: 'M24 41C15 39 12 31 14 23', 'stroke-width': 3.6 }),
      g('tail-tip', el('path', { class: 'fur-line', d: 'M14 23C15 16 20 14 22.5 16', 'stroke-width': 3.6 })),
    ),
    g('leg leg-bf', el('rect', { class: 'far', x: 31, y: 45, width: 5, height: 19, rx: 2.5 })),
    g('leg leg-ff', el('rect', { class: 'far', x: 57, y: 47, width: 5, height: 17, rx: 2.5 })),
    g('leg leg-bn', el('rect', { class: 'fur', x: 26, y: 45, width: 5.5, height: 19, rx: 2.7 })),
    g('leg leg-fn', el('rect', { class: 'fur', x: 52.5, y: 47, width: 5.5, height: 17, rx: 2.7 })),
    g(
      'upper',
      g(
        'body',
        el('ellipse', { class: 'fur', cx: 42, cy: 45, rx: 19, ry: 9.5 }),
        el('ellipse', { class: 'light', cx: 51, cy: 49, rx: 8, ry: 4 }),
        el('path', { class: 'stripe', d: 'M35 36.5q1 3 0 6M41 35.6q1 3 0 6M47 36q1 3 0 6' }),
      ),
      g(
        'head',
        el('path', { class: 'far', d: 'M63 24L69.5 13L73 26Z' }),
        el('ellipse', { class: 'fur', cx: 64, cy: 32, rx: 10, ry: 9 }),
        el('path', { class: 'fur', d: 'M55.5 28L57 15L65 23Z' }),
        el('path', { class: 'inner-ear', d: 'M57.6 24.5L58.3 18.5L62 22.4Z' }),
        el('ellipse', { class: 'light', cx: 71, cy: 35.5, rx: 4.8, ry: 3.4 }),
        el('path', { class: 'nose', d: 'M73.6 32.6h2.6l-1.3 1.6Z' }),
        el('path', { class: 'whisker', d: 'M73 35.5L83 33.5M73 36.6L83 37.2' }),
        g('eye', el('ellipse', { class: 'iris', cx: 67.5, cy: 30, rx: 2.1, ry: 2.5 }), el('ellipse', { class: 'ink', cx: 68, cy: 30, rx: 0.75, ry: 1.9 })),
        el('path', { class: 'eye-closed ink-line', d: 'M65.4 30.4q2.1 1.6 4.2 0' }),
      ),
    ),
    heart(64, 10),
  );
}

/** Zeichnung eines Begleiters, z. B. für die Auswahl in den Einstellungen. */
export function companionSvg(kind) {
  return el('svg', { viewBox: '0 0 100 72', 'aria-hidden': 'true', focusable: 'false' }, kind === 'cat' ? cat() : dog());
}

/**
 * Vollbild-Reaktion: liegt über allem (ausser Hinweisen), fängt keine Tipps ab, verschwindet
 * nach `state.duration` von selbst. Gibt das Element zurück; es wird an document.body gehängt.
 */
export function showStage(kind, state) {
  document.querySelector('.companion-stage')?.remove();
  const stage = document.createElement('div');
  stage.className = 'companion-stage';
  stage.setAttribute('aria-hidden', 'true');
  stage.style.setProperty('--d', `${state.duration}ms`);
  stage.dataset.reaction = state.name;
  stage.append(companionView(kind, { ...state, elapsed: 0 }, ''));
  stage.firstChild.removeAttribute('role');
  stage.firstChild.removeAttribute('aria-label');
  document.body.append(stage);
  setTimeout(() => stage.remove(), state.duration);
  return stage;
}

/**
 * Begleiter für „Heute“. `state` kommt von createCompanion().current(); `label` ist der
 * vorgelesene Name („Begleiter: Hund“).
 */
export function companionView(kind, state, label) {
  const box = document.createElement('div');
  box.className = `companion companion-${kind}`;
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', label);
  if (state) {
    box.classList.add('reacting', `react-${state.name}`);
    box.style.setProperty('--t', `${-Math.round(state.elapsed)}ms`);
    box.dataset.reaction = state.name;
  }
  box.append(companionSvg(kind));
  return box;
}
