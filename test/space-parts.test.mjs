// What uses a teacher's space (src/lib/spaceParts.ts): each file is counted once, under what it is.
// Run: node --test test/space-parts.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const made = await build({ entryPoints: ['src/lib/spaceParts.ts'], bundle: true, format: 'esm', platform: 'node', write: false });
const { spaceParts } = await import('data:text/javascript;base64,' + Buffer.from(made.outputFiles[0].text).toString('base64'));

const items = [
  { kind: 'image', size: 10, thumb: 'abc' },
  { kind: 'audio', size: 20, home: { classId: 'a' }, copies: { a: 'm', b: 'n' } },
  { kind: 'video', size: 5 },
  { kind: 'image', size: 7, deletedAt: 1 },
  { kind: 'image', size: 1000, deletedAt: 1, purgeRequestedAt: 2 },
];
const docs = [
  { kind: 'doc', size: 1 }, { kind: 'doc', size: 1 }, { kind: 'pdf', size: 31 }, { kind: 'file', size: 4 }, { kind: 'flash', size: 2 }, { kind: 'lesson', size: 3 }, { kind: 'doc' },
  { kind: 'pdf', size: 8, deletedAt: 1 }, { kind: 'file', size: 2000, deletedAt: 1, purgeRequestedAt: 2 },
];
test('a PDF is a PDF, a lesson file a lesson, and what is deleted for good is gone', () => {
  assert.deepEqual(spaceParts(items, docs, 100), { pictures: 13, recordings: 40, videos: 5, lessons: 103, documents: 2, pdfs: 31, others: 6, bin: 15, total: 215 });
});
