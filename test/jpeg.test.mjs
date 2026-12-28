// What a phone sends for an import is a picture, and nothing else (functions/media/jpeg.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanJpeg } from '../functions/media/jpeg.js';

const page = new Uint8Array(readFileSync('test/fixtures/import-shapes.jpg'));
const join = (...parts) => new Uint8Array(parts.flatMap((p) => [...p]));

test('a picture is kept as it is', () => {
  const got = cleanJpeg(page);
  assert.ok(got.width > 0 && got.height > 0);
  assert.deepEqual([...got.bytes.slice(-2)], [0xff, 0xd9]);
  assert.deepEqual(cleanJpeg(got.bytes).bytes, got.bytes);
});
test('notes in the file, and anything after the picture, are left out', () => {
  const words = [...Buffer.from('Exif 51.5N 0.1W')], note = [0xff, 0xe1, 0, words.length + 2, ...words];
  const got = cleanJpeg(join(page.slice(0, 2), note, page.slice(2), Buffer.from('<script>')));
  assert.deepEqual(got.bytes, cleanJpeg(page).bytes);
});
test('anything else is refused', () => {
  for (const bad of [new Uint8Array(0), page.slice(0, page.length - 2), page.slice(0, 400), page.slice(2), join([0xff, 0xd8], new Uint8Array(300)), new Uint8Array(Buffer.from('<html>'.repeat(50))), join(page.slice(0, 2), [0xff, 0xd9], page.slice(2)), 'text', null]) assert.equal(cleanJpeg(bad), null);
});
