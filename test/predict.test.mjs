// Predictive typing without a browser: how fast it learns, when it says nothing, and what it never keeps.
import assert from 'node:assert/strict';
import test from 'node:test';
import { engine, heldOut, teachers } from './predict-measure.mjs';
import { TEACHERS } from './predict-teachers.mjs';

const { Predictor, bankLines, sentences, fewer, rest, TUNE, MOST } = await engine();
const ctx = { kind: 'instruction' }, says = (p, text, c = ctx) => p.offer(text, c)?.text ?? null;
const kept = (p) => p.save().rows.map((r) => r[0]).join(' | ');

test('common instructions are finished on the first day, and only when it is sure', () => {
  const p = new Predictor();
  assert.match(says(p, 'Read the text and answer ') ?? '', /^the questions\.?$/);
  assert.equal(says(p, 'Learners work in pairs and discuss', { kind: 'doc' }), ' the questions.');
  for (const s of ['', 'R', 'Re', 'Look at the ', 'The castle was built in ', 'My favourite ', 'Read the text about ']) assert.equal(says(p, s), null, s);
});
test('a sentence written once is offered the next time from its first two or three words', () => {
  for (const [s, from] of [['Interview two classmates about their pets and report back to the group.', 'Interview two classmates '], ['Sketch the machine in the story and label its parts.', 'Sketch the machine '], ['Compare your shopping list with another pair.', 'Compare your shopping ']]) {
    const p = new Predictor(); assert.equal(says(p, from), null); p.learn(s, ctx);
    const got = says(p, from); assert.ok(got && s.startsWith(from + got), `${from}→ ${got}`);
  }
});
test('a sentence left half written does not stop the rest of it being offered', () => {
  const p = new Predictor(); p.learn('Read the text and answer', ctx); assert.match(says(p, 'Read the text and answer ') ?? '', /^the questions/);
  for (let i = 0; i < 4; i++) p.learn('Read the text', ctx); assert.match(says(p, 'Read the text and answer ') ?? '', /^the questions/);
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
  const p = new Predictor(); for (let i = 0; i < 5; i++) p.read('Interview two classmates about their pets.', ctx); assert.equal(p.size, 1); assert.equal(p.save().rows[0][2], 0.5);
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
