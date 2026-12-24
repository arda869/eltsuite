import assert from 'node:assert/strict';
import test from 'node:test';
import { createLive } from '../../functions/ai/live-core.js';
import { cleanDraft, tasksView, ideasView, editView, answersView } from '../../functions/ai/live-views.js';
import { outlineView, planView, activitiesView } from '../../functions/ai/live-lesson.js';
import { adaptView, analysisView, definitionView, dialogueView, flashcardsView, gameView, importView, kitView, lyricsView, scriptView, videoPlanView } from '../../functions/ai/live-jobs.js';
import { applyChanges, changesBetween } from '../../functions/ai/live-delta.js';
import { partialJson } from '../../functions/ai/partial-json.js';
import { LONGEST_NOTE, findingNote, readingNotes, reviewNotes, takeNotes, teacherNote, withNotes } from '../../functions/ai/live-notes.js';
import { senseCheckImport } from '../../functions/ai/import-review.js';
import { editUntilReady } from '../../functions/ai/editorial.js';
import { asImportModel, importElements, importLesson } from './import-types-fixture.mjs';

// Words that would give away our own working. They stand in every field of a reply that no view may show.
const SECRET = 'SECRET GUIDANCE: rate each item against the rubric';
const task = { title: 'At the market', format: 'reading', minutes: 10, layout: 'stacked', imageLayout: 'row', stageId: SECRET, rationale: SECRET, teacherNotes: SECRET, teacherOnlyInput: SECRET, support: SECRET, challenge: SECRET, reasoning: SECRET,
  instructions: 'Read and answer.', input: '', blocks: [{ kind: 'paragraph', title: '', text: 'Ana sells fruit.', items: [], reason: SECRET }], definitions: [], roles: [], structures: [], visuals: [], versions: [{ title: SECRET }], subTasks: [],
  mediaPlan: [{ kind: 'image', title: 'x', prompt: SECRET, script: SECRET, learnerAction: SECRET }],
  questions: [{ format: 'gap', prompt: 'Ana ___ fruit.', options: [], answer: 'sells', acceptedAnswers: [SECRET], explanation: SECRET }], inlineElements: [] };
const stage = { id: SECRET, title: 'Warmer', aim: 'Talk about food', learnerAction: 'Learners talk in pairs', minutes: 5, interaction: 'Pairs', rationale: SECRET, teacherNotes: SECRET };
const plan = { title: 'Food', stages: [stage], rationale: SECRET };
const sections = [{ id: SECRET, title: 'Ask and answer', instructions: 'Ask your partner.', audience: 'learner', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Where do you live?' }] }, { type: 'image', attrs: { src: 'data:image/jpeg;base64,' + 'A'.repeat(9000) } }] } }];
const segments = [{ id: 's1', from: 4, to: 5, text: '@gap answer="is"\nShe ___ here.' }];
const jobs = {
  outline: [outlineView, { ...plan, evidence: SECRET }, ['Food', 'Warmer', '5 minutes']],
  plan: [planView(plan), { title: 'Food', rationale: SECRET, stages: { stage_1: { learnerAction: 'They choose three foods.', procedures: 'Put learners in pairs.', instructions: 'Choose three foods.', reason: SECRET, assumptions: SECRET } } }, ['They choose three foods.', 'Put learners in pairs.']],
  activities: [activitiesView(), { title: 'Food', rationale: SECRET, tasks: { stage_1: [task] } }, ['At the market', 'Ana sells fruit.']],
  tasks: [tasksView(), { rationale: SECRET, warnings: [SECRET], tasks: [task] }, ['At the market', 'Ana sells fruit.']],
  ideas: [ideasView, { ideas: [{ title: 'A market', reason: 'It fits the topic.', format: SECRET, plan: SECRET }], notes: SECRET }, ['A market', 'It fits the topic.']],
  edit: [editView({ id: 't1', title: 'Old', instructions: '', content: { type: 'doc', content: [] } }), { summary: SECRET, changes: [{ path: 'title', before: 'Old', after: 'New', reason: SECRET }], answers: [{ why: SECRET }] }, ['New']],
  answers: [answersView([{ id: 't1', title: 'Gaps', content: { type: 'doc', content: [] } }]), { issues: [SECRET], entries: [{ taskId: 't1', questionId: 'q', answerJson: SECRET }] }, []],
  flashcards: [flashcardsView, { cards: [{ id: SECRET, expression: 'catch a cold', meaning: 'to get ill', example: 'I caught a cold.', picture: SECRET }] }, ['catch a cold', 'to get ill', 'I caught a cold.']],
  game: [gameView, { rounds: [{ prompt: 'The past of go?', answer: 'went', choices: ['goed'], why: SECRET }] }, ['The past of go?', 'went', 'goed']],
  definition: [definitionView('kettle'), { data: { pos: 'noun', meaning: 'a pot for boiling water', example: 'Put the kettle on.', tags: SECRET, cefr: SECRET }, translations: [{ language: 'Turkish', text: 'su ısıtıcısı' }], note: SECRET, illustration: { prompt: SECRET, alt: SECRET, reason: SECRET } }, ['kettle', 'a pot for boiling water', 'su ısıtıcısı']],
  lyrics: [lyricsView, { lyrics: 'One line\nTwo lines\n\nA chorus', notes: SECRET }, ['One line', 'A chorus']],
  dialogue: [dialogueView([{ id: 'a', name: 'Ana' }]), { lines: [{ speaker: 'a', text: 'Hello.', direction: SECRET }, { speaker: SECRET, text: SECRET, direction: '' }] }, ['Ana: ', 'Hello.']],
  video: [videoPlanView, { title: 'A trip', learningAim: SECRET, scenes: [{ title: 'The station', prompt: 'Two friends wait.', script: 'Is this our train?', duration: 5, question: 'Where are they?', answer: SECRET, teacherNotes: SECRET }] }, ['The station', 'Two friends wait.', '5 seconds']],
  analysis: [analysisView, { observations: 'Both speakers pause.', alternatives: '', limitations: 'Only two lines.', annotations: [{ evidenceId: SECRET, span: 'you know', tag: 'filler', note: 'It holds the turn.', confidence: SECRET }] }, ['Both speakers pause.', '“you know”', 'filler: It holds the turn.']],
  adapt: [adaptView(sections), { title: SECRET, changeSummary: SECRET, changes: [{ path: '0/instructions', before: 'Ask your partner.', after: 'Ask two people.', why: SECRET }] }, ['Ask two people.', 'Where do you live?']],
  kit: [kitView, { title: 'Have you ever…?', changeSummary: SECRET, teacherNotes: SECRET, leadIn: 'Talk about a trip.', practiceA: [{ question: 'Have you ever ___ snow?', answer: SECRET }], practiceB: [{ question: 'Where were you?', targetNumber: 1 }], practiceC: {}, produce: {} }, ['Talk about a trip.', 'Have you ever ___ snow?']],
  script: [scriptView(segments), { summary: SECRET, segments: [{ id: 's1', text: '@gap answer="is",\nShe ___ here.', why: SECRET }, { id: SECRET, text: SECRET }] }, ['Lines 4 to 5', '@gap answer="is",']],
};
for (const [name, [view, reply, shown]] of Object.entries(jobs)) test(`${name}: only the parts the view names reach the page, whole or half written`, () => {
  const json = JSON.stringify(reply), events = [];
  const live = createLive(event => { events.push(event); }, { every: 0 });
  live.view('job', view);
  const write = live.writing('job');
  for (let at = 1; at <= json.length; at += name === 'activities' || name === 'tasks' ? 37 : 7) write(json.slice(0, at));
  write(json); live.close();
  const sent = JSON.stringify(events);
  assert.doesNotMatch(sent, /SECRET|GUIDANCE|rubric/);
  let page = null;
  for (const event of events) if (event.c) page = applyChanges(page, event.c);
  const text = JSON.stringify(page);
  for (const words of shown) assert.ok(text.includes(JSON.stringify(words).slice(1, -1)), `${name} shows “${words}”`);
  // Whatever a view gives back, only a page’s own names leave the server.
  const extra = cleanDraft({ ...view(reply, null), secret: SECRET, parts: [{ title: 'x', why: SECRET }] });
  assert.doesNotMatch(JSON.stringify(extra), /SECRET/);
});
test('a published copy’s pictures are left out of the live page: only its words change', () => {
  assert.doesNotMatch(JSON.stringify(adaptView(sections)({}, null)), /base64/);
  const changed = adaptView(sections)({ changes: [{ path: '0/content/content/0/content/0/text', before: 'Where do you live?', after: 'Where do you work?' }, { path: '0/title', before: 'Something else', after: 'No' }, { path: '__proto__/x', before: '', after: 'No' }] }, null);
  assert.equal(changed.parts[0].content.content[0].content[0].text, 'Where do you work?');
  assert.equal(changed.parts[0].title, 'Ask and answer');
});
test('an import is drawn as the task it becomes, at every point of its writing', () => {
  const reply = { title: 'Food', rationale: SECRET, differentiation: SECRET, recycling: SECRET, warnings: [SECRET], tasks: [{ stageId: SECRET, title: 'Gaps', minutes: 5, layout: 'stacked', instructions: 'Write one word.', input: '', blocks: [], definitions: [], visuals: [], structures: [],
    inlineElements: [{ kind: 'text', prompt: '', why: SECRET, feedback: SECRET, example: false, needs: [], text: 'My brother lives in Izmir.' }, { kind: 'gap', prompt: 'He ___ in a bank.', why: SECRET, feedback: SECRET, example: false, needs: [], answers: ['works'], caseSensitive: false }], subTasks: [], teacherOnlyInput: SECRET, teacherNotes: SECRET, support: SECRET, challenge: SECRET }] };
  const view = importView(), json = JSON.stringify(reply);
  let last = null;
  for (let at = 1; at <= json.length; at += 5) { const { value, open } = partialJson(json.slice(0, at)); if (value) last = cleanDraft(view(value, open)) ?? last; }
  last = cleanDraft(view(reply, null));
  assert.doesNotMatch(JSON.stringify(last), /SECRET/);
  assert.match(JSON.stringify(last), /My brother lives in Izmir/);
  assert.equal(last.parts[0].instructions, 'Write one word.');
});
test('the difference between two pages always gives the second one', () => {
  const pages = [{ title: 'a', parts: [] }, { title: 'a', parts: [{ title: 'One' }] }, { title: 'ab', parts: [{ title: 'One two', content: { type: 'doc', content: [{ type: 'text', text: 'x' }, { type: 'text', text: 'y' }] } }] }, { title: 'b', parts: [{ title: 'One two', content: { type: 'doc', content: [{ type: 'text', text: 'z' }] } }, { title: 'New', meta: '5 minutes' }] }, { title: 'b', parts: [{ title: 'New' }] }];
  for (const from of [null, ...pages]) for (const to of pages) assert.deepEqual(applyChanges(from, changesBetween(from, to)), to);
});
test('half a reply is read as far as it goes', () => {
  const json = JSON.stringify({ a: 'one “two”\n\\ \u00e9', b: [1, 2.5, -3, true, false, null], c: { d: [{ e: 'f' }] } });
  for (let at = 0; at <= json.length; at++) assert.doesNotThrow(() => partialJson(json.slice(0, at)));
  assert.deepEqual(partialJson(json).value, JSON.parse(json));
  assert.equal(partialJson('{"tasks":[{"title":"At the mar').value.tasks[0].title, 'At the mar');
  assert.deepEqual(partialJson('{"tasks":[{"title":"At the mar').open.slice(0, 3), ['tasks', 0, 'title']);
});

test('notes read like a colleague, never like our working', () => {
  assert.equal(teacherNote('Question 3 had two right answers'), 'Question 3 had two right answers.');
  assert.equal(teacherNote('The students can\'t see the "map"!'), 'The learners can’t see the “map”.');
  for (const inside of ['The JSON schema is invalid', 'inlineElements[2] is empty', 'See https://example.com', 'The prompt told me to', 'Criterion 4 scored 2', 'GPT thinks so', 'Fails the guidance on input', '']) assert.equal(teacherNote(inside), '');
  assert.equal(teacherNote('word '.repeat(60)), '');
  assert.ok(teacherNote('The key was wrong. ' + 'More words here. '.repeat(20)).length <= LONGEST_NOTE);
  assert.deepEqual(reviewNotes(['schema failed']), ['One part needed another look, so we’ve rewritten it.']);
  assert.ok(!/student|schema|field/i.test(findingNote('schema rule text failed for output.tasks[0]')));
  assert.deepEqual(readingNotes({}), []);
});
test('a review says what it found only when someone is watching, and the lines never stay in the review', () => {
  const args = { schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] }, instructions: 'Check it.' };
  assert.equal(withNotes(args, false), args);
  assert.deepEqual(withNotes(args, true).schema.required, ['ok', 'notes']);
  assert.deepEqual(takeNotes({ value: { ok: true, notes: ['x'] }, usage: 1 }), { reply: { value: { ok: true }, usage: 1 }, notes: ['x'] });
  assert.deepEqual(takeNotes({ value: { ok: true } }).notes, []);
});
test('a repair is reported only when there was one and it passed our own checks', async () => {
  const run = async (scores, bad = 0) => {
    const seen = []; let reviews = 0, tries = 0;
    const review = () => ({ criticalErrors: [], checks: [{ criterion: 'a', score: scores[reviews++], evidence: '', change: '' }], suggestions: [] });
    await editUntilReady({ value: { n: 0 }, deadline: Date.now() + 900000, reserve: async () => {}, changed: v => seen.push(v.n), review: async () => ({ value: review(), usage: {} }),
      repair: async () => ({ value: { n: ++tries }, usage: {} }), check: v => { if (v.n <= bad) throw Error('no'); } });
    return seen;
  };
  assert.deepEqual(await run([5]), []);
  assert.deepEqual(await run([2, 5]), [1]);
  assert.deepEqual(await run([2, 5], 1), [2]);
});
test('the source check of an import says what it found, and shows a task only once it has been put right', async () => {
  const source = { name: 'Page', text: 'Yesterday, we went to school.', images: [], instructions: '', scope: 'item' };
  const check = async (problem, repairs) => {
    const seen = []; let reviews = 0;
    await senseCheckImport({ rebuilt: importLesson([importElements.gap]), source, training: false,
      watch: { checking: () => seen.push('check'), found: p => seen.push(p.join()), changed: (v, p) => seen.push('changed ' + v.tasks.length + ' ' + p.join()) },
      run: async o => { if (o.name === 'importRepair') { if (!repairs) throw Error('no'); return { value: asImportModel(importLesson([importElements.gap])) }; }
        return { value: { tasks: o.input.tasks.map(t => ({ stageId: t.stageId, summary: 'Checked.', issues: problem && !reviews++ ? [{ problem, sourceEvidence: '', improvement: 'x' }] : [] })) } }; } });
    return seen;
  };
  assert.deepEqual(await check(''), ['check']);
  assert.deepEqual(await check('A question is missing.', true), ['check', 'A question is missing.', 'changed 1 A question is missing.', 'check']);
  assert.deepEqual(await check('A question is missing.', false), ['check', 'A question is missing.']);
});

test('an adapted class activity is shown as its words, with each change made to them', () => {
  const sections = [{ title: 'Ask and record', instructions: 'Ask five people.', content: { type: 'doc', content: [{ type: 'communicativeActivity', attrs: { kind: 'survey', instruction: 'Ask five classmates.', teacherOnly: 'SECRET' }, content: [
    { type: 'communicativeItem', attrs: { id: 'SECRET', title: 'How do you get to work?', options: ['Bus', 'Car'], followUp: 'Why?' } }, { type: 'communicativeItem', attrs: { title: 'When do you get up?', options: ['Before 7', 'After 7'] } }] }] } }];
  const view = adaptView(sections), words = page => JSON.stringify(page);
  const before = words(view({}, null)), after = words(view({ changes: [{ path: '0/content/content/0/content/0/attrs/title', before: 'How do you get to work?', after: 'How do you get to school?' }, { path: '0/content/content/0/content/1/attrs/options/0', before: 'Before 7', after: 'Before 7 o’clock' }] }, null));
  for (const shown of ['Ask five classmates.', '1  How do you get to work?', 'Bus · Car', 'Why?', '2  When do you get up?', 'Before 7 · After 7']) assert.ok(before.includes(shown), shown);
  assert.ok(after.includes('1  How do you get to school?') && after.includes('Before 7 o’clock · After 7'));
  assert.ok(!before.includes('SECRET') && !before.includes('communicativeActivity'));
});
