// Cards made from a lesson, a selection or an AI request, checked by the teacher (src/flash/drafts.ts):
// what is collected, duplicates by meaning, merging, the teacher's wording, and that only ticked drafts
// become cards.
// Run: node --test test/flash-drafts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/flash/drafts.ts'; export * from './src/flash/sides.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL(`./.flash-drafts-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const D = await import(target.href);
await unlink(target);

const t = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const p = (...content) => ({ type: 'paragraph', content });
const doc = (...content) => ({ type: 'doc', content });
const gap = (...answers) => ({ type: 'gap', attrs: { answers } });
const drop = (answer) => ({ type: 'dropgap', attrs: { answer } });
const box = (label, ...content) => ({ type: 'textBox', attrs: { label, style: 'box', tone: 'grey' }, content });
const def = (words, data) => t(words, [{ type: 'definition', attrs: { data } }]);
const B = (s) => t(s, [{ type: 'bold' }]);

const LESSON = [
  { title: 'Plans that change', content: doc(
    p(t('It rained all week. We had to '), gap('put off', 'postpone'), t(' the trip until May.')),
    p(t('Can you '), gap('look after'), t(' my cat?')),
  ) },
  { title: 'Words', content: doc(
    { type: 'wordbank', attrs: { extras: ['take off'] } },
    p(t('I want to '), drop('book a room'), t(' near the station.')),
    p(t('She left '), drop('a book'), t(' on the train.')),
  ) },
  { title: 'Reading', content: doc(
    box('Glossary', p(B('reluctant'), t(' (adj.) not wanting to do something')), p(t('remote – far away from towns'))),
    p(t('The village was '), def('remote', { meaning: 'far away from towns', ipa: '/rɪˈməʊt/' }), t(' and quiet.')),
  ) },
];

test('a lesson gives its gap answers, word bank, glossary and definitions, each with its sentence', () => {
  const ds = D.draftsFromLesson(LESSON);
  const by = (e) => ds.filter((d) => d.expression === e);
  const putOff = by('put off')[0];
  assert.equal(putOff.from, 'gap');
  assert.equal(putOff.example, 'We had to put off the trip until May.', 'the sentence it sits in, not the whole paragraph');
  assert.equal(putOff.hide, 'put off');
  assert.deepEqual(putOff.alts, ['postpone'], 'the other accepted answers come too');
  assert.equal(putOff.task, 'Plans that change');
  assert.equal(by('book a room')[0].from, 'bank');
  assert.equal(by('book a room')[0].example, 'I want to book a room near the station.');
  assert.equal(by('take off')[0].from, 'bank', 'the word bank’s extra words');
  assert.deepEqual([by('reluctant')[0].from, by('reluctant')[0].meaning], ['glossary', 'not wanting to do something']);
  assert.deepEqual([by('remote')[0].meaning, by('remote')[0].from], ['far away from towns', 'glossary']);
  const remoteDef = by('remote')[1];
  assert.deepEqual([remoteDef.from, remoteDef.ipa, remoteDef.example], ['definition', 'rɪˈməʊt', 'The village was remote and quiet.']);
  assert.ok(ds.every((d) => !d.keep), 'nothing is kept until the teacher ticks it');
});

test('duplicates are found by meaning: “book a room” is never merged with “a book”', () => {
  const ds = D.draftsFromLesson(LESSON);
  const room = ds.find((d) => d.expression === 'book a room');
  const aBook = ds.find((d) => d.expression === 'a book');
  assert.ok(!room.dupOf && !aBook.dupOf);
  // The same words with a different meaning are two cards; with the same meaning, or none yet, one.
  const marked = D.markDuplicates([
    { id: 'a', expression: 'book', meaning: 'reserve a place', example: '', keep: true, from: 'ai' },
    { id: 'b', expression: 'book', meaning: 'something you read', example: '', keep: true, from: 'ai' },
    { id: 'c', expression: 'Book', meaning: 'Reserve a place.', example: '', keep: true, from: 'ai' },
    { id: 'd', expression: 'book ', meaning: '', example: '', keep: true, from: 'ai' },
  ]);
  assert.deepEqual(marked.map((d) => d.dupOf ?? null), [null, null, 'a', 'a']);
  assert.deepEqual(marked.map((d) => d.keep), [true, true, false, false], 'a repeat starts unticked');
  // The glossary’s “remote” and the definition of “remote” have the same meaning: one card.
  const remotes = ds.filter((d) => d.expression === 'remote');
  assert.equal(remotes[1].dupOf, remotes[0].id);
  // Cards already in the set are repeats too.
  const inSet = D.markDuplicates(D.draftsFromLesson(LESSON.slice(0, 1)), [{ expression: 'put off', meaning: '' }]);
  assert.equal(inSet.find((d) => d.expression === 'put off').inSet, true);
  assert.ok(!inSet.find((d) => d.expression === 'look after').inSet);
});

test('merging fills what the first draft lacks and keeps the teacher’s words', () => {
  const ds = D.draftsFromLesson(LESSON);
  const remotes = ds.filter((d) => d.expression === 'remote');
  const merged = D.mergeInto(ds, remotes[1].id);
  const one = merged.filter((d) => d.expression === 'remote');
  assert.equal(one.length, 1);
  assert.equal(one[0].meaning, 'far away from towns', 'the glossary’s own words stay');
  assert.equal(one[0].ipa, 'rɪˈməʊt', 'the IPA comes from the definition');
  assert.equal(one[0].example, 'The village was remote and quiet.', 'the empty example is filled');
  // A meaning the teacher wrote is never replaced.
  const kept = D.mergeDraft({ id: 'x', expression: 'put off', meaning: 'delay something', example: '', keep: true, from: 'gap' }, { id: 'y', expression: 'put off', meaning: 'postpone', example: 'Don’t put it off.', keep: false, from: 'ai' });
  assert.equal(kept.meaning, 'delay something');
  assert.equal(kept.example, 'Don’t put it off.');
});

test('only ticked drafts become cards, with the gap the teacher saw, in the teacher’s words', () => {
  const ds = D.draftsFromLesson(LESSON).map((d) => (d.expression === 'put off' || d.expression === 'reluctant' ? { ...d, keep: true } : d));
  // The teacher rewrote the meaning in their own words.
  const edited = ds.map((d) => (d.expression === 'put off' ? { ...d, meaning: 'Make something happen later than planned' } : d));
  const { cfg, places } = D.configFor(edited.filter((d) => d.keep));
  const rows = D.rowsOf(edited, places);
  assert.equal(rows.length, 2, 'unticked drafts are left out');
  const putOff = rows.find((r) => r.f.word === 'put off');
  assert.equal(putOff.f.meaning, 'Make something happen later than planned', 'capitals and wording as the teacher typed them');
  assert.deepEqual(putOff.gap, { field: 'example', text: 'put off', at: 10 });
  assert.deepEqual(putOff.alts, { word: ['postpone'] });
  // The card asks with the gap the review showed.
  assert.equal(D.gappedOf(edited.find((d) => d.expression === 'put off')), 'We had to ________ the trip until May.');
  const s = D.sidesOf(cfg, { id: 'c', order: 0, f: putOff.f, gap: putOff.gap });
  assert.equal(D.promptOf(s, 'front').frontCue.text, 'We had to ________ the trip until May.');
  // A repeat, even ticked, is never written.
  const twice = D.rowsOf([{ id: 'a', expression: 'x', meaning: '', example: '', keep: true, from: 'ai' }, { id: 'b', expression: 'x', meaning: '', example: '', keep: true, from: 'ai', dupOf: 'a' }, { id: 'c', expression: 'y', meaning: '', example: '', keep: true, from: 'ai', inSet: true }], places);
  assert.equal(twice.length, 1);
});

test('a new set has places for what the drafts hold; an existing set gets only what it lacks', () => {
  const plain = D.configFor([{ id: 'a', expression: 'x', meaning: 'y', example: 'x here', keep: true, from: 'ai' }]);
  assert.deepEqual(plain.cfg.fields.map((f) => f.id), ['word', 'meaning', 'example']);
  assert.equal(plain.cfg.answers, 'whole');
  const rich = D.configFor([{ id: 'a', expression: 'x', meaning: 'y', example: '', ipa: 'eks', picture: 'https://upload.wikimedia.org/x.jpg', keep: true, from: 'ai' }]);
  assert.deepEqual(rich.cfg.front, ['word', 'ipa', 'pic']);
  const base = { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: plain.cfg.look, answers: 'whole' };
  const fitted = D.configFor([{ id: 'a', expression: 'x', meaning: 'y', example: 'x here', keep: true, from: 'ai' }], base);
  assert.deepEqual(fitted.cfg.fields.map((f) => f.id), ['word', 'meaning', 'example']);
  assert.deepEqual(fitted.places, { target: 'word', meaning: 'meaning', example: 'example' });
  assert.deepEqual(base.fields.length, 2, 'the set’s own config is not changed in place');
  // “No example” stays no example.
  const none = D.configFor([{ id: 'a', expression: 'x', meaning: 'y', example: 'x here', keep: true, from: 'ai' }], { ...base, roles: { example: null } });
  assert.equal(none.places.example, undefined);
  assert.equal(none.cfg.fields.length, 2);
});

test('a selection becomes one card with its sentence as the example and its words as the gap', () => {
  const block = p(t('It rained all week. We had to put off the trip. Then we put off the party.'));
  const [d] = D.draftsFromSelection(null, 'put off', block, 53);
  assert.equal(d.from, 'selection');
  assert.equal(d.example, 'Then we put off the party.', 'the sentence the selection is in');
  assert.equal(d.keep, true, 'the teacher chose it');
  // A selection that holds gaps gives those.
  const inside = D.draftsFromSelection(doc(p(t('We had to '), gap('put off'), t(' the trip.'))), 'We had to the trip.', null, 0);
  assert.deepEqual(inside.map((x) => [x.from, x.expression, x.keep]), [['gap', 'put off', true]]);
});

test('sentences split at their ends, and small words still count', () => {
  assert.deepEqual(D.sentenceAround('One. Two words here! Three?', 5, 8), { text: 'Two words here!', start: 5 });
  assert.equal(D.sentenceAround('No stop here', 3, 7).text, 'No stop here');
  assert.equal(D.normal('“A book.”'), 'a book');
  assert.notEqual(D.normal('a book'), D.normal('book a room'));
});

// ---------------------------------------------------------------- drafts and suggestions from AI

const SET = { fields: [{ id: 'word', name: 'Expression', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }, { id: 'example', name: 'Example', type: 'text' }], front: ['word'], back: ['meaning', 'example'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' };
const marked = { type: 'doc', content: [p(t('put '), t('off', [{ type: 'sstress', attrs: { l: 'strong', s: 'dot' } }]))] };
const MINE = [
  { id: 'a', order: 0, f: { word: 'decision' } },
  { id: 'b', order: 1, f: { word: marked, meaning: 'move to a later date' } },
  { id: 'c', order: 2, f: { word: 'look after', example: 'Could you look after my plants?' }, gap: { field: 'example', text: 'look after', at: 10 } },
  { id: 'd', order: 3, f: { word: '' } },
];

test('cards AI drafted start unticked, with the expression as the gap and words to find a picture', () => {
  const ds = D.draftsFromAi([{ expression: ' pack a suitcase ', meaning: 'fill a bag for a trip', example: 'I always pack a suitcase the night before.', picture: 'open suitcase' }, { expression: 'Pack a suitcase', meaning: 'fill a bag for a trip', example: '' }, { expression: '', meaning: 'nothing' }]);
  assert.equal(ds.length, 2, 'a draft with no words is dropped');
  assert.deepEqual([ds[0].from, ds[0].keep, ds[0].expression, ds[0].hide, ds[0].find], ['ai', false, 'pack a suitcase', 'pack a suitcase', 'open suitcase']);
  assert.equal(ds[1].dupOf, ds[0].id, 'a repeat is marked like any other');
  assert.equal(D.gappedOf(ds[0]), 'I always ________ the night before.');
  assert.deepEqual(D.rowsOf(ds, D.configFor(ds).places), [], 'nothing becomes a card until it is ticked');
});

test('Fill with AI sends only the words of cards that lack something', () => {
  assert.deepEqual(D.fillable(SET, MINE), [
    { id: 'a', expression: 'decision', meaning: '', example: '' },
    { id: 'b', expression: 'put off', meaning: 'move to a later date', example: '' },
    { id: 'c', expression: 'look after', meaning: '', example: 'Could you look after my plants?' },
  ], 'plain words, no marks, and not the card with no words');
  assert.equal(D.fillable(SET, MINE, 2).length, 2);
  const full = [{ id: 'z', order: 0, f: { word: 'x y', meaning: 'm', example: 'x y here', pic: 'https://upload.wikimedia.org/p.jpg' } }];
  assert.deepEqual(D.fillable({ ...SET, fields: [...SET.fields, { id: 'pic', name: 'Picture', type: 'image' }] }, full), [], 'a card with everything is left alone');
});

test('suggestions fill only what a card lacks, and only ticked ones change it', () => {
  const got = [
    { id: 'a', chunk: 'make a decision', meaning: 'choose what to do', example: 'I can’t make a decision about the job.', picture: 'crossroads' },
    { id: 'b', chunk: '', meaning: 'AI’s meaning', example: 'We had to put off the trip.', picture: '' },
    { id: 'c', chunk: '', meaning: 'take care of', example: 'AI’s example', picture: '' },
    { id: 'nope', chunk: '', meaning: 'x', example: 'y', picture: '' },
  ];
  const ds = D.fillDrafts(SET, MINE, got);
  assert.deepEqual(ds.map((d) => d.cardId), ['a', 'b', 'c'], 'only the teacher’s own cards');
  assert.ok(ds.every((d) => !d.keep), 'nothing is accepted for the teacher');
  const [a, b, c] = ds;
  assert.deepEqual([a.expression, a.chunk, a.meaning, a.ai, a.find], ['decision', 'make a decision', 'choose what to do', ['meaning', 'example'], 'crossroads']);
  assert.deepEqual([b.meaning, b.ai], ['move to a later date', ['example']], 'the teacher’s meaning is shown, not AI’s');
  assert.deepEqual([c.example, c.ai], ['Could you look after my plants?', ['meaning']], 'the teacher’s example is shown, not AI’s');
  const { places } = D.configFor(ds, SET);
  assert.deepEqual(D.patchesOf(ds, places, SET, MINE), [], 'nothing changes until a suggestion is ticked');
  // The teacher takes the chunk for the first card and ticks it and the second.
  const kept = [{ ...a, expression: a.chunk, hide: a.chunk, keep: true, picture: 'https://upload.wikimedia.org/x.jpg', credit: '“Crossroads” by A. Walker, CC BY 4.0, via Wikimedia Commons.' }, { ...b, keep: true }, c];
  const fitted = D.configFor(kept.filter((d) => d.keep), SET);
  assert.equal(fitted.places.picture, 'pic', 'the set gets a place for the picture');
  const patches = D.patchesOf(kept, fitted.places, SET, MINE);
  assert.deepEqual(patches, [
    { id: 'a', f: { word: 'make a decision', meaning: 'choose what to do', example: 'I can’t make a decision about the job.', pic: 'https://upload.wikimedia.org/x.jpg' }, gap: { field: 'example', text: 'make a decision', at: 8 }, credit: '“Crossroads” by A. Walker, CC BY 4.0, via Wikimedia Commons.' },
    { id: 'b', f: { example: 'We had to put off the trip.' }, gap: { field: 'example', text: 'put off', at: 10 } },
  ]);
  assert.ok(!('word' in patches[1].f) && !('meaning' in patches[1].f), 'marked words and the teacher’s meaning are not rewritten');
  // A set that leaves examples out is not given any.
  const noEx = D.fillDrafts({ ...SET, roles: { example: null } }, MINE, got);
  assert.ok(noEx.every((d) => !d.ai?.includes('example')));
});
