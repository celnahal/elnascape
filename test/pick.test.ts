import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickCell, type PickCell, type PickFrame } from '../src/pick.ts';
import { SHAPES, hexagonAt, type Shape } from '../src/core.ts';

// 112 periods, 1914 to 2025, at 5 pixels a period: a century-old series on a laptop
const frame = (shape: Shape, a = 1914, b = 2025): PickFrame => ({ x0: 60, top: 56, cw: 5, ch: 4, va: a, a, b, shape });

/** The scape's hit test before 0.4.0 (and hexagons' own, core's): only a point inside the triangle picks a stretch. */
function strict(f: PickFrame, px: number, py: number): PickCell | null {
  if (f.shape === 'hexagons') {
    const c = hexagonAt((px - f.x0) / f.cw + f.va, (py - f.top) / f.ch);
    if (!c || c.y < f.a || c.y + c.k > f.b) return null;
    return c;
  }
  if (f.shape === 'diamonds') {
    const u = (px - f.x0) / f.cw + f.va;
    const r = (py - f.top) / f.ch;
    if (r < 0) return null;
    const y = Math.floor(u - r / 2);
    const k = Math.floor(u + r / 2) - y;
    if (k < 0 || y < f.a || y + k > f.b) return null;
    return { y, k };
  }
  const k = Math.floor((py - f.top) / f.ch);
  if (k < 0) return null;
  const y = Math.floor((px - f.x0) / f.cw + f.va - k / 2);
  if (y < f.a || y + k > f.b) return null;
  return { y, k };
}

for (const shape of SHAPES) {
  const f = frame(shape);
  const W = 112 * 5;
  const H = 112 * 4;

  test(`${shape}: with no reach and no holding, the same as before`, () => {
    // (off the cells' borders by odd amounts: exactly on one, rounding decides either way)
    for (let py = f.top - 20.0291; py < f.top + H + 20; py += 0.7) {
      for (let px = f.x0 - 20.0137; px < f.x0 + W + 20; px += 0.9) {
        assert.deepEqual(pickCell(f, px, py, null, 0, 0), strict(f, px, py), `at ${px}, ${py}`);
      }
    }
  });

  test(`${shape}: inside, the stretch under the point, whatever the reach`, () => {
    for (let py = f.top + 0.5; py < f.top + H; py += 3.1) {
      for (let px = f.x0; px < f.x0 + W; px += 2.3) {
        const s = strict(f, px, py);
        if (s) assert.deepEqual(pickCell(f, px, py, null, 40, 0), s);
      }
    }
  });

  test(`${shape}: over the top, the single period under the point`, () => {
    for (const above of [1, 10, 39]) {
      for (let y = 1914; y <= 2025; y++) {
        const px = f.x0 + (y - 1914 + 0.5) * f.cw;
        assert.deepEqual(pickCell(f, px, f.top - above, null, 40, 0), { y, k: 0 });
      }
    }
    // past the top's ends, the first and the last period
    assert.deepEqual(pickCell(f, f.x0 - 10, f.top - 10, null, 40, 0), { y: 1914, k: 0 });
    assert.deepEqual(pickCell(f, f.x0 + W + 10, f.top - 10, null, 40, 0), { y: 2025, k: 0 });
  });

  test(`${shape}: beside a side, the stretch on that side at the point's height`, () => {
    for (let k = 0; k <= 111; k++) {
      const py = f.top + (k + 0.5) * f.ch;
      // (half way down a row: the diamonds' side half a row in; bricks' and hexagons' upright)
      const left = f.x0 + ((shape === 'diamonds' ? k + 0.5 : k) / 2) * f.cw;
      const right = f.x0 + W - ((shape === 'diamonds' ? k + 0.5 : k) / 2) * f.cw;
      for (const out of [1, 15, 39]) {
        // from the first period on the left, to the last on the right
        assert.deepEqual(pickCell(f, left - out, py, null, 40, 0), { y: 1914, k }, `left of row ${k}`);
        assert.deepEqual(pickCell(f, right + out, py, null, 40, 0), { y: 2025 - k, k }, `right of row ${k}`);
      }
    }
  });

  test(`${shape}: under the foot, the periods shown`, () => {
    for (const [dx, below] of [
      [0, 0.5],
      [0, 39],
      [-2, 20],
      [2, 20],
      [-30, 0.5],
      [30, 20],
    ]) {
      assert.deepEqual(pickCell(f, f.x0 + W / 2 + dx, f.top + H + below, null, 40, 0), { y: 1914, k: 111 }, `${dx}, ${below}`);
    }
  });

  test(`${shape}: past the reach, nothing`, () => {
    assert.equal(pickCell(f, f.x0 + W / 2, f.top - 41, null, 40, 0), null);
    assert.equal(pickCell(f, f.x0 + W / 2, f.top + H + 41, null, 40, 0), null);
    assert.equal(pickCell(f, f.x0 - 41, f.top + 2, null, 40, 0), null);
    assert.equal(pickCell(f, f.x0 - 30, f.top - 30, null, 40, 0), null); // a corner: 42 px away
    assert.ok(pickCell(f, f.x0 - 28, f.top - 28, null, 40, 0)); // 39.6
  });

  test(`${shape}: the stretch pointed at keeps the point a little past its border`, () => {
    // along the top row, the period 1950 held: 2 pixels into the next stays, 3 doesn't (5 px cells: at most 2.25)
    const held = { y: 1950, k: 0 };
    const edge = f.x0 + (1950 - 1914 + 1) * f.cw;
    const py = f.top - 10;
    assert.deepEqual(pickCell(f, edge + 2, py, held, 40, 3), held);
    assert.deepEqual(pickCell(f, edge + 3, py, held, 40, 3), { y: 1951, k: 0 });
    assert.deepEqual(pickCell(f, edge + 2, py, null, 40, 3), { y: 1951, k: 0 });
    // no holding without `hold`, nor for a stretch no longer shown, nor past the reach
    assert.deepEqual(pickCell(f, edge + 1, py, held, 40, 0), { y: 1951, k: 0 });
    const zoomed = { ...f, a: 1960, va: 1960 };
    assert.equal(pickCell(zoomed, zoomed.x0 + 1, zoomed.top + 1, held, 40, 3)?.y, 1960);
    assert.equal(pickCell(f, edge + 1, f.top - 41, held, 40, 3), null);
  });
}

test('a single period shown: its one cell, from all around', () => {
  for (const shape of SHAPES) {
    const f: PickFrame = { x0: 100, top: 50, cw: 400, ch: 320, va: 1990, a: 1990, b: 1990, shape };
    // a side at the height 150: straight down for bricks and hexagons (above their lower corners), slanting in for diamonds
    const side = shape === 'diamonds' ? (100 / 320 / 2) * 400 : 0;
    for (const [px, py] of [
      [300, 30],
      [100 + side - 10, 150],
      [500 - side + 10, 150],
      [300, 380],
      [300, 200],
    ]) {
      assert.deepEqual(pickCell(f, px, py, null, 40, 3), { y: 1990, k: 0 }, `${shape} ${px},${py}`);
    }
  }
});

test('nothing drawn, nothing picked', () => {
  assert.equal(pickCell({ x0: 0, top: 50, cw: 0, ch: 0, va: 0, a: 0, b: 9, shape: 'bricks' }, 0, 60, null, 40, 3), null);
  assert.equal(pickCell({ x0: 0, top: 50, cw: NaN, ch: NaN, va: 0, a: 0, b: 9, shape: 'diamonds' }, 0, 60, null, 40, 3), null);
});

for (const shape of SHAPES) {
  test(`${shape}: cut at a depth, the last row shown is the foot`, () => {
    const depth = 20;
    const f = { ...frame(shape), rows: depth };
    const whole = frame(shape);
    const foot = f.top + depth * f.ch;
    for (let py = f.top - 20.0291; py < foot + 60; py += 0.7) {
      for (let px = f.x0 - 20.0137; px < f.x0 + 112 * 5 + 20; px += 0.9) {
        const c = pickCell(f, px, py, null, 40, 0);
        if (c) assert.ok(c.k < depth, `${px}, ${py}: ${c.k + 1} periods, under the cut`);
        // well above the cut, as if there were none
        if (py < f.top + (depth - 2) * f.ch) assert.deepEqual(c, pickCell(whole, px, py, null, 40, 0), `at ${px}, ${py}`);
      }
    }
    // under the cut, within reach: the last row's stretch over the point; out of reach, none
    const mid = f.x0 + 56 * 5;
    const under = pickCell(f, mid, foot + 10, null, 40, 0);
    assert.equal(under?.k, depth - 1);
    assert.ok(Math.abs(f.x0 + (under!.y - f.va + under!.k / 2 + 0.5) * f.cw - mid) <= f.cw, 'the stretch over the point');
    assert.equal(pickCell(f, mid, foot + 41, null, 40, 0), null);
    // a stretch held under the cut holds nothing
    assert.notEqual(pickCell(f, mid, foot - 1, { y: 1960, k: depth }, 40, 3)?.k, depth);
  });
}

test('hexagons: a hexagon holds the point a little past its slanted sides, and not past its corners', () => {
  const f = frame('hexagons');
  // the stretch of 3 periods from 1950, row 2: its top at row 2 - 1/3, upper corners at row 2
  const held = { y: 1950, k: 2 };
  const left = f.x0 + (1950 - 1914 + 1) * f.cw; // (2y + k = its left side, in half-periods: 1950 + 1 periods in)
  const mid = left + f.cw / 2;
  const tip = f.top + (2 - 1 / 3) * f.ch;
  // just above its top, within the hold: still it; without a hold, the stretch above
  assert.deepEqual(pickCell(f, mid, tip - 1, held, 40, 3), held);
  assert.notDeepEqual(pickCell(f, mid, tip - 1, null, 40, 0), held);
  // well above its top, past the hold: not it
  assert.notDeepEqual(pickCell(f, mid, tip - 3.5, held, 40, 3), held);
});

test('hexagons: inside a hexagon, at its corners and its middle, that stretch', () => {
  const f = frame('hexagons');
  for (const [y, k] of [
    [1950, 0],
    [1950, 5],
    [1914, 40],
    [1990, 35],
  ]) {
    const x = f.x0 + (y - 1914 + k / 2) * f.cw; // its left side
    const t = f.top + k * f.ch; // its upper corners
    for (const [dx, dy] of [
      [0.5, 0.5], // its middle
      [0.05, 0.05], // just inside its upper left corner
      [0.95, 0.6], // just inside its lower right corner
      [0.5, 0.99], // just above its bottom
      [0.5, k ? -0.3 : 0.01], // just under its top (cut off in the top row)
    ]) {
      assert.deepEqual(pickCell(f, x + dx * f.cw, t + dy * f.ch, null, 40, 0), { y, k }, `${y}, ${k}: ${dx}, ${dy}`);
    }
  }
});
