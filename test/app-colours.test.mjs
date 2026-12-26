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
await build({ entryPoints: ['src/lib/lessonStyle.ts', 'src/components/suiteIcons.ts', 'src/lib/appTint.ts'], outbase: 'src', bundle: true, format: 'esm', platform: 'node', outdir: out });
const { strongAccent, contrastWithWhite } = await import(pathToFileURL(join(out, 'lib/lessonStyle.js')).href);

// Every colour an app or place is given: the app list, Home's, and the places in routeApp.ts.
const colours = new Set();
for (const file of ['src/components/suiteIcons.ts', 'src/components/AppGrid.tsx', 'src/components/routeApp.tsx']) {
  for (const m of readFileSync(file, 'utf8').matchAll(/(?:color|HOME_COLOR|colour)\s*[:=]\s*'(#[0-9a-f]{6})'|at\('[^']+',\s*'(#[0-9a-f]{6})'/gi)) colours.add((m[1] ?? m[2]).toLowerCase());
}

const { APP_COLOURS } = await import(pathToFileURL(join(out, 'components/suiteIcons.js')).href);
for (const c of Object.values(APP_COLOURS)) colours.add(c);

test('every app colour is found', () => {
  assert.ok(Object.keys(APP_COLOURS).length >= 12);
  for (const c of Object.values(APP_COLOURS)) assert.ok(colours.has(c), c);
  // No two apps share one.
  assert.equal(new Set(Object.values(APP_COLOURS)).size, Object.keys(APP_COLOURS).length);
});

test('white text on every app’s deep shade reaches 4.5:1', () => {
  const low = [...colours].map((c) => [c, strongAccent(c), contrastWithWhite(strongAccent(c))]).filter(([, , r]) => r < 4.5).map(([c, d, r]) => `${c} → ${d} ${r.toFixed(2)}:1`);
  assert.deepEqual(low, []);
});

test('the deep shade keeps the app’s colour where it already reads', () => {
  // A colour that already passes is used as it is, so the bar and its button still look like the app.
  for (const c of colours) if (contrastWithWhite(c) >= 4.6) assert.equal(strongAccent(c), c);
});

// ELT Suite's own page keeps its colour when an editor that opened over it closes.
test('an editor opened over a page gives the page its colour back', async () => {
  const { wearAppColour } = await import(pathToFileURL(join(out, 'lib/appTint.js')).href);
  const style = new Map(), dataset = {};
  globalThis.document = { documentElement: { dataset, style: { setProperty: (k, v) => style.set(k, v), removeProperty: (k) => style.delete(k) } } };
  const offFiles = wearAppColour('#2f6f9f'), files = JSON.stringify([...style]);
  const offMedia = wearAppColour('#3f7a50');
  assert.equal(style.get('--app-c'), '#3f7a50');
  offMedia(); offMedia();
  assert.equal(JSON.stringify([...style]), files); assert.equal(dataset.appBar, '');
  // Going from one page to another, in either order, leaves the new one's.
  const offNext = wearAppColour('#c8764a'); offFiles();
  assert.equal(style.get('--app-c'), '#c8764a');
  offNext();
  assert.equal(style.size, 0); assert.ok(!('appBar' in dataset));
});
