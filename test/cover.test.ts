import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLIVER, isCovered, overlaps, type Above, type Rect } from '../src/cover.ts';

const rect = (left: number, top: number, width: number, height: number): Rect => ({ left, top, right: left + width, bottom: top + height });
const el = (left: number, top: number, width: number, height: number, topLayer = false): Above => ({ box: rect(left, top, width, height), topLayer });

// a scape's canvas, 600 by 500, at (100, 200) of the window
const canvas = rect(100, 200, 600, 500);

test('boxes overlap when they share more than a sliver each way', () => {
  assert.equal(overlaps(rect(0, 0, 10, 10), rect(5, 5, 10, 10)), true);
  assert.equal(overlaps(rect(0, 0, 10, 10), rect(20, 0, 10, 10)), false);
  // side by side, and one above the other: they touch, and share nothing
  assert.equal(overlaps(rect(0, 0, 10, 10), rect(10, 0, 10, 10)), false);
  assert.equal(overlaps(rect(0, 0, 10, 10), rect(0, 10, 10, 10)), false);
  // a border's width over a neighbour, or a rounding: not an overlap
  assert.equal(overlaps(rect(0, 0, 10, 10), rect(10 - SLIVER, 0, 10, 10)), false);
  assert.equal(overlaps(rect(0, 0, 10, 10), rect(9.6, 0, 10, 10)), false);
  assert.equal(overlaps(rect(0, 0, 10, 10), rect(10 - SLIVER - 0.5, 0, 10, 10)), true);
  // wide along one side, but only a sliver into it
  assert.equal(overlaps(rect(0, 0, 100, 10), rect(0, 9.5, 100, 10)), false);
  // one inside the other
  assert.equal(overlaps(rect(0, 0, 100, 100), rect(40, 40, 5, 5)), true);
  // an element with no box (display: contents, or hidden)
  assert.equal(overlaps(rect(0, 0, 0, 0), rect(-5, -5, 10, 10)), false);
});

test('nothing given: the mouse is on the canvas, or on the page under the scape', () => {
  assert.equal(isCovered(canvas, 300, 400, []), false); // on the canvas
  assert.equal(isCovered(canvas, 90, 210, []), false); // beside it, on what the stage is inside
});

test('inside the canvas\'s box, anything the mouse is on lies over the scape', () => {
  // a panel over the triangle
  assert.equal(isCovered(canvas, 500, 300, [el(450, 150, 300, 250)]), true);
  // however small: a control in a corner of the stage
  assert.equal(isCovered(canvas, 690, 690, [el(680, 685, 20, 12)]), true);
  // the box's sides: its left and top are in it, its right and bottom are not
  assert.equal(isCovered(canvas, 100, 200, [el(0, 0, 150, 250)]), true);
  assert.equal(isCovered(canvas, 700, 300, [el(700, 250, 80, 80)]), false);
  assert.equal(isCovered(canvas, 300, 700, [el(250, 700, 80, 80)]), false);
});

test('past the box, what overlaps the canvas\'s box lies over the scape', () => {
  // a panel over the triangle's top right, the mouse on its part beside the canvas
  assert.equal(isCovered(canvas, 720, 240, [el(560, 180, 220, 200)]), true);
  // a bar stuck to the window's top, over the triangle's top, the mouse on its part above the canvas
  assert.equal(isCovered(canvas, 400, 190, [el(0, 160, 1200, 60)]), true);
  // the mouse on a button of the panel: the button is beside the canvas, the panel it is in overlaps it
  assert.equal(isCovered(canvas, 730, 240, [el(720, 230, 40, 20), el(560, 180, 220, 200)]), true);
});

test('past the box, the page beside the scape is not over it', () => {
  // a heading over the canvas, a caption under it, a column beside it: they touch the box at most
  assert.equal(isCovered(canvas, 400, 185, [el(100, 160, 600, 40)]), false);
  assert.equal(isCovered(canvas, 400, 710, [el(100, 700, 600, 30)]), false);
  assert.equal(isCovered(canvas, 720, 300, [el(700, 200, 200, 500)]), false);
  // a panel open beside the triangle, clear of the canvas
  assert.equal(isCovered(canvas, 730, 240, [el(720, 230, 40, 20), el(710, 180, 220, 200)]), false);
  // a neighbour whose border lies over the canvas's side
  assert.equal(isCovered(canvas, 705, 300, [el(699, 200, 200, 500)]), false);
});

test('past the box, the top layer lies over everything', () => {
  // a modal dialog in the middle of the window: its backdrop is the dialog's, wherever the mouse is
  assert.equal(isCovered(canvas, 720, 240, [el(900, 300, 300, 200, true)]), true);
  // a button in an open popover beside the triangle
  assert.equal(isCovered(canvas, 730, 240, [el(720, 230, 40, 20), el(710, 180, 220, 200, true)]), true);
});
