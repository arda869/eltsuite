// Comments: where the open conversation goes (src/comments/placing.ts), who is named with @, and the words somebody
// writes often (src/comments/model.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const load = async (f) => import('data:text/javascript;base64,' + Buffer.from((await build({ entryPoints: [fileURLToPath(new URL(f, import.meta.url))], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' })).outputFiles[0].text).toString('base64'));
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) };
const { putBy, keepIn } = await load('../src/comments/placing.ts');
const { peopleOf, namesFor, namedIn, mergePeople, wrote, oftenLike, readOften, level, keepUnsent, unsentIn } = await load('../src/comments/model.ts');

const box = (left, top, right, bottom) => ({ left, top, right, bottom });
const rect = (p, h) => { const t = Math.min(h, p.room); return p.bottom !== undefined ? box(p.left, p.bottom - t, p.left + p.width, p.bottom) : box(p.left, p.top, p.left + p.width, p.top + t); };
const over = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const inside = (a, v) => a.left >= v.left - 1 && a.right <= v.right + 1 && a.top >= v.top - 1 && a.bottom <= v.bottom + 1;

test('it stands beside the text when there is room, then above the words, then below them', () => {
  const words = [box(420, 400, 520, 420)], text = box(400, 100, 1000, 900);
  assert.equal(putBy(words, text, box(8, 60, 1500, 890), 260).side, 'right');
  assert.equal(putBy(words, text, box(8, 60, 1100, 890), 260).side, 'left');
  const tight = box(300, 60, 1100, 890);
  assert.equal(putBy(words, text, tight, 260).side, 'above');
  assert.equal(putBy([box(420, 200, 520, 220)], text, tight, 260).side, 'below');
});
test('the words are never covered and it is never outside the window, wherever they are and however tall it is', () => {
  const text = box(400, -2000, 1000, 4000);
  for (const view of [box(8, 60, 1500, 890), box(300, 60, 1100, 760), box(8, 8, 760, 600)]) for (let top = view.top; top < view.bottom - 60; top += 23) for (const h of [120, 240, 380, 520]) for (const tall of [20, 48, 90]) for (const left of [400, 640, 900]) {
    const words = [box(left, top, left + 80, top + 20), ...(tall > 20 ? [box(400, top + tall - 20, 560, top + tall)] : [])], text2 = view.right < 1000 ? box(20, -2000, 740, 4000) : text;
    if (view.right < 1000) words.forEach((w) => { w.left -= 380; w.right -= 380; });
    const p = putBy(words, text2, view, h), r = rect(p, h);
    assert.ok(inside(r, view), JSON.stringify({ view, words, h, p }));
    for (const w of words) assert.ok(p.side === 'over' || !over(r, w), JSON.stringify({ view, words, h, p }));
    assert.ok(p.side !== 'over', 'there was room somewhere');
  }
});
test('it stays on its side while it fits there', () => {
  const words = [box(420, 500, 520, 520)], text = box(400, 100, 1000, 900), view = box(300, 60, 1100, 890);
  assert.equal(putBy(words, text, view, 300, 'below').side, 'below');
  assert.equal(putBy(words, text, view, 400, 'below').side, 'above'); // it grew: there is room above
});
test('words that fill the window can’t be kept clear of: it stands at the side', () => {
  const p = putBy([box(320, 0, 1080, 2000)], box(320, 0, 1080, 4000), box(300, 60, 1100, 760), 300);
  assert.equal(p.side, 'over'); assert.ok(inside(rect(p, 300), box(300, 60, 1100, 760)));
});
test('moved, it stays whole inside the window', () => {
  assert.deepEqual(keepIn(-80, 900, 344, 300, box(8, 8, 1200, 800)), { left: 8, top: 500 });
  assert.deepEqual(keepIn(50, 50, 344, 300, box(8, 8, 1200, 800)), { left: 50, top: 50 });
});
test('people named with @ are told, not the writer', () => {
  const people = [{ id: 'a', name: 'Ada Lovelace' }, { id: 'b', name: 'Ben' }];
  assert.deepEqual(namedIn('Ask @ada lovelace and @Ben', people, 'b').map((p) => p.id), ['a']);
  assert.deepEqual(namedIn('ada@school.org', people, 'b'), []);
  assert.deepEqual(mergePeople([{ id: 'l1', name: 'Ada', to: 'l1' }], [{ id: 'uid1', name: 'Ada' }, { id: 'c', name: 'Cy' }]).map((p) => p.id), ['l1', 'c']);
});
test('what somebody writes often is offered from the second time, on this device only', () => {
  wrote('t', 'Check the spelling here.'); assert.deepEqual(oftenLike('t', 'check'), []);
  wrote('t', 'Check the spelling here.'); assert.deepEqual(oftenLike('t', 'spell'), ['Check the spelling here.']);
  wrote('t', 'Thanks, @Ben, lovely'); assert.equal(Object.keys(readOften('t')).length, 1);
  assert.deepEqual(oftenLike('someone else', 'check'), []);
});
test('unsent words are kept for their own comment', () => {
  keepUnsent({ key: 'doc' }, 'c1', 'Half a'); assert.equal(unsentIn({ key: 'doc' }, 'c1'), 'Half a'); assert.equal(unsentIn({ key: 'doc' }, 'c2'), '');
  keepUnsent({ key: 'doc' }, 'c1', '  '); assert.equal(unsentIn({ key: 'doc' }, 'c1'), '');
});
test('faces never lie over each other, and the open one is level with its words', () => {
  const y = level([{ id: 'a', want: 100, h: 28 }, { id: 'b', want: 104, h: 28 }, { id: 'c', want: 110, h: 28 }], 'b', 6);
  assert.deepEqual(y, { a: 70, b: 104, c: 138 });
});

test('people who can only view a file can’t be named in its comments', () => {
  const d = { owner: 'a', ownerName: 'Ada', members: { b: { role: 'comment', name: 'Ben', kind: 'teacher' }, c: { role: 'view', name: 'Cara', kind: 'teacher' }, e: { role: 'edit', name: 'Eli', kind: 'learner' } } };
  assert.deepEqual(peopleOf(d).map((p) => p.name), ['Ada', 'Ben', 'Eli']);
  // Cara wrote there when she could. Dan’s place in the file came another way.
  assert.deepEqual(namesFor(peopleOf(d), [{ by: 'c', name: 'Cara' }, { by: 'd', name: 'Dan' }, { by: 'b', name: 'Ben' }], d.members, { id: 'a', name: 'Ada' }).map((p) => p.name), ['Ada', 'Ben', 'Eli', 'Dan']);
});
