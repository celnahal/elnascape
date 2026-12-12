import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinSegments, lineClasses, lineSegments, type Point, type Segment } from '../src/lines.ts';
import { DEFAULT_LOOK, NONE, SHAPES, STEP_EDGES, STRENGTHS, cellIndex, hexagonAt, scaleOf, standing, type CategorySeries, type Series, type Shape } from '../src/core.ts';

/** The stretch (y, k) a point of the triangle is inside, for a shape: as the scape lays its cells out. */
function cellAt(shape: Shape, [key, row]: Point): { y: number; k: number } {
  if (shape === 'hexagons') return hexagonAt(key / 2, row) ?? { y: NaN, k: NaN };
  if (shape === 'diamonds') {
    const s = (key - row) / 2;
    const e = (key + row) / 2;
    return { y: Math.floor(s), k: Math.floor(e) - Math.floor(s) };
  }
  const k = Math.floor(row);
  return { y: Math.floor((key - k) / 2), k };
}

/** The two stretches either side of a segment, a hair off its middle. */
function sides(shape: Shape, [p, q]: Segment): [{ y: number; k: number }, { y: number; k: number }] {
  const m: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const d = [q[0] - p[0], q[1] - p[1]];
  const len = Math.hypot(d[0], d[1]);
  const n = [(-d[1] / len) * 1e-3, (d[0] / len) * 1e-3];
  return [cellAt(shape, [m[0] + n[0], m[1] + n[1]]), cellAt(shape, [m[0] - n[0], m[1] - n[1]])];
}

const pairKey = (u: { y: number; k: number }, v: { y: number; k: number }) => [`${u.y},${u.k}`, `${v.y},${v.k}`].sort().join('|');

/** Neighbouring stretches, by the shape's own adjacency, among the periods a..b-1. */
function neighbours(shape: Shape, a: number, b: number): [{ y: number; k: number }, { y: number; k: number }][] {
  const out: [{ y: number; k: number }, { y: number; k: number }][] = [];
  for (let k = 0; k < b - a; k++) {
    for (let y = a; y + k < b; y++) {
      if (k > 0) out.push([{ y, k }, { y, k: k - 1 }], [{ y, k }, { y: y + 1, k: k - 1 }]);
      if (shape !== 'diamonds' && y + 1 + k < b) out.push([{ y, k }, { y: y + 1, k }]);
    }
  }
  return out;
}

test('diamonds: two classes split at a period are one straight line between them', () => {
  // the stretches starting before period 5 against those starting from it: the line where the first period is 5
  const byRow = lineSegments('diamonds', 0, 10, 10, (y) => (y < 5 ? 0 : 1));
  const all = byRow.flat();
  assert.equal(all.length, 5); // rows 1 to 5: past that, every stretch starts before 5
  for (const [p, q] of all) {
    assert.equal((p[0] - p[1]) / 2, 5); // first period 5 at both ends
    assert.equal((q[0] - q[1]) / 2, 5);
  }
  // each comes with the deeper of the two rows it lies between
  assert.deepEqual(byRow.map((r) => r.length), [0, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(byRow[1][0], [[10, 0], [11, 1]]);
  // joined, one run along it
  const runs = joinSegments(all);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].length, 6);
});

for (const shape of SHAPES) {
  test(`${shape}: a line exactly between every two neighbours that differ, and nowhere else`, () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const a = 3;
    const b = 17;
    const cls = new Map<string, number>();
    for (let k = 0; k < b - a; k++) for (let y = a; y + k < b; y++) cls.set(`${y},${k}`, Math.floor(rnd() * 3));
    const classAt = (y: number, k: number) => cls.get(`${y},${k}`) ?? -1;
    const segments = lineSegments(shape, a, b, b - a, classAt).flat();
    const found = new Set<string>();
    for (const s of segments) {
      const [u, v] = sides(shape, s);
      assert.ok(cls.has(`${u.y},${u.k}`) && cls.has(`${v.y},${v.k}`), 'a line between two stretches of the triangle, never on its edge');
      assert.notEqual(classAt(u.y, u.k), classAt(v.y, v.k));
      const key = pairKey(u, v);
      assert.ok(!found.has(key), 'one line a pair');
      found.add(key);
    }
    const expected = neighbours(shape, a, b).filter(([u, v]) => classAt(u.y, u.k) !== classAt(v.y, v.k));
    assert.equal(found.size, expected.length);
    for (const [u, v] of expected) assert.ok(found.has(pairKey(u, v)));
    // joined into runs, every segment is kept
    assert.equal(joinSegments(segments).reduce((n, run) => n + run.length - 1, 0), segments.length);
  });

  test(`${shape}: no line beside a stretch that isn't there, and rows cut where asked`, () => {
    const classAt = (y: number, k: number) => (y === 4 && k === 1 ? -1 : y + k); // every stretch differs, but one is missing
    const segments = lineSegments(shape, 0, 8, 8, classAt).flat();
    for (const s of segments) for (const c of sides(shape, s)) assert.ok(!(c.y === 4 && c.k === 1));
    const cut = lineSegments(shape, 0, 8, 3, classAt);
    assert.equal(cut.length, 3);
    for (const s of cut.flat()) for (const c of sides(shape, s)) assert.ok(c.k < 3);
  });
}

test('line classes: a category series by its category, a place series by its levels, none without lines', () => {
  const cats: CategorySeries = { first: 1, last: 4, category: (i, k) => (i === 0 && k === 1 ? null : (i + k) % 3), strength: (i) => i / 3 };
  assert.equal(lineClasses(cats, DEFAULT_LOOK), null);
  const c = lineClasses(cats, { ...DEFAULT_LOOK, lines: true })!;
  assert.equal(c[cellIndex(4, 0, 1)], NONE);
  assert.equal(c[cellIndex(4, 2, 0)], 2);
  assert.equal(c[cellIndex(4, 1, 2)], 0); // strength plays no part
  // from bytes already made: the category's slot
  const bytes = new Uint8Array([3 * STRENGTHS + 2, NONE, 0, STRENGTHS - 1, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([...lineClasses(cats, { ...DEFAULT_LOOK, lines: true }, bytes)!].slice(0, 4), [3, NONE, 0, 0]);

  const places: Series = { first: 1, last: 3, place: (i, k) => (k === 2 ? null : [0.1, 0.5, 0.8][i] ?? 0.3) };
  const mid = lineClasses(places, { ...DEFAULT_LOOK, lines: true })!; // the middle
  assert.deepEqual([...mid], [0, 1, 1, 0, 1, NONE]);
  const quartiles = lineClasses(places, { ...DEFAULT_LOOK, lines: [0.75, 0.25, 0.5] })!; // in any order
  assert.deepEqual([...quartiles], [0, 2, 3, 0, 2, NONE]);
  assert.equal(lineClasses(places, { ...DEFAULT_LOOK, lines: [] }), null);
  assert.equal(lineClasses(places, { ...DEFAULT_LOOK, lines: false }), null);
});

test('a place exactly on a level goes outward, away from the middle, on either side alike', () => {
  const classOf = (p: number, lines: readonly number[]) => lineClasses({ first: 1, last: 1, place: () => p }, { ...DEFAULT_LOOK, lines })![0];
  assert.equal(classOf(0.25, [0.25, 0.5, 0.75]), 0); // under the lower line, with the last
  assert.equal(classOf(0.26, [0.25, 0.5, 0.75]), 1);
  assert.equal(classOf(0.74, [0.25, 0.5, 0.75]), 2);
  assert.equal(classOf(0.75, [0.25, 0.5, 0.75]), 3); // over the upper, with the first
  assert.equal(classOf(0.5, [0.5]), 1); // the middle itself, as before
  // a picture turned round (each place from the other end) has its lines in the same places
  for (const p of [0, 0.1, 0.25, 0.3, 0.45, 0.55, 0.7, 0.75, 0.9, 1]) assert.equal(classOf(p, [0.25, 0.75]), 2 - classOf(1 - p, [0.25, 0.75]));
});

test("lines at the eleven steps' edges run just where the eleven colours change", () => {
  const look = { ...DEFAULT_LOOK, scale: 'eleven', lines: STEP_EDGES.slice(1, -1) } as const;
  // every rank among 2 to 200, worked out as a host would, many of them exactly on an edge
  let onEdge = 0;
  for (let of = 2; of <= 200; of++) {
    const places = Array.from({ length: of }, (_, r) => standing(r + 1, of));
    const c = lineClasses({ first: 1, last: of, place: (i, k) => (k === 0 ? places[i] : null) }, look)!;
    places.forEach((p, i) => {
      assert.equal(c[i], Math.round(5 * scaleOf('eleven', p)) + 5, `rank ${i + 1} of ${of}, place ${p}`);
      if (STEP_EDGES.slice(1, -1).some((e) => Math.abs(e - p) < 1e-9)) onEdge++;
    });
  }
  assert.ok(onEdge > 100, `${onEdge} places on an edge`);
});
