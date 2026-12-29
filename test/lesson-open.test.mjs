// What a learner may see and open of their class's lessons, when a topic is hidden or locked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ stdin: { contents: `export * from './src/lib/lessonOpen.ts'; export { lessonsInOrder } from './src/notebook/lessons.ts';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const { shownItems, shutBy, inShownTopic, dueText, carryOnOf, whyShut, lessonsInOrder } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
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
test('Home carries on with work that is late first, and never with work that is handed in', () => {
  const at = (id, status, at, due) => ({ id, status, at, due });
  const id = (...work) => carryOnOf(work, now)?.id;
  assert.equal(id(at('sent', 'submitted', now, null), at('marked', 'marked', now, now - 1e6), at('open', 'in-progress', now - 9e6, null)), 'open');
  assert.equal(id(at('sent', 'submitted', now, null)), undefined);
  assert.equal(id(at('recent', 'in-progress', now, null), at('late', 'not-started', 0, now - 1e6), at('later', 'in-progress', 5, now - 3e6)), 'later');
  assert.equal(id(at('new', 'not-started', 0, now + 1e6), at('old', 'in-progress', 1, null), at('recent', 'in-progress', 2, null)), 'recent');
  assert.equal(id(at('new', 'not-started', 0, now + 1e6)), undefined);
});
test('a teacher is told why learners can’t open something, with its topic', () => {
  assert.equal(whyShut({ topicId: 'a' }, [{ id: 'a' }]), undefined); assert.match(whyShut({ hidden: true, locked: true }, []), /can’t see this/);
  assert.match(whyShut({ topicId: 'a' }, [{ id: 'a', hidden: true }]), /can’t see this/); assert.match(whyShut({ topicId: 'a' }, [{ id: 'a', locked: true }]), /is locked/);
});
