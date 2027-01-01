// The question items that share one element (Categorise, Label the picture, Crossword, Word search…), the
// calendar and the clock: what learners get, what the key keeps, and how answers score.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as server from '../functions/learning/question-core.js';

const bundle = await build({ stdin: { contents: ['pack', 'questions', 'questionNumbers', 'questionNames', 'snake', 'calendar', 'letterPattern', 'keptPlaces'].map((m) => `export * from './src/lib/${m}.ts'`).join('\n') + "\nexport { shuffle } from './src/lib/questions.ts';", resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', write: false });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const pq = (kind, data, attrs = {}) => ({ type: 'doc', content: [{ type: 'pq', attrs: { id: 'q1', kind, data, ...attrs } }] });
const split = (kind, data) => { const s = m.splitKey(pq(kind, data)); return { pub: s.content.content[0].attrs.data, key: s.key.q1, back: m.mergeKey(s.content, s.key).content[0].attrs.data }; };
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);

test('a crossword with letters in it is answered, in the browser and on the server', () => {
  for (const isAnswered of [m.isAnswered, server.isAnswered]) {
    assert.equal(isAnswered({ '0,3': 'A' }), true);
    assert.equal(isAnswered({ '0,3': '' }), false);
    assert.equal(isAnswered({}), false);
    assert.equal(isAnswered({ type: 'doc', content: [] }), false);
  }
});

test('word search: a line counts only at the length of its word', () => {
  const key = { kind: 'pack', t: 'wordsearch', k: { placed: [{ row: 0, col: 0, dir: '0,1', word: 'CAT' }, { row: 2, col: 4, dir: '-1,0', word: 'DOG' }] } };
  assert.equal(m.scorePack(key, ['0,0,0,1,3', '0,2,0,-1,3']).got, 1, 'marked from either end, both are saved');
  assert.equal(m.scorePack(key, ['0,0,0,1,8', '0,7,0,-1,8']).got, 0, 'a line that runs on past the word');
  assert.equal(m.scorePack(key, ['0,0,0,1,2', '0,1,0,-1,2']).got, 0, 'a line that stops early');
  assert.equal(m.scorePack(key, ['0,4,1,0,3', '2,4,-1,0,3']).got, 1, 'a word that runs up');
  assert.equal(m.scorePack(key, ['0,0,0,1']).got, 1, 'the oldest answers have no length');
  assert.equal(m.scorePack(key, m.answerFromKey(key)).got, 2);
  assert.equal(m.packLabel('wordsearch', {}, ['0,0,0,1,3', '0,2,0,-1,3']), '1 marked');
});

test('word search: a word counts wherever it can be read in the grid, once for each time it is asked for', () => {
  const { key } = split('wordsearch', { words: [{ word: 'cat', clue: 'a pet' }, { word: 'catch', clue: 'not throw' }] });
  const cat = key.k.placed.find((p) => p.word === 'CAT'), catch_ = key.k.placed.find((p) => p.word === 'CATCH');
  assert.ok(cat.also.includes(`${catch_.row},${catch_.col},${catch_.dir}`) || cat.also.length > 0, 'the cat in catch');
  const line = m.wordSearchLines([`${catch_.row},${catch_.col},${catch_.dir},3`]);
  assert.equal(m.scorePack(key, line).got, 1);
  assert.equal(m.scorePack(key, [...line, `${cat.row},${cat.col},${cat.dir},3`]).got, 1, 'the same word found twice is one word');
});

test('two options with the same words are the same answer', () => {
  const cats = { cats: [{ name: 'Noun', items: ['light', 'dog'] }, { name: 'Adjective', items: ['light', 'big'] }] };
  const c = split('categorise', cats);
  const swapped = c.pub.items.map((w, i) => (w === 'light' ? 1 - c.key.k.map[i] : c.key.k.map[i]));
  same(m.scorePack(c.key, swapped), { got: 4, max: 4 });
  same(m.scorePack(c.key, c.pub.items.map((w, i) => (w === 'light' ? 0 : c.key.k.map[i]))), { got: 3, max: 4 });
  for (const [kind, data, words] of [
    ['label', { image: 'x', points: [{ x: 1, y: 1, label: 'window' }, { x: 2, y: 2, label: 'window' }, { x: 3, y: 3, label: 'door' }] }, 'labels'],
    ['gapped', { text: '{{1}} {{2}} {{3}}', removed: ['Yes.', 'Yes.', 'No.'], extras: [] }, 'options'],
  ]) {
    const { pub, key } = split(kind, data), twins = pub[words].map((w, i) => i).filter((i) => pub[words].indexOf(pub[words][i]) !== pub[words].lastIndexOf(pub[words][i]));
    const other = key.k.map.map((i) => (twins.includes(i) ? twins.find((t) => t !== i) : i));
    same(m.scorePack(key, other), { got: 3, max: 3 });
    assert.equal(m.scorePack(key, [other[2], other[1], other[0]]).got, 1);
  }
  const s = split('sentences', { items: ['Hello.', 'How are you?', 'Hello.'] }), a = s.key.k.order;
  same(m.scorePack(s.key, [a[2], a[1], a[0]]), { got: 3, max: 3 });
  assert.equal(split('categorise', { cats: [{ name: 'A', items: ['x'] }, { name: 'B', items: ['y'] }] }).key.k.same, undefined, 'nothing more is saved without them');
  // Matching: either of the two is right, on screen and on the server, and in a key saved before it said so.
  const pairs = [['good', 'at'], ['keen', 'on'], ['bad', 'at ']].map(([left, right]) => ({ left, right }));
  const mt = m.splitKey({ type: 'doc', content: [{ type: 'match', attrs: { id: 'q1', pairs, extras: ['of'] } }] }), right = mt.key.q1.map;
  const crossed = [right[2], right[1], right[0]], older = JSON.parse(JSON.stringify(mt.key)); delete older.q1.same;
  assert.equal(server.scoreQuestion(older.q1, crossed).got, 1);
  for (const x of [m, server]) for (const key of [mt.key, x.keyWithSame(mt.content, older)]) {
    same(x.scoreQuestion(key.q1, crossed), { got: 3, max: 3 });
    same(x.scoreQuestion(key.q1, [right[1], right[1], right[0]]), { got: 2, max: 3 });
  }
  assert.equal(m.keyWithSame(mt.content, mt.key), mt.key, 'a key that says it already is left alone');
  // An answer key saved before this, without its task, scores as it did.
  assert.equal(m.scorePack({ kind: 'pack', t: 'label', k: { map: [0, 1] } }, [1, 0]).got, 0);
});

test('an odd one out with none chosen isn’t marked, and opens again as it was', () => {
  const d = { words: ['red', 'blue', 'dog', ''], odd: 3, reason: false }, { key, back } = split('odd', d);
  same(m.scorePack(key, { pick: 1 }), { got: 0, max: 0 });
  same(back, d);
  const empty = { words: ['', '', '', ''], odd: 3, reason: false };
  same(split('odd', empty).back, empty);
  assert.equal(m.isAnswered({ pick: null }), false, 'a choice taken back');
});

test('opening again keeps the picture size, the points with no label, and the words as they were typed', () => {
  const label = { image: 'x', imageSize: 's', points: [{ x: 1, y: 1, label: '' }, { x: 2, y: 2, label: 'door' }, { x: 3, y: 3, label: '' }], extras: ['roof'] };
  const l = split('label', label);
  assert.equal(l.pub.points.length, 1);
  same(l.back, label);
  const words = [{ word: 'ice cream', clue: 'cold' }, { word: '', clue: 'to do' }, { word: 'Dog’s', clue: '' }, { word: 'elephant', clue: 'big' }];
  for (const kind of ['crossword', 'wordsearch', 'snake']) {
    const s = split(kind, { words, ...(kind === 'snake' ? { decoys: 'one' } : {}) });
    same(s.back.words, words);
    assert.ok(!JSON.stringify(s.pub).includes('ice cream'), 'learners don’t get the words');
  }
  // A crossword saved before this still opens from its key.
  same(m.mergePack('crossword', { clues: [{ clue: 'a pet' }] }, { words: ['CAT'] }).words, [{ word: 'CAT', clue: 'a pet' }]);
});

const cal = (attrs) => ({ type: 'doc', content: [{ type: 'calendar', attrs: { ...m.newCalendar().attrs, id: 'c1', ...attrs } }] });
const slot = (id, day, time, answer) => ({ id, day, time, text: '', blank: true, answers: [answer] });
test('calendar: what a change of hours, days or view leaves off the calendar is kept but not marked', () => {
  const slots = [slot('a', 0, '09:00', 'gym'), slot('b', 0, '18:00', 'cinema'), slot('c', 6, '10:00', 'rest')];
  const s = m.splitKey(cal({ mode: 'slots', slots }));
  same(m.scoreQuestion(s.key.c1, { cal: { s: { a: 'gym' }, e: [] } }), { got: 1, max: 1 });
  same(m.mergeKey(s.content, s.key).content[0].attrs.slots, slots);
  assert.equal(m.calendarKeyText(m.calAttrs(s.content.content[0].attrs), s.key.c1), 'Monday, 9 am: gym');
  // A month has no hours: its days show all that is on them.
  assert.equal(m.scoreQuestion(m.splitKey(cal({ mode: 'slots', view: 'month', slots })).key.c1, null).max, 3);
  assert.equal(m.inCell(slots[0], { day: 0, time: '' }), true);
  const expect = [{ id: 'x', at: [{ day: 0, time: '09:00' }, { day: 0, time: '20:00' }], answers: [] }, { id: 'y', at: [{ day: 0, time: '20:00' }], answers: [] }];
  const e = m.splitKey(cal({ mode: 'create', expect }));
  same(m.scoreQuestion(e.key.c1, { cal: { s: {}, e: [{ id: '1', day: 0, time: '09:00', text: 'Rehearsal' }] } }), { got: 1, max: 1 });
  // Keys saved before this are marked as they were.
  assert.equal(m.scoreCalendar({ kind: 'calendar', slots: { a: ['gym'], b: ['cinema'] }, expect: [], review: false }, null).max, 2);
});

test('calendar: one to read shows the answers of blanks left in it, with nothing to fill in', () => {
  const shown = m.calShown(m.calAttrs({ mode: 'read', slots: [slot('a', 0, '09:00', 'gym'), { id: 'b', day: 1, time: '09:00', text: 'work' }] }));
  assert.deepEqual(shown.slots.map((s) => [s.text, !!s.blank]), [['gym', false], ['work', false]]);
});

test('clock: learners’ hands never start at the answer', () => {
  const s = m.splitKey({ type: 'doc', content: [{ type: 'clock', attrs: { id: 'k', mode: 'set', time: '7:30', answer: '7:30' } }] });
  assert.equal(s.content.content[0].attrs.time, '12:00');
  assert.ok(!JSON.stringify(s.content).includes('7:30'));
});

test('minimal pairs take a number for each row, as on screen', () => {
  const doc = { type: 'doc', content: [...pq('pairs', { items: [{ say: 'ship', options: ['ship', 'sheep'] }, { say: 'live', options: ['live', 'leave'] }, { say: '', options: [] }] }).content, { type: 'mcq', attrs: { id: 'q2', options: ['a', 'b'] } }] };
  assert.deepEqual(m.numberQuestions(doc).numbers, { q1: 1, q2: 3 });
  assert.deepEqual(m.answeredOf(doc, { q1: [0, -1] }), { answered: 1, of: 3 });
  assert.deepEqual(m.answeredOf(doc, { q1: [-2, 1] }), { answered: 2, of: 3 }, 'a word skipped for want of a sound is not asked for again');
});

test('word snake: bigger letters in shorter rows on a phone', () => {
  const wide = m.snakePoints(60), phone = m.snakePoints(60, true);
  assert.equal(phone.pts.length, 60);
  assert.ok(phone.step > wide.step * 1.6 && phone.rows.length > wide.rows.length);
});

test('the answer to sentences in order isn’t cut short', () => {
  const long = 'This is a sentence that goes on for rather longer than forty letters.', { key, pub } = split('sentences', { items: [long, 'Short.'] });
  assert.ok(m.packAnswerText(key, pub).includes(long));
});

test('find the mistake: the word the teacher marked is the mistake, not the first one like it', () => {
  const data = { sentence: 'He has a car and he has went home.', wrong: 'has', at: 6, fixes: ['had'] };
  const { key, back } = split('fix', data);
  same(key.k.range, [6]);
  assert.equal(back.at, 6);
  same(m.scorePack(key, { pick: [6], fix: 'had' }), { got: 2, max: 2 });
  assert.equal(m.scorePack(key, { pick: [1], fix: 'had' }).got, 0);
  // A question saved before this has no place: the first one, as it was.
  const old = split('fix', { ...data, at: undefined });
  same(old.key.k.range, [1]);
  assert.equal(old.back.at, undefined);
});

test('find the mistake: a word beside a quotation mark or a bracket is found', () => {
  for (const [sentence, wrong] of [['She said, “He goes”', 'goes'], ['They (was) late.', 'was'], ['‘I seen’ it.', 'seen']]) {
    const { key } = split('fix', { sentence, wrong, fixes: ['x'] });
    assert.equal(m.scorePack(key, { pick: key.k.range, fix: 'x' }).got, 2, sentence);
    assert.ok(sentence.split(' ')[key.k.range[0]].includes(wrong), sentence);
  }
});

const one = (type, attrs) => ({ type: 'doc', content: [{ type, attrs: { id: 'q1', ...attrs } }] });
test('matching: two items with the same match can have either of them, once each', () => {
  const pairs = [{ left: 'cat', right: 'animal' }, { left: 'dog', right: 'animal' }, { left: 'rose', right: 'plant' }];
  const s = m.splitKey(one('match', { pairs })), k = s.key.q1, [a, b, c] = k.map;
  for (const core of [m, server]) {
    same(core.scoreQuestion(k, [b, a, c]), { got: 3, max: 3 });
    assert.equal(core.scoreQuestion(k, [c, b, a]).got, 1, 'another word is still wrong');
    assert.equal(core.scoreQuestion({ kind: 'match', map: [a, b, c] }, [b, a, c]).got, 1, 'a key saved before this');
  }
  assert.equal(m.splitKey(one('match', { pairs: pairs.slice(1) })).key.q1.same, undefined);
});

test('word order never starts as the answer when another order exists', () => {
  for (let i = 0; i < 300; i++) {
    const words = (sentence) => m.splitKey({ type: 'doc', content: [{ type: 'order', attrs: { id: 'o' + i, sentence } }] }).content.content[0].attrs.words;
    for (const s of ['Go home', 'I am here', 'She works in a shop.']) {
      const got = words(s);
      assert.notEqual(got.join(' '), s);
      assert.deepEqual([...got].sort(), s.split(' ').sort());
    }
    assert.deepEqual(words('no no'), ['no', 'no']);
  }
});

test('an answer that is only a punctuation mark is that mark', () => {
  for (const core of [m, server]) for (const caseSensitive of [false, true]) {
    const k = { kind: 'gap', answers: ['?'], caseSensitive };
    assert.equal(core.scoreQuestion(k, '?').got, 1);
    assert.equal(core.scoreQuestion(k, '!').got, 0);
    assert.equal(core.scoreQuestion({ kind: 'gap', answers: ['home'], caseSensitive }, 'home.').got, 1, 'an end stop after a word is let go, as before');
  }
});

test('key word transformations take any dash, as a gap does', () => {
  const { key } = split('transform', { first: 'x', keyWord: 'well', before: '', after: '', answers: ['well-known'], min: 1, max: 5 });
  for (const said of ['well-known', 'well‑known', 'well–known']) assert.equal(m.scorePack(key, said).got, 1, said);
});

test('highlight keeps its lines, and has no space the teacher didn’t type', () => {
  const text = 'I {{slep}}t late.\nThen I went (home).';
  const { pub, key, back } = split('highlight', { text });
  assert.equal(m.highlightText(pub), 'I slept late.\nThen I went (home).');
  assert.equal(back.text, text);
  assert.equal(key.k.groups.length, 1);
  // Saved before this: words only. What stands at the end of a word goes to it.
  assert.equal(m.highlightText({ toks: ['We', 'left', '.', 'Then', 'home', '.'] }), 'We left. Then home.');
});

test('a letter gap passes over a space and a sign, and takes letters of any language', () => {
  assert.deepEqual(['a', 'É', 'ğ', '7'].map(m.isLetter), [true, true, true, true]);
  assert.deepEqual([' ', '’', "'", '-', '.'].map(m.isLetter), [false, false, false, false, false]);
});

test('which words in a bank are extra isn’t in the learners’ copy', () => {
  const doc = { type: 'doc', content: [{ type: 'wordbank', attrs: { extras: ['zebra', 'apple'] } }, { type: 'paragraph', content: [{ type: 'dropgap', attrs: { id: 'd1', answer: 'milk' } }] }] };
  const s = m.splitKey(doc);
  assert.ok(!JSON.stringify(s.content).includes('extras'));
  assert.deepEqual(s.content.content[0].attrs.words, ['apple', 'milk', 'zebra']);
  assert.deepEqual([...m.mergeKey(s.content, s.key).content[0].attrs.extras].sort(), ['apple', 'zebra']);
  // A copy saved before this still says which are extra.
  assert.deepEqual(m.mergeKey({ type: 'doc', content: [{ type: 'wordbank', attrs: { words: ['b', 'a'], extras: ['b'] } }] }, {}).content[0].attrs.extras, ['b']);
});

test('a sound that couldn’t be had isn’t marked, in the browser or on the server', () => {
  const d = split('dictation', { sentence: 'She left early.' }), p = split('pairs', { items: [{ say: 'ship', options: ['ship', 'sheep'] }, { say: 'bed', options: ['bad', 'bed'] }] });
  for (const score of [(k, r) => m.scorePack(k, r), (k, r) => server.scoreQuestion(k, r)]) {
    assert.deepEqual(score(d.key, { noSound: true }), { got: 0, max: 0 });
    assert.equal(score(d.key, '').max > 0, true, 'left empty still counts');
    assert.deepEqual(score(p.key, [m.NO_SOUND, p.key.k.map[1]]), { got: 1, max: 1 });
    assert.deepEqual(score(p.key, [-1, p.key.k.map[1]]), { got: 1, max: 2 });
  }
  // Skipped counts as done with, so nobody is told it is empty.
  assert.ok(m.isAnswered({ noSound: true }) && m.isAnswered([m.NO_SOUND, m.NO_SOUND]));
  assert.ok(m.packAnswered('dictation', { noSound: true }));
  assert.equal(m.packLabel('dictation', d.pub, { noSound: true }), 'No sound');
  assert.match(m.packLabel('pairs', p.pub, [m.NO_SOUND, -1]), /^no sound, \?$/);
});
