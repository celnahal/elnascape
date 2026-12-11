// The package as a consumer has it: an SVG rendered in Node, with no window or document, from the
// package's own name (`@elnahal/elnascape/svg` and `/core`). Run in a scratch project with the package
// installed: by Checks and by Publish to npm, each from the packed tarball (Publish to npm then publishes
// that tarball).
//
//   node svg-in-node.js            (from the scratch project's folder)

import { renderSvg } from '@elnahal/elnascape/svg';
import { cellCount, DEFAULT_LOOK } from '@elnahal/elnascape/core';

if (typeof window !== 'undefined' || typeof document !== 'undefined') throw new Error('expected no DOM');
const series = { first: 1, last: 30, name: 'A wave', place: (i, k) => 0.5 + 0.5 * Math.sin((i + k / 2) / 4) };
const svg = renderSvg(series, { look: DEFAULT_LOOK, id: 'wave', title: 'A wave', desc: 'Thirty periods of a sine.' });
const cells = (svg.match(/<path /g) ?? []).length;
if (!svg.startsWith('<svg ') || !svg.endsWith('</svg>') || !svg.includes('<title id="wave-title">A wave</title>') || cells < 1) {
  console.error(svg.slice(0, 400));
  throw new Error('not the SVG expected');
}
console.log(`an SVG of ${cellCount(30)} stretches: ${svg.length} bytes, ${cells} paths`);
