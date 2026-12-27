import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';
// What the start page offers: every game's picture is there, and every ready-made set has a name of its own.
const b = await build({ stdin: { contents: "export { WORD_SETS } from './src/startPages/wordSets.ts'; export { MINI_GAMES } from './src/minigames/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', loader: { '.webp': 'empty', '.css': 'empty' } });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));

test('every picture the start page loads is in the project', () => {
  const files = [...readFileSync('src/minigames/worlds/index.ts', 'utf8').matchAll(/'\.\/([\w-]+\.webp)'/g)].map((x) => x[1]);
  assert.deepEqual(['', '-adult', '-simple'].flatMap((l) => m.MINI_GAMES.map((g) => g.k + l + '.webp')).filter((f) => !files.includes(f)), [], 'a picture in each look for every game');
  assert.deepEqual(files.filter((f) => !existsSync('src/minigames/worlds/' + f)), []);
});
test('two sets never share a name or an id, and every game has two', () => {
  for (const k of ['name', 'id']) { const all = m.WORD_SETS.map((s) => s[k]); assert.deepEqual(all.filter((x, i) => all.indexOf(x) !== i), []); }
  assert.deepEqual(m.MINI_GAMES.map((g) => [g.name, m.WORD_SETS.filter((s) => s.game === g.k).length]).filter(([, n]) => n !== 2), []);
});
