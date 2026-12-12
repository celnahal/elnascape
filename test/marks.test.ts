import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comeUp, labelStrength, liftOf, middleOf, restHeight, standAtRest, standPointed, type EdgeFrame, type Standing } from '../src/marks.ts';
import { bandAbove, FUNNEL, LABELS, MARK_LIFT, MARKS, markSizes, NEAR_SHARE } from '../src/core.ts';

const SIZES = markSizes();
const RATIO = 16 / 15;
const N = 120;
const FIRST = 1906;

/** An edge of N periods, `width` wide, with `margin` of the canvas beside it. */
const edge = (width: number, margin = 0, n = N): EdgeFrame => ({ x0: margin, width, cw: width / n, va: FIRST, left: 1, right: width + 2 * margin - 1, ratio: RATIO });
/** Marked periods, invented: some alone, five in a row in the middle, and at both ends of the series. */
const FIVE = [1950, 1951, 1952, 1953, 1954];
const MARKED = [FIRST, 1923, 1927, 1928, 1936, 1938, 1939, 1943, 1947, ...FIVE, 1956, 1958, 1961, 1962, 1977, 1978, 1996, 2000, 2009, 2024, 2025];

const left = (m: Standing, f: EdgeFrame) => m.x - (m.h * f.ratio) / 2;
const right = (m: Standing, f: EdgeFrame) => m.x + (m.h * f.ratio) / 2;
const near = (f: EdgeFrame) => Math.min(SIZES.near, NEAR_SHARE * f.width);
const E = 1e-6;
/** A laptop's and a phone's, whose triangle goes from side to side of its canvas; and marks few enough for each that there is room for all of them to come up. */
const EDGES: [string, EdgeFrame, number[]][] = [
  ['a laptop', edge(860, 60), MARKED.filter((p) => p > 1920 && p < 2010)],
  ['a phone', edge(343), [1932, ...FIVE, 1978, 1990]],
];

test('at rest: over its own period, as tall as a period is wide, within the bounds', () => {
  assert.equal(restHeight(2.7, SIZES), MARKS.least);
  assert.equal(restHeight(12, SIZES), 12);
  assert.equal(restHeight(90, SIZES), MARKS.most);
  const f = edge(860, 60);
  for (const m of standAtRest(MARKED, f, SIZES)) {
    assert.equal(m.x, middleOf(f, m.period));
    assert.equal(m.h, MARKS.least);
  }
});

for (const [name, f, some] of EDGES) {
  const all = Array.from({ length: N }, (_, i) => FIRST + i);

  test(`${name}: no mark past the canvas's sides, at rest or wherever one points`, () => {
    for (const at of [standAtRest(MARKED, f, SIZES), ...all.map((p) => standPointed(MARKED, f, SIZES, p))]) {
      assert.deepEqual(at.map((m) => m.period), MARKED);
      for (const m of at) assert.ok(left(m, f) >= f.left - E && right(m, f) <= f.right + E, `${m.period} at ${m.x}, ${m.h} tall`);
    }
  });

  test(`${name}: the period pointed at, marked: its mark in full, over the period`, () => {
    for (const p of MARKED) {
      const m = standPointed(MARKED, f, SIZES, p).find((x) => x.period === p)!;
      assert.equal(m.h, MARKS.grown);
      assert.ok(left(m, f) <= m.own + E && right(m, f) >= m.own - E, `${p}`);
      // in its own place exactly, where the canvas's side is far enough
      if (m.own > 15 && m.own < f.right - 15) assert.equal(m.x, m.own);
    }
  });

  test(`${name}: the period pointed at, not marked: nothing stands over it`, () => {
    for (const p of all.filter((x) => !MARKED.includes(x))) {
      const x = middleOf(f, p);
      // (but at the very ends, where the next one's mark has no room to go)
      if (x < 12 || x > f.right - 12) continue;
      for (const m of standPointed(MARKED, f, SIZES, p)) assert.ok(left(m, f) >= x - E || right(m, f) <= x + E, `${m.period} over ${p}`);
    }
  });

  test(`${name}: in the same order, whatever the room`, () => {
    for (const p of all) {
      const at = standPointed(MARKED, f, SIZES, p);
      // (the one pointed at, too near the canvas's side to stand over its middle, may be in front of those by it)
      const others = at.filter((m) => m.period !== p || (m.own > 15 && m.own < f.right - 15));
      for (let i = 1; i < others.length; i++) assert.ok(others[i].x >= others[i - 1].x - E, `${others[i - 1].period}, ${others[i].period} at ${p}`);
    }
  });

  test(`${name}: clear of one another near the period pointed at`, () => {
    let checked = 0;
    for (const p of all) {
      // however little room there is: the next on either side clear of the one pointed at, or of the period
      const full = standPointed(MARKED, f, SIZES, p);
      const c = middleOf(f, p);
      if (c > 60 && c < f.right - 60) {
        const own = full.find((m) => m.period === p);
        const half = own ? (own.h * f.ratio) / 2 : 0;
        for (const m of full) if (m !== own) assert.ok(Math.abs(m.x - c) >= half + (m.h * f.ratio) / 2 - E, `${m.period} over ${p}`);
      }
      const at = standPointed(some, f, SIZES, p);
      const x = middleOf(f, p);
      for (let i = 1; i < at.length; i++) {
        const [a, b] = [at[i - 1], at[i]];
        if (Math.abs(a.own - x) < near(f) && Math.abs(b.own - x) < near(f)) {
          assert.ok(left(b, f) >= right(a, f) - E, `${a.period} and ${b.period} overlap, pointing at ${p}`);
          checked++;
        }
      }
    }
    assert.ok(checked > 50, String(checked));
  });

  test(`${name}: moved aside no further than they must be, and the far ones not at all`, () => {
    for (const p of all) {
      const at = standPointed(some, f, SIZES, p);
      const rest = standAtRest(some, f, SIZES);
      const x = middleOf(f, p);
      for (const [list, was] of [
        [at, rest],
        [standPointed(MARKED, f, SIZES, p), standAtRest(MARKED, f, SIZES)],
      ]) {
        list.forEach((m, i) => {
          if (Math.abs(m.own - x) >= 2 * near(f)) assert.ok(Math.abs(m.x - was[i].x) < E, `${m.period}, pointing at ${p}`);
        });
      }
      at.forEach((m, i) => {
        if (Math.abs(m.x - rest[i].x) < E) return;
        // a mark that moved touches the one before it, from the period pointed at outward (or, far
        // from it, keeps its distance), or the period itself
        const dir = m.period > p ? 1 : -1;
        const before = at[i - dir];
        const inner = before && (before.period === p || Math.sign(before.period - p) === dir) ? before : null;
        const gap = inner ? dir * (m.x - inner.x) - ((m.h + inner.h) * f.ratio) / 2 : dir * (m.x - x) - (m.h * f.ratio) / 2 - Math.max(f.cw / 2, 3);
        assert.ok(gap <= 0.02, `${m.period} stands ${gap} off what it made way for, pointing at ${p}`);
        assert.ok(dir * (m.x - rest[i].x) > 0, `${m.period} outward, pointing at ${p}`);
      });
    }
  });

  test(`${name}: the further off, the less they come up, and none past the marks' reach`, () => {
    for (const p of all) {
      const x = middleOf(f, p);
      const at = standPointed(MARKED, f, SIZES, p);
      // (each side by itself: one may have more room than the other)
      for (const side of [at.filter((m) => m.period >= p), at.filter((m) => m.period <= p).reverse()]) {
        for (let i = 1; i < side.length; i++) assert.ok(side[i].h <= side[i - 1].h + E);
      }
      for (const m of at) if (Math.abs(m.own - x) >= near(f)) assert.equal(m.h, MARKS.least);
    }
  });

  test(`${name}: every period marked, with no room for them: still inside, in order, the one pointed at in full`, () => {
    for (const p of all) {
      const at = standPointed(all, f, SIZES, p);
      assert.equal(at.find((m) => m.period === p)!.h, MARKS.grown);
      for (let i = 0; i < at.length; i++) {
        assert.ok(left(at[i], f) >= f.left - E && right(at[i], f) <= f.right + E);
        if (i) assert.ok(at[i].x >= at[i - 1].x - 13 - E);
      }
    }
  });
}

test('five in a row on a phone: each in turn at full height, the other four beside it, all apart', () => {
  const f = edge(343);
  for (const p of FIVE) {
    const at = standPointed(FIVE, f, SIZES, p);
    for (let i = 1; i < at.length; i++) assert.ok(left(at[i], f) >= right(at[i - 1], f) - E);
    assert.deepEqual(at.filter((m) => m.h === MARKS.grown).map((m) => m.period), [p]);
    assert.ok(at.every((m) => m.h > 15), 'all five tall enough to read');
  }
});

test('the last two periods marked, on a phone: each can be pointed at and comes up, inside the canvas', () => {
  const f = edge(343);
  const last = [FIRST + N - 2, FIRST + N - 1];
  for (const p of last) {
    const at = standPointed(last, f, SIZES, p);
    assert.equal(at.find((m) => m.period === p)!.h, MARKS.grown);
    for (const m of at) assert.ok(right(m, f) <= f.right + E);
  }
  // the last one, with room to its left, in full: the other clear of it
  const [a, b] = standPointed(last, f, SIZES, last[1]);
  assert.ok(left(b, f) >= right(a, f) - E);
});

test('the sizes are the host\'s: never come up, or no taller than at rest', () => {
  const f = edge(860, 60);
  const rest = standAtRest(MARKED, f, SIZES);
  assert.deepEqual(standPointed(MARKED, f, markSizes({ grown: 0 }), 1950), rest);
  assert.deepEqual(standPointed([], f, SIZES, 1950), []);
  assert.deepEqual(markSizes({ least: 20 }), { least: 20, most: 20, grown: 26, near: 80 });
  assert.deepEqual(markSizes({ least: -4, most: NaN }), { least: 0, most: 15, grown: 26, near: 80 });
  // alone: the others stay as tall as they were, and still stand clear of it
  const alone = standPointed(FIVE, f, markSizes({ near: 0 }), 1952);
  assert.deepEqual(alone.map((m) => m.h), [9, 9, 26, 9, 9]);
  for (let i = 1; i < alone.length; i++) assert.ok(left(alone[i], f) >= right(alone[i - 1], f) - E);
});

test('a canvas too narrow for a mark in full: as tall as it is wide enough for', () => {
  const f: EdgeFrame = { x0: 0, width: 20, cw: 5, va: FIRST, left: 1, right: 19, ratio: RATIO };
  for (let p = FIRST; p < FIRST + 4; p++) {
    for (const m of standPointed([FIRST, FIRST + 1, FIRST + 3], f, SIZES, p)) assert.ok(left(m, f) >= 1 - E && right(m, f) <= 19 + E);
  }
});

test('they go back by degrees as the pointer goes down into the rows', () => {
  assert.equal(comeUp(0, 5), 1);
  assert.equal(comeUp(0, 72), 1); // (a single period, however tall its row)
  assert.equal(comeUp(2, 5), 1); // ten pixels down
  const down = Array.from({ length: 12 }, (_, k) => comeUp(k, 4));
  for (let k = 1; k < down.length; k++) assert.ok(down[k] <= down[k - 1]);
  assert.ok(down.some((v) => v > 0 && v < 1));
  assert.equal(comeUp(9, 4), 0);
  assert.equal(comeUp(1, 72), 1); // two periods, between the halves of the top row
  assert.equal(comeUp(2, 72), 0);
});

test('a mark over its own period stands on the edge; one moved aside, a little over it', () => {
  const m = { period: 1950, own: 100, rest: 100, x: 100, h: 9 };
  assert.equal(liftOf(m, 6), 0);
  assert.equal(liftOf({ ...m, x: 103 }, 6), 0);
  assert.equal(liftOf({ ...m, x: 140 }, 6), MARK_LIFT);
  assert.equal(liftOf({ ...m, x: 60 }, 6), MARK_LIFT);
  assert.equal(liftOf({ ...m, own: 94, rest: 100 }, 6), 0); // (at rest by the canvas's side, in from its period)
  const part = liftOf({ ...m, x: 105 }, 6);
  assert.ok(part > 0 && part < MARK_LIFT);
});

test('a period\'s label goes where a mark comes up over it, and stays elsewhere', () => {
  const f = edge(860, 60);
  const bottom = MARKS.least + 6;
  const rest = standAtRest(MARKED, f, SIZES);
  for (let x = 60; x < 920; x += 7) assert.equal(labelStrength(x, 24, bottom, rest, f), 1);
  const up = standPointed(MARKED, f, SIZES, 1952);
  assert.equal(labelStrength(middleOf(f, 1952), 24, bottom, up, f), 0);
  assert.equal(labelStrength(middleOf(f, 1980), 24, bottom, up, f), 1);
});

test('the band above the triangle has room for them, and is as it was without', () => {
  assert.equal(bandAbove(true), FUNNEL + LABELS);
  assert.equal(bandAbove(false), LABELS);
  assert.equal(bandAbove(false, { shape: 'dot', most: 40 }), LABELS);
  assert.equal(bandAbove(true, { on: 'edge' }), FUNNEL + LABELS);
  assert.equal(bandAbove(false, { on: 'edge' }), LABELS + MARKS.most);
  assert.ok(bandAbove(true, { on: 'edge', grown: 60 }) >= 60 + MARK_LIFT);
});
