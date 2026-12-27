// When a recording that keeps itself goes to My Files (src/media/keeper.ts), and what counts as a new sound.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const load = async (file) => { const out = await build({ entryPoints: [file], bundle: true, format: 'esm', write: false, platform: 'node' }); return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')); };
const { makeKeeper, Moved, settleFor, Stuck, RETRY_MS } = await load('src/media/keeper.ts');
const { soundOf } = await load('src/lib/mix.ts');
mock.timers.enable({ apis: ['setTimeout'] });
const turns = async () => { for (let k = 0; k < 20; k++) await Promise.resolve(); };
// A file with a version, and an editor with a version: kept when they are the same.
function setup(how = async () => {}) {
  const s = { mine: 0, there: 0, sent: [], told: [] };
  s.keeper = makeKeeper({ dirty: () => s.mine !== s.there, settle: () => 3000, told: (w) => s.told.push(w), keep: async () => { const v = s.mine; await how(s, v); s.sent.push(v); s.there = v; } });
  s.edit = (now) => { s.mine++; s.keeper.touch(now); };
  return s;
}
test('a new sound goes up at once, and a run of edits once, when they settle', async () => {
  const s = setup();
  s.edit(true); await turns(); assert.deepEqual(s.sent, [1]);
  for (let k = 0; k < 9; k++) { s.edit(); mock.timers.tick(1000); await turns(); }
  assert.deepEqual(s.sent, [1]);
  mock.timers.tick(3000); await turns(); assert.deepEqual(s.sent, [1, 10]);
});
test('longer recordings wait longer, thirty seconds at most', () => { assert.deepEqual([5, 60, 1200].map(settleFor), [3000, 6000, 30000]); });
test('an edit while one is going up goes up after it, never beside it', async () => {
  let let1; const s = setup((_, v) => v === 1 ? new Promise((ok) => { let1 = ok; }) : undefined);
  s.edit(true); await turns(); s.edit(true); s.edit(true); await turns(); assert.deepEqual(s.sent, []);
  let1(); await turns(); assert.deepEqual(s.sent, [1]);
  mock.timers.tick(3000); await turns(); assert.deepEqual(s.sent, [1, 3]);
});
test('leaving waits for all of it, the change made meanwhile too', async () => {
  let let1; const s = setup((_, v) => v === 1 ? new Promise((ok) => { let1 = ok; }) : undefined);
  s.edit(true); await turns(); s.edit(); const all = s.keeper.flush(); await turns(); let1();
  assert.equal(await all, true); assert.deepEqual(s.sent, [1, 2]);
});
test('undone back to what is kept: nothing goes up', async () => {
  const s = setup(); s.edit(); s.mine = 0; mock.timers.tick(5000); await turns();
  assert.deepEqual(s.sent, []); assert.equal(await s.keeper.flush(), true);
});
test('no connection: it says so once, tries again by itself, and forgets it when it works', async () => {
  let off = true; const s = setup(async () => { if (off) throw new Stuck('offline'); });
  s.edit(true); await turns(); assert.equal(await s.keeper.flush(), false); assert.deepEqual(s.told, ['offline']); assert.equal(s.keeper.why(), 'offline');
  off = false; mock.timers.tick(RETRY_MS); await turns();
  assert.deepEqual(s.sent, [1]); assert.deepEqual(s.told, ['offline', null]);
});
test('changed somewhere else, deleted or played by lessons: it stops until the teacher chooses', async () => {
  for (const why of ['changed', 'gone', 'used']) {
    let tries = 0, bad = true; const s = setup(async () => { tries++; if (bad) throw new Stuck(why); });
    s.edit(true); await turns(); s.edit(true); mock.timers.tick(RETRY_MS * 3); await turns();
    assert.equal(tries, 1); assert.equal(await s.keeper.flush(), false);
    bad = false; s.keeper.again(); assert.equal(await s.keeper.flush(), true); assert.deepEqual(s.sent, [2]);
  }
});
test('changed while it was being made ready isn’t a fault', async () => {
  let first = true; const s = setup(async (x) => { if (first) { first = false; x.mine++; throw new Moved(); } });
  s.edit(true); await turns(); assert.deepEqual(s.told, []);
  mock.timers.tick(3000); await turns(); assert.deepEqual(s.sent, [2]);
});
test('closed: nothing starts after it', async () => { const s = setup(); s.edit(); s.keeper.stop(); mock.timers.tick(9000); await turns(); assert.deepEqual(s.sent, []); s.edit(true); await turns(); assert.deepEqual(s.sent, []); });
test('words, markers and names don’t make a new sound; anything heard does', () => {
  const clip = { id: 'c', src: 'a', a: 0, b: 5, at: 0, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }, t = { id: 't', name: 'Anna', kind: 'voice', clips: [clip], gain: 1, mute: false, solo: false, noise: 0, echo: 0 };
  const p = { tracks: [t], lines: [{ id: 'l', text: 'Hi', a: 0, b: 2 }], gain: 1, loud: false }, was = soundOf(p);
  for (const same of [{ ...p, lines: [{ ...p.lines[0], text: 'Hello' }] }, { ...p, markers: [{ id: 'm', t: 1, name: 'M', pause: true }] }, { ...p, tracks: [{ ...t, name: 'Tom' }] }]) assert.equal(soundOf(same), was);
  for (const other of [{ ...p, gain: 2 }, { ...p, loud: true }, { ...p, tracks: [{ ...t, mute: true }] }, { ...p, tracks: [{ ...t, solo: true }] }, { ...p, tracks: [{ ...t, clips: [{ ...clip, at: 1 }] }] }, { ...p, lines: [{ ...p.lines[0], b: 9 }] }]) assert.notEqual(soundOf(other), was);
});
