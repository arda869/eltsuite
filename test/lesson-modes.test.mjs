// Every lesson is one of three types (src/lib/lessonMode.ts): online, face-to-face with devices,
// face-to-face with printouts (stored as f2f). An older lesson with no mode is online; self-practice
// and older exams have no mode and keep every option. What each type can do is one table. Self-practice
// is homework, practice and flashcards (src/lib/itemKind.ts); the class page's dates and folded topics
// come from src/lib/classList.ts.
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
await build({ entryPoints: ['src/lib/lessonMode.ts', 'src/lib/itemKind.ts', 'src/lib/classList.ts'], bundle: true, format: 'esm', platform: 'node', outdir: out });
const load = (f) => import(pathToFileURL(join(out, f)));
const m = await load('lessonMode.js'), k = await load('itemKind.js'), list = await load('classList.js');
const { creationTypeOf } = await import('../functions/ai/creation-type.js');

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

test('each type offers its own options, and changing back brings them back', () => {
  const table = (mode) => Object.fromEntries(['plansOnPaper', 'canTryAsLearner', 'canPrint', 'canSendPdf', 'canTeachLive', 'canTrack', 'canInteract', 'hasVideoRoom', 'playsOnScreen', 'checksAnswers', 'hasReports', 'learnersOpenIt'].filter((f) => m[f](mode)).map((f) => [f, true]));
  const screen = { canTryAsLearner: true, canSendPdf: true, canTeachLive: true, canTrack: true, canInteract: true, playsOnScreen: true, checksAnswers: true, hasReports: true, learnersOpenIt: true };
  assert.deepEqual(table('online'), { ...screen, hasVideoRoom: true }, 'online: a PDF to send, no Print');
  assert.deepEqual(table('devices'), { ...screen, canPrint: true }, 'devices: live and printed, no video room');
  assert.deepEqual(table('f2f'), { plansOnPaper: true, canPrint: true, canSendPdf: true }, 'printouts: paper only, nothing live');
  assert.deepEqual(table(null), { ...screen, canPrint: true, hasVideoRoom: true }, 'self-practice and older exams keep every option');
});

test('names, icons and the changed message follow the house style', () => {
  assert.deepEqual(m.MODES, ['online', 'devices', 'f2f']);
  assert.deepEqual(m.MODE_LABEL, { online: 'Online lesson', devices: 'Face-to-face, with devices', f2f: 'Face-to-face, with printouts' });
  assert.deepEqual(m.MODE_ICON, { online: 'lessonOnline', devices: 'lessonDevices', f2f: 'lessonF2f' });
  assert.match(m.switchedMessage('f2f'), /with printouts now\. You can print it as a worksheet\.$/);
  assert.match(m.switchedMessage('devices'), /with devices now\. You can teach it live or print it\.$/);
  assert.match(m.switchedMessage('online'), /online lesson now\. You can teach it live\.$/);
  for (const to of m.MODES) assert.doesNotMatch(m.switchedMessage(to), /!|student|user/i);
});

test('homework, practice and flashcards are self-practice; an older exam stays an exam', () => {
  for (const type of ['homework', 'practice', 'flashcards']) {
    assert.equal(k.kindLabel({ type }), 'Self-practice');
    assert.equal(k.groupOf(type), 'self');
  }
  assert.equal(k.kindLabel({ type: 'exam' }), 'Exam');
  assert.equal(k.kindOfItem({ type: 'lesson', mode: 'devices' }), 'devices');
  assert.equal(k.kindOfItem({ title: 'Older' }), 'online');
  assert.equal(k.NEW_SELF_PRACTICE, 'practice');
});

test('the AI never makes an exam', () => {
  assert.equal(creationTypeOf('exam'), 'practice');
  assert.equal(creationTypeOf('homework'), 'homework');
  assert.equal(creationTypeOf('practice'), 'practice');
  assert.equal(creationTypeOf('anything'), 'lesson');
});

test('the class page: the next lesson, finished topics, dates and this month', () => {
  const now = new Date(2027, 0, 13, 12).getTime(), day = 86400000;
  const lesson = (id, d, more = {}) => ({ id, type: 'lesson', title: id, topicId: 't', order: 0, schedule: d === null ? null : { at: now + d * day }, ...more });
  assert.equal(list.nextLesson([lesson('past', -1), lesson('later', 5), lesson('soon', 2), lesson('none', null)], now).id, 'soon');
  assert.equal(list.nextLesson([lesson('on', -1 / 24)], now).id, 'on', 'a lesson that has just started is still the next one');
  assert.equal(list.nextLesson([lesson('none', null)], now), undefined);
  assert.equal(list.allTaught([lesson('a', -3), lesson('b', -2)], now), 2);
  assert.equal(list.allTaught([lesson('a', -3), lesson('b', null)], now), 0, 'a lesson with no date is not taught yet');
  assert.equal(list.allTaught([lesson('a', -3), { type: 'homework', due: now + day }], now), 0, 'self-practice is still due');
  assert.equal(list.allTaught([], now), 0);
  assert.equal(list.dateOnRow(lesson('a', -2), now), 'Mon 11 January');
  assert.equal(list.dateOnRow({ type: 'homework', due: now + 4 * day }, now), 'By Sunday');
  assert.equal(list.dateOnRow({ type: 'practice', due: now + 1000 }, now), 'By today');
  assert.equal(list.dateOnRow({ type: 'practice', due: null }, now), '');
  assert.equal(list.dateOnRow({ type: 'homework', due: now - 2 * day }, now), 'Was due Mon 11 January');
  assert.deepEqual(list.monthNumbers([lesson('a', -3), lesson('b', 3), { type: 'homework', due: now + day }, { type: 'practice' }], now), { taught: 1, set: 1 });
  const topics = [{ id: '1' }, { id: '2' }, { id: '3' }];
  assert.equal(list.topicForNew(topics, (t) => t.id === '3'), '2');
  assert.equal(list.topicForNew(topics, () => true), '3');
  assert.equal(list.topicForNew([], () => false), null);
});
