// Predictive typing without a browser: how fast it learns, when it says nothing, and what it never keeps.
import assert from 'node:assert/strict';
import test from 'node:test';
import { engine, firstDay, heldOut, lessons, teachers } from './predict-measure.mjs';
import { TEACHERS } from './predict-teachers.mjs';

const all = await engine(), { Predictor, commonWords, onlyMine, onlyMyClass, tasksToRead, bankLines, sentences, fewer, rest, TUNE, MOST } = all;
const ctx = { kind: 'instruction' }, says = (p, text, c = ctx) => p.offer(text, c)?.text ?? null;
const kept = (p) => p.save().rows.map((r) => r[0]).join(' | ');

test('common instructions are finished on the first day, and only when it is sure', () => {
  const p = new Predictor();
  assert.match(says(p, 'Read the text and answer the ') ?? '', /^questions\.?$/);
  assert.equal(says(p, 'Learners work in pairs and discuss the', { kind: 'doc' }), ' questions.');
  for (const s of ['', 'R', 'Re', 'Look at the ', 'The castle was built in ', 'My favourite ', 'Read the text about ']) assert.equal(says(p, s), null, s);
});
test('two words or more are offered only where this teacher has written them: once as a whole line of the same kind, or twice', () => {
  const s = 'Read the text and answer the questions.', from = 'Read the text and answer ', p = new Predictor();
  assert.equal(says(p, from), null, 'not from the bank alone'); p.learn(s, ctx); assert.equal(says(p, from), 'the questions.', 'once, as a whole line');
  const q = new Predictor(), two = 'Sketch the harbour from memory. Then swap.'; q.learn(two, ctx); assert.ok(!/\S\s+\S/.test((says(q, 'Sketch the harbour ') ?? '').trim()), 'once, beside another sentence');
  q.learn(two, ctx); assert.match(says(q, 'Sketch the harbour ') ?? '', /^from memory/, 'twice');
  const t = new Predictor(), text = { kind: 'text' }; t.learn('Sketch the harbour from memory.', text); assert.ok(!/\S\s+\S/.test((says(t, 'Sketch the harbour ', text) ?? '').trim()), 'a line in a task has to be written twice');
});
test('a sentence written once is offered the next time from its first two or three words', () => {
  for (const [s, from] of [['Interview two classmates about their pets and report back to the group.', 'Interview two classmates '], ['Sketch the machine in the story and label its parts.', 'Sketch the machine '], ['Compare your shopping list with another pair.', 'Compare your shopping ']]) {
    const p = new Predictor(); assert.equal(says(p, from), null); p.learn(s, ctx);
    const got = says(p, from); assert.ok(got && /\S\s\S/.test(got) && s.startsWith(from + got), `${from}→ ${got}`);
  }
});
test('a sentence left half written does not stop the rest of it being offered', () => {
  const p = new Predictor(); p.learn('Read the text and answer', ctx); assert.match(says(p, 'Read the text and answer the ') ?? '', /^questions/);
  for (let i = 0; i < 4; i++) p.learn('Read the text', ctx); assert.match(says(p, 'Read the text and answer the ') ?? '', /^questions/);
  p.learn('Read the text and answer the questions.', ctx); assert.match(says(p, 'Read the text and answer ') ?? '', /^the questions/);
});
test('part of a word is finished, whatever its capitals, and with either apostrophe', () => {
  const p = new Predictor(); p.learn('Highlight the verbs you don’t know yet.', ctx);
  assert.equal(says(p, 'highlight the verbs you don\'t kn'), 'ow yet.');
});
test('lately beats long ago, and often beats once', () => {
  let now = Date.UTC(2026, 0, 5); const p = new Predictor(false, () => now);
  for (let i = 0; i < 3; i++) p.learn('Share your story with the whole class.', ctx);
  now += 200 * 86400e3; for (let i = 0; i < 3; i++) p.learn('Share your story with your new partner.', ctx);
  assert.match(says(p, 'Share your story with ') ?? '', /^your new partner/);
});
test('turned down, a suggestion soon stops; written by hand after all, it comes back', () => {
  const p = new Predictor(), s = 'Interview two classmates about their pets.', from = 'Interview two classmates '; p.learn(s, ctx); p.learn(s, ctx);
  let n = 0; for (let o; (o = p.offer(from, ctx)) && n < 9; n++) p.turnedDown(o, true);
  assert.ok(n > 0 && n <= 2, `after ${n}`);
  for (let i = 0; i < 9; i++) p.learn(s, ctx); assert.ok(says(p, from));
});
test('a teacher it is often wrong for hears from it only when it is surer', () => {
  const p = new Predictor(), was = p.sure; for (let i = 0; i < 8; i++) p.turnedDown({ text: 'x', sure: 1, key: 'k' + i }); assert.ok(p.sure > was + 0.1);
  for (let i = 0; i < 40; i++) p.cameTrue({ text: 'x', sure: 1, key: '' }); assert.equal(p.sure, TUNE.sure);
});
test('what follows what is learnt: the next sentence is offered after the one before it', () => {
  const p = new Predictor(); for (let i = 0; i < 5; i++) p.learn('Read the messages twice. Tick the ones you like.', ctx);
  assert.match(says(p, 'Read the messages twice. ') ?? '', /^Tick the ones/); assert.equal(says(p, 'Something else entirely. '), null);
});
test('names, numbers, addresses, links and passwords are never kept', () => {
  const p = new Predictor(false); p.setNames(['Zeynep Kaya', 'mark o’neil']);
  for (const s of ['Ask Zeynep about the homework and the test.', 'zeynep reads the text to the class.', 'Omar struggles with the past tense in writing.', 'Give the form to Mrs Aldridge before the lesson.', 'Write to ann.lee@example.com about the trip next week.', 'Open https://example.com/secret/page and read the text.', 'Call me on 07700 900123 after the lesson today.', 'The password is swordfish so keep it safe.', 'Use the code xK9fQ2 to join the lesson today.', 'Mark was late again so call his parents.', 'Meet me at www.school.org after the lesson today.'])
    p.learn(s, ctx);
  const all = kept(p).toLowerCase();
  for (const no of ['zeynep', 'omar', 'aldridge', 'ann', 'example', 'https', '07700', '900123', 'swordfish', 'xk9', 'mark', 'www', 'school']) assert.ok(!all.includes(no), `${no} in ${all}`);
  assert.match(all, /about the homework and the test/, 'the words round a name are');
});
test('a name learnt before the class was known is not offered once it is', () => {
  const p = new Predictor(false); for (let i = 0; i < 3; i++) p.learn('Rose was the first to finish the task.', ctx); p.setNames(['Rose Hill']);
  assert.ok(!/rose/i.test(says(p, 'Ros') ?? ''));
});
test('opened tasks count once however often they are opened', () => {
  const p = new Predictor(); for (let i = 0; i < 5; i++) p.read('Interview two classmates about their pets.', ctx); assert.equal(p.size, 1); assert.equal(p.save().rows[0][2], TUNE.read); assert.ok(TUNE.read < 1);
  p.read('The old lighthouse stood on the cliff for a hundred years.', { kind: 'text' }, false); assert.equal(p.size, 1, 'a reading text is not an instruction');
});
test('sentences are told apart, and “e.g.” and “1.” do not end one', () => {
  assert.deepEqual(sentences('Look at A. B is wrong. Use words, e.g. verbs. Go on').map((s) => s.trim()), ['Look at A. B is wrong.', 'Use words, e.g. verbs.', 'Go on']);
  const p = new Predictor(); p.learn('1. Interview two classmates about their pets.', ctx); assert.ok(says(p, '2. Interview two classmates '));
});
test('typing along with a suggestion shortens it, and a short line gets fewer words', () => {
  assert.equal(rest(' the questions.', 'Answer', 'Answer the'), ' questions.'); assert.equal(rest('ab', 'x', 'xab'), ''); assert.equal(rest('ab', 'x', 'xb'), null); assert.equal(rest('ab', 'xy', 'x'), null);
  assert.equal(fewer(' the questions with a partner.', 2), ' the questions'); assert.equal(fewer('swer the', 1), 'swer'); assert.equal(fewer('the', 0), '');
});
test('what is kept has a limit, comes back the same, and a key stays quick with all of it', () => {
  const p = new Predictor(), w = 'read listen write match find the a your partner answers questions text picture words about in with and then for'.split(' '); let r = 7; const next = () => w[(r = (r * 48271) % 2147483647) % w.length];
  for (let i = 0; i < MOST + 300; i++) p.learn(Array.from({ length: 9 }, next).join(' ') + '.', ctx);
  assert.ok(p.size <= MOST); const q = new Predictor(); q.load(JSON.parse(JSON.stringify(p.save()))); assert.equal(q.size, p.size);
  const ms = []; for (const t of heldOut().slice(0, 30)) for (let i = 1; i <= t.text.length; i++) { const at = performance.now(); p.offer(t.text.slice(0, i), ctx); ms.push(performance.now() - at); }
  ms.sort((a, b) => a - b); assert.ok(ms[Math.floor(ms.length * 0.95)] < 5, `95th percentile ${ms[Math.floor(ms.length * 0.95)]} ms`);
});
test('the bank holds nothing from our prepared lessons, no learner called a student, and no exclamation marks', () => {
  const plain = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').trim(), bank = new Set(bankLines().map((b) => plain(b.text)));
  for (const h of heldOut()) assert.ok(!bank.has(plain(h.text)), h.text);
  for (const b of bankLines()) assert.ok(!/student|!|\b(?:cambridge|oxford|pearson|ielts|toefl)\b/i.test(b.text), b.text);
});
test('for simulated teachers it is right most of the time', () => {
  for (const [n, s] of Object.entries(teachers(Predictor, TEACHERS, [3]))) assert.ok(s.right / s.shown > 0.75, `after ${n} tasks: ${s.right} of ${s.shown}`);
});
test('the rest of a long word is offered from the first day, never where a name may be', () => {
  const p = new Predictor(); assert.match(says(p, 'Find the right inform') ?? '', /^ation/); assert.match(says(p, 'Do it again tomor') ?? '', /^row/);
  for (const s of ['Ask Christ', 'They met Alexan', 'Write to info@exam', 'The code is AB', 'Look at x_inform']) assert.equal(says(p, s), null, s);
  p.setNames(['Chris Tomato']); assert.equal(says(p, 'We ate a toma'), null);
});
test('every common word is spelled as it is in Britain', async () => {
  const { default: nspell } = await import('nspell'), { readFileSync } = await import('node:fs'), at = (x) => readFileSync('node_modules/dictionary-en-gb/index.' + x), d = nspell(at('aff'), at('dic'));
  assert.deepEqual([...commonWords().keys()].filter((w) => !d.correct(w) && !d.correct(w[0].toUpperCase() + w.slice(1))), []);
});
test('lessons made already are read, but only a teacher’s own words', () => {
  const p = new Predictor(), doc = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
  for (const x of tasksToRead([{ title: 'Before the trip', instructions: 'Sketch the harbour from memory.', content: doc('The lighthouse keeper waited for spring.') }, { title: 'x', instructions: 'Juggle three oranges quickly.', fromHub: true }])) p.read(x.text, x.ctx, x.all);
  assert.match(says(p, 'Sketch the harbour ') ?? '', /^from memory/); assert.ok(!/lighthouse keeper|Juggle/.test(kept(p)));
  const again = new Predictor(); again.load(JSON.parse(JSON.stringify(p.save()))); assert.equal(says(again, 'They saw a lightho', { kind: 'text' }), 'use', 'its long words are remembered');
  const f = { owner: 'me', members: {} }; assert.ok(onlyMine('me', f)); assert.ok(onlyMine('me', { ...f, members: { a: { role: 'view' } } }));
  for (const other of [{ owner: 'you' }, { createdBy: 'you' }, { members: { a: { role: 'edit' } } }, { members: { a: { role: 'suggest' } } }, { classes: { c: { role: 'edit' } } }, { link: { role: 'edit' } }]) assert.equal(onlyMine('me', { ...f, ...other }), false, JSON.stringify(other));
  assert.ok(onlyMyClass('me', { teacherId: 'me', coTeachers: { a: { role: 'viewer' } } })); assert.equal(onlyMyClass('me', { teacherId: 'me', coTeachers: { a: { role: 'co' } } }), false); assert.equal(onlyMyClass('me', { teacherId: 'you' }), false);
});
test('on the first day, in real lessons nobody looked at, seven in ten or more are right', () => {
  for (const n of [0, 5]) { const { heads, lines } = firstDay(all, lessons(true), n, 1); for (const s of [heads, lines]) assert.ok(s.right / s.shown >= 0.7, `${n} lessons: ${s.right} of ${s.shown}`); assert.ok(heads.withOne / heads.texts >= 0.35, `${n} lessons: in ${heads.withOne} of ${heads.texts}`); }
});
