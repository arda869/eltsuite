// The PDF screen's own thinking, without a browser: where pages go, and what stands on them; the
// exercises on a page; word boxes. node --test test/pdf-screen.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from './pdf-edit-lib.mjs';
const P = await bundle('src/pdf/pagePlan.ts'), X = await bundle('src/pdf/screen/exercises.ts');
const order = (n, op) => P.plan(n, op).map((s) => ('old' in s ? s.old + 1 + (s.copy ? 'c' : '') : 'blank' in s ? '-' : `f${s.from + 1}`)).join(' ');

test('pages: delete, move, copy, blank and pages from another file', () => {
  assert.equal(order(5, { kind: 'delete', pages: [1, 3] }), '1 3 5');
  assert.equal(order(5, { kind: 'move', pages: [0, 1], to: 4 }), '3 4 1 2 5');
  assert.equal(order(5, { kind: 'move', pages: [3], to: 0 }), '4 1 2 3 5');
  assert.equal(order(5, { kind: 'move', pages: [1, 3], to: 2 }), '1 2 4 3 5');
  assert.equal(order(3, { kind: 'copy', pages: [0, 1] }), '1 2 1c 2c 3');
  assert.equal(order(2, { kind: 'blank', after: 0 }), '1 - 2');
  assert.equal(order(2, { kind: 'insert', after: 1, pages: [2, 0] }), '1 2 f3 f1');
});
test('a comment finds its page through later changes, on its spot when the page turns, and says when the page went', () => {
  const trail = { 2: P.stepOf(4, { kind: 'move', pages: [0], to: 4 }, 1), 3: P.stepOf(4, { kind: 'rotate', pages: [3], dir: 1 }, 2), 4: P.stepOf(4, { kind: 'delete', pages: [0] }, 3) };
  const at = P.follow(trail, 1, 4, { page: 0, x: 0.2, y: 0.1 });
  assert.equal(at.page, 2); assert.ok(Math.abs(at.x - 0.9) < 1e-9 && Math.abs(at.y - 0.2) < 1e-9);
  assert.equal(P.follow(trail, 1, 4, { page: 1, x: 0, y: 0 }), null, 'its page was deleted');
  const back = P.follow(trail, 4, 1, at);
  assert.equal(back.page, 0); assert.ok(Math.abs(back.x - 0.2) < 1e-9 && Math.abs(back.y - 0.1) < 1e-9, 'and back again');
});
test('what is on a page turns with it, and comes back when it is turned the other way', () => {
  for (const [name, a] of [['pdfMark', { x: 0.1, y: 0.2, w: 0.3, h: 0.05 }], ['pdfShape', { x1: 0.1, y1: 0.2, x2: 0.6, y2: 0.3 }], ['pdfInk', { pts: [[0.1, 0.2], [0.4, 0.8]] }]]) {
    const there = P.turnNote(name, a, 1), again = P.turnNote(name, there, -1);
    const flat = (o) => Object.values(o).flat(3);
    flat(again).forEach((v, i) => assert.ok(Math.abs(v - flat(a)[i]) < 1e-6, `${name} comes back`));
  }
});
test('units keep their pages when pages move or go', () => {
  const { map } = P.stepOf(6, { kind: 'delete', pages: [0, 3] }, 1);
  assert.deepEqual(P.moveUnits([{ name: 'Unit 1', from: 1, to: 1 }, { name: 'Unit 2', from: 2, to: 4 }, { name: 'Unit 3', from: 5, to: 6 }], map), [{ name: 'Unit 2', from: 1, to: 2 }, { name: 'Unit 3', from: 3, to: 4 }]);
});
const block = (id, text, x, y, o = {}) => ({ id, text, marker: '', bold: false, size: 11, words: [], gaps: [], view: { x, y, w: 0.4, h: 0.03, turn: 0 }, ...o });
test('exercises: each heading takes what is under it in its own column, and its gaps in reading order', () => {
  const g = (id, from) => ({ id, from, to: from + 4, answer: id, view: { x: 0, y: 0, w: 0.1, h: 0.01, turn: 0 } });
  const page = { page: 0, blocks: [
    block('t', 'The repair café', 0.05, 0.03, { size: 22, bold: true }),
    block('h1', 'Read the story.', 0.05, 0.1, { marker: '1', bold: true }), block('p1', 'Rosa found the radio.', 0.05, 0.15), block('h3', 'Complete the sentences.', 0.55, 0.1, { marker: '3', bold: true }),
    block('s1', 'Last Saturday I brought my lamp.', 0.55, 0.15, { marker: '1.', gaps: [g('two', 20), g('one', 4)] }), block('h2', 'Answer the questions.', 0.05, 0.3, { marker: '2', bold: true }), block('q', 'How old was the radio?', 0.05, 0.35, { marker: '1.' }),
    block('f', 'Unit 6', 0.05, 0.96, { size: 7 })] };
  const e = X.exercisesOf(page), by = Object.fromEntries(e.map((x) => [x.name, x]));
  assert.deepEqual(Object.keys(by).sort(), ['Exercise 1', 'Exercise 2', 'Exercise 3']);
  assert.deepEqual(by['Exercise 1'].blocks.map((b) => b.id), ['h1', 'p1']);
  assert.deepEqual(by['Exercise 2'].blocks.map((b) => b.id), ['h2', 'q'], 'the foot of the page is nobody’s');
  assert.deepEqual(by['Exercise 3'].gaps.map((x) => x.answer), ['one', 'two']);
  for (const x of e) for (const b of page.blocks) if (!x.blocks.includes(b) && Math.abs(b.view.x - x.view.x) < 0.1) assert.ok(b.view.y >= x.view.y + x.view.h || b.view.y + b.view.h <= x.view.y + 0.012, `${x.name} doesn’t show part of “${b.text}”`);
  assert.equal(X.titleOf(page), 'The repair café');
});
test('a page with no exercises is one, under the page’s number', () => {
  const [one, ...more] = X.exercisesOf({ page: 2, blocks: [block('a', 'Just a text', 0.1, 0.1)] });
  assert.equal(one.name, 'Page 3'); assert.equal(more.length, 0);
});
test('word box: each word once, never in the order of the gaps, the same for everyone', () => {
  const G = (...w) => w.map((answer) => ({ answer }));
  for (const w of [['brought', 'gave', 'fixed', 'broke', 'rang', 'held'], ['a', 'b', 'c'], ['went', 'saw', 'had', 'came'], ['zoo', 'yes', 'x-ray']]) {
    const box = X.boxWords(G(...w), 'mixed');
    assert.deepEqual([...box].sort(), [...w].sort()); assert.notDeepEqual(box, w); assert.deepEqual(X.boxWords(G(...w), 'mixed'), box);
  }
  assert.deepEqual(X.boxWords(G('went', 'saw', 'went', 'Had'), 'az'), ['Had', 'saw', 'went']);
});
test('a teacher’s page is known by its title', () => {
  for (const t of ['Teacher’s notes', 'Answer key', "Teachers' guide"]) assert.ok(X.isTeachersPage(t), t);
  for (const t of ['What did you keep?', 'Our teacher', 'A monkey']) assert.ok(!X.isTeachersPage(t), t);
});
