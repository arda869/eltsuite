// Lessons are online or face-to-face (src/lib/lessonMode.ts). An older lesson with no mode is
// online; homework, exams and practice have no mode and keep every option; switching only ever
// changes the mode, so nothing in the lesson is lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const out = await mkdtemp(join(tmpdir(), 'lesson-modes-'));
await build({ entryPoints: ['src/lib/lessonMode.ts'], bundle: true, format: 'esm', platform: 'node', outdir: out });
const m = await import(pathToFileURL(join(out, 'lessonMode.js')));

test('a lesson with no mode is online', () => {
  assert.equal(m.lessonModeOf({}), 'online');
  assert.equal(m.lessonModeOf(undefined), 'online');
  assert.equal(m.lessonModeOf({ mode: 'paper' }), 'online', 'an unknown value is treated as no mode');
  assert.equal(m.modeOfItem({ title: 'An older lesson' }), 'online');
  assert.equal(m.modeOfItem({ type: 'lesson' }), 'online');
  assert.equal(m.storedModeOf({}), undefined, 'reading an older lesson writes nothing: there is still no stored mode');
});

test('a stored mode is kept, and the first stored one wins', () => {
  assert.equal(m.lessonModeOf({ mode: 'f2f' }), 'f2f');
  assert.equal(m.modeOfItem({ type: 'lesson', mode: 'f2f' }), 'f2f');
  assert.equal(m.lessonModeOf(undefined, { mode: 'f2f' }), 'f2f');
  assert.equal(m.lessonModeOf({ mode: 'online' }, { mode: 'f2f' }), 'online');
});

test('homework, exams and practice have no mode and keep every option', () => {
  for (const type of ['homework', 'exam', 'practice']) {
    assert.equal(m.modeOfItem({ type }), null, type);
    assert.equal(m.modeOfItem({ ltype: type }), null, 'a lesson file of type ' + type);
    assert.equal(m.canPrint(null), true);
    assert.equal(m.canTryAsLearner(null), true);
  }
  assert.equal(m.modeOfItem(null), 'online', 'a lesson not loaded yet shows as online, never as nothing');
});

test('each mode offers its own options; switching back brings them back', () => {
  assert.equal(m.canPrint('f2f'), true);
  assert.equal(m.canPrint('online'), false);
  assert.equal(m.canTryAsLearner('online'), true);
  assert.equal(m.canTryAsLearner('f2f'), false);
  assert.equal(m.otherMode('online'), 'f2f');
  assert.equal(m.otherMode('f2f'), 'online');
  assert.equal(m.otherMode(undefined), 'f2f', 'an older (online) lesson switches to face-to-face');
  assert.equal(m.otherMode(m.otherMode('online')), 'online');
});

test('labels, icons and the switched message follow the house style', () => {
  assert.deepEqual(m.MODES, ['online', 'f2f']);
  assert.equal(m.MODE_LABEL.online, 'Online');
  assert.equal(m.MODE_LABEL.f2f, 'Face-to-face');
  assert.deepEqual(m.MODE_ICON, { online: 'lessonOnline', f2f: 'lessonF2f' });
  for (const to of m.MODES) {
    const said = m.switchedMessage(to);
    assert.match(said, to === 'f2f' ? /^This lesson is face-to-face now\. You can print it as a worksheet\.$/ : /^This lesson is online now\. You can teach it live\.$/);
    assert.doesNotMatch(said, /!|student|user/i);
  }
});
