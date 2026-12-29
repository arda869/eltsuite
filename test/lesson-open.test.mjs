// What a learner may see and open of their class's lessons, when a topic is hidden or locked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ stdin: { contents: `export * from './src/lib/lessonOpen.ts'; export { lessonsInOrder } from './src/notebook/lessons.ts';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const { shownItems, shutBy, inShownTopic, dueText, whatNext, whyShut, lessonsInOrder } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const now = new Date(2026, 11, 25, 17, 0).getTime(), lesson = (id, topicId, at) => ({ id, topicId, type: 'lesson', title: id, order: 0, hidden: false, locked: false, schedule: at ? { at } : null });
const items = [lesson('secret', 'hiddenTopic', now + 1e6), lesson('open', 'shown', now + 2e6), lesson('loose', null, now + 3e6), { ...lesson('off', null, now + 1), hidden: true }], topics = [{ id: 'shown', name: 'Unit 1', order: 0 }];

test('a lesson in a hidden topic is nowhere on a learner’s Home (as the next lesson: session-series.test.mjs)', () => {
  assert.deepEqual(shownItems(items, topics).map((i) => i.id), ['open', 'loose']);
});
test('a lesson opened by its address is hidden or locked with its topic', () => {
  assert.equal(shutBy(null), 'hidden'); assert.equal(shutBy({ hidden: true, locked: true }), 'hidden'); assert.equal(shutBy({ locked: true }), 'locked'); assert.equal(shutBy({}), '');
});
test('its section is not in the notebook', () => {
  assert.deepEqual(lessonsInOrder(topics, items.filter((i) => !i.hidden && inShownTopic(topics, i))).map((l) => l.id), ['open', 'loose']);
});
test('work whose time has passed today was due', () => {
  assert.match(dueText(now - 6e5, now), /^Was due today/); assert.match(dueText(now + 6e5, now), /^Due today/); assert.match(dueText(now + 864e5, now), /^Due tomorrow/); assert.match(dueText(now - 864e5, now), /^Was due 24 Dec/);
});
test('What’s next is due soonest, then begun, then the newest not started, and never work that is handed in', () => {
  const at = (id, status, { at = 0, due = null, made = 0 } = {}) => ({ id, status, at, due, made }), id = (...work) => whatNext(work)?.id;
  const later = at('later', 'not-started', { due: now + 9e6 }), late = at('late', 'not-started', { due: now - 1e6 }), begun = at('begun', 'in-progress', { at: 5 }), fresh = at('fresh', 'not-started', { made: 9 });
  assert.equal(id(fresh, begun, later, late), 'late');
  assert.equal(id(fresh, begun, later), 'later');
  assert.equal(id(fresh, at('longer ago', 'in-progress', { at: 1 }), begun), 'begun');
  assert.equal(id(at('older', 'not-started', { made: 1 }), fresh), 'fresh');
  assert.equal(id(at('sent', 'submitted', { due: now }), at('marked', 'marked', { due: now - 1e6 }), begun), 'begun');
  assert.equal(id(at('sent', 'submitted'), at('marked', 'marked')), undefined);
  assert.equal(id(), undefined);
});
test('a teacher is told why learners can’t open something, with its topic', () => {
  assert.equal(whyShut({ topicId: 'a' }, [{ id: 'a' }]), undefined); assert.match(whyShut({ hidden: true, locked: true }, []), /can’t see this/);
  assert.match(whyShut({ topicId: 'a' }, [{ id: 'a', hidden: true }]), /can’t see this/); assert.match(whyShut({ topicId: 'a' }, [{ id: 'a', locked: true }]), /is locked/);
});
