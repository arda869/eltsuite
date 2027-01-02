// The PIN cards a teacher prints: our own letters, a code to scan, and what to do in one line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { unlink, writeFile } from 'node:fs/promises';

const built = await build({ entryPoints: ['src/lib/pinCards.ts'], bundle: true, write: false, format: 'esm', platform: 'node', external: ['qrcode'], logLevel: 'silent' });
const file = new URL('./.pin-cards.mjs', import.meta.url);
await writeFile(file, built.outputFiles[0].text);
const { pinCardsHtml } = await import(pathToFileURL(file.pathname).href).finally(() => unlink(file));

test('a card has the name, the code to scan, the class code and the PIN, in our own letters', async () => {
  const html = await pinCardsHtml({ title: 'Stars <b>', code: 'FARM12', link: 'https://elt.example/join?code=FARM12', origin: 'https://elt.example', cards: [{ name: 'Elif Yıldız (Elfy)', pin: '4821' }, { name: 'Can <K>', pin: '1290' }] });
  assert.equal(html.match(/<svg/g).length, 2); assert.equal(html.match(/Scan this\. Type your name exactly as it is here\./g).length, 2);
  for (const t of ['Elif Yıldız (Elfy)', 'Can &lt;K&gt;', 'FARM12', '4821', 'elt.example/join?code=FARM12', "https://elt.example/fonts/Fraunces.ttf"]) assert.ok(html.includes(t), t);
  assert.ok(!html.includes('Stars <b>'), 'the class’s name is only words'); assert.ok(!/Georgia|Times/.test(html));
});
