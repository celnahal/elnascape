import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depthWeight, labelUnder, LABEL_UNDER } from '../src/depth.ts';

test('a row is whole above the cut, as strong as it is told beneath it', () => {
  // 10 rows shown: rows 0 to 9 (stretches of 1 to 10 periods) whole, 10 and on as told
  for (let k = 0; k < 10; k++) assert.equal(depthWeight(k, 10, 0.12), 1);
  for (const k of [10, 11, 50]) {
    assert.equal(depthWeight(k, 10, 0.12), 0.12);
    assert.equal(depthWeight(k, 10, 0), 0);
    assert.equal(depthWeight(k, 10, 1), 1);
  }
  assert.equal(depthWeight(500, Infinity, 0), 1); // no cut: every row
});

test('while the cut glides, the row it crosses goes between the two strengths', () => {
  assert.equal(depthWeight(10, 10.5, 0), 0.5);
  assert.equal(depthWeight(10, 10.25, 0.2), 0.2 + 0.8 * 0.25);
  assert.equal(depthWeight(10, 11, 0), 1);
  // rising: never past the two ends
  let last = -1;
  for (let d = 9; d <= 12; d += 0.125) {
    const w = depthWeight(10, d, 0.3);
    assert.ok(w >= 0.3 && w <= 1 && w >= last);
    last = w;
  }
});

test('the labels under the cut: by default half, where the rows there are drawn at all', () => {
  assert.equal(labelUnder(0.12, null), LABEL_UNDER);
  assert.equal(labelUnder(0.8, null), 0.8); // never fainter than the rows
  assert.equal(labelUnder(0, null), 0); // the rows gone: the labels too, as before 0.7.0
});

test('the labels under the cut: the host’s own strength, with the rows faint or gone', () => {
  assert.equal(labelUnder(0, 1), 1); // the rows gone, the labels as the ones above
  assert.equal(labelUnder(0.12, 1), 1);
  assert.equal(labelUnder(0.12, 0), 0); // the rows faint, no labels
  assert.equal(labelUnder(0, 0.3), 0.3);
  // drawn with it: a label under the cut whole, at rest and while the cut glides
  for (let d = 5; d <= 20; d += 0.5) assert.equal(depthWeight(15, d, labelUnder(0, 1)), 1);
});
