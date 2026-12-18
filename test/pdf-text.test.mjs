// The hidden text that makes exported PDFs searchable (src/lib/pdfText.ts) is written in the PDF's
// standard font, which only covers Latin-1. Letters outside it must still be found by a search:
// “Beşiktaş” is kept as “Besiktas”, never cut to “Beikta”.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const out = await mkdtemp(join(tmpdir(), 'pdf-text-'));
await build({ entryPoints: ['src/lib/pdfText.ts'], bundle: true, format: 'esm', platform: 'node', outdir: out });
const { latin } = await import(pathToFileURL(join(out, 'pdfText.js')));

test('Latin-1 letters and plain words stay as they are', () => {
  assert.equal(latin('café'), 'café');
  assert.equal(latin('Größe naïve'), 'Größe naïve');
  assert.equal(latin('Present perfect'), 'Present perfect');
});

test('curly quotes, dashes and the ellipsis become their plain forms', () => {
  assert.equal(latin('“I’ve been” – fine…'), '"I\'ve been" - fine...');
});

test('letters outside Latin-1 keep their base letter, so a search still finds the word', () => {
  assert.equal(latin('Beşiktaş'), 'Besiktas');
  assert.equal(latin('Kraków Łódź'), 'Kraków Lódz', 'ó is Latin-1 and stays');
  assert.equal(latin('ılık ğ İstanbul'), 'ilik g Istanbul');
  assert.equal(latin('Œuvre œuf'), 'OEuvre oeuf');
  assert.equal(latin('Đorđe'), 'Dorde');
});

test('characters with no Latin form are left out', () => {
  assert.equal(latin('日本 ok'), ' ok');
  assert.equal(latin('✓'), '');
});
