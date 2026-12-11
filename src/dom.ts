// What a canvas cannot read from CSS by itself: a colour or a font as the page styles it. Each is read
// through a hidden element that CSS styles like any other (so `currentColor`, system colours,
// color-mix() and custom properties all work), and handed to the canvas resolved. And the scape's way
// of making its elements.

/** An element of the scape's: its classes, its attributes, hidden or not. */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}, hidden = false): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = cls;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (hidden) el.hidden = true;
  return el;
}

/** A canvas's text style: the CSS font shorthand and the colour. */
export type TextStyle = { font: string; color: string };

/**
 * The colour `value` (any CSS colour, or var(...)) resolves to inside `context`, as the canvas can take
 * it. In forced colours too: the probe is never repainted in the system's text colour
 * (forced-color-adjust: none), so it reads what CSS says, system colours included (style.css gives
 * the scape's colours system colours there).
 */
export function resolveColor(context: Element, value: string, fallback: string): string {
  const probe = document.createElement('span');
  probe.hidden = true;
  probe.setAttribute('aria-hidden', 'true');
  probe.style.setProperty('forced-color-adjust', 'none');
  probe.style.color = value;
  const host = context instanceof HTMLCanvasElement ? (context.parentElement ?? document.body) : context;
  host.append(probe);
  const c = probe.style.color ? getComputedStyle(probe).color : '';
  probe.remove();
  return c || fallback;
}

/** Whether the browser forces the reader's own colours on the page (Windows' high contrast, say). */
export const forcedColors = (): MediaQueryList => window.matchMedia('(forced-colors: active)');

/** The text style an element has (a hidden label that CSS styles), for drawing labels on a canvas. */
export function textStyleOf(el: Element): TextStyle {
  const s = getComputedStyle(el);
  return { font: `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`, color: s.color };
}

let scratch: CanvasRenderingContext2D | null = null;

/**
 * A CSS colour as [r, g, b, a] in 0 to 255, as a canvas draws it (for pixels drawn one by one,
 * pixels.ts): read from the canvas's own words for it (#rrggbb, rgba(...)), else from a pixel filled
 * in it. Transparent where it is no colour.
 */
export function rgbaOf(color: string): [number, number, number, number] {
  scratch ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!scratch) return [0, 0, 0, 0];
  scratch.fillStyle = '#00000000';
  scratch.fillStyle = color;
  const said = String(scratch.fillStyle);
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(said);
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 255];
  const fn = /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/.exec(said);
  if (fn) return [+fn[1], +fn[2], +fn[3], fn[4] === undefined ? 255 : Math.round(+fn[4] * 255)];
  scratch.clearRect(0, 0, 1, 1);
  scratch.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = scratch.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a];
}
/** A CSS colour's relative luminance (0 black to 1 white), or null where it is transparent or unreadable. */
export function luminance(color: string): number | null {
  scratch ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!scratch) return null;
  scratch.clearRect(0, 0, 1, 1);
  scratch.fillStyle = '#000';
  scratch.fillStyle = color;
  scratch.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = scratch.getImageData(0, 0, 1, 1).data;
  if (a < 128) return null;
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
