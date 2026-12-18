import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

// Live answers never appear on what learners see: the presented page or a shared screen.
const built = await build({ entryPoints: ['src/components/LivePopout.ts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
const file = new URL('./.live-answers-place-bundle.mjs', import.meta.url);
await writeFile(file, built.outputFiles[0].text);
const { liveAnswersPlace, popoutLayout } = await import(file.href);
await unlink(file);

test('teaching normally, live answers sit in the page', () => {
  assert.deepEqual(liveAnswersPlace({ present: false, popped: false, sharing: false }), { render: true, page: 'panel' });
});

test('presenting keeps them out of the page until the teacher opens their own window', () => {
  assert.deepEqual(liveAnswersPlace({ present: true, popped: false, sharing: false }), { render: false, page: 'nothing' });
  assert.deepEqual(liveAnswersPlace({ present: true, popped: true, sharing: false }), { render: true, page: 'nothing' });
});

test('sharing the screen in a call hides them in the page and says why', () => {
  assert.deepEqual(liveAnswersPlace({ present: false, popped: false, sharing: true }), { render: false, page: 'share-note' });
  assert.deepEqual(liveAnswersPlace({ present: false, popped: true, sharing: true }), { render: true, page: 'nothing' });
});

test('popped out while teaching normally, the page keeps a note where they were', () => {
  assert.deepEqual(liveAnswersPlace({ present: false, popped: true, sharing: false }), { render: true, page: 'window-note' });
});

test('no case shows the panel in the page while presenting or sharing', () => {
  for (const present of [true, false]) for (const popped of [true, false]) for (const sharing of [true, false]) {
    const place = liveAnswersPlace({ present, popped, sharing });
    if (present || sharing) assert.notEqual(place.page, 'panel');
  }
});

test('a pop-out window’s layout follows its size', () => {
  assert.equal(popoutLayout(400, 112), 'compact');
  assert.equal(popoutLayout(380, 150), 'compact');
  assert.equal(popoutLayout(280, 600), 'compact');
  assert.equal(popoutLayout(640, 720), 'standard');
  assert.equal(popoutLayout(480, 720), 'standard');
  assert.equal(popoutLayout(980, 680), 'wide');
  assert.equal(popoutLayout(1040, 760), 'wide');
});
