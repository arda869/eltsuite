// Each app's bar (src/identity.css, useAppColour in src/components/TopBar.tsx) uses the app's colour
// through strongAccent() for its main button and the open item in a side list, with white text on it.
// White on that deep shade must reach 4.5:1 for every app colour, Home's and the places' too.
// Run: node --test test/app-colours.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const out = await mkdtemp(join(tmpdir(), 'app-colours-'));
await build({ entryPoints: ['src/lib/lessonStyle.ts'], bundle: true, format: 'esm', platform: 'node', outdir: out });
const { strongAccent, contrastWithWhite } = await import(pathToFileURL(join(out, 'lessonStyle.js')).href);

// Every colour an app or place is given: the app list, Home's, and the places in routeApp.ts.
const colours = new Set();
for (const file of ['src/components/AppGrid.tsx', 'src/components/routeApp.tsx']) {
  for (const m of readFileSync(file, 'utf8').matchAll(/(?:color|HOME_COLOR)\s*[:=]\s*'(#[0-9a-f]{6})'|at\('[^']+',\s*'(#[0-9a-f]{6})'/gi)) colours.add((m[1] ?? m[2]).toLowerCase());
}

test('every app colour is found', () => {
  // Home, Classes, My Files, Collab, Resource Hub, Designer, Recordings, Rooms, PDF, Messages, Timetable, Guide, Video at least.
  for (const c of ['#8b3d6b', '#c8764a', '#3667a6', '#2f6f9f', '#74762f', '#6d5bd0', '#a8473a', '#3b7f7a', '#a6463a', '#7a4fa3', '#8a6a4a', '#4a7a4f', '#487d87']) assert.ok(colours.has(c), c);
});

test('white text on every app’s deep shade reaches 4.5:1', () => {
  const low = [...colours].map((c) => [c, strongAccent(c), contrastWithWhite(strongAccent(c))]).filter(([, , r]) => r < 4.5).map(([c, d, r]) => `${c} → ${d} ${r.toFixed(2)}:1`);
  assert.deepEqual(low, []);
});

test('the deep shade keeps the app’s colour where it already reads', () => {
  // A colour that already passes is used as it is, so the bar and its button still look like the app.
  for (const c of colours) if (contrastWithWhite(c) >= 4.6) assert.equal(strongAccent(c), c);
});
