// Media Editor lives at /media. The addresses it had before are only in the redirects and in what recognises them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const files = readdirSync('src', { recursive: true }).filter((f) => /\.(tsx?|html)$/.test(f)).map((f) => 'src/' + f);

test('nothing in src builds an old Recordings, Video editor or Record together address', () => {
  const allowed = new Set(['src/main.tsx', 'src/components/routeApp.tsx']);
  const bad = files.filter((f) => !allowed.has(f)).flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, i) => (/["'`(}]\/(recordings|studio\/(sound|video|session))\b/.test(l) ? [`${f}:${i + 1}`] : [])));
  assert.deepEqual(bad, []);
});

test('no screen calls the app Recordings or Video editor any more', () => {
  const bad = files.filter((f) => !/sources\.ts|catalog/.test(f)).flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, i) => (/>\s*Video editor\s*<|['"`]Video editor['"`]|Open Recordings|in Recordings\b|iconKey="recordings"|app="Recordings"|reuse characters/i.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l) ? [`${f}:${i + 1}`] : [])));
  assert.deepEqual(bad, []);
});

test('help names Media Editor and only screens it has', () => {
  const text = readFileSync('functions/help/library.json', 'utf8');
  for (const old of ['Open Video editor', 'Open Recordings', 'Save finished video', 'Brief → video', 'Characters in the video editor', 'Recover creation', '/studio/', '"/recordings"']) assert.ok(!text.includes(old), old);
});
