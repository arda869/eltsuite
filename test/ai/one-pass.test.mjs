// Tasks written in one call: which kinds of question are sent, what plain code puts right, what is asked for again (a
// question or a part, never the task) and how many times the provider is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onePassContract, writeInOnePass, askAgain } from '../../functions/ai/one-pass.js';
import { COMMON_KINDS, aimsIn, chooseKinds, kindsIn, kindsNamed } from '../../functions/ai/task-kinds.js';
import { askedFor, faultsIn, putRight, LONGEST_TEXT } from '../../functions/ai/task-put-right.js';
import { checkActivities, nativeTask, taskCreationSchema } from '../../functions/ai/activities.js';
import { GenerationError, OutputValidationError } from '../../functions/ai/errors.js';
import { compactSchema } from '../../functions/ai/compact-schema.js';
import { generationSchema, validate } from '../../functions/ai/contract.js';
import { fixedLength, ourSchema } from '../../functions/ai/cached-text.js';
import { IMPORT_TYPES } from '../../functions/ai/import-types.js';

const all = taskCreationSchema(false).$defs.importElement.anyOf.map(b => b.properties.kind.enum[0]);
const body = { blocks: [], definitions: [], structures: [], visuals: [], input: '', questions: [], inlineElements: [] };
const q = (over = {}) => ({ format: 'choice', acceptedAnswers: [], prompt: 'Yesterday I ___ to the park.', options: ['went', 'go', 'gone'], answer: 'went', explanation: 'It is in the past.', ...over });
const task = (over = {}) => ({ stageId: 'tool', title: 'A day in the park', format: 'choice', mediaPlan: [], layout: 'stacked', imageLayout: 'row', teacherOnlyInput: '', roles: [], minutes: 10, instructions: 'Choose the correct word.', ...structuredClone(body), subTasks: [], versions: [], teacherNotes: 'Check the forms.', support: '', challenge: '', ...over });
const part = (over = {}) => ({ instructions: 'Answer the questions.', ...structuredClone(body), ...over });
const el = (kind, prompt, data, over = {}) => ({ kind, prompt, reason: 'It fits.', feedback: '', example: false, needs: [], data, ...over });
const reply = (...tasks) => ({ title: 'Yesterday', rationale: 'Practice.', differentiation: 'None.', recycling: 'None.', tasks });
const right = (tasks, context = {}) => putRight(reply(...tasks), context);
const usage = { inputTokens: 100, outputTokens: 100 };
const five = [1, 2, 3, 4, 5].map(n => q({ prompt: `On day ${n} we ___ to the old bridge.`, options: n % 2 ? ['went', 'go', 'gone'] : ['go', 'went', 'gone'] }));

// ------------------------------------------------------------------ which kinds

test('a request without a word about kinds gets the everyday ones, not all of them', () => {
  const { kinds, full } = chooseKinds({ level: 'B1', all });
  assert.equal(full, false);
  for (const kind of COMMON_KINDS) assert.ok(kinds.includes(kind), kind);
  assert.ok(kinds.length < 24, String(kinds.length));
  assert.ok(!kinds.some(kind => kind.startsWith('ca-')), 'no board games unless somebody wants one');
  assert.deepEqual(kinds, all.filter(kind => kinds.includes(kind)), 'in the order of the catalogue');
});
test('anything the teacher names is sent, whatever else is', () => {
  const said = { 'a crossword with last week’s words': 'pq-crossword', 'Find someone who, for the present perfect': 'ca-findSomeone', 'label the picture of a kitchen': 'pq-label', 'a gapped text like in the exam': 'pq-gapped',
    'key word transformations': 'pq-transform', 'a class survey about sleep': 'ca-survey', 'a bar chart to describe': 'chart', 'a bingo game': 'ca-bingo', 'cards for a role-play in a shop': 'ca-cue', 'find and correct the mistakes': 'pq-fix',
    'Odd one out with food words': 'pq-odd', 'an exit ticket': 'reflect', 'a town map for giving directions': 'map', 'spot the difference': 'ca-spot', 'word stress in long words': 'stress' };
  for (const [direction, kind] of Object.entries(said)) assert.ok(chooseKinds({ direction, level: 'A2', all }).kinds.includes(kind), `${direction}: ${kind}`);
  // Every kind can be asked for by its own name.
  for (const { kind, label } of IMPORT_TYPES.filter(t => all.includes(t.kind) && t.label.length > 5 && t.kind !== 'text')) assert.ok(kindsNamed(`I’d like ${label.toLowerCase()} here`).includes(kind), label);
});
test('what the task is for and the level add what suits them', () => {
  assert.ok(chooseKinds({ aim: 'pronunciation', all }).kinds.includes('pq-pairs'));
  assert.ok(chooseKinds({ aim: 'game', all }).kinds.includes('ca-taboo'));
  assert.ok(chooseKinds({ level: 'C1', all }).kinds.includes('pq-transform'));
  assert.ok(!chooseKinds({ level: 'A1', aim: 'reading', all }).kinds.includes('notgiven'), '“Not given” is hard for beginners');
  assert.ok(chooseKinds({ level: 'A1', direction: 'true, false or not given', all }).kinds.includes('notgiven'), 'unless the teacher asks for it');
  assert.deepEqual(aimsIn('A listening about jobs'), ['listening']);
});
test('a request for everything gets everything', () => {
  const { kinds, full } = chooseKinds({ direction: 'Use every kind of question you have', all });
  assert.equal(full, true); assert.deepEqual(kinds, all);
});
test('a version keeps the kinds of the task it is made from', () => {
  const content = { type: 'doc', content: [{ type: 'pq', attrs: { kind: 'crossword' } }, { type: 'subTask', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { stem: 'happy' } }] }] }] };
  assert.deepEqual(kindsIn(content), ['wordform', 'pq-crossword']);
  assert.ok(onePassContract({ version: true, near: kindsIn(content) }).kinds.includes('pq-crossword'));
});

// ------------------------------------------------------------------ what is sent

test('the answer format is a third of the full one or less, valid, and made of our own words', () => {
  const size = contract => JSON.stringify(compactSchema(generationSchema(contract.schema))).length;
  const usual = onePassContract({ level: 'B1', direction: 'A reading about parks with six questions' }), full = onePassContract({ direction: 'every kind of question' });
  assert.equal(full.full, true);
  assert.ok(size(usual) < size(full) / 3, `${size(usual)} of ${size(full)}`);
  for (const contract of [usual, full, onePassContract({ media: false, games: false }), onePassContract({ training: true }), onePassContract({ messy: true, aim: 'listening' })]) {
    assert.ok(ourSchema(generationSchema(contract.schema))); assert.equal(fixedLength(contract.instructions), contract.instructions.length);
    assert.doesNotMatch(contract.instructions, /VERSIONS: versions contains/);
  }
  const file = onePassContract({ media: false, games: false, direction: 'bingo' });
  assert.ok(!file.kinds.some(kind => kind.startsWith('ca-'))); assert.ok(!file.schema.properties.tasks.items.properties.format.enum.includes('listening')); assert.equal(file.schema.properties.tasks.items.properties.mediaPlan.maxItems, 0);
  assert.doesNotMatch(file.instructions, /MEDIA PREPARATION IS AVAILABLE/);
});
test('how many tasks: the teacher’s number, or one to four', () => {
  const range = contract => [contract.schema.properties.tasks.minItems, contract.schema.properties.tasks.maxItems];
  assert.deepEqual(range(onePassContract()), [1, 4]); assert.deepEqual(range(onePassContract({ howMany: 3 })), [3, 3]); assert.deepEqual(range(onePassContract({ howMany: 1 })), [1, 1]); assert.deepEqual(range(onePassContract({ version: true })), [1, 1]);
  assert.match(onePassContract().instructions, /WHAT IS A TASK AND WHAT IS A PART/);
});

// ------------------------------------------------------------------ what code puts right

test('a good task comes back as it was', () => {
  const good = reply(task({ questions: five.slice(0, 4) })), was = structuredClone(good);
  const now = putRight(good);
  assert.deepEqual(good, was, 'the reply itself is not touched'); assert.deepEqual(now, was); assert.deepEqual(faultsIn(now), []);
});
test('small faults in a question are put right without asking anyone', () => {
  const { tasks: [t] } = right([task({ questions: [
    q({ options: ['A) go', 'B) went.', 'C) gone'], answer: 'B' }), q({ prompt: 'Then we ___ out.', options: ['go', 'went', 'Went', ' go '], answer: 'WENT.' }),
    q({ format: 'gap', prompt: 'She ______ home early.', options: [], answer: 'went' }), q({ format: 'gap', prompt: 'They went to school by bus.', options: [], answer: 'by bus' }),
    q({ format: 'gap', prompt: 'We ___ (saw) a film.', options: [], answer: 'saw' }), q({ format: 'gap', prompt: 'What did you see?', options: [], answer: 'a film' }),
    q({ format: 'ordering', prompt: 'Order: we went to the park yesterday', options: [], answer: 'We went to the park yesterday.' }), q({ format: 'discussion', prompt: 'What do you do at weekends?', options: [], answer: '', explanation: '' }),
  ] })]);
  // The discussion question at the end is a part of its own.
  const all = t.subTasks.flatMap(p => p.questions);
  assert.deepEqual(all[0].options, ['go', 'went.', 'gone']); assert.equal(all[0].answer, 'went.');
  assert.deepEqual([all[1].options, all[1].answer], [['go', 'went'], 'went']);
  assert.equal(all[2].prompt, 'She ___ home early.'); assert.equal(all[3].prompt, 'They went to school ___.'); assert.equal(all[4].prompt, 'We ___ a film.');
  assert.equal(all[5].format, 'shortAnswer'); assert.equal(all[6].prompt, 'Put the words in order.'); assert.ok(all[7].answer && all[7].explanation);
  assert.deepEqual(faultsIn(reply(t)), []);
});
test('a base form in brackets is a prompt and stays; the answer in brackets goes', () => {
  const { tasks: [t] } = right([task({ inlineElements: [el('gap', 'She ___ (go) home.', { answers: ['went'] }), el('gap', 'She ___ (went) home.', { answers: ['went'] })] })]);
  assert.deepEqual(t.inlineElements.map(e => e.prompt), ['She ___ (go) home.', 'She ___ home.']);
});
test('numbers typed before questions go, and years stay', () => {
  const { tasks: [t] } = right([task({ questions: five.slice(0, 3).map((one, i) => ({ ...one, prompt: `${i + 1}. ${one.prompt}` })) })]);
  assert.ok(t.questions.every(one => /^On day/.test(one.prompt)));
  assert.equal(right([task({ questions: [q({ prompt: '1984. What ___ it?' }), q()] })]).tasks[0].questions[0].prompt, '1984. What ___ it?');
});
test('the right answer isn’t always the first option, and ordered or repeated options stay as they are', () => {
  const first = [1, 2, 3, 4].map(n => q({ prompt: `Sentence ${n}: we ___ out.`, options: ['went', `go ${n}`, 'gone'] }));
  const { tasks: [t] } = right([task({ questions: first })]);
  assert.ok(new Set(t.questions.map(one => one.options.indexOf(one.answer))).size > 1); assert.deepEqual(faultsIn(reply(t)), []);
  const judged = [1, 2, 3].map(n => q({ prompt: `Statement ${n} is here.`, options: ['True', 'False'], answer: 'True' }));
  assert.ok(right([task({ questions: judged })]).tasks[0].questions.every(one => one.options[0] === 'True'));
});
test('a listening has a script that is exactly its recording, and a recording made from its script', () => {
  const lines = [{ speaker: 'Ana', text: 'Where did you go?' }, { speaker: 'Ben', text: 'To the park.' }], audio = { sourceRef: '', style: 'photo', kind: 'audio', title: 'Weekend', prompt: 'x', alt: 'y', lines };
  const [one] = right([task({ format: 'listening', teacherOnlyInput: 'Ana asks Ben about it.', mediaPlan: [audio], questions: [q()] })]).tasks;
  assert.equal(one.teacherOnlyInput, 'Where did you go?\nTo the park.'); assert.deepEqual([one.mediaPlan[0].prompt, one.mediaPlan[0].alt, one.mediaPlan[0].style], ['', '', '']);
  const [two] = right([task({ format: 'listening', teacherOnlyInput: 'Ana: Where did you go?\nBen: To the park.', questions: [q()] })]).tasks;
  assert.deepEqual(two.mediaPlan[0].lines, lines); assert.equal(two.teacherOnlyInput, 'Where did you go?\nTo the park.');
  assert.equal(right([task({ format: 'listening', mediaPlan: [audio], questions: [q()] })], { media: false }).tasks[0].format, 'choice', 'a lesson in My Files has no recordings');
});
test('one step isn’t a part, a drawing with the wrong places becomes a list, and rows match their headings', () => {
  const { tasks: [t] } = right([task({ instructions: 'Ignored.', subTasks: [part({ instructions: 'Read and choose.', questions: [q()], structures: [{ kind: 'venn', title: 'Cities', labels: [], items: [{ label: 'Rome', text: 'old' }, { label: 'Dubai', text: 'new' }] }], visuals: [{ title: 'Times', headers: ['Day', 'Time'], rows: [['Monday'], ['Friday', 'six', 'extra']] }] })] })]);
  assert.deepEqual([t.subTasks.length, t.instructions, t.structures.length], [0, 'Read and choose.', 0]);
  assert.deepEqual(t.blocks.at(-1).items, ['Rome: old', 'Dubai: new']); assert.deepEqual(t.visuals[0], { title: 'Times', headers: ['Day', 'Time', '—'], rows: [['Monday', '—', '—'], ['Friday', 'six', 'extra']] });
  checkActivities(reply(t), { stages: [{ id: 'tool', minutes: 10 }] }, false, true);
});
test('a part with both sorts of question keeps every one of them', () => {
  const { tasks: [t] } = right([task({ questions: [q(), q({ format: 'matching', prompt: 'cat', options: [], answer: 'animal' }), q({ format: 'matching', prompt: 'rose', options: [], answer: 'flower' }), q({ format: 'discussion', prompt: 'Why?', options: [] })], inlineElements: [el('truefalse', 'Cats fly.', { answer: 'False' })] })]);
  assert.deepEqual([t.questions.length, t.inlineElements.map(e => e.kind)], [0, ['truefalse', 'dropdown', 'match', 'text']]);
  assert.deepEqual(faultsIn(reply(t)), []); assert.ok(nativeTask(t, 0).content.content.length > 3);
});
test('speaking time for two turns fits in the task', () => {
  const card = (timer, pairs) => right([task({ format: 'speaking', minutes: 10, inlineElements: [el('pq-speaking', 'Talk.', { prompt: 'Your town', images: ['https://x.y/z.png'], questions: [], timer, pairs })] })]).tasks[0].inlineElements[0].data;
  assert.equal(card(600, true).timer, 300); assert.equal(card(600, false).timer, 600); assert.equal(card(0, true).timer, 60); assert.deepEqual(card(60, true).images, []);
});
test('several tasks share the time that was asked for', () => {
  const { tasks } = right([task({ minutes: 20 }), task({ minutes: 10 }), task({ minutes: 30 })], { minutes: 30 });
  assert.equal(tasks.reduce((sum, t) => sum + t.minutes, 0), 30); assert.ok(tasks.every(t => t.minutes >= 1));
  assert.equal(right([task({ minutes: 25 })], { minutes: 10 }).tasks[0].minutes, 10);
});
test('a reply with wrong fields, long texts and missing lists is brought back into shape', () => {
  const odd = { ...reply(task({ questions: five })), extra: 1 }; delete odd.tasks[0].blocks; odd.tasks[0].secret = 'x'; odd.tasks[0].format = 'CHOICE'; odd.tasks[0].support = 'Word. '.repeat(4000); odd.tasks[0].stageId = 'other'; odd.tasks[0].versions = [{ label: 'Supported' }];
  const now = putRight(odd); validate(taskCreationSchema(false), now); assert.deepEqual(faultsIn(now), []); assert.match(now.tasks[0].support.slice(-6), /^ ?Word\.$|\bWord\.$/);
});

// ------------------------------------------------------------------ what only a writer can put right

const issues = (t, context) => faultsIn(right([t], context), context).map(f => [f.at, f.what]);
test('a fault is named by its own question or part', () => {
  assert.deepEqual(issues(task({ questions: [...five, q({ answer: 'walked' })] })), [['tasks.0.questions.5', 'question']]);
  assert.deepEqual(issues(task({ questions: [...five, q({ format: 'gap', prompt: 'A ___ and a ___.', options: [], answer: 'cat' })] })), [['tasks.0.questions.5', 'question']]);
  const pairs = el('match', '', { pairs: [{ left: 'a cat', right: 'animal' }, { left: 'a dog', right: 'animal' }], extras: [] });
  assert.deepEqual(issues(task({ subTasks: [part({ questions: five }), part({ inlineElements: [pairs] })] })), [['tasks.0.subTasks.1.inlineElements.0', 'element']]);
  assert.deepEqual(issues(task({ questions: ['cat', 'dog', 'cow'].map(prompt => q({ format: 'matching', prompt, options: [], answer: 'animal' })) })).map(([at]) => at), ['tasks.0.questions.1', 'tasks.0.questions.2']);
  assert.deepEqual(issues(task({ inlineElements: [el('gap', 'I ___ it.', { answers: [] }), el('gap', 'We ___ it.', { answers: ['saw'] })] })), [['tasks.0.inlineElements.0', 'element']], 'every question has a key');
  assert.deepEqual(issues(task({ subTasks: [part(), part({ instructions: '', questions: five })] })).map(([, what]) => what), ['instructions']);
});
test('an answer given away in the instruction or the text above is found, and a reading text is not blamed for it', () => {
  assert.deepEqual(issues(task({ instructions: 'Choose the word. For example: Yesterday I went to the park.', questions: [q(), ...five] })), [['tasks.0.questions.0', 'question']]);
  const text = { kind: 'reading', title: '', text: `${'We had a long and lovely summer by the sea with all of our cousins. '.repeat(3)}Yesterday I went to the park.`, items: [] };
  assert.equal(issues(task({ blocks: [text], questions: [q(), ...five] })).length, 1); assert.deepEqual(issues(task({ format: 'reading', blocks: [text], questions: [q(), ...five] })), []);
});
test('statements that all have the same answer', () => {
  const statement = (n, answer) => el('truefalse', `Statement number ${n} about it.`, { answer });
  assert.equal(issues(task({ inlineElements: [1, 2, 3, 4, 5].map(n => statement(n, 'True')) })).length, 2); assert.deepEqual(issues(task({ inlineElements: [1, 2, 3, 4, 5].map(n => statement(n, n === 3 ? 'False' : 'True')) })), []);
});
test('nothing to answer, fewer questions than asked for, and a text far too long for the level', () => {
  const reading = task({ format: 'reading', blocks: [{ kind: 'reading', title: 'Parks', text: 'Parks are green. '.repeat(100), items: [] }] });
  assert.deepEqual(issues(reading, { direction: 'A reading about parks' }), [['tasks.0', 'answers']]); assert.deepEqual(issues(reading, { direction: 'Just a reading text, no questions' }), []);
  assert.deepEqual(issues({ ...reading, questions: five }, { level: 'A1' }), [['tasks.0.blocks.0.text', 'text']]); assert.deepEqual(issues({ ...reading, questions: five }, { level: 'B1' }), []);
  assert.deepEqual(issues({ ...reading, questions: five }, { level: 'A1', direction: 'A 300-word text' }), [], 'the teacher chose the length');
  assert.ok(LONGEST_TEXT.A1 < LONGEST_TEXT.B2);
  assert.deepEqual([askedFor('ten questions'), askedFor('8 multiple-choice questions'), askedFor('a text of 200 words'), askedFor('3 questions and 4 gaps')], [10, 8, 0, 0]);
  assert.deepEqual(issues(task({ questions: five }), { direction: 'Write 8 questions' }), [['tasks.0', 'more']]);
});

// ------------------------------------------------------------------ how many calls

const run = async (replies, over = {}) => {
  const calls = []; let reserved = 0;
  const contract = over.contract ?? {}, sent = onePassContract({ ...contract, direction: over.direction });
  const generate = async args => { calls.push(args); const next = replies[calls.length - 1]; if (next instanceof Error) throw next; return { value: typeof next === 'function' ? next(args) : next, usage }; };
  const args = { name: 'activities', schema: sent.schema, instructions: sent.instructions, input: { level: 'B1', teacherDirection: over.direction ?? '' } };
  try { return { calls, ...(await writeInOnePass({ generate, args, reserve: async () => { reserved++; await over.reserve?.(); }, contract, check: over.check, deadline: over.deadline })), reserved }; } catch (error) { return { calls, error, reserved }; }
};
test('one call, and no other, when there is nothing to put right', async () => {
  const done = await run([reply(task({ questions: five }))]);
  assert.deepEqual([done.calls.length, done.reserved, done.asked, done.left, done.usage.length], [1, 0, 0, 0, 1]);
});
test('small faults don’t cost a second call either', async () => {
  const done = await run([reply(task({ questions: five.map(one => ({ ...one, answer: 'WENT.' })) }))]);
  assert.equal(done.calls.length, 1); assert.ok(done.value.tasks[0].questions.every(one => one.answer === 'went'));
});
test('one wrong question is asked for again by itself, in a short call', async () => {
  const wrong = q({ prompt: 'She ___ a song at the party.', options: ['sing', 'singed', 'sings'], answer: 'sang' });
  const done = await run([reply(task({ questions: [...five, wrong] })), args => {
    assert.equal(args.name, 'task_edit'); assert.deepEqual(args.schema.required, ['piece_1']); assert.equal(args.input.pieces.length, 1); assert.deepEqual(args.input.pieces[0].now.options, wrong.options);
    assert.ok(JSON.stringify([args.schema, args.instructions, args.input]).length < 9000, 'short'); assert.ok(!JSON.stringify(args.input).includes('"tasks"'));
    return { piece_1: { ...wrong, options: ['sing', 'sang', 'sings'] } };
  }]);
  assert.deepEqual([done.calls.length, done.reserved, done.asked, done.left], [2, 1, 1, 0]); assert.equal(done.value.tasks[0].questions.length, 6); assert.deepEqual(done.value.tasks[0].questions.slice(0, 5), five);
});
test('several faults go in the same short call, in the right places', async () => {
  const gap = el('gap', 'I ___ it.', { answers: [] }), bad = reply(task({ subTasks: [part({ questions: [q({ answer: 'x' }), ...five] }), part({ instructions: 'Complete.', inlineElements: [gap, el('gap', 'We ___ there.', { answers: ['went'] })] })] }), task({ title: 'Two', questions: [...five, q({ answer: 'y' })] }));
  const done = await run([bad, args => ({ piece_1: q(), piece_2: { kind: 'gap', prompt: 'I ___ it.', feedback: '', data: { answers: ['saw'] } }, piece_3: q({ prompt: 'Then we ___ back.' }) })]);
  assert.equal(done.calls.length, 2); const [one, two] = done.value.tasks; assert.equal(one.subTasks[0].questions[0].answer, 'went'); assert.deepEqual(one.subTasks[1].inlineElements[0].data.answers, ['saw']); assert.equal(two.questions[5].prompt, 'Then we ___ back.');
});
test('a question that still isn’t right is left out when enough others are there, and the teacher can be told', async () => {
  const done = await run([reply(task({ questions: [...five, q({ answer: 'x' })] })), { piece_1: q({ answer: 'still wrong' }) }]);
  assert.deepEqual([done.calls.length, done.left, done.value.tasks[0].questions.length], [2, 1, 5]);
  const lost = await run([reply(task({ questions: [q({ answer: 'x' }), five[0]] })), { piece_1: q({ answer: 'still wrong' }) }]);
  assert.equal(lost.error.reason, 'content'); assert.equal(lost.calls.length, 2, 'never a third call');
});
test('the short call failing doesn’t lose a task that is good without it, and its unknown cost stays kept back', async () => {
  const bad = reply(task({ questions: [...five, q({ answer: 'x' })] }));
  const offline = await run([bad, new GenerationError('connection')]); assert.deepEqual([offline.left, offline.unsure], [1, 1]);
  const busy = await run([bad, new GenerationError('rate_limit')]); assert.deepEqual([busy.left, busy.unsure], [1, 0]);
  const spent = await run([bad], { reserve: async () => { throw Error('month'); } }); assert.deepEqual([spent.calls.length, spent.left], [1, 1]);
  const stopped = await run([bad], { reserve: async () => { throw new GenerationError('timeout'); } }); assert.equal(stopped.error.reason, 'timeout');
});
test('a complete reply that misses a rule is put right, not written again', async () => {
  const candidate = reply(task({ questions: five.map(one => ({ ...one, explanation: '' })) }));
  const done = await run([new OutputValidationError({ usage, diagnostic: { kind: 'schema', path: 'output.tasks[0].questions[0].explanation', rule: 'text' }, candidate })]);
  assert.deepEqual([done.calls.length, done.usage.length], [1, 1]); assert.ok(done.value.tasks[0].questions.every(one => one.explanation));
  const broken = await run([new GenerationError('refusal')]); assert.equal(broken.error.reason, 'refusal'); assert.equal(broken.calls.length, 1);
});
test('the caller’s own check of a task counts as well', async () => {
  const done = await run([reply(task({ questions: five })), { piece_1: { instructions: 'Look at the picture and choose.', mediaPlan: [{ sourceRef: '', style: 'editorial', kind: 'image', title: 'A park', prompt: 'A busy city park.', alt: 'A park', lines: [] }] } }],
    { check: t => { if (!t.mediaPlan.length) throw Error('Include the requested picture in the activity media plan.'); } });
  assert.equal(done.calls.length, 2); assert.equal(done.value.tasks[0].mediaPlan.length, 1); assert.equal(done.value.tasks[0].instructions, 'Look at the picture and choose.');
});
test('every kind of piece can be asked for again in a format the provider accepts', () => {
  const value = putRight(reply(task({ format: 'reading', blocks: [{ kind: 'reading', title: '', text: 'Long text. '.repeat(40), items: [] }], subTasks: [part({ questions: five }), part({ inlineElements: all.filter(k => k !== 'text').slice(0, 25).map(kind => { const data = IMPORT_TYPES.find(t => t.kind === kind); return el(kind, 'x', {}); }) })] })));
  const faults = [['tasks.0.subTasks.0.questions.0', 'question'], ['tasks.0.blocks.0.text', 'text'], ['tasks.0', 'pictures'], ['tasks.0', 'instructions'], ['tasks.0.subTasks.1', 'answers'], ['tasks.0', 'more'], ...value.tasks[0].subTasks[1].inlineElements.map((_, i) => [`tasks.0.subTasks.1.inlineElements.${i}`, 'element'])].map(([at, what]) => ({ at, what, issue: 'x' }));
  const args = askAgain({ input: { level: 'B1', teacherDirection: '' } }, value, faults), schema = compactSchema(generationSchema(args.schema));
  const strict = node => { if (!node || typeof node !== 'object') return; if (node.type === 'object') { assert.equal(node.additionalProperties, false); assert.deepEqual([...node.required].sort(), Object.keys(node.properties).sort()); } Object.values(node).forEach(strict); };
  strict(schema); assert.equal(Object.keys(args.schema.properties).length, faults.length);
});
test('discussion after questions with answers is a part of its own, so no list starts again at 1', () => {
  const talk = ['Would you like it?', 'What would you sell?'].map(prompt => q({ format: 'discussion', prompt, options: [], answer: 'Any answer.' }));
  const { tasks: [t] } = right([task({ instructions: 'Read the text. Choose the correct words. Then talk about the questions with a partner.', questions: [...five, ...talk] })]);
  assert.deepEqual([t.instructions, t.questions.length, t.input], ['', 0, '']);
  assert.deepEqual(t.subTasks.map(s => [s.instructions, s.questions.length]), [['Read the text. Choose the correct words.', 5], ['Talk about the questions with a partner.', 2]]);
  assert.deepEqual(right([task({ instructions: 'Choose.', questions: [...five, ...talk] })]).tasks[0].subTasks.map(s => s.instructions), ['Choose.', 'Say what you think.']);
  assert.equal(right([task({ subTasks: [part({ instructions: 'Read.', input: 'A text.' }), part({ instructions: 'Choose.', questions: [...five, ...talk] })] })]).tasks[0].subTasks.length, 3);
  assert.equal(right([task({ questions: talk })]).tasks[0].subTasks.length, 0);
  assert.deepEqual(faultsIn(reply(t)), []);
});
