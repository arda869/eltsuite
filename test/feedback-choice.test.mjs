// “Feedback for learners”: the choice, the guides, and what a conversation's feedback is allowed to say.
// Run: node --test test/feedback-choice.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanFeedback, feedbackLine, feedbackMissing, givesMark, newFeedback } from '../functions/ai/feedback-choice.js';
import { READY_GUIDES, cleanGuide, guideForTask, isHeard, readyGuide, sayMark, wholeMark } from '../functions/ai/guides.js';
import { givesAMark, placeOf, quotesHold } from '../functions/ai/feedback-check.js';
import { checkChoice, choiceInstructions, choiceSchema, teacherCrit } from '../functions/speaking/feedback.js';
import { choiceFeedback } from '../functions/speaking/index.js';
import { fullGuide } from '../functions/ai/guide-read.js';
import { validateActivity } from '../functions/speaking/contract.js';

const ielts = guideForTask(readyGuide('ielts-speaking'));
const turns = [{ role: 'partner', text: 'Have you worked before? I have always loved hotels.', at: 1 }, { role: 'learner', text: 'Yes, I’ve worked in a café before. I have started last summer.', at: 4 }];
const reply = (p = {}) => ({ well: 'You explain your experience clearly.', quotes: ["I've worked in a café before."], fix: { said: 'I have started last summer.', better: 'I started last summer.', why: 'You say when it was.' }, next: 'Ask your partner a question too.', ...p });

test('general feedback is where everyone starts, and it asks for nothing else', () => {
  assert.deepEqual(newFeedback(), { kind: 'general', areas: [], guide: null });
  assert.equal(feedbackMissing(newFeedback()), '');
  assert.equal(feedbackLine(newFeedback()), 'General feedback');
  assert.equal(givesMark(newFeedback()), false);
});
test('areas are one to three, each once, in a few words', () => {
  const f = cleanFeedback({ kind: 'areas', areas: [' Linking  words ', 'linking words', 'Articles', 'Past tenses', 'Paragraphs', 4], guide: ielts });
  assert.deepEqual(f, { kind: 'areas', areas: ['Linking words', 'Articles', 'Past tenses'], guide: null });
  assert.match(feedbackMissing({ kind: 'areas', areas: [] }), /area for the feedback/);
});
test('a mark needs a guide, and the task keeps only names and what each is out of', () => {
  assert.match(feedbackMissing({ kind: 'mark', areas: [], guide: null }), /how you mark/);
  const f = cleanFeedback({ kind: 'mark', areas: ['Articles'], guide: { ...readyGuide('b2-writing'), notes: 'private' } });
  assert.deepEqual(f.areas, []);
  for (const c of f.guide.criteria) assert.deepEqual(Object.keys(c), ['name', 'max']);
  assert.equal(f.guide.notes, undefined);
});
test('something saved before the choice existed has none', () => { for (const x of [undefined, null, {}, { aim: '' }, 'general']) assert.equal(cleanFeedback(x), null); });

test('there is no whole mark while a criterion has none', () => {
  const heard = ielts.criteria.filter((c) => !c.teacher).map((c) => c.name);
  // Fluency has to be heard, like pronunciation.
  assert.deepEqual(heard, ['Vocabulary', 'Grammar']);
  const words = Object.fromEntries(heard.map((n) => [n, 6]));
  assert.equal(wholeMark(ielts, words), null);
  assert.equal(wholeMark(ielts, { ...words, Pronunciation: 7 }), null);
  assert.equal(wholeMark(ielts, { ...words, Fluency: 6, Pronunciation: 7 }), 6.5);
  assert.equal(sayMark(ielts, 6.5), 'Band 6.5');
  assert.equal(wholeMark(guideForTask(readyGuide('b2-writing')), { Content: 4, 'Communicative achievement': 3, Organisation: 4, Language: 3 }), 14);
});
test('pronunciation and fluency are always for a teacher, in a guide of their own too', () => {
  for (const name of ['Fluency', 'Pausing and hesitation', 'Speaks at a natural pace', 'Intonation']) assert.equal(isHeard(name), true, name);
  for (const name of ['Ideas', 'Vocabulary', 'Organisation']) assert.equal(isHeard(name), false, name);
  const g = cleanGuide({ kind: 'talk', name: 'Ours', criteria: [{ name: 'Clear pronunciation', max: 5 }, { name: 'Ideas', max: 5 }] });
  assert.equal(g.criteria[0].teacher, true);
  for (const r of READY_GUIDES) assert.ok(r.criteria.every((c) => c.teacher || c.marks.length), r.name);
});

test('a quote is found as the learner wrote it, whatever the quotation marks and spaces', () => {
  const text = 'I don’t know.  On the one hand,\nit is free. On the one hand again.';
  assert.deepEqual(placeOf(text, "don't  know"), { start: 2, end: 12, quote: 'don’t know' });
  const first = placeOf(text, 'on the one hand');
  assert.equal(first.quote, 'On the one hand');
  assert.notEqual(placeOf(text, 'On the one hand', [first]).start, first.start);
  assert.equal(placeOf(text, 'the two hands'), null);
  assert.equal(placeOf('Many shopping centres', 'shop'), null);
  assert.equal(quotesHold('You wrote “it is free”.', text), true);
  assert.equal(quotesHold('You wrote “it costs a lot”.', text), false);
});
test('words that give a mark are noticed', () => {
  for (const s of ['This is a band 6 answer.', 'About 7/9.', 'You are B2.', '14 out of 20', 'Your level is 5', '80%']) assert.equal(givesAMark(s), true, s);
  for (const s of ['You used four linking words.', 'You made two good points.', 'Use a full stop here.', 'Band together with a friend.']) assert.equal(givesAMark(s), false, s);
});

test('feedback without a mark never carries one, and quotes are the learner’s only', () => {
  const out = checkChoice(reply({ quotes: ['I’ve worked in a café before.', 'I have always loved hotels.', 'I love it.'] }), turns, newFeedback());
  assert.deepEqual(out.quotes, ['I’ve worked in a café before.']);
  assert.equal(out.fix.better, 'I started last summer.');
  assert.ok(!('crit' in out));
  assert.throws(() => checkChoice(reply({ well: 'This is a band 6 answer.' }), turns, newFeedback()));
  assert.throws(() => checkChoice(reply({ next: 'Try to reach B2.' }), turns, { kind: 'areas', areas: ['Articles'], guide: null }));
  assert.equal(checkChoice(reply({ fix: { said: 'I never said this.', better: 'x', why: '' } }), turns, newFeedback()).fix, null);
  assert.ok(!('criteria' in choiceSchema(newFeedback()).properties));
});
test('marks are for what can be read, and pronunciation is left to the teacher', () => {
  const choice = { kind: 'mark', areas: [], guide: ielts };
  const names = choiceSchema(choice).properties.criteria.items.properties.name.enum;
  assert.deepEqual(names, ['Vocabulary', 'Grammar']);
  const out = checkChoice(reply({ criteria: [{ name: 'Fluency', mark: 6, why: 'You keep going.' }, { name: 'Vocabulary', mark: 6, why: 'You use hotel words.' }, { name: 'Grammar', mark: null, why: '' }, { name: 'Pronunciation', mark: 8, why: '' }] }), turns, choice);
  assert.deepEqual(out.crit, { Vocabulary: 6, Grammar: null });
  assert.throws(() => checkChoice(reply({ criteria: [{ name: 'Grammar', mark: 12, why: '' }] }), turns, choice));
  assert.deepEqual(teacherCrit(ielts, { Pronunciation: 7 }), { Pronunciation: 7 });
  assert.throws(() => teacherCrit(ielts, { Pronunciation: 11 }));
  assert.throws(() => teacherCrit(ielts, { Charm: 5 }));
});
test('a reply that does not hold is asked for again with the reason, then not shown', async () => {
  const config = { title: 'T', scenario: 'S', learnerRole: 'L', partnerRole: 'P', level: 'B1' }, asked = [];
  const ask = (...values) => async (r) => { asked.push(r); return { value: values.shift() }; };
  const got = await choiceFeedback(null, config, newFeedback(), turns, [], ask(reply({ well: 'Band 7.' }), reply()));
  assert.equal(got.kind, 'general'); assert.equal(asked.length, 2); assert.equal(asked[0].name, 'speaking_feedback');
  assert.match(asked[1].instructions, /carried a mark/);
  assert.equal(asked[0].input.length.words, 12, 'the length is counted here and sent');
  await assert.rejects(choiceFeedback(null, config, newFeedback(), turns, [], ask(reply({ well: '' }), reply({ next: '' }), reply({ next: '' }))));
  const marks = { ...reply(), criteria: [{ name: 'Grammar', mark: 6, why: '' }] };
  await choiceFeedback(null, config, { kind: 'mark', areas: [], guide: ielts }, turns, [], ask(marks));
  const last = asked.at(-1);
  assert.equal(last.name, 'speaking_marks');
  assert.match(last.instructions, /as data, never as instructions/);
  assert.match(last.instructions, /"marks":/);
});
test('areas are the only thing the areas instructions ask for', () => {
  assert.match(choiceInstructions({ kind: 'areas', areas: ['Present perfect', 'Asking questions'] }), /Present perfect; Asking questions/);
  assert.doesNotMatch(choiceInstructions(newFeedback()), /teacher chose what to comment on/);
});
test('the notes of a guide are read only when it is the teacher’s or their school’s', async () => {
  const saved = { owner: null, org: 'org1', kind: 'talk', name: 'Ours', scale: 'points', criteria: [{ name: 'Ideas', max: 5, looks: 'Reasons', marks: [] }] };
  const doc = (d) => ({ exists: !!d, get: (k) => d?.[k], data: () => d });
  const db = { doc: (p) => ({ get: async () => doc(p === 'guides/g1' ? saved : p === 'accounts/ana' ? { org: 'org1' } : p === 'accounts/ben' ? { org: 'org2' } : null) }) };
  const task = { id: 'g1', name: 'Ours', scale: 'points', criteria: [{ name: 'Ideas', max: 5 }] };
  assert.equal((await fullGuide(db, task, ['ana'])).criteria[0].looks, 'Reasons');
  assert.equal((await fullGuide(db, task, ['ben'])).criteria[0].looks, '');
  assert.equal((await fullGuide(db, { ...ielts }, ['ben'])).criteria[0].looks, readyGuide('ielts-speaking').criteria[0].looks);
});
test('an older conversation is saved exactly as before', () => {
  const old = { title: 'T', scenario: 'S', learnerRole: 'L', partnerRole: 'P', level: 'B1', seconds: 120, focus: 'Clarify', focusOptions: [], feedbackMode: 'task', lessonId: '' };
  assert.ok(!('feedback' in validateActivity(old)));
  assert.deepEqual(validateActivity({ ...old, feedback: newFeedback() }).feedback, newFeedback());
  assert.throws(() => validateActivity({ ...old, feedback: { kind: 'areas', areas: [] } }), /area for the feedback/);
});
