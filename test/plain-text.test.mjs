// Tasks as plain text (src/lib/plain): what is in curly brackets becomes the real elements, and copying gives the
// same text back. test/fixtures/add-contents.json holds what every entry in the Add window makes;
// test/plain-registry.mjs checks it against the real editor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadPlain } from './plain-load.mjs';
import { LOOKS } from './reading-looks-fixture.mjs';

const P = await loadPlain("export { ADD_CARDS } from './src/editor/addCatalogue.ts'; export { boxInStyle } from './src/editor/readingLooks.ts';");
const adds = JSON.parse(readFileSync(new URL('./fixtures/add-contents.json', import.meta.url), 'utf8'));
const read = (text, content = []) => P.readBlocks(text, { kept: (code) => P.findKept(content, code) });
const nodes = (list, type) => list.flatMap((n) => [...(n.type === type ? [n] : []), ...nodes(n.content ?? [], type)]);
const one = (text, type) => { const r = P.readBlocks(text), hit = nodes(r.content, type); assert.equal(hit.length, 1, `${text} makes one ${type}`); return hit[0]; };
const words = (list) => list.map((n) => n.text ?? words(n.content ?? [])).join('');

// A picker opens for these, so there is nothing to write until the teacher chooses.
const PICKERS = ['image', 'pdf', 'tt-org'];

test('everything a teacher can add by hand has a form that reads back the same', () => {
  for (const [key, { label, content }] of Object.entries(adds)) {
    const text = P.writeBlocks(content), back = P.readBlocks(text);
    assert.ok(!/kept:/.test(text), `${label} (${key}) needs nothing but its words`);
    assert.deepEqual(back.notes, [], `${label} (${key})\n${text}`);
    assert.ok(P.sameContent(content, back.content), `${label} (${key}) changed\n${text}`);
    assert.equal(P.writeBlocks(back.content), text, `${label} (${key}) is written the same way twice`);
  }
});

test('a box whose look was changed is written with nothing but its words', () => {
  const text = P.writeBlocks([P.boxInStyle(LOOKS.cutting, 'box')]);
  assert.ok(!/kept:/.test(text), text);
  assert.deepEqual(P.readBlocks(text).notes, []);
});

test('every entry in the Add catalogue is in the list above', () => {
  const DOCUMENTS = /^(studio-|block-|h[123]$|text$|checklist$|divider$|cite$|reflist$)/; // a Collab document's own
  const missing = [...new Set(P.ADD_CARDS.flatMap((c) => c.kinds.map((k) => k.key).filter(Boolean)))].filter((k) => !adds[k] && !PICKERS.includes(k) && !DOCUMENTS.test(k));
  assert.deepEqual(missing, []);
});

test('every form’s own example reads without a note, and has an everyday name of its own', () => {
  for (const f of P.FORMS) {
    assert.match(f.n, /^\p{L}[\p{L}’, -]*$/u, `${f.n} is everyday words`);
    if (f.type.startsWith('taskInfo')) { // Labels, versions, settings and notes belong to a task with a title.
      const one = P.readTasks(`# A task\n${f.eg}\n\nWords.`), two = P.readTasks(P.writeTasks(one.tasks));
      assert.deepEqual(one.notes, [], f.eg);
      assert.deepEqual(two.tasks, one.tasks, f.eg);
      continue;
    }
    const first = P.readBlocks(f.eg), again = P.readBlocks(P.writeBlocks(first.content));
    // Two can’t come from text alone, and say so: a PDF’s own pages, and an element kept in its own lesson.
    const says = { PDF: ['A PDF can’t come with the text. Add it here from My Files.'], element: ['This item isn’t in this lesson, so it stays as text. Copy it from its own lesson, or add it again.'] };
    assert.deepEqual(first.notes.map((n) => n.text), says[f.n] ?? [], f.eg);
    assert.ok(P.sameContent(first.content, again.content), f.eg);
  }
});

test('lessons made for the Resource Hub go to text and back unchanged', () => {
  const docs = [], find = (o) => { if (!o || typeof o !== 'object') return; if (o.type === 'doc' && Array.isArray(o.content)) docs.push(o.content); else Object.values(o).forEach(find); };
  for (const f of readdirSync('resource-hub/prepared')) if (f.endsWith('.json')) find(JSON.parse(readFileSync(`resource-hub/prepared/${f}`, 'utf8')));
  assert.ok(docs.length > 5);
  for (const content of docs) assert.ok(P.sameContent(content, read(P.writeBlocks(content), content).content));
});

test('gaps, choices and true or false', () => {
  assert.deepEqual(one('I’d like to make a {gap: booking / reservation}, please.', 'gap').attrs.answers, ['booking', 'reservation']);
  const choice = one('Room {choose: 14 / 40 / 44; correct: 40}.', 'choice').attrs;
  assert.deepEqual([choice.options, choice.correct], [['14', '40', '44'], 1]);
  const tf = one('{true or false: false} Breakfast costs extra.', 'choice').attrs;
  assert.deepEqual([tf.options, tf.correct], [['True', 'False'], 1]);
  assert.equal(one('She {gap: went; hint: go} home.', 'gap').attrs.hint, 'go');
});

test('a block has its parts one on each line, and closes with a bracket on its own line', () => {
  const match = one('{match:\nCould you spell your = surname?\nIs breakfast = included?\n}', 'match').attrs;
  assert.deepEqual(match.pairs.map((p) => [p.left, p.right]), [['Could you spell your', 'surname?'], ['Is breakfast', 'included?']]);
  const board = one('{board game: winding path\nTalk about your last holiday.\nAsk the person on your left a question.\n}', 'communicativeActivity');
  assert.equal(board.attrs.kind, 'board');
  assert.deepEqual(nodes([board], 'pickCard').map((c) => c.attrs.special ?? c.attrs.title), ['start', 'Talk about your last holiday.', 'Ask the person on your left a question.', 'finish']);
});

test('forgiving: spaces, capitals, curly quotes, square brackets, a missing “correct”', () => {
  for (const text of ['{ Gap :  booking  }', '{GAP: booking}', '[gap: booking]', '{gap: “booking”}', '{gap: "booking"}', '{{gap: booking}}']) assert.deepEqual(one(text, 'gap').attrs.answers, ['booking'], text);
  for (const text of ['{choose: a / *an / the}', '{choose: a / an / the; answer: an}', '{Choose: "a" / "an" / "the"; Correct: “an”}', '{choose: a/an/the; correct: an}']) assert.deepEqual([one(text, 'choice').attrs.options, one(text, 'choice').attrs.correct], [['a', 'an', 'the'], 1], text);
  assert.deepEqual(one("{teacher's notes: Slowly.}\n{gap: x}", 'gap').attrs.answers, ['x']);
  assert.equal(one('{choose: a / an / the}', 'choice').attrs.correct, -1, 'it is still a question, ready for its answer');
  const listed = one('{multiple choice:\na) one\nb) two ✓\nc) three\n}', 'choice').attrs;
  assert.deepEqual([listed.options, listed.correct], [['one', 'two', 'three'], 1]);
  // Quotes that are part of the answer stay.
  const quoted = [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g', answers: ['“yes”', '"no"'] } }] }];
  assert.ok(P.sameContent(quoted, P.readBlocks(P.writeBlocks(quoted)).content), P.writeBlocks(quoted));
});

test('a backslash keeps a sign as it is, both ways', () => {
  const r = P.readBlocks('Write \\{gap: x} in your notes.');
  assert.equal(r.made, 0);
  assert.equal(words(r.content), 'Write {gap: x} in your notes.');
  const typed = [{ type: 'paragraph', content: [{ type: 'text', text: 'Curly { and } brackets, {gap: x}, a \\ and a [gap: y].' }] }];
  assert.ok(P.sameContent(typed, P.readBlocks(P.writeBlocks(typed)).content));
  assert.deepEqual(one('{gap: and\\/or}', 'gap').attrs.answers, ['and/or']);
});

test('what an AI chat writes becomes normal formatting', () => {
  const r = P.readBlocks('### Useful language\n\n**Could you** help me?\n\n- one\n- two\n\n1. first\n2. second\n\n| Word | Meaning |\n|---|---|\n| **big** | large |\n\n> A quote.\n\n{gap: x}');
  assert.deepEqual(r.content.map((n) => n.type), ['heading', 'paragraph', 'bulletList', 'orderedList', 'table', 'blockquote', 'paragraph']);
  assert.equal(r.content[1].content[0].marks[0].type, 'bold');
  assert.equal(words(r.content).includes('*'), false);
});

test('a bracket we don’t know stays as typed, with its line and what to write instead', () => {
  const r = P.readBlocks('First line.\n\nI {gapp: am} here.\nYou {gap: are} there.');
  assert.equal(r.made, 1);
  assert.ok(words(r.content).includes('{gapp: am}'), 'nothing is lost');
  assert.equal(r.notes.length, 1);
  assert.equal(r.notes[0].line, 3);
  assert.equal(r.notes[0].typed, '{gapp: am}');
  assert.match(r.notes[0].text, /“gapp”.*\{gap: /);
  const open = P.readBlocks('One {gap: a}.\nTwo {gap: open');
  assert.ok(words(open.content).includes('{gap: open'));
  assert.equal(open.notes[0].line, 2);
  // Ordinary brackets in a text are nobody's business.
  assert.deepEqual(P.readBlocks('Use {name} and [1] and [see page 2].').notes, []);
  const code = P.readBlocks('const point = {x: 1, y: 2};');
  assert.deepEqual([code.made, code.near, words(code.content)], [0, false, 'const point = {x: 1, y: 2};'], 'nothing like an element: it pastes as it is, with nothing said');
});

test('a whole task: title, instruction, content, notes, label and version', () => {
  const { tasks, notes } = P.readTasks('# Booking a hotel room\nComplete the conversation.\n\nA: Hello.\nB: How many {gap: nights}?\n\n{teacher’s notes: Allow **ten** minutes.}\n{label: Speaking}\n\n# At the desk\n{version: A}\nAsk your partner.\n\nOne.\n\n# At the desk\n{version: B}\nAsk your partner.\n\nTwo.');
  assert.deepEqual(notes, []);
  assert.deepEqual(tasks.map((t) => [t.title, words(t.instructions), t.version ?? '', t.label ?? '']), [['Booking a hotel room', 'Complete the conversation.', '', 'Speaking'], ['At the desk', 'Ask your partner.', 'A', ''], ['At the desk', 'Ask your partner.', 'B', '']]);
  assert.equal(words(tasks[0].notes), 'Allow ten minutes.');
  assert.deepEqual(P.versionSets(tasks), [[1, 2]]);
  for (const t of tasks) assert.ok(P.sameTask(P.readTasks(P.writeTask(t)).tasks[0], t), t.title);
});

test('two sets of versions, one after the other, stay two sets', () => {
  assert.deepEqual(P.versionSets([{ version: 'A' }, { version: 'B' }, { version: 'A' }, { version: 'B' }, {}, { version: 'Easier' }]), [[0, 1], [2, 3]]);
});

test('real answers from AI chats: chatter, a code block, “Task 1”, rules between tasks, a question at the end', () => {
  const fenced = P.readTasks('Sure! Here is a task for your B1 class:\n\n```\n# Food\nChoose the right word.\n\nWe ate {choose: a / *an / the} apple.\n```\n\nLet me know if you’d like more tasks.');
  assert.deepEqual([fenced.tasks.length, fenced.tasks[0].title, words(fenced.tasks[0].instructions)], [1, 'Food', 'Choose the right word.']);
  assert.ok(!words(fenced.tasks[0].content).includes('Let me know'));
  const plain = P.readTasks('Here are two tasks.\n\n## Task 1: Warm-up\n\n**Instructions:** Talk to your partner.\n\n- What did you do last weekend?\n- Where did you go?\n\n---\n\n## Task 2: Grammar\n\nShe {gap: went; hint: go} home.\n\nWould you like me to make an answer key?');
  assert.deepEqual(plain.tasks.map((t) => t.title), ['Warm-up', 'Grammar']);
  assert.equal(words(plain.tasks[0].instructions), 'Talk to your partner.');
  assert.equal(plain.tasks[0].content[0].type, 'bulletList');
  assert.ok(!words(plain.tasks[1].content).includes('answer key'));
});

test('a recording says how its script shows only when the teacher chose it', () => {
  const sound = (attrs) => ({ type: 'media', attrs: { media: '', kind: 'audio', title: 'At the station', ...attrs } }), back = (text) => one(text, 'media').attrs;
  // Nobody chose: it follows the task's gaps (src/lib/scriptGaps.ts), and the text says nothing.
  assert.equal(P.writeBlocks([sound({ scriptMode: 'karaoke', scriptAuto: true })]).trim(), '{recording: At the station}');
  assert.equal(back('{recording: At the station}').scriptAuto, true);
  for (const [mode, says] of [['karaoke', 'line by line'], ['show', 'shown'], ['none', 'hidden']]) {
    const text = P.writeBlocks([sound({ scriptMode: mode, scriptAuto: false })]).trim(); assert.equal(text, `{recording: At the station; script: ${says}}`);
    assert.equal(back(text).scriptAuto, false); assert.equal(back(text).scriptMode, mode);
  }
});

test('a picture, a recording or a drawing leaves a readable placeholder that finds it again', () => {
  const picture = { type: 'picture', attrs: { id: 'p1', src: 'media:abc', alt: 'a red bus', size: 'l', crop: '1 2 3 4' } }, sound = { type: 'media', attrs: { media: 'm1', kind: 'audio', title: 'At the station', plays: 2 } };
  const content = [{ type: 'paragraph', content: [{ type: 'text', text: 'Look at ' }, picture] }, sound];
  const text = P.writeBlocks(content);
  assert.match(text, /\{picture: a red bus;[^}]*kept: [0-9a-z]{9}\}/);
  assert.match(text, /\{recording: At the station;[^}]*kept: [0-9a-z]{9}\}/);
  assert.ok(P.sameContent(content, read(text, content).content), 'pasted back into the same lesson');
  // Words changed beside it are kept, and so is the picture.
  const changed = nodes(read(text.replace('a red bus', 'a blue bus'), content).content, 'picture')[0].attrs;
  assert.deepEqual([changed.src, changed.crop, changed.alt], ['media:abc', '1 2 3 4', 'a blue bus']);
  // Somewhere else, it says so.
  const away = P.readBlocks(text);
  assert.ok(away.notes.length >= 1);
  assert.ok(!JSON.stringify(away.content).includes('media:abc'));
});

test('every question has an id, so its answer never reaches a learner with the task', async () => {
  const { splitKey } = await loadPlain("export { splitKey } from './src/lib/questions.ts';");
  for (const [key, { content }] of Object.entries(adds)) {
    const back = P.readBlocks(P.writeBlocks(content)).content;
    const ids = (list) => list.flatMap((n) => [...(['gap', 'choice', 'mcq', 'match', 'order', 'wordBank', 'dropGap', 'pq', 'pack', 'calendar', 'communicativeActivity'].includes(n.type) ? [n.attrs?.id] : []), ...ids(n.content ?? [])]);
    assert.ok(ids(back).every(Boolean), key);
  }
  const { content, key } = splitKey({ type: 'doc', content: P.readBlocks('Room {choose: 14 / 40; correct: 40} has {gap: a view}.').content });
  assert.equal(Object.keys(key).length, 2);
  assert.ok(!JSON.stringify(content).includes('a view'));
});

test('the guide: short, one good example of each element, and nobody’s name in it', () => {
  const guide = P.plainGuide();
  assert.ok(guide.length < 24_000, `${guide.length} characters`);
  for (const f of P.guideForms()) assert.ok(guide.includes(f.n), `${f.n} is in the guide`);
  assert.doesNotMatch(guide, /hangman|case conference/i, 'games that are no longer offered');
  assert.doesNotMatch(guide, /ELT Suite|SuiteScript|ChatGPT|Claude|Gemini|Copilot|Cambridge|Oxford|Pearson|Macmillan|National Geographic|IELTS|TOEFL/i);
  // Every element in it, as an AI chat would copy it, reads.
  const { notes, made } = P.readTasks(P.guideForms().map((f) => f.eg).join('\n\n'));
  assert.deepEqual(notes, []);
  assert.ok(made >= P.guideForms().length);
});

test('how learners do a task, and an activity made before that was the task’s choice', () => {
  const { tasks: [task], notes } = P.readTasks('# Play\nPlay in pairs.\n{task: in pairs}\n\nWords.');
  assert.deepEqual([task.interaction, notes], ['groups', []]);
  assert.match(P.writeTask(task), /^\{task: pairs or groups\}$/m);
  const [made] = P.readBlocks('{find your partner:\nfall = asleep\nmake = a mistake\n}').content, old = { ...made, attrs: { ...made.attrs, settings: { ...made.attrs.settings, mode: 'class' } } };
  assert.doesNotMatch(P.writeBlocks([old]), /kept:/, 'the usual way needs no code');
  assert.match(P.writeBlocks([{ ...old, attrs: { ...old.attrs, settings: { ...old.attrs.settings, mode: 'groups' } } }]), /kept:/);
});

test('find the mistake in text: which of the same words is the mistake goes there and back', () => {
  const data = { sentence: 'He has a car and he has went.', wrong: 'has', at: 6, fixes: ['had'] }, doc = [{ type: 'pq', attrs: { id: 'x', kind: 'fix', data } }];
  const pick = ({ sentence, wrong, at, fixes }) => ({ sentence, wrong, at, fixes });
  const typed = P.writeBlocks(doc);
  assert.deepEqual(pick(nodes(read(typed).content, 'pq')[0].attrs.data), data);
});
