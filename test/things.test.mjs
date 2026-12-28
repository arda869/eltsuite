import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (f) => import('data:text/javascript;base64,' + Buffer.from((await build({ entryPoints: [f], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' })).outputFiles[0].text).toString('base64'));
const t = await load('src/things/thing.ts'), p = await load('src/things/places.ts');
const game = { kind: 'minigame', name: 'Travel words', from: { at: 'file', id: 'abc123' } };

test('the clipboard holds a name and where the thing is, and nothing else', () => {
  const html = t.thingHtml({ ...game, mini: { items: ['secret'] }, owner: 'someone' });
  assert.deepEqual(t.readThing(html), game);
  const words = html.replace(/<[^>]*>/g, '');
  assert.equal(words, 'Travel words');
  const held = Buffer.from(/data-elt-thing="([^"]+)"/.exec(html)[1], 'base64').toString();
  assert.ok(!/secret|someone|http/.test(held), held);
  assert.deepEqual(t.readThing(t.thingHtml({ ...game, name: 'Tea & <b>cake</b> — çay' })).name, 'Tea & <b>cake</b> — çay');
});
test('anything that is not one of ours is not read', () => {
  const mark = (x) => `<p data-elt-thing="${Buffer.from(JSON.stringify(x)).toString('base64')}">x</p>`;
  assert.equal(t.readThing('<p>words</p>'), null);
  assert.equal(t.readThing('<p data-elt-thing="%%%">x</p>'), null);
  assert.equal(t.readThing(mark({ v: 1, kind: 'minigame', from: { at: 'file', id: '../users/x' } })), null);
  assert.equal(t.readThing(mark({ v: 1, kind: 'wallet', from: { at: 'file', id: 'a' } })), null);
  assert.equal(t.readThing(mark({ v: 2, kind: 'map', from: { at: 'file', id: 'a' } })), null);
});
test('only a link of our own, on its own, that leads to something that can be pasted', () => {
  const o = ['https://eltsuite.com', 'https://learn.eltsuite.com'], at = (x) => t.thingInLink(x, o);
  assert.deepEqual(at(' https://eltsuite.com/doc/abc '), { at: 'file', id: 'abc' });
  assert.deepEqual(at('https://learn.eltsuite.com/g/K7QX'), { at: 'game', code: 'K7QX' });
  assert.deepEqual(at('https://eltsuite.com/media/video/file-v1'), { at: 'media', id: 'v1' });
  assert.deepEqual(at('https://eltsuite.com/resource-hub?activity=speaking-003'), { at: 'hub', id: 'speaking-003' });
  assert.deepEqual(at('https://eltsuite.com/class/c1/lesson/l1?task=t1'), { at: 'task', classId: 'c1', itemId: 'l1', taskId: 't1' });
  assert.deepEqual(at('https://eltsuite.com/doc/f1?task=t1'), { at: 'task', classId: 'file:f1', itemId: 'f1', taskId: 't1' });
  for (const x of ['https://eltsuite.com.example.com/doc/abc', 'http://eltsuite.com/doc/abc', 'See https://eltsuite.com/doc/abc', 'https://eltsuite.com/class/c1/lesson/l1', 'https://eltsuite.com/settings', 'https://youtu.be/doc/abc', 'words']) assert.equal(at(x), null, x);
});
test('what a place takes is what its Add window offers', () => {
  const keys = { lesson: ['mini-bridge', 'map', 'media', 'flashdeck'], document: ['map', 'chart'] };
  const has = (h, k) => (keys[h] ?? keys.lesson).includes(k);
  assert.ok(p.takes('lesson', 'minigame', has) && p.takes('document', 'map', has) && p.takes('message', 'recording', has));
  // A message could have the command, and the catalogue hides minigames there.
  assert.ok(!p.takes('message', 'minigame', has) && !p.takes('document', 'minigame', has) && !p.takes('lesson', 'task', has));
  assert.equal(p.cantGo('minigame', 'document', has), 'Minigames can go in lessons, not in Collab documents.');
  assert.equal(p.cantGo('map', 'field', has), 'Maps can go in lessons, Collab documents and messages, not in text boxes.');
  assert.equal(p.cantGo('task', 'message', has), 'Tasks can go in lessons, not in messages.');
  assert.equal(p.cantGo('task', 'nowhere', has), 'Tasks can go in lessons. Open a lesson, then paste.');
});
test('the words name the thing', () => {
  assert.equal(t.linkTip('minigame'), 'You can also paste the minigame’s link into a task.');
  assert.equal(t.linkTip('flash'), 'You can also paste the flashcards’ link into a task.');
  assert.equal(t.copiedNotice('minigame'), 'Minigame copied. Paste into any task.');
  assert.equal(t.copiedNotice('task'), 'Task copied. Paste into any lesson.');
  for (const k of ['minigame', 'flash', 'map', 'chart', 'talk', 'write', 'say', 'recording', 'video', 'activity', 'task']) for (const s of [t.linkTip(k), t.copiedNotice(k), p.cantGo(k, 'field', () => false)]) assert.ok(!/\b(it|its|them|this|address)\b/i.test(s), s);
});
