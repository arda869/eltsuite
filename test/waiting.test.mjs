// The waiting screen: nothing for a quick wait, one screen however many hold it, and gone the moment what was waited for is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { waitingStore } from '../src/lib/waiting.ts';

const rest = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { show: 40, slow: 400, gap: 25 };
const set = () => { const s = waitingStore(T), seen = []; s.watch(() => { const w = s.now(); seen.push(w ? `${w.kind}${w.shown ? ' shown' : ''}${w.slow ? ' slow' : ''}` : '-'); }); return { s, seen }; };
const look = { kind: 'minigame', line: 'Making your minigame…' };

test('a quick wait shows nothing', async () => {
  const { s, seen } = set(); s.hold(look)(); await rest(90);
  assert.deepEqual(seen, ['minigame', '-']);
});
test('it goes the moment what was waited for is drawn, whoever still holds it, and nothing brings it back', async () => {
  const { s, seen } = set(); s.hold(look); s.hold(null); await rest(60); assert.ok(s.now().shown);
  s.drawn(); assert.equal(s.now(), null); s.hold(null); await rest(60);
  assert.deepEqual(seen, ['minigame', 'minigame shown', '-']);
});
test('drawn before it had come: it never does, not in the moment between two pages either', async () => {
  const { s, seen } = set(); s.hold(look); await rest(30); s.drawn(); await rest(60); assert.deepEqual(seen, ['minigame', '-']);
  const t = set(), done = t.s.hold(look); await rest(30); done(); await rest(60); assert.deepEqual(t.seen, ['minigame', '-']);
});
test('a file being made keeps its screen over the page it is made from', async () => {
  const { s } = set(), done = s.hold(look, true); await rest(60); s.drawn(); assert.ok(s.now().shown); done(); assert.equal(s.now(), null);
});
test('making, fetching and opening are one screen with the first words', async () => {
  const { s, seen } = set(), making = s.hold(look); await rest(60);
  making(); await rest(10); const code = s.hold({ kind: 'minigame', line: 'Opening…' }); await rest(200);
  code(); await rest(10); const last = s.hold(null); await rest(60);
  assert.equal(s.now().line, look.line); last(); await rest(90);
  assert.deepEqual(seen, ['minigame', 'minigame shown', '-']);
});
test('a part of a page keeps the screen but never starts one', () => { const { s } = set(); s.hold(null); assert.equal(s.now(), null); });
test('a file nobody has read takes its own icon when it is known', () => {
  const { s } = set(); s.hold({ kind: 'file', line: 'Opening…' }); s.hold({ kind: 'flash', line: 'Opening…' }); assert.equal(s.now().kind, 'flash'); s.stop();
});
test('a long wait says so, and stopping is at once', async () => {
  const { s } = set(), done = s.hold(look); await rest(460); assert.ok(s.now().slow); s.stop(); assert.equal(s.now(), null);
  done(); s.hold(look); await rest(60); assert.ok(!s.now().slow); s.stop();
});
