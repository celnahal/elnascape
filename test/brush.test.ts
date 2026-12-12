import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgeAt, HANDLE_GAP, HANDLE_MARGIN, handlesAt, innerMargin } from '../src/brush.ts';

// a timeline 620 pixels wide, its periods from 9 to 611, the handles 14 wide
const H = { width: 14, gap: HANDLE_GAP, lo: 2, hi: 618 };
const APART = H.width + H.gap;

test('the handles stand on the ends of the periods chosen, where those are far enough apart', () => {
  assert.deepEqual(handlesAt(100, 300, H), { a: 100, b: 300 });
  assert.deepEqual(handlesAt(100, 100 + APART, H), { a: 100, b: 100 + APART });
  assert.deepEqual(handlesAt(9, 611, H), { a: 9, b: 611 }); // the whole series
});

test('nearer than that, they step aside by as much either way, and leave the gap between them', () => {
  for (const w of [0, 0.4, 5, 14, 30, 37.9]) {
    const at = handlesAt(300, 300 + w, H);
    assert.ok(Math.abs(at.b - at.a - APART) < 1e-9);
    assert.ok(Math.abs(300 - at.a - (at.b - 300 - w)) < 1e-9);
    // the periods chosen are in the gap, clear of both handles (where they are no wider than it)
    if (w <= H.gap) assert.ok(at.a + H.width / 2 <= 300 && at.b - H.width / 2 >= 300 + w);
  }
});

test('at either end of the timeline they stay within it, still clear of the periods chosen', () => {
  const first = handlesAt(9, 12, H);
  assert.deepEqual(first, { a: 2, b: 2 + APART });
  assert.ok(first.a + H.width / 2 <= 9);
  const last = handlesAt(608, 611, H);
  assert.deepEqual(last, { a: 618 - APART, b: 618 });
  assert.ok(last.b - H.width / 2 >= 611);
});

test('they move without a jump as the periods chosen narrow or slide', () => {
  let was = handlesAt(9, 120, H);
  for (let b = 120; b >= 9; b -= 0.5) {
    const at = handlesAt(9, b, H);
    assert.ok(Math.abs(at.a - was.a) <= 0.5 && Math.abs(at.b - was.b) <= 0.5);
    was = at;
  }
  was = handlesAt(9, 12, H);
  for (let a = 9; a <= 608; a += 0.5) {
    const at = handlesAt(a, a + 3, H);
    assert.ok(Math.abs(at.a - was.a) <= 0.5 && Math.abs(at.b - was.b) <= 0.5);
    was = at;
  }
});

test('a timeline with no room for the gap, or none at all, has no nonsense in it', () => {
  assert.deepEqual(handlesAt(9, 11, { ...H, hi: 20 }), { a: 2, b: 20 });
  for (const hi of [2, -7]) {
    const at = handlesAt(9, -9, { ...H, hi });
    assert.ok(Number.isFinite(at.a) && Number.isFinite(at.b) && at.b >= at.a);
  }
});

test('the margin for fingers never takes any of the gap', () => {
  assert.equal(innerMargin({ a: 100, b: 100 + APART }, H), 0);
  assert.equal(innerMargin({ a: 100, b: 100 + APART + 8 }, H), 4);
  assert.equal(innerMargin({ a: 100, b: 500 }, H), HANDLE_MARGIN);
  for (let b = 100 + APART; b < 300; b += 3) {
    const free = b - 100 - H.width - 2 * innerMargin({ a: 100, b }, H);
    assert.ok(free >= H.gap - 1e-9);
  }
});

test('an end dragged starts where it was, and is under the pointer before long', () => {
  // taken 18 pixels to its right: on a handle that stepped aside
  const from = { x: 318, edge: 300 };
  assert.equal(edgeAt(318, from), 300);
  assert.equal(edgeAt(318 + 72, from), 318 + 72);
  assert.equal(edgeAt(318 - 72, from), 318 - 72);
  assert.equal(edgeAt(600, from), 600);
  // always the way the pointer goes, never more than a quarter faster or slower
  for (const f of [from, { x: 282, edge: 300 }, { x: 300, edge: 300 }]) {
    for (let x = 100; x < 500; x++) {
      const step = edgeAt(x + 1, f) - edgeAt(x, f);
      assert.ok(step >= 0.75 - 1e-9 && step <= 1.25 + 1e-9);
    }
  }
});
