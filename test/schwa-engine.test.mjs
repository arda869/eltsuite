// Schwa's engine, on a clock of the test's own and with only as much of a page as it writes to: the wave, falling
// asleep from any moment, its eyes, and that nothing is left running.
import test from 'node:test';
import assert from 'node:assert/strict';

const part = (name) => ({ dataset: { p: name }, at: {}, setAttribute(k, v) { this.at[k] = v; }, childNodes: Array.from({ length: name === 'paper' ? 6 : 0 }, () => ({ setAttribute() {} })) });
const page = () => ({ style: {}, setAttribute() {}, remove() {}, getBoundingClientRect: () => ({ left: 500, top: 100 }), firstChild: { animate: () => ({ cancel() {}, pause() {}, play() {} }) }, animate: () => ({}), set innerHTML(h) { this.all = [...h.matchAll(/data-p="(\w+)"/g)].map((m) => part(m[1])); }, querySelectorAll() { return this.all; } });
let made; globalThis.DOMMatrix = class { d = 1; }; globalThis.getComputedStyle = () => ({});
globalThis.window = globalThis; globalThis.document = { hidden: false, createElement: () => (made = page()), addEventListener() {}, removeEventListener() {} };
const { Schwa } = await import('../src/schwa/engine.js');

/** One on a clock of our own. `run(ms)` steps it a frame at a time and gives what each frame shows. */
function stand(o = {}) {
  let t = 0; const s = Schwa({ appendChild() {} }, { size: 34, manual: true, less: false, ...o }), p = Object.fromEntries(made.all.map((e) => [e.dataset.p, e]));
  const see = () => { const q = s.pose(); return { t, tip: q.c9[0], lean: q.rot[0], lid: q.lidL[0], lidR: q.lidR[0], x: q.lx[0], y: q.ly[0], arch: q.arch[0], talk: q.talk[0] }; };
  return { s, p, see, run(ms) { const f = []; for (const end = t + ms; t < end; ) { t += 16; const busy = s.tick(t); f.push({ ...see(), busy }); } return f; } };
}
const turns = (f, k, by) => { let n = 0, way = 0, last = f[0][k]; for (const x of f) { if (Math.abs(x[k] - last) < by) continue; const w = Math.sign(x[k] - last); if (way && w !== way) n++; way = w; last = x[k]; } return n; };
const jump = (f, k) => f.slice(1).reduce((n, x, i) => Math.max(n, Math.abs(x[k] - f[i][k])), 0);

test('it opens one eye, then both, and waves its tail two or three times, then is quiet', () => {
  const { s, run } = stand(); run(100); s.to('greet');
  const one = run(130).at(-1); assert.ok(one.lid < 0.6 && one.lidR > 0.9, 'one eye first');
  const wave = run(1100); assert.ok(turns(wave, 'tip', 20) >= 3 && turns(wave, 'tip', 20) <= 5, `${turns(wave, 'tip', 20)} turns`);
  assert.ok(jump(wave, 'tip') < 24 && jump(wave, 'lean') < 4, 'smooth');
  run(700); const still = run(1000); assert.ok(turns(still, 'tip', 4) === 0 && still.filter((f) => f.lid < 0.3).length > still.length * 0.6, 'quiet, and awake (a blink may fall anywhere)');
});
test('it falls asleep from any moment of the wave, with no jump, and says when it has', () => {
  for (let left = 0; left <= 1500; left += 100) for (const how of ['nod', 'yawn']) {
    let asleep = 0; const { s, run, see } = stand({ asleep: () => asleep++ }); run(60); s.to('greet'); run(left + 16); const was = see(); s.to(how);
    const f = [was, ...run(2600)];
    assert.ok(jump(f, 'tip') < 24 && jump(f, 'lean') < 4 && jump(f, 'lid') < 0.45, `${how} at ${left}: ${jump(f, 'tip')} ${jump(f, 'lean')} ${jump(f, 'lid')}`);
    assert.ok(asleep > 0 && !f.at(-1).busy, `${how} at ${left}: still running`);
    const end = f.at(-1); assert.deepEqual([end.tip, end.lean, end.lid, end.talk], [-155, -15, 1, 0]);
  }
});
test('its eyes go to the pointer softly, stay inside, and only when it waits', () => {
  const { s, run } = stand(); run(60); s.to('happy'); run(600);
  s.look(5000, 100); const right = run(700); assert.ok(right.at(-1).x > 7 && right.at(-1).x <= 9 && jump(right, 'x') < 1.6);
  s.look(-5000, 2000); const left = run(700); assert.ok(left.at(-1).x < -7 && left.at(-1).y > 0 && left.at(-1).y <= 6);
  assert.ok(right.at(-1).lean - left.at(-1).lean > 3 && right.at(-1).lean - left.at(-1).lean <= 7.1, 'the head a very little after them');
  s.look(); run(700); const me = run(16).at(-1); assert.ok(Math.abs(me.x) < 0.1 && Math.abs(me.y) < 0.1, 'at the person');
  s.to('found'); s.look(5000, 100); assert.ok(run(900).at(-1).x < 0, 'what it shows comes first'); assert.ok(run(1200).at(-1).x > 7, 'then it follows');
  s.to('think'); run(700); assert.ok(run(4000).every((x) => x.x < 4), 'thinking, it looks where it likes'); assert.equal(s.please(), false);
});
test('pleased is short, and its eyes are as they were', () => {
  const { s, run, see } = stand(); run(60); s.to('rest'); run(900); const was = see().lid;
  assert.equal(s.please(), true); const f = run(1200); assert.ok(f.some((x) => x.arch > 0.8 && x.lid > 0.8)); assert.ok(Math.abs(f.at(-1).lid - was) < 0.02 && f.at(-1).arch < 0.02);
});
test('with less motion only its eyes open, at once', () => {
  let asleep = 0; const { s, see } = stand({ less: true, asleep: () => asleep++ }), was = see(); s.to('peek');
  assert.ok(see().lid < 0.3 && see().tip === was.tip); s.to('nod'); assert.equal(see().lid, 1); assert.equal(asleep, 1); assert.equal(s.please(), false);
});
test('another goes on from its pose', () => {
  const a = stand(); a.run(60); a.s.to('greet'); a.run(600); const b = stand({ size: 60, pose: a.s.pose() });
  assert.deepEqual({ ...b.see(), t: 0 }, { ...a.see(), t: 0 }); b.s.to('happy'); assert.ok(jump(b.run(800), 'tip') < 24);
});
