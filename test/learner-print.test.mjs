// SOW-004 (Arda's note): learners print a lesson as a worksheet when their class allows it,
// with or without their own answers, and the answer key only when the class allows that too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { learnerPaper, learnerPrinting, paperAnswers } from '../src/lib/learnerPrint.ts';

// A task as a learner's browser holds it: the answers are in the key, not here (splitKey).
const pub = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'I have never ' }, { type: 'gap', attrs: { id: 'g1', answers: [] } }, { type: 'text', text: ' to Rome.' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'choice', attrs: { id: 'c1', options: ['go', 'went', 'gone'], correct: -1 } }, { type: 'text', text: ' home.' }] },
    { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'ex', answers: ['been'], example: true } }] },
    { type: 'mcq', attrs: { id: 'q1', prompt: 'Pick two.', options: ['a', 'b', 'c'], multi: true, correct: [] } },
    { type: 'match', attrs: { id: 'm1', left: ['hot', 'big'], right: ['small', 'cold', 'slow'] } },
    { type: 'order', attrs: { id: 'o1', words: ['beach', 'We', 'the', 'went', 'to'] } },
    { type: 'dropgap', attrs: { id: 'd1' } },
    { type: 'wordbank', attrs: { extras: ['spare'], words: ['spare', 'went'] } },
    { type: 'writing', attrs: { id: 'w1', minWords: 20 } },
    { type: 'pq', attrs: { id: 'p1', kind: 'fix', data: { toks: ['He', 'go', 'home'] } } },
    { type: 'communicativeActivity', attrs: { id: 'a1', kind: 'infoGap', instruction: 'Ask your partner.', sealed: true }, content: [] },
  ],
};

test('only a class that allows it lets learners print, and never an exam', () => {
  const on = { printing: { learners: true, key: true } };
  assert.deepEqual(learnerPrinting(null, { type: 'lesson' }), { print: false, key: false }, 'older classes have no printing');
  assert.deepEqual(learnerPrinting({}, { type: 'lesson' }), { print: false, key: false });
  assert.deepEqual(learnerPrinting({ printing: { learners: true } }, { type: 'homework' }), { print: true, key: false });
  assert.deepEqual(learnerPrinting({ printing: { key: true } }, { type: 'lesson' }), { print: false, key: false }, 'the key alone does not turn printing on');
  assert.deepEqual(learnerPrinting(on, { type: 'lesson', locked: true }), { print: false, key: false }, 'a locked lesson has nothing to print');
  assert.deepEqual(learnerPrinting(on, { type: 'practice' }), { print: true, key: true });
  assert.deepEqual(learnerPrinting(on, { type: 'exam' }), { print: false, key: false }, 'exams never print');
  assert.deepEqual(learnerPrinting(on, null), { print: false, key: false });
});

test('a learner’s answers become words, picks and matched items for paper', () => {
  const mine = paperAnswers(pub, {
    g1: ' been ',
    c1: 1,
    q1: [0, 2],
    m1: [1, 0],
    o1: 'We went to the beach',
    d1: 'went',
    w1: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Dear Sam,' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'We had a lovely week.' }] }] },
    ex: 'ignored',
  });
  assert.deepEqual(mine, {
    g1: { text: 'been' },
    c1: { picks: [1] },
    q1: { picks: [0, 2] },
    m1: { rows: ['cold', 'small'] },
    o1: { text: 'We went to the beach' },
    d1: { text: 'went' },
    w1: { text: 'Dear Sam,\nWe had a lovely week.' },
  });
  assert.deepEqual(paperAnswers(pub, { g1: '', c1: -1, m1: [-1, null], w1: '  ' }), {}, 'empty answers write nothing');
  assert.deepEqual(paperAnswers(pub, null), {});
  assert.deepEqual(paperAnswers({ type: 'doc', content: [{ type: 'writing', attrs: { id: 'w2' } }] }, { w2: { fields: { a: 'First', b: ' ', c: 'Then' } } }), { w2: { text: 'First\nThen' } }, 'a writing frame keeps each part');
});

test('without the key the paper has no answers, and shared cards never print', () => {
  const paper = learnerPaper(pub, null);
  const text = JSON.stringify(paper);
  assert.ok(!text.includes('communicativeActivity'), 'a shared activity’s cards stay with the teacher');
  assert.match(text, /Ask your partner\. Your teacher gives you the cards in class\./);
  const bank = paper.content.find((n) => n.type === 'wordbank');
  assert.deepEqual(bank.attrs.extras, ['spare', 'went'], 'the word box keeps every word to drag');
  const fix = paper.content.find((n) => n.type === 'pq');
  assert.equal(fix.attrs.printPub, true);
  assert.equal(fix.attrs.data.sentence, 'He go home');
  assert.deepEqual(paper.content.find((n) => n.type === 'match').attrs, pub.content[4].attrs, 'matching stays as the learner saw it');
  assert.equal(JSON.stringify(pub).includes('printPub'), false, 'the learner’s own content is not changed');
});

test('with the key, the teacher’s merge puts the answers back, still without shared cards', () => {
  let merged;
  const paper = learnerPaper(pub, (c) => ((merged = c), { ...c, merged: true }));
  assert.equal(paper.merged, true);
  assert.ok(!JSON.stringify(merged).includes('"sealed":true'), 'the merge never sees a shared activity');
  assert.ok(!JSON.stringify(merged).includes('printPub'), 'with the key, puzzles go the teacher’s way');
});
