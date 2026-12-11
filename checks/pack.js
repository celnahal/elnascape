// The package's file list, as `npm pack` would make it, checked: the three entry points with their
// declarations, the stylesheet, the README, the changelog, the licence (LICENSE) and ColorBrewer's
// notice (NOTICE), and nothing else (no sources, tests, samples or demo). Run by Checks after its
// build (`--built`); locally, `npm run pack:check`, which runs prepack first: the type check, the
// tests and the build.

import { execFileSync } from 'node:child_process';

// prepack first, on its own (its output would spoil pack's JSON), then the list with scripts off
if (!process.argv.includes('--built')) execFileSync('npm', ['run', 'prepack'], { stdio: 'inherit' });
const out = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
// (a list up to npm 11, an object by the package's name from npm 12)
const pack = Array.isArray(out) ? out[0] : Object.values(out)[0];
const files = pack.files.map((f) => f.path).sort();
const allowed = (p) => ['package.json', 'README.md', 'CHANGELOG.md', 'LICENSE', 'NOTICE'].includes(p) || /^dist\/[a-z]+\.(js|d\.ts|css)$/.test(p);
const needed = ['package.json', 'README.md', 'CHANGELOG.md', 'LICENSE', 'NOTICE', 'dist/style.css', ...['index', 'core', 'svg'].flatMap((m) => [`dist/${m}.js`, `dist/${m}.d.ts`])];
const stray = files.filter((p) => !allowed(p));
const missing = needed.filter((p) => !files.includes(p));
console.log(`${pack.name}@${pack.version}: ${files.length} files, ${(pack.size / 1024).toFixed(1)} kB packed`);
for (const p of files) console.log(`  ${p}`);
if (stray.length || missing.length) {
  if (stray.length) console.error(`not to be packed: ${stray.join(', ')}`);
  if (missing.length) console.error(`missing: ${missing.join(', ')}`);
  process.exit(1);
}
