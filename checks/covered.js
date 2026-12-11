// No pointing through what lies over the scape (0.2.1). A mouse on a panel, a host's control in the
// stage, a dialog or a popover that lies over the scape points at nothing; where nothing lies over
// it, a mouse points as ever, from inside the triangle and from its reach.
//
// It makes a scape of its own, of an invented series, in a box fixed to the window, lays elements over
// and beside it as a host would, and moves a mouse of its own: at each point it asks the page what is
// on top there (elementFromPoint) and sends that element the pointermove a real mouse would. The
// scape's `tip` and `tiphide` events say whether it points. Its frames run on a clock of the check's
// own (as checks/at-once.js's do), so a hidden browser measures the same. Then the same scape in a
// shadow root, where the window is told only of the root's host.
//
// Run it in the demo, in a window at least 760 by 680 CSS pixels, with the mouse kept still:
//
//   1. npm run dev
//   2. in the demo's console: await (await import('/checks/covered.js')).check()
//
// It returns { ok, failed, rows }: a row for each point, with what the mouse was on (`on`), the
// stretch pointed at (`pointed`) and whether there should be one (`want`). The rows marked `fixed`
// are the ones 0.2.1 changed: against an earlier copy of src (checks/old-new.js says how to make
// one) they fail, and the others pass: check({ src: 'checks/out/old/src' }).

// (as a string: Vite rewrites new URL(.., import.meta.url) as an asset)
const BASE = import.meta.url.replace(/checks\/covered\.js.*$/, '');

/** The page's frames and clock, taken over: `step()` moves the clock a frame on and runs the frame. */
function takeOver() {
  let now = performance.now();
  let id = 0;
  const queue = [];
  const raf = window.requestAnimationFrame;
  const caf = window.cancelAnimationFrame;
  window.requestAnimationFrame = (f) => (queue.push([--id, f]), id);
  window.cancelAnimationFrame = (i) => {
    const k = queue.findIndex(([j]) => j === i);
    if (k >= 0) queue.splice(k, 1);
    else if (i > 0) caf(i);
  };
  Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
  return {
    step(ms = 1000 / 60) {
      now += ms;
      for (const [, f] of queue.splice(0)) f(now);
    },
    restore() {
      window.requestAnimationFrame = raf;
      window.cancelAnimationFrame = caf;
      delete performance.now;
      for (const [, f] of queue.splice(0)) raf(f);
    },
  };
}

/** An invented series: smooth places with a little noise. */
function invented(name, seed, first = 1941, last = 2025) {
  const n = last - first + 1;
  const noise = (i, k) => {
    const x = Math.sin((i + 1) * 12.9898 + (k + 1) * 78.233 + seed * 3.7) * 43758.5453;
    return x - Math.floor(x);
  };
  return { name, first, last, place: (i, k) => Math.min(1, Math.max(0, 0.5 + 0.42 * Math.sin(i / 9 + seed) * (1 - k / n) + 0.06 * noise(i, k))) };
}

const WIDTH = 520; // the scape's, in CSS pixels
const ROOM = 80; // the box's room around it, wider than the triangle's reach: the mouse stays on the check's own elements

/** An element of the check's, laid at a box of the window. */
function laid(tag, name, [left, top, width, height], css = '') {
  const el = document.createElement(tag);
  el.dataset.check = name;
  el.style.cssText = `position:fixed;inset:auto;margin:0;padding:0;border:1px solid;box-sizing:border-box;left:${left}px;top:${top}px;width:${width}px;height:${height}px;z-index:5;background:Canvas;color:CanvasText;font:12px system-ui;${css}`;
  el.textContent = name;
  return el;
}

/** What an element is, in a row. */
const named = (t) => (t ? (t.dataset?.check ?? `${t.tagName.toLowerCase()}${typeof t.className === 'string' && t.className ? `.${t.className.split(' ').pop()}` : ''}`) : 'nothing');

/** The element on top at a point, inside shadow roots too. */
function topAt(x, y) {
  let t = document.elementFromPoint(x, y);
  for (let inner; t?.shadowRoot && (inner = t.shadowRoot.elementFromPoint(x, y)) && inner !== t && t.shadowRoot.contains(inner); ) t = inner;
  return t;
}

export async function check(options = {}) {
  const o = { src: 'src', ...options };
  if (innerWidth < WIDTH + 2 * ROOM + 80 || innerHeight < 680) throw new Error(`The window is ${innerWidth} by ${innerHeight}: the check needs 760 by 680.`);
  const pkg = await import(/* @vite-ignore */ `${BASE}${o.src}/index.ts`);
  const css = `${BASE}src/style.css`;
  if (!document.querySelector('link[href$="src/style.css"]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: css });
    document.head.append(link);
    await new Promise((r) => ((link.onload = r), (link.onerror = r)));
  }
  // The box: fixed to the window over the page, with room around the scape, so that every point of the
  // check is on the check's own elements whatever the page under it holds.
  const box = document.createElement('div');
  box.dataset.check = 'the box around the scape';
  box.style.cssText = `position:fixed;left:40px;top:10px;padding:10px ${ROOM}px 60px;z-index:1000;background:Canvas;color:CanvasText`;
  const host = document.createElement('div');
  host.style.width = `${WIDTH}px`;
  box.append(host);
  document.body.append(box);

  const clock = takeOver();
  const one = invented('Harbour Ironworks', 1);
  const renamed = { ...one, name: 'Lighthouse Assemblers' };
  const rows = [];
  const extras = [];
  let scape;
  let tip = null;

  /** Frames until nothing moves. */
  const rest = () => {
    for (let i = 0; i < 600 && (scape.busy || i < 3); i++) clock.step();
  };
  /** The mouse moved to a point: the element on top there is sent the move. */
  const mouse = ([x, y]) => {
    const t = topAt(x, y);
    if (!t) throw new Error(`Nothing at ${x}, ${y}: is the window too small?`);
    t.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', isPrimary: true, bubbles: true, composed: true }));
    return t;
  };
  // (away: the window's far corner, inside its scrollbars)
  const away = () => mouse([document.documentElement.clientWidth - 3, document.documentElement.clientHeight - 3]);
  /** A row: what the mouse is on at a point, what the scape points at, and whether it should. */
  const row = (what, p, want, fixed) => rows.push({ what, on: named(topAt(...p)), pointed: tip, want, ok: (want === 'nothing') === (tip === null), ...(fixed ? { fixed: true } : {}) });
  /** The mouse moved from away to a point, and its row. */
  const at = (what, p, want, fixed = false) => {
    away();
    mouse(p);
    row(what, p, want, fixed);
  };
  /** An element of the check's put on the page (in `parent`), until the check ends or it is taken off. */
  const put = (el, parent = box) => {
    parent.append(el);
    extras.push(el);
    return el;
  };
  const off = (el) => {
    if (el.matches?.(':modal')) el.close();
    el.remove();
  };

  /** A scape made in an element, its tips heard, and the points of its triangle the check uses. */
  const make = async (el) => {
    scape = pkg.createScape(el, one, { fillIn: false, reducedMotion: false });
    scape.on('tip', (e) => (tip = `${e.cell.a}-${e.cell.b}`));
    scape.on('tiphide', () => (tip = null));
    // (the scape's watch on its box answers between tasks: let it, then run its frames)
    await new Promise((r) => setTimeout(r, 50));
    rest();
    const r = scape.triangle.getBoundingClientRect();
    const m = scape.measure();
    const left = r.left + (r.width - m.width) / 2;
    const top = r.top + m.top;
    const right = left + m.width;
    const mid = (left + right) / 2;
    return {
      r,
      top,
      mid,
      inside: [mid, top + 0.3 * m.height],
      farSide: [left + 0.25 * m.width, top + 0.1 * m.height], // in the triangle's left, clear of the panel
      pastSide: [right - 0.25 * m.width + 20, top + 0.5 * m.height], // 20 px right of the right side, in the canvas's box
      beside: [r.right + 15, top + 10], // beside the canvas's box, at the triangle's top right corner
      above: [mid, top - 20], // above the top, in the canvas's box
      under: [mid, top + m.height + 15], // under the foot, past the canvas's box
    };
  };
  /** The panel of a host, open over the triangle's top right: over its middle, past its side, above its top and beside its canvas. */
  const panelOver = (P) => laid('div', 'a panel over the triangle', [P.mid - 60, P.top - 45, P.r.right + 60 - (P.mid - 60), 0.6 * (P.r.bottom - P.top) + 45]);
  const besideBox = (P) => [P.r.right + 5, P.top - 20, 70, 100];

  try {
    let P = await make(host);

    // nothing over the scape: inside the triangle, and from its reach
    at('inside the triangle', P.inside, 'a stretch');
    at("past the triangle's side, in the canvas's box", P.pastSide, 'a stretch');
    at("above the triangle's top", P.above, 'a stretch');
    at("beside the canvas's box, at a top corner", P.beside, 'a stretch');
    at("under the foot, past the canvas's box", P.under, 'a stretch');

    // a panel open over the triangle
    let panel = put(panelOver(P));
    at('on the panel, over the triangle', P.inside, 'nothing', true);
    at("on the panel, past the triangle's side", P.pastSide, 'nothing', true);
    at("on the panel, above the triangle's top", P.above, 'nothing', true);
    at("on the panel, beside the canvas's box", P.beside, 'nothing', true);
    const button = put(laid('button', 'a button of the panel, itself clear of the canvas', [P.r.right + 8, P.top, 44, 20], 'position:fixed'), panel);
    at("on a button of the panel, beside the canvas's box", P.beside, 'nothing', true);
    off(button);
    at('on the triangle, beside the panel', P.farSide, 'a stretch');
    at('under the foot, clear of the panel', P.under, 'a stretch');
    away();
    mouse(P.farSide);
    const before = tip;
    mouse(P.inside);
    rows.push({ what: 'from the triangle onto the panel: the tip goes', on: named(topAt(...P.inside)), before, pointed: tip, want: 'nothing', ok: before !== null && tip === null, fixed: true });
    off(panel);

    // the page beside the scape, and what lets the pointer through
    let el = put(laid('div', 'a panel beside the canvas, clear of it', besideBox(P)));
    at('on a panel beside the canvas, clear of it', P.beside, 'a stretch');
    off(el);
    el = put(laid('div', 'an overlay with pointer-events: none', [P.r.left, P.r.top, P.r.width, P.r.height], 'pointer-events:none;background:none;border:0'));
    at('under an overlay that lets the pointer through', P.inside, 'a stretch');
    off(el);

    // a host's own control in the stage
    el = put(laid('label', "a host's control in the stage", [P.pastSide[0] - 30, P.pastSide[1] - 12, 60, 24]), scape.stage);
    at("on a host's control in the stage, past the triangle's side", P.pastSide, 'nothing', true);
    off(el);

    // the top layer: a modal dialog (its backdrop is the dialog's), and an open popover
    el = put(laid('dialog', 'a modal dialog, in a corner of the window', [2, 2, 30, 6], 'overflow:hidden'), document.body);
    el.showModal();
    at('under a modal dialog, on the triangle', P.inside, 'nothing', true);
    at("under a modal dialog, beside the canvas's box", P.beside, 'nothing', true);
    off(el);
    if (HTMLElement.prototype.showPopover) {
      el = put(laid('div', 'a popover beside the canvas, clear of it', besideBox(P)), document.body);
      el.popover = 'manual';
      el.showPopover();
      at('on an open popover beside the canvas, clear of it', P.beside, 'nothing', true);
      el.hidePopover();
      off(el);
    }

    // a mouse at rest, and a series given: it points into the new series only where it still may
    const given = (what, how, cover, want, fixed = false) => {
      away();
      if (cover === 'before') panel = put(panelOver(P));
      mouse(P.inside);
      if (cover === 'after') panel = put(panelOver(P)); // (a panel opened by a key: no mouse moves)
      how();
      rest();
      row(what, P.inside, want, fixed);
      if (cover) off(panel);
      rest();
    };
    let next = renamed;
    const swap = (animate) => () => {
      scape.setSeries(next, { animate });
      next = next === one ? renamed : one;
    };
    given('at rest on the triangle, a series at once', swap(false), null, 'a stretch');
    given('at rest on the triangle, a series fading in', swap(true), null, 'a stretch');
    given('at rest on the triangle, other periods', () => scape.show(one.first + 10, one.last - 10), null, 'a stretch');
    scape.showAll({ animate: false });
    rest();
    given('at rest on the panel, a series at once', swap(false), 'before', 'nothing', true);
    given('at rest on the panel, a series fading in', swap(true), 'before', 'nothing', true);
    given('at rest on the triangle, a panel opened over it, a series at once', swap(false), 'after', 'nothing', true);
    given('at rest on the triangle, a panel opened over it, a series fading in', swap(true), 'after', 'nothing', true);
    given('at rest on the triangle, a panel opened over it, other periods', () => scape.show(one.first + 10, one.last - 10), 'after', 'nothing', true);

    // the same in a shadow root: the window is told the root's host, never what is inside
    scape.destroy();
    scape = null;
    tip = null;
    const root = host.attachShadow({ mode: 'open' });
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: css });
    const inner = document.createElement('div');
    root.append(link, inner);
    await new Promise((r) => ((link.onload = r), (link.onerror = r)));
    P = await make(inner);
    at('in a shadow root: inside the triangle', P.inside, 'a stretch');
    at("in a shadow root: beside the canvas's box", P.beside, 'a stretch');
    given('in a shadow root: at rest on the triangle, a series at once', swap(false), null, 'a stretch');
    panel = put(panelOver(P), root);
    at('in a shadow root: on a panel in the same root', P.inside, 'nothing', true);
    off(panel);
    panel = put(panelOver(P));
    at('in a shadow root: on a panel of the page outside it', P.inside, 'nothing', true);
    off(panel);
  } finally {
    scape?.destroy();
    for (const el of extras) off(el);
    box.remove();
    clock.restore();
  }
  return { ok: rows.every((r) => r.ok), failed: rows.filter((r) => !r.ok).map((r) => r.what), rows };
}
