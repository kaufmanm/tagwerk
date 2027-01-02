// Kleine DOM-Bausteine. Nutzertext landet immer als Textknoten im DOM (kein innerHTML).

import { t } from './i18n.js';

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'style') for (const [k, v] of Object.entries(value)) el.style.setProperty(k, String(v));
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key in el && typeof value !== 'string') el[key] = value;
      else el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child == null || child === false || child === true) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child instanceof Node ? child : String(child));
  }
}

// Linien-Symbole (24 × 24), feste Zeichenketten aus diesem Modul.
const PATHS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  minus: '<path d="M5 12h14"/>',
  grip: '<path d="M4 8h16M4 12h16M4 16h16"/>',
  circle: '<circle cx="12" cy="12" r="8.5"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  sigma: '<path d="M18 7V4H6l6 8-6 8h12v-3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15h2M14 15h2"/>',
  settings:
    '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
};

export function icon(name) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[name] ?? ''}</svg>`;
  return span;
}

export function iconButton(name, label, onclick, { k, disabled, cls } = {}) {
  return h(
    'button',
    { type: 'button', class: `icon-btn ${cls ?? ''}`, 'aria-label': label, title: label, 'data-k': k, disabled, onclick },
    icon(name),
  );
}

export function button(label, onclick, kind = 'secondary', iconName, { k, disabled, type = 'button' } = {}) {
  return h(
    'button',
    { type, class: `btn ${kind}`, 'data-k': k, disabled, onclick },
    iconName ? icon(iconName) : null,
    h('span', {}, label),
  );
}

// ---------- Hinweisleiste mit „Rückgängig“ ----------

let toastTimer = null;

export function toast(message, onUndo) {
  const region = document.getElementById('toast-region');
  clearTimeout(toastTimer);
  const duration = onUndo ? 6000 : 2800;
  const el = h(
    'div',
    { class: 'toast' },
    h('span', { class: 'toast-msg' }, message),
    onUndo
      ? h('button', { type: 'button', class: 'toast-action', onclick: () => { hide(); onUndo(); } }, t('undo'))
      : null,
  );
  function hide() {
    clearTimeout(toastTimer);
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }
  // Solange Maus oder Tastatur-Fokus auf der Leiste sind, bleibt sie stehen.
  el.addEventListener('pointerenter', () => clearTimeout(toastTimer));
  el.addEventListener('focusin', () => clearTimeout(toastTimer));
  el.addEventListener('pointerleave', () => { toastTimer = setTimeout(hide, duration); });
  el.addEventListener('focusout', () => { toastTimer = setTimeout(hide, duration); });
  region.replaceChildren(el);
  requestAnimationFrame(() => el.classList.add('show'));
  toastTimer = setTimeout(hide, duration);
}

// ---------- Dialog ----------

let dialogCount = 0;

/** actions: [{ label, value, kind }] – die erste Aktion gilt als „Abbrechen“ (auch bei Esc). */
export function confirmDialog({ title, text, actions }) {
  return new Promise((resolve) => {
    const id = `dlg-${++dialogCount}`;
    const paragraphs = [].concat(text).filter(Boolean);
    const dlg = h(
      'dialog',
      { class: 'dialog', 'aria-labelledby': id },
      h('h2', { id }, title),
      paragraphs.map((p) => h('p', { class: 'muted' }, p)),
      h(
        'div',
        { class: 'dialog-actions' },
        actions.map((a) => h('button', { type: 'button', class: `btn ${a.kind ?? 'secondary'}`, onclick: () => close(a.value) }, a.label)),
      ),
    );
    function close(value) {
      dlg.close();
      dlg.remove();
      resolve(value);
    }
    dlg.addEventListener('cancel', (event) => {
      event.preventDefault();
      close(actions[0].value);
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export function vibrate(ms) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // nicht unterstützt (z. B. iOS)
  }
}

/** Auto-scroll inside the content viewport, not the window or pinned overlays. */
function dragScrollSpeed(pointerY) {
  const edge = 90;
  const bounds = { top: window.visualViewport?.offsetTop ?? 0, bottom: (window.visualViewport?.offsetTop ?? 0) + (window.visualViewport?.height ?? innerHeight) };
  const header = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? bounds.top;
  const summary = document.querySelector('.progress')?.getBoundingClientRect();
  const top = Math.max(bounds.top, header, summary && summary.top <= header + 1 ? summary.bottom : bounds.top);
  const bottom = Math.min(bounds.bottom, (window.visualViewport?.offsetTop ?? 0) + (window.visualViewport?.height ?? innerHeight));
  const upperEdge = Math.min(top + edge, (top + bottom) / 2);
  const lowerEdge = Math.max(bottom - edge, (top + bottom) / 2);
  return pointerY < upperEdge ? -Math.ceil((upperEdge - pointerY) / 6) : pointerY > lowerEdge ? Math.ceil((pointerY - lowerEdge) / 6) : 0;
}

/**
 * Macht Einträge eines Containers verschiebbar: am Griff ziehen (Finger oder Maus) oder mit
 * den Pfeiltasten hoch/runter, wenn der Griff den Fokus hat.
 * items: Selektor der direkten Kinder, handle: Selektor des Griffs darin.
 * onMove(from, to) wird nach dem Loslassen aufgerufen (nur bei echter Verschiebung),
 * onStart/onEnd rahmen das Ziehen ein.
 */
export function sortable(container, { items, handle, onMove, onStart, onEnd }) {
  const list = () => [...container.children].filter((el) => el.matches(items));
  const itemOf = (target) => {
    const grip = target.closest?.(handle);
    const item = grip?.closest(items);
    return item && item.parentElement === container ? { grip, item } : null;
  };

  container.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const hit = itemOf(event.target);
    if (!hit) return;
    const all = list();
    const from = all.indexOf(hit.item);
    const to = from + (event.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= all.length) return;
    event.preventDefault();
    onStart?.();
    onMove(from, to);
    onEnd?.();
  });

  container.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    const hit = itemOf(event.target);
    if (!hit) return;
    event.preventDefault();
    const { grip, item } = hit;
    const scroller = document.scrollingElement;
    const all = list();
    const from = all.indexOf(item);
    const boxes = all.map((el) => el.getBoundingClientRect());
    const tops = boxes.map((b) => b.top + scroller.scrollTop);
    const heights = boxes.map((b) => b.height);
    const gap = all.length > 1 ? Math.max(0, tops[1] - tops[0] - heights[0]) : 0;
    const shift = heights[from] + gap;
    const startY = event.clientY + scroller.scrollTop;
    let pointerY = event.clientY;
    let to = from;
    let frame = 0;

    const layout = () => {
      const dy = pointerY + scroller.scrollTop - startY;
      item.style.transform = `translateY(${dy}px)`;
      const center = tops[from] + heights[from] / 2 + dy;
      to = from;
      for (let i = 0; i < from; i++) {
        if (center < tops[i] + heights[i] / 2) {
          to = i;
          break;
        }
      }
      for (let i = all.length - 1; i > from && to === from; i--) {
        if (center > tops[i] + heights[i] / 2) to = i;
      }
      all.forEach((el, i) => {
        if (i === from) return;
        const offset = to < from && i >= to && i < from ? shift : to > from && i > from && i <= to ? -shift : 0;
        el.style.transform = offset ? `translateY(${offset}px)` : '';
      });
    };
    // Am oberen/unteren Rand mitscrollen
    const tick = () => {
      const speed = dragScrollSpeed(pointerY);
      if (speed) {
        window.scrollBy(0, speed);
        layout();
      }
      frame = requestAnimationFrame(tick);
    };
    const onPointerMove = (e) => {
      pointerY = e.clientY;
      layout();
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      grip.removeEventListener('pointermove', onPointerMove);
      grip.removeEventListener('pointerup', finish);
      grip.removeEventListener('pointercancel', finish);
      container.classList.remove('sorting-active');
      item.classList.remove('dragging');
      for (const el of all) el.style.transform = '';
      if (to !== from) onMove(from, to);
      onEnd?.();
    };

    onStart?.();
    container.classList.add('sorting-active');
    item.classList.add('dragging');
    try {
      grip.setPointerCapture(event.pointerId);
    } catch {
      // ältere Browser: Ereignisse kommen trotzdem am Griff an
    }
    grip.addEventListener('pointermove', onPointerMove);
    grip.addEventListener('pointerup', finish);
    grip.addEventListener('pointercancel', finish);
    frame = requestAnimationFrame(tick);
  });
}

/**
 * Elemente (z. B. Gewohnheiten) per Griff verschieben – auch in eine andere Liste (Kategorie).
 * Aufbau: container > [data-group] mit Kopf `header` und Liste `list` (ausgeblendet = eingeklappt),
 * darin Elemente `items` mit data-id. Eine Linie zeigt, wo das Element landet; eine eingeklappte
 * Gruppe nimmt es am Ende auf (ihr Kopf wird hervorgehoben).
 * onDrop(id, fromGroup, toGroup, index) – index in der Zielliste ohne das verschobene Element.
 */
export function dragBetween(container, { group, header, list, items, handle, onDrop, onStart, onEnd }) {
  container.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    const grip = event.target.closest?.(handle);
    const item = grip?.closest(items);
    if (!item || !container.contains(item)) return;
    event.preventDefault();
    const scroller = document.scrollingElement;
    const fromGroup = item.closest(group);
    const fromList = [...fromGroup.querySelector(list).querySelectorAll(`:scope > ${items}`)];
    const from = { group: fromGroup.dataset.group, index: fromList.indexOf(item) };

    // Mögliche Ablagestellen (Dokument-Koordinaten), einmal zu Beginn vermessen
    const slots = [];
    for (const g of container.querySelectorAll(group)) {
      const listEl = g.querySelector(list);
      if (listEl && !listEl.hidden) {
        const els = [...listEl.querySelectorAll(`:scope > ${items}`)];
        const box = listEl.getBoundingClientRect();
        els.forEach((el, i) => slots.push({ group: g.dataset.group, index: i, y: el.getBoundingClientRect().top + scroller.scrollTop, box }));
        const last = els.at(-1)?.getBoundingClientRect();
        slots.push({ group: g.dataset.group, index: els.length, y: (last ? last.bottom : box.top) + scroller.scrollTop, box });
      } else {
        const head = g.querySelector(header);
        const r = head.getBoundingClientRect();
        slots.push({ group: g.dataset.group, index: Infinity, y: r.top + r.height / 2 + scroller.scrollTop, head });
      }
    }
    const startY = event.clientY + scroller.scrollTop;
    let pointerY = event.clientY;
    let slot = null;
    let frame = 0;
    const line = document.createElement('div');
    line.className = 'drop-line';
    line.hidden = true;
    document.body.append(line);
    let marked = null;

    const layout = () => {
      const y = pointerY + scroller.scrollTop;
      item.style.transform = `translateY(${y - startY}px)`;
      slot = slots.reduce((best, s) => (Math.abs(s.y - y) < Math.abs(best.y - y) ? s : best), slots[0]);
      const noop = slot.group === from.group && (slot.index === from.index || slot.index === from.index + 1);
      if (marked && marked !== slot.head) marked.classList.remove('drop-target');
      marked = null;
      if (slot.head) {
        line.hidden = true;
        slot.head.classList.add('drop-target');
        marked = slot.head;
      } else {
        line.hidden = noop;
        line.style.top = `${slot.y - scroller.scrollTop - 1}px`;
        line.style.left = `${slot.box.left + 12}px`;
        line.style.width = `${slot.box.width - 24}px`;
        line.style.setProperty('--c', getComputedStyle(container.querySelector(`${group}[data-group="${slot.group}"]`)).getPropertyValue('--c'));
      }
    };
    const tick = () => {
      const speed = dragScrollSpeed(pointerY);
      if (speed) {
        window.scrollBy(0, speed);
        layout();
      }
      frame = requestAnimationFrame(tick);
    };
    const onPointerMove = (e) => {
      pointerY = e.clientY;
      layout();
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      grip.removeEventListener('pointermove', onPointerMove);
      grip.removeEventListener('pointerup', finish);
      grip.removeEventListener('pointercancel', finish);
      line.remove();
      marked?.classList.remove('drop-target');
      item.classList.remove('dragging');
      container.classList.remove('dragging-between');
      item.style.transform = '';
      if (slot && !(slot.group === from.group && (slot.index === from.index || slot.index === from.index + 1))) {
        let index = slot.index;
        if (slot.group === from.group && index > from.index) index -= 1;
        onDrop(item.dataset.id, from.group, slot.group, index);
      }
      onEnd?.();
    };

    onStart?.();
    container.classList.add('dragging-between');
    item.classList.add('dragging');
    try {
      grip.setPointerCapture(event.pointerId);
    } catch {
      // ältere Browser
    }
    grip.addEventListener('pointermove', onPointerMove);
    grip.addEventListener('pointerup', finish);
    grip.addEventListener('pointercancel', finish);
    layout();
    frame = requestAnimationFrame(tick);
  });
}
