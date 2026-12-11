import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byPixels, drawPixels, packColors, packRgba, unpackRgba, type Box, type Geometry } from '../src/pixels.ts';
import { NONE, SHAPES, cellCount, cellIndex, hexagonCorners } from '../src/core.ts';

/** A table of n periods whose every cell has its own byte (by its row and first period), some none. */
function tableOf(n: number, byte: (i: number, k: number) => number): Uint8Array {
  const t = new Uint8Array(cellCount(n));
  for (let k = 0; k < n; k++) for (let i = 0; i + k < n; i++) t[cellIndex(n, i, k)] = byte(i, k);
  return t;
}
/** 255 colours, each its own (byte b: r = b, g = 255 - b, b = 7 × b), and the gap last. */
const COLORS = packColors([...Array.from({ length: 255 }, (_, b) => [b, 255 - b, (7 * b) & 255, 255] as const), [1, 2, 3, 255] as const]);
const colorOf = (byte: number) => COLORS[byte];
const ones = (n: number) => new Float32Array(n).fill(1);

/** The cell (y, k) a point [key, row] is in, by the diamonds' own shape: the one whose diamond holds it. */
function diamondAt(key: number, row: number, a: number, b: number): { y: number; k: number } | null {
  for (let k = Math.max(0, Math.floor(row) - 1); k <= Math.ceil(row) + 1; k++) {
    for (let y = a; y + k < b; y++) {
      // the diamond of (y, k): its middle at key 2y + k + 1, row k; a key and a row from it to each corner
      if (Math.abs(key - (2 * y + k + 1)) + Math.abs(row - k) < 1) return { y, k };
    }
  }
  return null;
}

test('diamonds: each pixel is the stretch whose diamond holds its middle, and none outside the triangle or above its top', () => {
  const n = 23;
  const table = tableOf(n, (i, k) => (i * 7 + k * 3) % 250);
  const g: Geometry = { shape: 'diamonds', dpr: 1.5, x0: 10.3, top: 5.2, cw: 2.9, ch: 2.32, va: 1900, vb: 1900 + n };
  const box: Box = { x: 0, y: 0, width: 120, height: 70 };
  const out = new Uint32Array(box.width * box.height);
  drawPixels(out, box, g, { first: 1900, length: n, table, colors: COLORS, rows: ones(n) });
  let drawn = 0;
  for (let py = 0; py < box.height; py++) {
    for (let px = 0; px < box.width; px++) {
      const x = (px + 0.5) / g.dpr;
      const y = (py + 0.5) / g.dpr;
      const key = 2 * ((x - g.x0) / g.cw + g.va);
      const row = (y - g.top) / g.ch;
      const c = row < 0 ? null : diamondAt(key, row, 1900, 1900 + n);
      const want = c ? colorOf(table[cellIndex(n, c.y - 1900, c.k)]) : 0;
      // (a middle exactly on an edge may go either way: there are none here)
      assert.equal(out[py * box.width + px], want, `pixel ${px}, ${py}`);
      if (c) drawn++;
    }
  }
  assert.ok(drawn > 2000);
});

/** The cell (y, k) a point [key, row] is in, by the hexagons' own corners, or null; on a side, undefined. */
function hexagonHolding(key: number, row: number, a: number, b: number): { y: number; k: number } | null | undefined {
  for (let k = Math.max(0, Math.floor(row) - 1); k <= Math.ceil(row) + 1; k++) {
    for (let y = a; y + k < b; y++) {
      const pts = hexagonCorners(y, k);
      let inside = true;
      for (let j = 0; j < 6; j++) {
        const [x1, y1] = pts[j];
        const [x2, y2] = pts[(j + 1) % 6];
        const cross = (x2 - x1) * (row - y1) - (y2 - y1) * (key - x1);
        if (Math.abs(cross) < 1e-9) return undefined;
        if (cross < 0) inside = false;
      }
      if (inside) return { y, k };
    }
  }
  return null;
}

test('hexagons: each pixel is the stretch whose hexagon holds its middle, and none outside the triangle or above its top', () => {
  const n = 23;
  const table = tableOf(n, (i, k) => (i * 7 + k * 3) % 250);
  const g: Geometry = { shape: 'hexagons', dpr: 1.5, x0: 10.3, top: 5.2, cw: 2.9, ch: 2.32, va: 1900, vb: 1900 + n };
  const box: Box = { x: 0, y: 0, width: 120, height: 70 };
  const out = new Uint32Array(box.width * box.height);
  drawPixels(out, box, g, { first: 1900, length: n, table, colors: COLORS, rows: ones(n) });
  let drawn = 0;
  for (let py = 0; py < box.height; py++) {
    for (let px = 0; px < box.width; px++) {
      const key = 2 * (((px + 0.5) / g.dpr - g.x0) / g.cw + g.va);
      const row = ((py + 0.5) / g.dpr - g.top) / g.ch;
      const c = row < 0 ? null : hexagonHolding(key, row, 1900, 1900 + n);
      if (c === undefined) continue; // (a middle on a side may go either way)
      const want = c ? colorOf(table[cellIndex(n, c.y - 1900, c.k)]) : 0;
      assert.equal(out[py * box.width + px], want, `pixel ${px}, ${py}`);
      if (c) drawn++;
    }
  }
  assert.ok(drawn > 2000);
});

/** Bricks drawn as the shapes draw them: each a rectangle of whole pixels, its edges rounded once. */
function bricksByRects(W: number, H: number, g: Geometry, n: number, table: Uint8Array, first: number): Uint32Array {
  const out = new Uint32Array(W * H);
  const edge = (key: number) => Math.round((g.x0 + (key / 2 - g.va) * g.cw) * g.dpr);
  for (let k = 0; k < Math.ceil(g.vb - g.va) + 1; k++) {
    const y0 = Math.round((g.top + k * g.ch) * g.dpr);
    const y1 = Math.round((g.top + (k + 1) * g.ch) * g.dpr);
    for (let y = Math.floor(g.va); y + k < Math.ceil(g.vb); y++) {
      if (Math.min(y + 1 - g.va, g.vb - (y + k)) <= 0 || y < first || y + k >= first + n) continue;
      const x0 = edge(2 * y + k);
      const x1 = edge(2 * y + k + 2);
      for (let py = Math.max(0, y0); py < Math.min(H, y1); py++)
        for (let px = Math.max(0, x0); px < Math.min(W, x1); px++) out[py * W + px] = colorOf(table[cellIndex(n, y - first, k)]);
    }
  }
  return out;
}

test('bricks: the same pixels as rectangles with rounded edges, at cells wider and narrower than a pixel', () => {
  for (const [n, cw, dpr] of [
    [17, 3.7, 1],
    [40, 0.83, 2],
    [150, 0.41, 1],
    [90, 0.55, 3],
  ]) {
    const table = tableOf(n, (i, k) => (i * 13 + k * 5) % 250);
    const g: Geometry = { shape: 'bricks', dpr, x0: 3.25, top: 2.6, cw, ch: cw * 0.8, va: 0, vb: n };
    const W = Math.ceil((n * cw + 8) * dpr);
    const H = Math.ceil((n * cw * 0.8 + 6) * dpr);
    const out = new Uint32Array(W * H);
    drawPixels(out, { x: 0, y: 0, width: W, height: H }, g, { first: 0, length: n, table, colors: COLORS, rows: ones(n) });
    assert.deepEqual(out, bricksByRects(W, H, g, n, table, 0), `${n} periods, ${cw} wide, dpr ${dpr}`);
  }
});

test('a box: the same pixels as the whole canvas has there', () => {
  const n = 60;
  const table = tableOf(n, (i, k) => (i + 2 * k) % 250);
  for (const shape of SHAPES) {
    const g: Geometry = { shape, dpr: 2, x0: 4, top: 3, cw: 1.1, ch: 0.88, va: 0, vb: n };
    const whole = new Uint32Array(150 * 120);
    drawPixels(whole, { x: 0, y: 0, width: 150, height: 120 }, g, { first: 0, length: n, table, colors: COLORS, rows: ones(n) });
    const box = { x: 31, y: 17, width: 70, height: 50 };
    const part = new Uint32Array(box.width * box.height);
    drawPixels(part, box, g, { first: 0, length: n, table, colors: COLORS, rows: ones(n) });
    for (let py = 0; py < box.height; py++) for (let px = 0; px < box.width; px++) assert.equal(part[py * box.width + px], whole[(py + box.y) * 150 + px + box.x], `${shape} ${px}, ${py}`);
  }
});

test('rows: as strongly as each is drawn, none from the first at 0; a stretch half out of the frame faint; none, the gap colour', () => {
  const n = 30;
  const table = tableOf(n, (i, k) => (k === 2 && i === 4 ? NONE : 100));
  const rows = new Float32Array(n).fill(1);
  rows[3] = 0.5;
  rows[6] = 0; // (and every row after it)
  rows[8] = 1;
  for (const shape of SHAPES) {
    // the camera half a period on: period 0 half out of the frame
    const g: Geometry = { shape, dpr: 1, x0: 0, top: 0, cw: 4, ch: 3.2, va: 0.5, vb: n };
    const W = 130;
    const H = 110;
    const out = new Uint32Array(W * H);
    drawPixels(out, { x: 0, y: 0, width: W, height: H }, g, { first: 0, length: n, table, colors: COLORS, rows });
    const at = (y: number, k: number) => {
      // a pixel in the middle of the stretch (y, k)
      const key = 2 * y + k + 1;
      const px = Math.floor((key / 2 - g.va) * g.cw + g.x0);
      const py = Math.floor((k + (shape === 'diamonds' ? 0 : 0.5)) * g.ch + g.top);
      return unpackRgba(out[py * W + px]);
    };
    assert.deepEqual(at(5, 1), unpackRgba(colorOf(100)), shape);
    assert.equal(at(5, 3)[3], 128, `${shape}: a row drawn at half`);
    assert.equal(at(1, 4)[3], 255, shape);
    assert.equal(at(5, 6)[3], 0, `${shape}: a row at 0`);
    assert.equal(at(5, 8)[3], 0, `${shape}: and after it`);
    assert.equal(at(0, 2)[3], 128, `${shape}: a stretch half out of the frame`);
    assert.deepEqual(at(4, 2), [1, 2, 3, 255], `${shape}: a stretch with none`);
  }
});

test('lines: on the pixels where two stretches of different classes meet, never along the triangle or beside a stretch half out of the frame', () => {
  const n = 40;
  const table = tableOf(n, () => 100);
  // two classes: the stretches that end before period 20, and the rest
  const classes = tableOf(n, (i, k) => (i + k < 20 ? 0 : 1));
  const line = packRgba(9, 9, 9);
  for (const shape of SHAPES) {
    for (const width of [1, 2, 3]) {
      const g: Geometry = { shape, dpr: 1, x0: 2, top: 2, cw: 3, ch: 2.4, va: 0, vb: n };
      const W = 125;
      const H = 104;
      const out = new Uint32Array(W * H);
      drawPixels(out, { x: 0, y: 0, width: W, height: H }, g, { first: 0, length: n, table, colors: COLORS, rows: ones(n) }, { classes, color: line, width });
      // in the grid of first period by last, the line is where the last period is 20: turned, the line from the top at period 20 down to the left side
      let on = 0;
      for (let py = 0; py < H; py++) {
        for (let px = 0; px < W; px++) {
          if (out[py * W + px] !== line) continue;
          on++;
          const key = 2 * ((px + 0.5 - g.x0) / g.cw);
          const row = (py + 0.5 - g.top) / g.ch;
          // where the last period is 20 (diamonds: e = (key + row) / 2; bricks: the bricks' end, (key + row) / 2 rounded to them)
          const e = (key + row) / 2;
          assert.ok(Math.abs(e - 20) <= (shape === 'diamonds' ? 1 : 1.5) + width / g.cw, `${shape} width ${width}: a line pixel at ${px}, ${py} (last period ${e.toFixed(2)})`);
        }
      }
      // as long as the line: about 20 periods' sides, a pixel or more each
      assert.ok(on > 20 * width, `${shape} width ${width}: ${on} pixels`);
    }
  }
  // one class everywhere: no lines, and none along the triangle's edges
  const g: Geometry = { shape: 'diamonds', dpr: 1, x0: 2, top: 2, cw: 3, ch: 2.4, va: 0, vb: n };
  const out = new Uint32Array(125 * 104);
  drawPixels(out, { x: 0, y: 0, width: 125, height: 104 }, g, { first: 0, length: n, table, colors: COLORS, rows: ones(n) }, { classes: tableOf(n, () => 0), color: line, width: 2 });
  assert.equal(out.filter((c) => c === line).length, 0);
  // the camera between periods: the stretches half out of the frame have no line beside them
  const moving: Geometry = { ...g, va: 0.5, vb: 39.5, cw: 125 / 39 };
  drawPixels(out, { x: 0, y: 0, width: 125, height: 104 }, moving, { first: 0, length: n, table, colors: COLORS, rows: ones(n) }, { classes: tableOf(n, (i) => (i === 0 ? 0 : 1)), color: line, width: 1 });
  assert.equal(out.filter((c) => c === line).length, 0);
});

test('lines: as strong as the longer stretch\'s row, over the cells', () => {
  const n = 20;
  const table = tableOf(n, () => 100);
  const classes = tableOf(n, (i) => (i < 10 ? 0 : 1));
  const rows = new Float32Array(n).fill(1);
  for (let k = 5; k < n; k++) rows[k] = 0.25;
  const W = 90;
  const H = 70;
  const out = new Uint32Array(W * H);
  const g: Geometry = { shape: 'bricks', dpr: 1, x0: 0, top: 0, cw: 4, ch: 3, va: 0, vb: n };
  drawPixels(out, { x: 0, y: 0, width: W, height: H }, g, { first: 0, length: n, table, colors: COLORS, rows }, { classes, color: packRgba(0, 0, 0), width: 1 });
  // the side between the bricks from period 9 and 10 in row 0: a line in full; in row 8, at a quarter over a quarter-strong cell
  const sideAt = (k: number) => {
    const x = Math.round((2 * 9 + k + 2) / 2 * g.cw) - 1;
    return unpackRgba(out[Math.floor((k + 0.5) * g.ch) * W + x]);
  };
  assert.deepEqual(sideAt(0), [0, 0, 0, 255]);
  const [r, , , a] = sideAt(8);
  const [cr] = unpackRgba(colorOf(100));
  const under = 0.25 * (1 - 0.25);
  assert.equal(a, Math.round((0.25 + under) * 255));
  assert.equal(r, Math.round((cr * under) / (0.25 + under)));
});

test('packColors: each byte its colour, NONE the last', () => {
  const c = packColors([
    [1, 2, 3, 255],
    [4, 5, 6, 255],
    [7, 8, 9, 128],
  ]);
  assert.deepEqual(unpackRgba(c[0]), [1, 2, 3, 255]);
  assert.deepEqual(unpackRgba(c[1]), [4, 5, 6, 255]);
  assert.deepEqual(unpackRgba(c[NONE]), [7, 8, 9, 128]);
  assert.equal(c[2], 0);
});

test('byPixels: under 2 CSS pixels for diamonds and 4 for bricks and hexagons, or the host\'s width', () => {
  assert.equal(byPixels(3.99, 'hexagons'), true);
  assert.equal(byPixels(4, 'hexagons'), false);
  assert.equal(byPixels(5, 'hexagons', { diamonds: 6 }), false); // (a width for one shape leaves the others theirs)
  assert.equal(byPixels(1.99, 'diamonds'), true);
  assert.equal(byPixels(2, 'diamonds'), false);
  assert.equal(byPixels(3.9, 'bricks'), true);
  assert.equal(byPixels(4, 'bricks'), false);
  assert.equal(byPixels(1, 'diamonds', 0), false);
  assert.equal(byPixels(100, 'bricks', Infinity), true);
  assert.equal(byPixels(3, 'diamonds', { bricks: 1 }), false);
  assert.equal(byPixels(3, 'bricks', { bricks: 1 }), false);
  assert.equal(byPixels(3, 'diamonds', { diamonds: 5 }), true);
});

test('periods numbered below 0: the same picture as numbered from 0', () => {
  const n = 25;
  const table = tableOf(n, (i, k) => (i * 3 + k * 11) % 250);
  for (const shape of SHAPES) {
    const pics = [0, -1, -12].map((first) => {
      const g: Geometry = { shape, dpr: 1.5, x0: 1.25, top: 1.5, cw: 2.6, ch: 2.08, va: first, vb: first + n };
      const out = new Uint32Array(110 * 90);
      drawPixels(out, { x: 0, y: 0, width: 110, height: 90 }, g, { first, length: n, table, colors: COLORS, rows: ones(n) });
      return out;
    });
    assert.deepEqual(pics[1], pics[0], `${shape}, from -1`);
    assert.deepEqual(pics[2], pics[0], `${shape}, from -12`);
  }
});
