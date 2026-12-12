// The scape's own tooltip, for a host without one of its own: a box at the end of the page with the
// host's words for a stretch, placed where the scape's `tip` events say (beside the pointer, or over
// a finger). Given to the scape as its `tip` option, which shows, hides and destroys it.
//
// Its own module (since 0.3.0, when it was built into the scape): a host that places its own tooltip
// from the events doesn't import it, and its bundle doesn't carry it. Its CSS is in style.css
// (.elnascape-tip), and it takes the same custom properties as the scape.

import type { MarkShape } from './core.ts';
import { make } from './dom.ts';
import type { Cell, Tip, Via } from './scape.ts';

/** What the tooltip says about a stretch: a title, a line under it, and lines with a dot (a mark's, or `mark`'s shape). */
export type TipContent = { title: string; text?: string; lines?: readonly string[] };

const SVG = 'http://www.w3.org/2000/svg';
/** A host's shape for its marks as a small picture before a line's words: its rim, then itself, as the scape draws it. */
function pictureOf(s: MarkShape): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'elnascape-tip__mark');
  svg.setAttribute('viewBox', `0 0 ${s.box} ${s.foot}`);
  svg.setAttribute('aria-hidden', 'true');
  const width = s.width ?? 1;
  const path = (d: string, cls: string, stroke: number, filled: boolean) => {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    if (cls) p.setAttribute('class', cls);
    p.setAttribute('stroke-width', String(stroke));
    if (!filled && !cls) p.setAttribute('fill', 'none');
    svg.append(p);
  };
  const rim = s.foot / 7; // (a pixel either side at the size of the words)
  if (s.line) path(s.line, 'elnascape-tip__rim', width + rim, false);
  if (s.fill) path(s.fill, 'elnascape-tip__rim', rim, false);
  if (s.line) path(s.line, '', width, false);
  if (s.fill) path(s.fill, '', 0, true);
  return svg;
}

/**
 * A tooltip with the host's words for a stretch (null for none there), for createScape's `tip` option:
 * `createScape(el, series, { tip: createTip((cell) => ({ title: ... })) })`. `hint`: a first tap, which a
 * second opens. `mark`: the host's own shape for its marks (the scape's `marks.shape`), in the dot's
 * place before each of `lines`.
 */
export function createTip(words: (cell: Cell, via: Via, hint?: 'tap') => TipContent | null, options: { mark?: MarkShape } = {}): Tip {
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
        span.append(options.mark ? pictureOf(options.mark) : make('i', 'elnascape-tip__dot'), document.createTextNode(line));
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
        if (top + r.height > window.innerHeight - 8) top = (e.above ?? e.y) - r.height - pad;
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
