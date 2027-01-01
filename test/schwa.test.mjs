// Schwa: which answer a question finds, and when it may speak first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { ANSWERS } from '../functions/schwa/answers.js';

const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());
const load = (p) => vite.ssrLoadModule(p), { match } = await load('/src/schwa/match.ts');

test('every question written down finds its own answer', () => {
  for (const a of ANSWERS) assert.equal(match(a.q).answer?.id, a.id, a.q);
});

test('teachers’ own words find the right answer', () => {
  const asks = {
    'How do I get my learner to see this?': 'learner-sees', 'how can my students see the lesson': 'learner-sees', 'How do I see an answer?': 'see-answers', 'how do I see my learners’ answers': 'see-answers', 'how do I see what learners see': 'as-learner', 'how do I see answers while learners work': 'teach-answers', 'show answers': 'teach-show-answers',
    'add students': 'learners-add', 'where can i find the groups': 'groups', 'my student forgot her pin': 'learner-pin', 'how to print worksheet': 'print', 'copy lesson to another class': 'lesson-copy',
    'dark mode': 'dark', 'i deleted a file by mistake how can I restore it': 'bin', 'make a class': 'class-make', 'easier version of a task': 'easier', 'add pictures': 'picture',
    'paste words into flashcards from excel': 'cards-import', 'repeat session weekly': 'repeat', 'invite a teacher': 'invite', 'take the register': 'attendance', 'phonetic symbols': 'ipa',
    'upload a pdf': 'pdf', 'zoom link': 'meeting-link', 'powerpoint': 'powerpoint', 'share document': 'doc-share', 'dictation': 'add:dictation', 'voice typing': 'doc-dictate', 'move several tasks': 'task-several', 'restore a deleted comment': 'comment-back', 'i deleted a task by mistake': 'task-back', 'reorder tabs': 'doc-tabs', 'where do i find deleted files': 'bin', 'homework': 'self-practice',
  };
  const wrong = Object.entries(asks).filter(([q, id]) => match(q).answer?.id !== id).map(([q, id]) => `${q}: ${match(q).answer?.id ?? match(q).kind + ' ' + (match(q).near ?? []).map((n) => n.id)}, not ${id}`);
  assert.deepEqual(wrong, []);
});

test('a question an answer covers only in part is not called sure', () => {
  for (const q of ['can I limit my class size', 'tick the register with names of who came', 'can I send lessons to moodle']) assert.equal(match(q).kind, 'near', q);
  // Two things have this name, an element and an app’s tool: both are offered.
  assert.ok(['stress', 'add:word-stress'].every((id) => match('word stress').near.some((n) => n.id === id)));
});

test('the device never says that a question isn’t about ELT Suite: the server is asked', () => {
  for (const q of ['What’s the capital of France?', 'Will it rain tomorrow?', 'who won the football', 'tell me a joke', 'recipe for soup', '???']) assert.equal(match(q).kind, 'near', q);
});

test('the first questions fit the page, and each one has an answer', async () => {
  const { STARTERS, ANYWHERE, startersFor } = await load('/src/schwa/starters.ts'), ids = ANSWERS.map((a) => a.id);
  for (const [place, three] of [...Object.entries(STARTERS), ['anywhere', ANYWHERE]]) {
    assert.equal(new Set(three).size, 3, place);
    for (const id of three) assert.ok(ids.includes(id), `${place}: ${id}`);
  }
  const at = [['/', ['start'], 'home'], ['/classes', ['start'], 'classes'], ['/class/a', ['start'], 'class'], ['/class/a/lesson/b', ['lesson', 'writing', 'paper'], 'lesson'], ['/doc/a', ['lesson', 'writing', 'paper'], 'lesson'], ['/my-files', ['files', 'start'], 'files'],
    ['/doc/a', ['collab', 'writing'], 'doc'], ['/doc/a', ['pdf'], 'pdf'], ['/doc/a', ['flashset'], 'cards'], ['/timetable', ['calendar', 'start'], 'calendar'], ['/people', ['start'], 'people'], ['/resource-hub', ['start'], 'hub'], ['/media/video/a', ['media'], 'media'], ['/settings', ['start'], 'settings']];
  for (const [path, says, place] of at) assert.equal(startersFor(path, says), STARTERS[place], path + ' ' + place);
  assert.equal(startersFor('/discuss', ['start']), ANYWHERE);
});

test('answers keep to the way ELT Suite writes', () => {
  const ids = new Set();
  for (const a of ANSWERS) {
    assert.ok(!ids.has(a.id) && ids.add(a.id), a.id);
    assert.ok(a.a.length <= 190, `${a.id} is long`);
    const text = a.q + ' ' + a.a;
    assert.doesNotMatch(text, /!|\bstudents?\b|\busers?\b|(?<!right-)\bclick\b|\bjust\b|\bsimply\b/i, a.id);
    assert.doesNotMatch(a.a, /\b(to|with|for|(?<!sign |handed )in|on|at|of|from|about)\.(\s|$)/, a.id);
    assert.ok(Array.isArray(a.show) && a.show.every((x) => typeof x === 'string' && x), a.id);
  }
});

// ------------------------------------------------------------------ the fifteen moments
const { count } = await load('/src/schwa/count.ts');
const { TIPS, TIP_IDS } = await load('/src/schwa/tips.ts');
const L = await load('/src/schwa/limits.ts');
const MIN = 60_000, DAY = 86_400_000, T0 = new Date('2027-01-11T09:00:00').getTime();
/** What a run of things that happened, one a second (or `gap` apart), ends by saying. */
const after = (list, gap = 1000) => { const c = {}; let out; list.forEach((h, i) => { out = count(c, h, T0 + i * gap); }); return out; };
const times = (n, h) => Array.from({ length: n }, () => h);
test('there are fifteen, each one short line about ELT Suite', () => {
  assert.equal(TIP_IDS.length, 15);
  for (const [id, t] of Object.entries(TIPS)) { assert.ok(t.say.length <= 44 && /\.$/.test(t.say) && !/!/.test(t.say), id); assert.ok(t.show.length || id === 'ask', id); }
});
test('each moment comes when it should, and not before', () => {
  const cards = (n) => Array.from({ length: n }, () => [['word-pasted'], ['card-added']]).flat();
  const add = (n = 1, had = 0, cls = 'c') => ['learners-added', { cls, n, had }];
  const step = (id = 't', mouse = true) => ['task-stepped', { id, mouse }];
  const copy = (tasks, to = 'b') => ['task-copied', { from: 'a', to, tasks }];
  const session = (w, cls = 'c', repeats = false) => ['session-made', { cls, start: T0 + w * 7 * DAY, repeats }];
  const says = {
    several: [times(3, ['moved', { n: 1, to: 'f' }])],
    'whole-lesson': [times(3, copy(6))],
    'word-list': [cards(4)],
    'all-learners': [[add(1, 0), add(1, 1), add(1, 2)]],
    'every-week': [[session(0), session(1), session(2)]],
    'drag-task': [times(4, step())],
    'gap-words': [[['word-box', { gaps: 3, empty: true }]]],
    ask: [[['search-closed', { none: 2, opened: false }]], times(2, ['search-closed', { none: 1, opened: false }])],
    'copy-look': [times(2, ['look-refused'])],
    viewing: [times(5, ['viewing-key'])],
    pdf: [[['print-key', { canPrint: false, canSend: true }]]],
    'lesson-cards': [[['lesson-left', { words: 5 }]]],
    'cards-class': [[['cards-made', { set: 'a' }], ['cards-made', { set: 'b' }]]],
    dense: [[['printed', { pages: 5, dense: false, plain: true }]]],
    recap: [[['lesson-ended']]],
  };
  assert.deepEqual(Object.keys(says).sort(), [...TIP_IDS].sort());
  for (const [id, runs] of Object.entries(says)) for (const run of runs) { assert.equal(after(run).tip, id); if (run.length > 1) assert.equal(after(run.slice(0, -1)).tip, undefined, `${id} too early`); }
  const quiet = {
    'files moved to different folders': [['moved', { n: 1, to: 'f' }], ['moved', { n: 1, to: 'g' }], ['moved', { n: 1, to: 'f' }]],
    'a long lesson, a few tasks': times(3, copy(7)),
    'typed words': times(6, ['card-added']),
    'a new learner now and then': [add(1, 12), add(1, 13), add(1, 14)],
    'a class with a session that repeats': [session(0, 'c', true), session(0), session(1), session(2)],
    'moved with the keyboard': times(5, step('t', false)),
    'a word box already filled': [['word-box', { gaps: 5, empty: false }]],
    'a search that found it': [['search-closed', { none: 1, opened: false }], ['search-closed', { none: 0, opened: true }], ['search-closed', { none: 1, opened: false }]],
    'a lesson with few words': [['lesson-left', { words: 4 }]],
    'a short print': [['printed', { pages: 4, dense: false, plain: true }]],
    'the same set twice': times(2, ['cards-made', { set: 'a' }]),
  };
  for (const [what, run] of Object.entries(quiet)) assert.equal(after(run).tip, undefined, what);
  assert.equal(after(times(3, ['moved', { n: 1, to: 'f' }]), 6 * MIN).tip, undefined, 'moved over a long time');
  assert.equal(after([add(1, 0), add(1, 1), add(1, 2)], 11 * MIN).tip, undefined, 'learners added over a long time');
});
test('using the thing ends its tip', () => {
  for (const [h, id] of [[['moved', { n: 3, to: 'f' }], 'several'], [['lesson-copied'], 'whole-lesson'], [['list-pasted'], 'word-list'], [['learners-added', { cls: 'c', n: 9, had: 0 }], 'all-learners'], [['task-dragged'], 'drag-task'], [['gap-words'], 'gap-words'], [['look-copied'], 'copy-look'], [['lesson-cards'], 'lesson-cards'], [['cards-used'], 'cards-class'], [['dense'], 'dense'], [['recap'], 'recap']]) assert.equal(count({}, h, T0).used, id);
  assert.equal(L.maySay('dense', L.used(L.NOTHING, 'dense', T0), T0 + 90 * DAY, T0), false);
});
test('counts hold numbers and ids, never anything a teacher types', () => {
  const c = {};
  for (const h of [['word-pasted'], ['card-added'], ['viewing-key'], ['search-closed', { none: 1, opened: false }], ['learners-added', { cls: 'c1', n: 1, had: 0 }]]) count(c, h, T0);
  assert.deepEqual(c, { pasted: false, pastes: 1, keys: 1, none: 1, names: { cls: 'c1', at: [T0] } });
});
test('twice a day at most, half an hour apart, never at the start of a visit', () => {
  let k = L.NOTHING;
  assert.equal(L.maySay('several', k, T0 + 4 * MIN, T0), false);
  assert.equal(L.maySay('several', k, T0 + 5 * MIN, T0), true);
  k = L.seen(k, 'several', T0 + 5 * MIN);
  assert.equal(L.maySay('viewing', k, T0 + 34 * MIN, T0), false);
  assert.equal(L.maySay('viewing', k, T0 + 35 * MIN, T0), true);
  assert.equal(L.maySay('several', k, T0 + 60 * MIN, T0), false, 'the same tip twice in a day');
  k = L.seen(k, 'viewing', T0 + 35 * MIN);
  assert.equal(L.maySay('pdf', k, T0 + 5 * 60 * MIN, T0), false);
  assert.equal(L.maySay('pdf', k, T0 + DAY, T0), true);
  k = L.seen(k, 'several', T0 + DAY);
  assert.equal(L.over(k, 'several'), true, 'left twice');
});
test('something new at most once a week, and after looking stuck and a quicker way', () => {
  const k = L.seen(L.NOTHING, 'dense', T0);
  assert.equal(L.maySay('recap', k, T0 + 6 * DAY, T0), false);
  assert.equal(L.maySay('recap', k, T0 + 7 * DAY, T0), true);
  assert.equal(L.maySay('viewing', k, T0 + DAY, T0), true);
  assert.equal(L.first(['dense', 'several', 'viewing']), 'viewing');
  assert.equal(L.first(['dense', 'several']), 'several');
});
test('Not now is for good for that tip, and three in a row are a quiet month', () => {
  let k = L.notNow(L.NOTHING, 'dense', T0);
  assert.equal(L.maySay('dense', k, T0 + 400 * DAY, T0), false);
  assert.equal(L.maySay('viewing', k, T0 + DAY, T0), true);
  assert.equal(L.notNow(L.shown(L.notNow(k, 'pdf', T0)), 'viewing', T0).quiet, 0, 'Show me in between starts the count again');
  k = L.notNow(L.notNow(k, 'pdf', T0), 'viewing', T0);
  assert.equal(L.maySay('several', k, T0 + 29 * DAY, T0), false);
  assert.equal(L.maySay('several', k, T0 + 31 * DAY, T0), true);
});

test('a teacher who asks about their own name gets their own name, at once, and never a learner’s', () => {
  for (const q of ['How do I change the name my learners see?', 'How do I change my own name?', 'What name do my learners see?', 'change my name']) {
    const m = match(q);
    assert.equal(m.kind, 'answer', q); assert.equal(m.answer.id, 'profile-picture', q);
  }
  assert.equal(match('How do I change a learner’s name?').answer.id, 'learner-rename');
});
