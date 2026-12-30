// Every lesson is one of three types (src/lib/lessonMode.ts): online, face-to-face with devices,
// face-to-face with printouts (stored as printouts). An older lesson with no mode is online, and one
// stored as f2f (“Face-to-face”, before there were three types) is read as devices, which does all it
// did. Self-practice and older exams have no mode and keep every option. What each type can do is one table. Self-practice
// is homework, practice and flashcards (src/lib/itemKind.ts); the class page's dates and folded topics
// come from src/lib/classList.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const out = await mkdtemp(join(tmpdir(), 'lesson-modes-'));
await build({ entryPoints: ['src/lib/lessonMode.ts', 'src/lib/itemKind.ts', 'src/lib/classList.ts', 'src/components/suiteIcons.ts'], bundle: true, format: 'esm', platform: 'node', outdir: out });
const load = (f) => import(pathToFileURL(join(out, f)));
const m = await load('lib/lessonMode.js'), k = await load('lib/itemKind.js'), list = await load('lib/classList.js'), marks = await load('components/suiteIcons.js');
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
  assert.equal(m.lessonModeOf({ mode: 'printouts' }), 'printouts');
  assert.equal(m.modeOfItem({ type: 'lesson', mode: 'printouts' }), 'printouts');
  assert.equal(m.lessonModeOf(undefined, { mode: 'printouts' }), 'printouts');
  assert.equal(m.lessonModeOf({ mode: 'online' }, { mode: 'printouts' }), 'online');
  assert.equal(m.lessonModeOf({ mode: 'f2f' }, { mode: 'printouts' }), 'devices', 'an older f2f is a stored mode too, so it wins when it comes first');
});

// Every value a saved lesson can hold in `mode`, and the type it is read as.
const STORED = [['online', 'online'], ['devices', 'devices'], ['printouts', 'printouts'], ['f2f', 'devices']];
const NOT_STORED = [undefined, null, '', 'paper', 'F2F', 'Printouts', 'face-to-face', 0, 1, true, {}, ['f2f']];
const ABILITIES = ['plansOnPaper', 'canTryAsLearner', 'canPrint', 'canSendPdf', 'canTeachLive', 'canTrack', 'canInteract', 'hasVideoRoom', 'playsOnScreen', 'checksAnswers', 'hasReports', 'learnersOpenIt'];
const abilities = (mode) => Object.fromEntries(ABILITIES.map((f) => [f, m[f](mode)]));

test('every stored value, an older one or none at all, is read as the right type', () => {
  for (const [stored, type] of STORED) {
    assert.equal(m.storedModeOf({ mode: stored }), type, stored);
    assert.equal(m.lessonModeOf({ mode: stored }), type, stored);
    assert.equal(m.modeOrDefault(stored), type, stored);
    assert.equal(m.modeOfItem({ type: 'lesson', mode: stored }), type, 'a class lesson stored as ' + stored);
    assert.equal(m.modeOfItem({ ltype: 'lesson', mode: stored }), type, 'a lesson file stored as ' + stored);
    assert.equal(m.modeOfItem({ mode: stored }), type, 'a lesson with no type written, stored as ' + stored);
    assert.equal(k.kindOfItem({ type: 'lesson', mode: stored }), type, 'the icon and name of a lesson stored as ' + stored);
    assert.equal(k.kindLabel({ type: 'lesson', mode: stored }), m.MODE_LABEL[type]);
    assert.ok(m.MODES.includes(m.storedModeOf({ mode: stored })), 'what is read is always one of the three types');
    for (const type of ['homework', 'practice', 'exam', 'flashcards']) assert.equal(m.modeOfItem({ type, mode: stored }), null, `${type} has no type, whatever is stored`);
  }
  for (const none of NOT_STORED) {
    assert.equal(m.storedModeOf({ mode: none }), undefined, JSON.stringify(none) + ' is no stored mode');
    assert.equal(m.lessonModeOf({ mode: none }), 'online', JSON.stringify(none) + ' is online');
    assert.equal(m.modeOrDefault(none), 'online');
    assert.equal(m.modeOfItem({ type: 'lesson', mode: none }), 'online');
  }
  assert.equal(m.storedModeOf(), undefined);
  assert.equal(m.storedModeOf(null, undefined, {}), undefined);
});

test('every stored value has the abilities of its type', () => {
  for (const [stored, type] of STORED) {
    assert.deepEqual(abilities(m.modeOfItem({ type: 'lesson', mode: stored })), abilities(type), stored);
    // Even a value handed over as it was saved, without being read first, never misses the table.
    assert.deepEqual(abilities(stored), abilities(type), stored + ', as saved');
  }
  for (const none of NOT_STORED) assert.deepEqual(abilities(m.modeOfItem({ type: 'lesson', mode: none })), abilities('online'), JSON.stringify(none));
  assert.notDeepEqual(abilities('printouts'), abilities('devices'));
  assert.deepEqual(abilities(null), abilities(undefined), 'something that is not a lesson keeps every option, null or not given');
});

test('a lesson saved as Face-to-face before there were three types does all it did', () => {
  const saved = { type: 'lesson', title: 'Made last week', mode: 'f2f' };
  for (const lesson of [saved, { ltype: 'lesson', mode: 'f2f' }, { mode: 'f2f' }]) {
    const mode = m.modeOfItem(lesson);
    assert.equal(m.canTeachLive(mode), true, 'it can be taught live');
    assert.equal(m.learnersOpenIt(mode), true, 'a learner can open it');
    assert.equal(m.canTrack(mode), true, 'answers and progress are there');
    assert.equal(m.hasReports(mode), true, 'results and the lesson recap are there');
    assert.equal(m.checksAnswers(mode), true, 'answers are checked');
    assert.equal(m.canInteract(mode), true);
    assert.equal(m.playsOnScreen(mode), true);
    assert.equal(m.canPrint(mode), true, 'it is printed');
    assert.equal(m.canSendPdf(mode), true);
    assert.equal(m.canTryAsLearner(mode), true, 'and it gains As a learner');
    assert.equal(m.plansOnPaper(mode), false);
    assert.equal(m.hasVideoRoom(mode), false, 'it is taught in the room');
  }
  assert.equal(k.kindLabel(saved), 'Face-to-face, with devices');
  assert.equal(k.KIND_ICON[k.kindOfItem(saved)], 'lessonDevices');
  // It is not the printouts type, which has no live lesson and which learners do not open.
  const paper = m.modeOfItem({ type: 'lesson', mode: 'printouts' });
  assert.equal(m.canTeachLive(paper), false);
  assert.equal(m.learnersOpenIt(paper), false);
  assert.equal(m.hasReports(paper), false);
});

test('nothing new is stored as f2f, and each type has its icon and colour under its stored value', async () => {
  assert.ok(!m.MODES.includes('f2f'));
  for (const table of [m.MODE_LABEL, m.MODE_ABOUT, m.MODE_ICON, k.KIND_LABEL, k.KIND_ICON]) assert.ok(!('f2f' in table));
  assert.deepEqual(Object.keys(m.MODE_LABEL), m.MODES);
  assert.deepEqual(Object.keys(m.MODE_ABOUT), m.MODES);
  assert.deepEqual(Object.keys(m.MODE_ICON), m.MODES);
  // Its file, its tile and its menu item: one shape each, in the colour of Lessons.
  const drawn = m.MODES.map((mode) => marks.iconMarkup(marks.FILE_LOOK[mode].icon));
  assert.equal(new Set(drawn).size, m.MODES.length, 'a shape of its own for each type');
  for (const mode of m.MODES) assert.equal(marks.FILE_LOOK[mode].colour, marks.APP_COLOURS.lessons, mode);
  for (const kind of Object.keys(k.KIND_ICON)) assert.ok(marks.FILE_LOOK[kind], 'a file look for ' + kind);
  assert.equal(marks.FILE_LOOK.f2f, undefined);
  for (const f of ['src/components/lessonMode.css', 'src/styles.css']) assert.doesNotMatch(await readFile(f, 'utf8'), /['-]f2f\b/, 'no style is left under the older value');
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
  assert.deepEqual(table('online'), { ...screen, canPrint: true, hasVideoRoom: true }, 'online: live, printed, and the only one with a video room');
  assert.deepEqual(table('devices'), { ...screen, canPrint: true }, 'devices: live and printed, no video room');
  assert.deepEqual(table('printouts'), { plansOnPaper: true, canPrint: true, canSendPdf: true }, 'printouts: paper only, nothing live');
  assert.deepEqual(table(null), { ...screen, canPrint: true }, 'self-practice and older exams keep every option but video');
});

test('names, icons and the changed message follow the house style', () => {
  assert.deepEqual(m.MODES, ['online', 'devices', 'printouts']);
  assert.deepEqual(m.MODE_LABEL, { online: 'Online lesson', devices: 'Face-to-face, with devices', printouts: 'Face-to-face, with printouts' });
  assert.deepEqual(m.MODE_ICON, { online: 'lessonOnline', devices: 'lessonDevices', printouts: 'lessonF2f' });
  assert.match(m.switchedMessage('printouts'), /with printouts now\. You can print it as a worksheet\.$/);
  assert.match(m.switchedMessage('devices'), /with devices now\. You can teach it live or print it\.$/);
  assert.match(m.switchedMessage('online'), /online lesson now\. You can teach it live or print it\.$/);
  for (const to of m.MODES) assert.doesNotMatch(m.switchedMessage(to), /!|student|user/i);
});

test('homework, practice and flashcards are self-practice; an older exam stays an exam', () => {
  for (const type of ['homework', 'practice', 'flashcards']) {
    assert.equal(k.kindLabel({ type }), type === 'flashcards' ? 'Flashcards' : 'Self-practice');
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
  assert.deepEqual([list.dateOnRow(lesson('a', 0), now), list.dateOnRow(lesson('a', 1), now)], ['Today', 'Tomorrow']);
  assert.equal(list.dateOnRow({ type: 'homework', due: now - day }, now), 'Was due yesterday');
  assert.equal(list.dateOnRow({ type: 'homework', due: now + 4 * day }, now), 'By Sunday');
  assert.equal(list.dateOnRow({ type: 'practice', due: now + 1000 }, now), 'By today');
  assert.equal(list.dateOnRow({ type: 'practice', due: null }, now), '');
  assert.equal(list.dateOnRow({ type: 'homework', due: now - 2 * day }, now), 'Was due Mon 11 January');
  assert.deepEqual(list.monthNumbers([lesson('a', -3), lesson('b', 3), { type: 'homework', due: now + day }, { type: 'practice' }], now), { taught: 1, set: 1 });
  assert.equal(list.monthNumbers([{ type: 'homework', due: now + 40 * day }], now).set, 0, 'due next month is not due this month');
  const topics = [{ id: '1' }, { id: '2' }, { id: '3' }];
  assert.equal(list.topicForNew(topics, (t) => t.id === '3'), '2');
  assert.equal(list.topicForNew(topics, () => true), '3');
  assert.equal(list.topicForNew([], () => false), null);
  // The latest empty topic first, before the next lesson's, but never one learners can't see.
  assert.equal(list.topicForNew(topics, () => false, '1', (t) => t.id !== '1'), '3');
  assert.equal(list.topicForNew([...topics, { id: '4', hidden: true }], () => false, '1', (t) => t.id === '4'), '1');
  // Never a topic learners can't see or open, unless there is no other; the next lesson's topic comes first.
  const mixed = [{ id: '1' }, { id: '2' }, { id: '3', hidden: true }, { id: '4', locked: true }];
  assert.equal(list.topicForNew(mixed, () => false), '2');
  assert.equal(list.topicForNew(mixed, () => false, '1'), '1');
  assert.equal(list.topicForNew(mixed, () => false, '3'), '2');
  assert.equal(list.topicForNew([{ id: '3', hidden: true }], () => false), '3');
});

test('a class card says what is in the class: lessons, or self-practice, and is empty only with neither', () => {
  const of = (...types) => list.countWords(types.map((type) => ({ type })));
  assert.equal(of(), 'No lessons yet');
  assert.equal(of('practice'), '1 self-practice', 'a class with self-practice is not empty');
  assert.equal(of('homework', 'flashcards', 'exam'), '2 self-practice · 1 exam');
  assert.equal(of('lesson', 'practice'), '1 lesson, none planned');
});
