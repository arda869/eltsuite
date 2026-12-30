// A Mac and Windows take Copies.tsx and copies.ts for the same name, so an import of one can bring the other there.
// Two scripts in one folder never differ by capital letters alone. (A style sheet may: it is always named with .css.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('no two files of a folder differ only by capital letters', () => {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 64e6 }).split('\n').filter(Boolean), whole = new Map(), scripts = new Map(), same = [];
  for (const file of files) {
    const low = file.toLowerCase(); if (whole.has(low)) same.push([whole.get(low), file]); whole.set(low, file);
    if (!/\.(tsx?|jsx?|mjs|cjs)$/.test(file)) continue;
    const stem = file.replace(/(\.d)?\.[a-z]+$/, ''), was = scripts.get(stem.toLowerCase());
    if (was && was !== stem) same.push([was, stem]); scripts.set(stem.toLowerCase(), stem);
  }
  assert.deepEqual(same, []);
});
