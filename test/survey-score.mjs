// Scored questionnaires (4.18): points for answers, a description for each score range, the learner's
// profile, the paper key and import. No personal answer is ever marked wrong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { newImportElement } from '../functions/ai/import-types.js';
import { nativeImportedElements } from '../functions/ai/import-elements.js';
import { checkImportElements } from '../functions/ai/import-validation.js';
import * as serverCore from '../functions/learning/question-core.js';

const bundle = await build({ stdin: { contents: "export * from './src/lib/surveyScore.ts'; export * from './src/lib/surveyPaper.ts'; export { splitKey, isQuestion, questionIds, QUESTION_TYPES } from './src/lib/questions.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

// “Are you a planner?”: three choice questions, a scale, and two questions that carry no points.
const questions = [
  { id: 'q1', type: 'single', prompt: 'You have a free Saturday. What do you do?', options: ['I see what happens.', 'I have one or two ideas.', 'I planned it on Monday.'], points: [1, 2, 3] },
  { id: 'q2', type: 'single', prompt: 'Your bag for a trip is…', options: ['packed an hour before.', 'packed the night before.', 'on a list already.'], points: [1, 2, 3] },
  { id: 'q3', type: 'multi', prompt: 'Which of these do you use?', options: ['A diary', 'A to-do list', 'Alarms'], points: [1, 1, 2] },
  { id: 'q4', type: 'scale', prompt: 'How often do you arrive early?', max: 5, low: 'Never', high: 'Always', points: [1, 2, 3, 4, 5] },
  { id: 'q5', type: 'rank', prompt: 'Put these in order.', options: ['Work', 'Rest', 'Play'] },
  { id: 'q6', type: 'text', prompt: 'What is your best tip?' },
];
const profiles = [
  { id: 'r1', from: 3, to: 7, name: 'The free spirit', text: 'You decide on the day.' },
  { id: 'r2', from: 8, to: 11, name: 'The balancer', text: 'You plan the important things.' },
  { id: 'r3', from: 12, to: 15, name: 'The planner', text: 'You like to know what’s coming.' },
];

test('teachers give points to answers: each choice, each tick and each step of a scale', () => {
  assert.deepEqual(m.pointsOf(questions[0]), [1, 2, 3]);
  assert.deepEqual(m.pointsOf(questions[3]), [1, 2, 3, 4, 5]);
  assert.equal(m.questionScore(questions[0], 2), 3);
  assert.equal(m.questionScore(questions[2], [0, 2]), 3, 'every tick adds its points');
  assert.equal(m.questionScore(questions[2], []), 0, 'ticking nothing is an answer too');
  assert.equal(m.questionScore(questions[3], 4), 5);
  // A reversed scale: the teacher turns the points round.
  assert.equal(m.questionScore({ ...questions[3], points: [5, 4, 3, 2, 1] }, 4), 1);
  // Points the teacher has not set yet count 1, 2, 3… in order, and 1 for each tick.
  assert.deepEqual(m.pointsOf({ id: 'x', type: 'single', prompt: '', options: ['a', 'b', 'c'] }), [1, 2, 3]);
  assert.deepEqual(m.pointsOf({ id: 'x', type: 'multi', prompt: '', options: ['a', 'b'] }), [1, 1]);
  assert.deepEqual(m.pointsOf({ id: 'x', type: 'thumbs', prompt: '' }), [1, 2, 3]);
  assert.deepEqual(m.pointsOf({ id: 'x', type: 'emoji', prompt: '', points: [0, 0, 1, 2, 3] }), [0, 0, 1, 2, 3]);
  // A blank option is not shown to learners, so its points go with it and the rest stay in step.
  assert.deepEqual(m.pointsOf({ id: 'x', type: 'single', prompt: '', options: ['Yes', ' ', 'No'], points: [5, 9, 1] }), [5, 1]);
  // Points stay whole numbers inside the limits, whatever is saved.
  assert.deepEqual(m.pointsOf({ id: 'x', type: 'single', prompt: '', options: ['a', 'b', 'c'], points: [2.6, 500, 'x'] }), [3, 99, 3]);
});

test('rankings and open answers carry no points and never change the score', () => {
  assert.equal(m.isScoredType('rank'), false); assert.equal(m.isScoredType('text'), false);
  assert.equal(m.questionScore(questions[4], [2, 0, 1]), null);
  assert.equal(m.questionScore(questions[5], 'Write lists.'), null);
  const some = { q1: 0, q2: 0, q3: [], q4: 0 };
  assert.deepEqual(m.surveyScore(questions, some), { score: 3, complete: true, missing: 0 });
  assert.deepEqual(m.surveyScore(questions, { ...some, q5: [2, 1, 0], q6: 'Anything at all.' }), { score: 3, complete: true, missing: 0 });
});

test('the total needs every question with points; a learner gets the profile of their range', () => {
  assert.deepEqual(m.surveyScore(questions, { q1: 2 }), { score: 3, complete: false, missing: 2 }, 'two single answers and the scale are missing; several choices may be empty');
  assert.deepEqual(m.surveyScore(questions, null), { score: 0, complete: false, missing: 3 });
  assert.deepEqual(m.scoreBounds(questions), { min: 3, max: 15 });
  const low = m.surveyScore(questions, { q1: 0, q2: 1, q3: [0], q4: 1 }), high = m.surveyScore(questions, { q1: 2, q2: 2, q3: [0, 1, 2], q4: 4 });
  assert.equal(low.score, 6); assert.equal(m.profileFor(profiles, low.score).name, 'The free spirit');
  assert.equal(high.score, 15); assert.equal(m.profileFor(profiles, high.score).name, 'The planner');
  assert.equal(m.profileFor(profiles, 8).name, 'The balancer'); assert.equal(m.profileFor(profiles, 11).name, 'The balancer');
  assert.equal(m.profileFor(profiles, 16), null, 'a total outside every range has no profile');
  // Where two ranges meet, the first one wins, and the teacher is told.
  assert.equal(m.profileFor([{ ...profiles[0], to: 9 }, profiles[1]], 8).name, 'The free spirit');
});

test('no personal answer is marked wrong: a questionnaire is not a marked question and has no answer key', () => {
  const doc = { type: 'doc', content: [{ type: 'survey', attrs: { id: 's1', title: 'Are you a planner?', anonymous: true, mode: 'scored', questions, profiles } }] };
  assert.equal(m.QUESTION_TYPES.includes('survey'), false);
  assert.equal(m.isQuestion(doc.content[0]), false);
  assert.deepEqual(m.questionIds(doc), []); assert.deepEqual(serverCore.questionIds(doc), []);
  const { content, key } = m.splitKey(doc);
  assert.deepEqual(key, {}, 'nothing to mark against');
  assert.deepEqual(content, doc, 'learners get the points and ranges: they are how the profile is worked out, not answers');
  // Every answer earns its points, the lowest too: nothing is "0 out of 1".
  for (const q of questions.filter((x) => m.isScoredType(x.type) && x.type !== 'multi')) for (let i = 0; i < m.optionsOf(q).length; i++) assert.equal(typeof m.questionScore(q, i), 'number');
});

test('teachers give a description to each score range, and are told about gaps and overlaps', () => {
  const bounds = m.scoreBounds(questions);
  assert.deepEqual(m.profileIssues(profiles, bounds), []);
  assert.deepEqual(m.profileIssues([profiles[0], profiles[2]], bounds), ['No range covers scores from 8 to 11.']);
  assert.deepEqual(m.profileIssues([profiles[0], { ...profiles[1], from: 7 }, profiles[2]], bounds), ['Two ranges cover a score of 7. Learners get the first one.']);
  assert.deepEqual(m.profileIssues([{ ...profiles[0], name: ' ' }, profiles[1], profiles[2]], bounds), ['Name range 1, for example “The planner”.']);
  assert.deepEqual(m.profileIssues([], bounds), [], 'no ranges yet is an empty state, not an error');
  // “Spread the ranges evenly” shares every possible total between the ranges and keeps their words.
  const spread = m.spreadProfiles(profiles.map((p) => ({ ...p, from: 0, to: 0 })), bounds);
  assert.deepEqual(spread.map((p) => [p.from, p.to, p.name]), [[3, 7, 'The free spirit'], [8, 11, 'The balancer'], [12, 15, 'The planner']]);
  assert.deepEqual(m.profileIssues(spread, bounds), []);
  assert.deepEqual(m.spreadProfiles(profiles.slice(0, 2), { min: 2, max: 6 }).map((p) => [p.from, p.to]), [[2, 4], [5, 6]]);
  // Saved ranges are tidied: whole numbers, the lower one first, never more than eight.
  assert.deepEqual(m.cleanProfiles([{ id: 'a', from: '9', to: 4.4, name: 'N', text: 'T' }, null, 'x']), [{ id: 'a', from: 4, to: 9, name: 'N', text: 'T' }]);
  assert.equal(m.cleanProfiles(Array.from({ length: 12 }, (_, i) => ({ from: i, to: i }))).length, 8);
  assert.deepEqual(m.cleanProfiles(undefined), []);
  assert.equal(m.isScored({ mode: 'scored' }), true); assert.equal(m.isScored({ mode: 'survey' }), false); assert.equal(m.isScored({}), false);
});

test('the teacher sees how many learners are in each range, as counts', () => {
  assert.deepEqual(m.profileCounts(profiles, [6, 7, 9, 15, 15, 40]), { counts: [2, 1, 2], none: 1, mean: 92 / 6 });
  assert.deepEqual(m.profileCounts(profiles, []), { counts: [0, 0, 0], none: 0, mean: null });
});

test('paper: lettered choices, then a key learners add their own score up with, and what it means', () => {
  const { items, score } = m.scoredForm({ questions, profiles });
  assert.deepEqual(items.map((i) => [i.type, !!i.letters]), [['choice', true], ['choice', true], ['checklist', true], ['scale', false], ['rank', false], ['text', false]]);
  assert.deepEqual(score.key, [
    { n: 1, text: 'a = 1 · b = 2 · c = 3' },
    { n: 2, text: 'a = 1 · b = 2 · c = 3' },
    { n: 3, text: 'a = 1 · b = 1 · c = 2 (add up every tick)' },
    { n: 4, text: 'Your number is your points.' },
  ], 'the ranking and the open answer have no line in the key');
  assert.deepEqual(score.ranges, [{ range: '3–7', name: 'The free spirit', text: 'You decide on the day.' }, { range: '8–11', name: 'The balancer', text: 'You plan the important things.' }, { range: '12–15', name: 'The planner', text: 'You like to know what’s coming.' }]);
  // Faces and thumbs print as worded choices, so every answer has a letter to look up.
  const faces = m.scoredForm({ questions: [{ id: 'f', type: 'emoji', prompt: 'How do you feel about Mondays?' }, { id: 't', type: 'thumbs', prompt: 'Lists?', points: [0, 1, 2] }, { id: 'm', type: 'multi', prompt: 'Tick.', options: ['A', 'B'] }, { id: 's', type: 'scale', prompt: 'Rate.', max: 5, points: [5, 4, 3, 2, 1] }], profiles: [] });
  assert.deepEqual(faces.items[0].options, ['Very unhappy', 'Unhappy', 'OK', 'Happy', 'Very happy']); assert.equal(faces.items[0].type, 'choice');
  assert.deepEqual(faces.score.key.map((k) => k.text), ['a = 1 · b = 2 · c = 3 · d = 4 · e = 5', 'a = 0 · b = 1 · c = 2', '1 point for each tick.', '1 = 5 · 2 = 4 · 3 = 3 · 4 = 2 · 5 = 1']);
  assert.equal(faces.items[2].letters, undefined, 'no letters where every tick counts the same');
  const html = m.scorePaperHtml(score);
  assert.match(html, /Your score/); assert.match(html, /Add up the points for your answers\./); assert.match(html, /My score<span class="fs-box"><\/span>/);
  assert.match(html, /<b class="qn">3<\/b>a = 1 · b = 1 · c = 2 \(add up every tick\)/);
  assert.match(html, /<b class="fs-r">12–15<\/b><p><strong>The planner<\/strong> You like to know what’s coming\.<\/p>/);
  assert.match(html, /There are no right or wrong answers\./);
  assert.equal(/correct|wrong answer<|✓|✗/i.test(html.replace('There are no right or wrong answers.', '')), false, 'nothing on the sheet marks an answer');
  assert.equal(m.scorePaperHtml({ key: [], ranges: [] }), '');
  assert.match(m.scorePaperHtml({ key: [], ranges: [{ range: '1', name: '<b>', text: '' }] }), /&lt;b&gt;/);
  assert.deepEqual(m.scorePaperLines(score).filter((l) => l.heading).map((l) => l.text), ['Your score', 'What your score means']);
  assert.ok(m.scorePaperLines(score).some((l) => l.text === '12–15   The planner: You like to know what’s coming.'));
  // House style: mm and pt, ink and warm greys only.
  assert.ok(!/\d+px/.test(m.SCORE_PAPER_CSS), 'measured in mm and pt, not screen px');
  assert.ok(!/#(?!262420|d6d3cd|a9a49d|66615b|fff\b)[0-9a-f]{3,6}/i.test(m.SCORE_PAPER_CSS), 'ink and hairline greys only');
  assert.match(m.SCORE_PAPER_CSS, /\.fs \{[^}]*break-inside: avoid/);
});

test('import makes a scored questionnaire with its points and score ranges, and nothing to mark', () => {
  const element = { ...newImportElement('survey-scored', 'Do the quiz. Then read your result.'), data: {
    title: 'Are you a planner?',
    questions: [
      { type: 'single', prompt: 'You have a free Saturday. What do you do?', options: ['I see what happens.', 'I have a plan.'], points: [1, 3], max: 2, low: '', high: '' },
      { type: 'scale', prompt: 'How often do you arrive early?', options: [], points: [], max: 5, low: 'Never', high: 'Always' },
    ],
    results: [{ from: 2, to: 4, name: 'The free spirit', text: 'You decide on the day.' }, { from: 8, to: 5, name: 'The planner', text: 'You like to know what’s coming.' }],
  } };
  assert.deepEqual(checkImportElements([element], false), []);
  const { content, key } = nativeImportedElements([element], 'im');
  const node = content.find((n) => n.type === 'survey');
  assert.equal(node.attrs.mode, 'scored'); assert.equal(node.attrs.title, 'Are you a planner?'); assert.equal(node.attrs.anonymous, true);
  assert.deepEqual(node.attrs.questions.map((q) => [q.type, q.points]), [['single', [1, 3]], ['scale', undefined]]);
  assert.deepEqual(node.attrs.profiles.map((p) => [p.from, p.to, p.name]), [[2, 4, 'The free spirit'], [5, 8, 'The planner']]);
  assert.deepEqual(key, {}, 'no answer key: nothing is right or wrong');
  assert.equal(m.isScored(node.attrs), true);
  assert.deepEqual(m.scoreBounds(node.attrs.questions), { min: 2, max: 8 });
  assert.deepEqual(m.profileIssues(m.cleanProfiles(node.attrs.profiles), m.scoreBounds(node.attrs.questions)), []);
  assert.equal(m.profileFor(m.cleanProfiles(node.attrs.profiles), m.surveyScore(node.attrs.questions, { [node.attrs.questions[0].id]: 1, [node.attrs.questions[1].id]: 4 }).score).name, 'The planner');
  const bad = (data) => () => checkImportElements([{ ...element, data: { ...element.data, ...data } }], false);
  assert.throws(bad({ questions: [{ ...element.data.questions[0], points: [1] }] }), /one points value for each answer/);
  assert.throws(bad({ questions: [{ ...element.data.questions[1], points: [1, 2, 3] }] }), /one points value for each answer/);
  assert.throws(bad({ questions: [{ ...element.data.questions[0], options: ['Same', 'Same'], points: [] }] }), /distinct options/);
  assert.throws(bad({ results: [{ from: 1, to: 2, name: ' ', text: '' }] }), /name or a description/);
});
