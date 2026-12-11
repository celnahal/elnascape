// The scape's own tooltip, for a host without one of its own: a box at the end of the page with the
// host's words for a stretch, placed where the scape's `tip` events say (beside the pointer, or over
// a finger). Given to the scape as its `tip` option, which shows, hides and destroys it.
//
// Its own module (since 0.3.0, when it was built into the scape): a host that places its own tooltip
// from the events doesn't import it, and its bundle doesn't carry it. Its CSS is in style.css
// (.elnascape-tip), and it takes the same custom properties as the scape.

import { make } from './dom.ts';
import type { Cell, Tip, Via } from './scape.ts';

/** What the tooltip says about a stretch: a title, a line under it, and lines with a dot (a mark's). */
export type TipContent = { title: string; text?: string; lines?: readonly string[] };

/**
 * A tooltip with the host's words for a stretch (null for none there), for createScape's `tip` option:
 * `createScape(el, series, { tip: createTip((cell) => ({ title: ... })) })`. `hint`: a first tap, which a
 * second opens.
 */
export function createTip(words: (cell: Cell, via: Via, hint?: 'tap') => TipContent | null): Tip {
  let el: HTMLElement | null = null;
  let timer = 0;
  function hide(delay: number): void {
    if (!el) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (el) delete el.dataset.on;
    }, delay);
  }
  return {
    show(e) {
      const said = words(e.cell, e.via, e.hint);
      if (!said) return hide(0);
      if (!el) {
        el = make('div', 'elnascape elnascape-tip', { role: 'presentation' });
        document.body.append(el);
      }
      const t = el;
      window.clearTimeout(timer);
      const strong = document.createElement('strong');
      strong.textContent = said.title;
      t.replaceChildren(strong);
      if (said.text) t.append(document.createTextNode(said.text));
      for (const line of said.lines ?? []) {
        const span = make('span', 'elnascape-tip__line');
        span.append(make('i', 'elnascape-tip__dot'), document.createTextNode(line));
        t.append(span);
      }
      t.hidden = false;
      t.dataset.on = '';
      const r = t.getBoundingClientRect();
      const pad = e.gap;
      let left = e.x + pad;
      let top = e.y + pad;
      if (e.around) {
        const box = e.around;
        left = Math.min(e.x - r.width / 2, window.innerWidth - r.width - 8);
        top = box.top - r.height - pad;
        if (top < 8) {
          const middle = Math.max(8, (box.top + box.bottom) / 2 - r.height / 2);
          if (box.right + pad + r.width <= window.innerWidth - 8) [left, top] = [box.right + pad, middle];
          else if (box.left - pad - r.width >= 8) [left, top] = [box.left - pad - r.width, middle];
        }
      } else {
        if (left + r.width > window.innerWidth - 8) left = e.x - r.width - pad;
        if (top + r.height > window.innerHeight - 8) top = e.y - r.height - pad;
      }
      t.style.left = `${Math.max(8, left)}px`;
      t.style.top = `${Math.max(8, top)}px`;
    },
    hide,
    destroy() {
      window.clearTimeout(timer);
      el?.remove();
      el = null;
    },
  };
}
