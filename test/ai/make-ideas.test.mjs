import assert from 'node:assert/strict';
import test from 'node:test';
import { didLast, ideasFor } from '../../src/ai/make/ideas.ts';
import { TASK_AIMS } from '../../functions/ai/task-kinds.js';

const text = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const doc = (...content) => ({ type: 'doc', content });
const gaps = { content: doc({ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I ' }, { type: 'gap', attrs: { id: 'a' } }, { type: 'text', text: ' to the park.' }] }) };
const reading = { content: doc(text('Last Friday, Mina opened a small food stall at the night market in her town. '.repeat(9))) };

test('the ideas follow what learners did last, and an empty task doesn’t count', () => {
  assert.equal(didLast([]), 'nothing');
  assert.equal(didLast([{ title: 'New task', content: doc({ type: 'paragraph' }) }]), 'nothing');
  assert.equal(didLast([gaps, reading]), 'text');
  assert.equal(didLast([reading, gaps, { content: null }]), 'practice');
  assert.equal(didLast([{ content: doc({ type: 'pq', attrs: { kind: 'speaking' } }, text('Talk to a partner about it.')) }]), 'talk');
  assert.notDeepEqual(ideasFor({ tasks: [reading], level: 'B1' }), ideasFor({ tasks: [gaps], level: 'B1' }));
});
test('a kind the teacher chose has ideas of its own, at two sorts of level', () => {
  for (const aim of TASK_AIMS) for (const level of ['A1', 'B2', '']) assert.equal(new Set(ideasFor({ aim, level })).size, 3, aim);
  assert.notDeepEqual(ideasFor({ aim: 'speaking', level: 'A2' }), ideasFor({ aim: 'speaking', level: 'C1' }));
  // A lesson in My Files has no recordings.
  assert.deepEqual(ideasFor({ aim: 'listening', listens: false }), ideasFor({}));
});
test('the lesson’s name gives a first task its topic, when it says something', () => {
  assert.match(ideasFor({ lesson: 'Markets and food', level: 'B1' })[0], /“Markets and food”/);
  for (const lesson of ['', 'Untitled lesson', 'Lesson 3', 'Unit 4.2', '12/03/2026']) assert.match(ideasFor({ lesson })[1], /the topic/, lesson);
});
test('ideas are short, plain and in our own voice', () => {
  const all = [...TASK_AIMS.flatMap((aim) => ['A1', 'B2'].flatMap((level) => ideasFor({ aim, level }))), ...[[], [reading], [gaps]].flatMap((tasks) => ['A1', 'B2'].flatMap((level) => ideasFor({ tasks, level })))];
  for (const line of all) { assert.ok(line.length <= 90, line); assert.doesNotMatch(line, /[!'"]|student/i, line); }
});
