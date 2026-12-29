import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// The computer a learner plays against (src/minigames/rival.ts): how good it is, when it answers, and that nothing it does counts for the learner.
const b = await build({ stdin: { contents: `
  export * from './src/minigames/rival.ts'; export * as r from './src/minigames/rules.ts'; export { MINI_GAMES, newMini } from './src/minigames/model.ts'; export { kindOf } from './src/minigames/kinds.ts';
  export { sampleSet } from './src/startPages/wordSets.ts'; export { MINI_SETS, setGame } from './src/minigames/sets.ts'; export { playFrom } from './src/minigames/saved.ts'; export { bonusFor, streakOf } from './src/minigames/classicRules.ts'; export { besideAt } from './src/minigames/dashRules.ts';
  export * as prize from './src/minigames/prizeRules.ts';
  export { playShape, arranged } from './src/minigames/playPlan.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')), { r } = m;
const me = [{ id: 'mia', name: 'Mia' }], two = [...me, { id: 'leo', name: 'Leo' }], teacher = [...me, { id: 't', name: 'Ann', teacher: true }];
const gameOf = (k, settings = {}) => { const s = m.MINI_SETS.find((x) => x.game === k), g = s ? m.setGame(s) : { ...m.newMini(k), items: m.sampleSet(k).items }; return { ...g, settings: { ...g.settings, time: 0, computer: true, level: 1, ...settings } }; };
const WITH = m.MINI_GAMES.map((g) => g.k).filter(m.hasRival);
/** A whole game. good(i): whether the learner gets that question right. each: called with the play after every question. */
function whole(g, seed, good, each = () => {}, people = me) {
  let p = r.newPlay(seed, 0, null, g), at = 0;
  for (let n = 0; n < 200 && !p.d; n++) {
    p = r.tidy(g, p, at, 'mia', people); const q = r.momentOf(g, p, at); if (!q || p.d) break; if (q.ended) { at += 1; continue; }
    at += 4; p = r.tidy(g, p, at, 'mia', people); const now = r.momentOf(g, p, at); if (!now || now.ended || p.d) continue;
    if (m.kindOf(g.game).card) {
      // A quiz is answered as its card answers: a careful learner keeps the coins at 800, and stops nothing in Top prize.
      const say = (v) => { p = m.kindOf(g.game).reply(r.ctxOf(g, p, at, 'mia', people), v); }, pile = g.game === 'double' ? m.prize.pileOf(p).pile : 0; if (pile >= 800) say('keep');
      const q = m.prize.quizNow(r.ctxOf(g, p, at, 'mia', people)); say('a:' + (good(n) ? q.right : q.options.find((o) => o.w !== q.right).w));
    } else if (good(n)) p = r.answerRight(g, p, now.i, at, 'mia');
    // Somebody who gets it wrong gets every other one right at the second try.
    else { p = r.answerWrong(g, p, now.i, 'no', at, 'mia'); if (n % 2 && !p.a[now.i].x) p = r.answerRight(g, p, now.i, at + 1, 'mia'); else if (r.momentOf(g, p, at)?.i === now.i && !r.momentOf(g, p, at).ended && !m.kindOf(g.game).later) for (let k = 0; k < 3 && !p.a[now.i].x; k++) p = r.answerWrong(g, p, now.i, 'no' + k, at + 1, 'mia'); }
    if (p.a[now.i]?.t !== undefined || p.d) each(p, now.i);
    // What a learner picks up on the way too: a third of the stars in Track dash, and a little for a run of right ones in Odd one out.
    const mark = p.a[now.i], more = !mark?.r || mark.n ? 0 : g.game === 'track' ? 4 : g.game === 'odd' ? m.bonusFor(m.streakOf(p)) : 0; if (more && !mark.b) p = { ...p, a: { ...p.a, [now.i]: { ...mark, b: more } } };
    at += 2;
  }
  return p;
}
const strip = (p) => { const { vs, ...rest } = p; return rest; };

test('it is in every game but Noughts and crosses, which has its own, and Hot potato', () => {
  assert.deepEqual(m.MINI_GAMES.map((g) => g.k).filter((k) => !m.hasRival(k)).sort(), ['noughts', 'potato']);
  for (const k of WITH) {
    assert.ok(m.rivalPlays(gameOf(k), me), k); assert.ok(m.rivalPlays(gameOf(k), teacher), k + ' with a teacher who looks on');
    assert.ok(!m.rivalPlays(gameOf(k), two), k + ' with two'); assert.ok(!m.rivalPlays(gameOf(k, { computer: false }), me), k + ' when it is off'); assert.ok(!m.rivalPlays({ ...gameOf(k), settings: m.newMini(k).settings }, me), k + ': off at first');
  }
});

test('nothing it does counts for the learner', () => {
  for (const k of WITH) for (const level of [0, 2]) for (const seed of ['a', 'b', 'c']) {
    const on = whole(gameOf(k, { level }), seed, (n) => n % 3 !== 1), g = gameOf(k, { computer: false }), off = whole(g, seed, (n) => n % 3 !== 1);
    assert.deepEqual(strip(on), off, `${k}: the play is the same with it and without`); assert.equal(off.vs, undefined);
    assert.deepEqual(r.resultOf(gameOf(k, { level }), on), r.resultOf(g, off), k); assert.equal(r.scoreOf(on, gameOf(k)), r.scoreOf(off, g), k); assert.ok(on.vs.length > 0, k);
  }
});

test('it answers each question once, and what it did never changes', () => {
  for (const k of WITH) {
    const g = gameOf(k); let was = '';
    const p = whole(g, 'z', (n) => n % 2 === 0, (now) => { const vs = now.vs ?? ''; assert.ok(vs.startsWith(was), `${k}: ${was} became ${vs}`); assert.equal(vs.length, m.roundsOver(now), k); was = vs; });
    // After a reload, on another screen and in a downloaded game.
    const again = JSON.parse(JSON.stringify(p)); assert.equal(m.rivalScore(g, again), m.rivalScore(g, p)); assert.deepEqual(m.versusOf(g, again, me), m.versusOf(g, p, me)); assert.equal(whole(g, 'z', (n) => n % 2 === 0).vs, p.vs, k);
    const older = { ...p, vs: p.vs.slice(0, 1) }; assert.equal(r.mergePlays(older, older, p).vs, p.vs, k); assert.equal(r.mergePlays(older, p, older).vs, p.vs, k);
  }
});

test('it never shows anything before a learner could have read the question, and says nothing about the answer', () => {
  for (const k of WITH) for (const level of [0, 1, 2]) for (const seed of ['a', 'b', 'c', 'd']) {
    const g = gameOf(k, { level }), p = r.tidy(g, r.newPlay(seed, 0, null, g), 0, 'mia', me), i = r.currentWord(g, p), read = m.readingTime(g, p, i), time = m.rivalTime(g, p, i, 0), kind = m.kindOf(k), it = r.wordsOf(g, p)[i];
    assert.ok(time > read && read > 1.4 + kind.ask(it).length / 20, `${k}: reads ${read}, answers at ${time}`); assert.ok(time < 90, k);
    for (const at of [0, read - 0.05]) { const c = m.rivalNow(g, p, { i, from: 0, ended: false }, at, me); assert.equal(c.mood, 'thinks', k); assert.ok(!c.built, k); }
    const c = m.rivalNow(g, p, { i, from: 0, ended: false }, time + 0.1, me); assert.equal(c.mood, 'ready', k); assert.equal(c.score, m.rivalScore(g, p)); assert.ok(!JSON.stringify(c).includes(it.w), k);
  }
});

test('each level is better than the one before, and a fair game is close', () => {
  for (const k of WITH) {
    const wins = [0, 1, 2].map((level) => { let n = 0; for (let s = 0; s < 20; s++) { const g = gameOf(k, { level }), p = whole(g, 's' + s, (n) => (n * 7 + s) % 10 < 7); const v = m.versusOf(g, p, me); n += v.won === 'computer' ? 1 : v.won === 'draw' ? 0.5 : 0; } return n / 20; });
    assert.ok(wins[0] < wins[1] && wins[1] < wins[2], `${k}: ${wins}`); assert.ok(wins[0] < 0.55 && wins[2] > 0.3, `${k}: ${wins}`); assert.ok(wins[2] < 0.97 && wins[0] > 0, `${k}: ${wins}`);
  }
});
test('somebody who gets everything right never loses, and it never gets ahead of a perfect score', () => {
  for (const k of WITH.filter((k) => !['track', 'double'].includes(k))) for (let s = 0; s < 10; s++) { const g = gameOf(k, { level: 2 }); assert.notEqual(m.versusOf(g, whole(g, 's' + s, () => true), me).won, 'computer', k); }
});

test('Top prize: it has its own steps and its own safe ones, and goes on when the learner stops', () => {
  const g = gameOf('ladder'), p = { ...r.newPlay('q', 0, null, g), a: {} }, prizes = m.prize.prizesFor(m.prize.linesOf(g, p).length), safe = m.prize.safeFor(prizes.length)[0];
  assert.deepEqual(m.rivalClimb(g, { ...p, vs: '222' }), { done: 3, out: false, top: false, money: prizes[2] });
  assert.equal(m.rivalClimb(g, { ...p, vs: '20' }).money, 0); assert.equal(m.rivalClimb(g, { ...p, vs: '2'.repeat(safe + 1) + '0' }).money, prizes[safe]);
  const end = m.rivalClimb(g, { ...p, vs: '2', d: 1 }); assert.ok(end.out || end.top, 'its go is over too');
});
test('Double or nothing: it doubles, loses and keeps with its own coins', () => {
  const g = gameOf('double', { rounds: 10 }), p = r.newPlay('q', 0, null, g);
  assert.equal(m.rivalPile(g, { ...p, vs: '' }).pile, 100); assert.equal(m.rivalPile(gameOf('double', { keep: false }), { ...p, vs: '222' }).pile, 800); assert.equal(m.rivalScore(gameOf('double', { keep: false }), { ...p, vs: '2220' }), 800);
  let kept = 0; for (let s = 0; s < 30; s++) kept += m.rivalPile(g, { ...r.newPlay('k' + s, 0, null, g), vs: '222222' }).kept > 0 ? 1 : 0; assert.ok(kept > 20 && kept <= 30, `${kept} of 30 kept something`);
});
test('the end is said clearly, and kindly to somebody who loses', () => {
  const g = gameOf('balloon'), base = r.newPlay('q', 0, null, g), a = { 0: { r: 1, t: 5 }, 1: { r: 1, t: 9 } }, end = (vs) => m.versusOf(g, { ...base, a, vs }, me);
  assert.equal(end('20').title, 'You win'); assert.equal(end('22').title, 'A draw'); assert.equal(end('222').title, 'The computer wins'); assert.match(end('222').line, /So close/); assert.match(end('222222').line, /Good try/); assert.equal(m.bothSaid(end('20')), 'You 40, the computer 20.');
  assert.ok(m.besideAt(60) < m.besideAt(0) && m.besideAt(-60) > m.besideAt(0) && m.besideAt(9999) === m.besideAt(999), 'in Track dash whoever is in front is in front');
});
test('on a phone on its side the hearts, the time, the stars, the computer and the question never lie on each other', () => {
  const HEARTS = 84, STARS = 72, TIMED = 130, off = { top: 0, right: 0, bottom: 0, left: 0 }, games = m.MINI_GAMES.map((g) => g.k).filter(m.arranged); assert.ok(games.length > 12);
  for (const k of games) for (const [w, h] of [[568, 320], [667, 375], [780, 390], [932, 429]]) for (const rival of [false, true]) for (const timed of [false, true]) {
    if (rival && !m.hasRival(k)) continue;
    const { how, play: p } = m.playShape(k, w, h, off, { pic: false, rival, timed }), needs = k === 'potato' ? 56 : timed ? TIMED : STARS, at = `${k}, ${w} by ${h}${rival ? ', the computer' : ''}${timed ? ', a time' : ''}`; assert.equal(how, 'side', at);
    // The hearts begin at the left of their box; the time and the stars end at the right of theirs, except where they stand under the hearts.
    const left = p.two || ['track', 'safari'].includes(k), all = { tools: { ...p.tools, w: 84 }, clue: p.clue, hearts: { ...p.mid, w: p.one ? 50 : HEARTS }, stars: { ...p.right, x: left ? p.right.x : p.right.x + p.right.w - needs, w: needs }, ...(rival ? { computer: p.versus } : {}) }, list = Object.entries(all);
    for (const [i, [a, x]] of list.entries()) { assert.ok(x.x >= 0 && x.x + x.w <= w && x.y + x.h <= h, `${at}: ${a} is outside`); for (const [b, z] of list.slice(i + 1)) assert.ok(x.x + x.w <= z.x + 0.5 || z.x + z.w <= x.x + 0.5 || x.y + x.h <= z.y + 0.5 || z.y + z.h <= x.y + 0.5, `${at}: ${a} lies on ${b}`); }
  }
});
