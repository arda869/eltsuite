import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// A teacher who plays a minigame with one learner (“Play with …”): who plays, whose go it is, what each has, and that nothing the teacher
// does counts for the learner. src/minigames/mate.ts, classicRules.ts (pairOf), rules.ts (turnOf, ownedNow) and prizeRules.ts (tv).
const b = await build({ stdin: { contents: `
  export * as r from './src/minigames/rules.ts'; export * as c from './src/minigames/classicRules.ts'; export * as mate from './src/minigames/mate.ts'; export * as prize from './src/minigames/prizeRules.ts';
  export * as rival from './src/minigames/rival.ts'; export { MINI_GAMES, newMini } from './src/minigames/model.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { noteOf } from './src/minigames/prizeKinds.ts';
  export { MINI_SETS, setGame } from './src/minigames/sets.ts'; export { sampleSet } from './src/startPages/wordSets.ts'; export { hasPlayed } from './src/minigames/saved.ts';
  export { gameReport, gameScore, miniProgress } from './src/minigames/report.ts'; export { allDone, compares, finalLines } from './src/minigames/final.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')), { r, c, mate, prize } = m;
const mia = { id: 'mia', name: 'Mia' }, leo = { id: 'leo', name: 'Leo' }, ann = { id: 't', name: 'Ann', teacher: true }, plays = { ...ann, plays: 5 }, two = [mia, plays];
const gameOf = (k, settings = {}) => { const s = m.MINI_SETS.find((x) => x.game === k), g = s ? m.setGame(s) : { ...m.newMini(k), items: m.sampleSet(k).items }; return { ...g, settings: { ...g.settings, time: 0, ...settings } }; };
const all = m.MINI_GAMES.map((g) => g.k), turns = all.filter(r.takesTurns);

test('the teacher plays only when they have said so and one learner is there', () => {
  assert.equal(c.pairOf([mia, ann]), null); assert.equal(c.pairOf([mia, leo, plays]), null); assert.equal(c.pairOf([plays]), null); assert.equal(c.pairOf([]), null);
  assert.equal(c.pairOf(two).teacher.id, 't'); assert.equal(c.pairOf([mia, { ...ann, id: 'co', plays: 9 }, plays]).teacher.id, 't', 'of two teachers the first one plays');
  assert.equal(c.mateOf(two, 'mia').id, 't'); assert.equal(c.mateOf(two, 't').id, 'mia'); assert.equal(c.mateOf(two, 'co'), null);
  assert.ok(c.alone([mia, ann])); assert.ok(!c.alone(two));
});
test('there is a way to play every minigame together', () => {
  assert.equal(all.length, 18);
  assert.deepEqual(all.filter((k) => !r.takesTurns(k)).sort(), ['double', 'ladder', 'noughts', 'potato']);
  for (const k of all) assert.match(mate.matesSay(gameOf(k), 'Ann'), /Ann/);
});
test('they take turns, a question each, and the teacher’s never count for the learner', () => {
  for (const k of turns) {
    const g = gameOf(k, { lives: 1, computer: true }); let p = r.newPlay('s', 0, null, g), at = 0, theirs = 0, own = 0;
    for (let n = 0; n < 400 && !p.d; n++) {
      p = r.tidy(g, p, at, 'mia', two); const q = r.momentOf(g, p, at); if (!q || p.d) break; if (q.ended) { at += 0.5; continue; }
      const who = r.turnOf(g, p, q.i, two), asked = r.orderOf(g, p).indexOf(q.i);
      assert.equal(who, asked % 2 ? 't' : 'mia', k); assert.equal(!!p.a[q.i]?.c, who === 't', k);
      // The teacher gets it wrong first: no life of the learner's goes.
      if (who === 't' && !m.kindOf(k).perWord && !m.kindOf(k).later && !p.a[q.i].n) { p = r.answerWrong(g, p, q.i, 'no', at, 't'); assert.ok(!p.d, `${k}: the teacher’s mistake ended the game`); }
      p = r.answerRight(g, p, q.i, at, who); if (who === 't') theirs++; else own++;
    }
    assert.ok(p.d && theirs && own, k); assert.equal(r.rightCount(p), own, k); assert.equal(r.resultOf(g, p).total, own, k);
    assert.equal(r.scoreOf(p, g), own * 20, k); assert.ok(mate.teacherScore(g, p) >= theirs * 10 && mate.teacherScore(g, p) <= theirs * 20, k);
    assert.deepEqual(r.missedWords(g, p), [], k); assert.deepEqual(m.gameReport(g, [{ id: 'mia', name: 'Mia', response: { mini: p } }]).lines[0].missed, [], k);
    assert.equal(m.finalLines(g, [{ copy: 'l-mia', name: 'Mia', here: true, answer: { mini: p } }])[0].line.s, own * 20, k);
    assert.match(m.miniProgress(g, p), new RegExp(`${own} of ${own} right`), k);
    if (m.rival.hasRival(k)) assert.ok(m.rival.rivalScore({ ...g }, p) <= own * 40 + 200, k);
    const next = r.newPlay('s', 0, p, g); assert.equal(r.turnOf(g, next, r.currentWord(g, next), two), 't', `${k}: the other one begins the next game`);
  }
});
test('a game only the teacher has answered in is not an answer of the learner’s', () => {
  const g = gameOf('popup'); let p = r.newPlay('s', 0, null, g); p = { ...p, a: { 1: { r: 1, c: 1, t: 3, u: 't' } } };
  assert.equal(m.hasPlayed({ mini: p }), false); assert.equal(m.gameScore(g, { mini: p }), '');
});
test('the teacher goes in the middle of a question: the learner has it from the start; with a second learner the same', () => {
  for (const people of [[], [mia], [mia, ann], [mia, leo, plays]]) {
    const g = gameOf('bridge'); let p = r.tidy(g, r.newPlay('s', 0, null, g), 0, 'mia', two); const [a, b2] = r.orderOf(g, p);
    p = r.answerRight(g, p, a, 1, 'mia'); const at = r.HOLD.right + 6; p = r.tidy(g, p, at, 't', two); p = r.lettersPlaced(p, b2, 1, at); p = r.answerWrong(g, p, b2, 'x', at, 't'); assert.equal(p.a[b2].c, 1);
    const kept = JSON.stringify(p.a[a]), next = r.tidy(g, p, at, 'mia', people);
    assert.deepEqual(next.a[b2], {}); assert.equal(JSON.stringify(next.a[a]), kept); assert.equal(r.answerRight(g, next, b2, at, 'mia').a[b2].c, undefined);
  }
});
test('noughts and crosses: the teacher is the other side, by name, and the computer takes over when they go', () => {
  const g = gameOf('noughts', { size: 3 }), items = Array.from({ length: 9 }, (_, i) => ({ w: `q${i}`, c: 'yes' })); g.items = items;
  let p = r.newPlay('s', 0, null, g); const view = (me, at, people = two) => r.ctxOf(g, p, at, me, people), say = (me, v, at) => { p = r.replied(g, p, v, at, me, two); }, K = m.kindOf('noughts');
  p = r.tidy(g, p, 0, 'mia', two); assert.deepEqual([c.sideOf(p, 'mia'), c.sideOf(p, 't')], [0, 1]);
  assert.equal(K.plate(view('mia', 1)), 'Your turn. Choose a square.'); assert.equal(K.plate(view('t', 1)), 'Mia is choosing a square.');
  assert.deepEqual(K.facts(view('t', 1)).map((f) => f.text), ['Mia', 'You']);
  say('t', 'q:4', 1); assert.equal(p.a[0]?.q, undefined, 'the teacher can’t go for the learner');
  say('mia', 'q:0', 1); assert.equal(K.panel(view('t', 2)).can, false); say('t', 'a:yes', 2); assert.equal(p.a[0].r, undefined); say('mia', 'a:yes', 2); assert.equal(p.a[0].r, 1);
  assert.equal(K.plate(view('t', 2.1)), '“yes” is right. Mia takes the square.');
  // Nothing plays by itself: the computer waits as long as the teacher is there.
  p = r.tidy(g, p, 60, 'mia', two); assert.equal(p.a[1]?.q, undefined);
  say('t', 'q:4', 61); say('t', 'a:no', 62); assert.deepEqual([p.a[1].c, p.a[1].x], [1, 1]); assert.equal(K.plate(view('mia', 62.1)), 'Ann got that wrong. The square stays open.');
  assert.equal(r.rightCount(p), 1); assert.deepEqual(r.missedWords(g, p).filter((x) => x.w), []); assert.equal(r.rowsOf(g, p)[1].theirs, true);
  say('mia', 'q:1', 70); say('mia', 'a:yes', 71);
  p = r.tidy(g, p, 80, 'mia', [mia]); p = r.tidy(g, p, 90, 'mia', [mia]); assert.equal(p.a[3].c, 1); assert.ok(p.a[3].r || p.a[3].x, 'the computer doesn’t take over');
  assert.equal(p.a[0].r, 1, 'the squares they have are kept');
});
test('noughts and crosses: both were on one side in an earlier game, and now they are apart', () => {
  const g = gameOf('noughts'), p = r.tidy(g, { ...r.newPlay('s', 0, null, g), j: { leo: 0, mia: 1, t: 1 } }, 0, 'mia', two);
  assert.deepEqual([p.j.mia, p.j.t], [1, 0]);
});
for (const k of ['ladder', 'double']) test(`${k}: both answer the same question, and neither sees the other’s answer first`, () => {
  const g = gameOf(k); let p = r.newPlay('s', 0, null, g), at = 1; const see = (me) => r.ctxOf(g, p, at, me, two), say = (me, v) => { p = r.replied(g, p, v, at, me, two); };
  const q = prize.quizNow(see('mia')), wrong = q.options.find((o) => o.w !== q.right).w;
  say('t', 'a:' + q.right); assert.equal(p.a[q.i].r, undefined); assert.deepEqual(prize.choicesNow(see('mia')), []); assert.equal(prize.choicesNow(see('t')).length, 1);
  assert.equal(m.noteOf(see('mia')), 'Ann has chosen. Now you choose.'); assert.equal(m.noteOf(see('t')), 'You’ve chosen. Waiting for Mia.');
  assert.equal(mate.mateNow(g, p, r.momentOf(g, p, at), two, 'mia').says, 'Has chosen');
  say('t', 'help:half'); assert.equal(p.a[q.i].s, undefined, 'the helps are the learner’s');
  say('mia', 'a:' + q.right); assert.equal(p.a[q.i].r, 1); assert.equal(p.a[q.i].u, 'mia'); assert.equal(p.tv, '2');
  at += 6; const q2 = prize.quizNow(see('mia')); say('mia', 'a:' + q2.right); say('t', 'a:' + q2.options.find((o) => o.w !== q2.right).w); assert.equal(p.tv, '20'); assert.ok(p.a[q2.i].r);
  assert.equal(r.rightCount(p), 2); assert.ok(!p.d, 'the teacher’s mistake ended the learner’s go');
  const end = mate.matesEnd(g, { ...p, d: 1 }, two, 't'); assert.equal(end.title, 'Mia wins'); assert.equal(mate.matesEnd(g, { ...p, d: 1 }, two, 'mia').title, 'You win');
  // Two learners: the teacher chooses nothing, and the two agree as they always have.
  at += 6; const q3 = prize.quizNow(see('mia')); p = r.replied(g, p, 'a:' + q3.right, at, 'mia', [mia, leo, plays]); p = r.replied(g, p, 'a:' + q3.right, at, 'leo', [mia, leo, plays]); assert.equal(p.a[q3.i].r, 1); assert.equal(p.tv, '20');
  // The teacher has gone: the learner answers alone.
  at += 6; const q4 = prize.quizNow(see('mia')); p = r.replied(g, p, 'a:' + wrong, at, 'mia', two); p = r.tidy(g, p, at, 'mia', [mia]); if (q4.options.some((o) => o.w === wrong)) assert.ok(p.a[q4.i].n || p.a[q4.i].x || p.a[q4.i].r, 'what the learner had chosen is lost');
});
test('in Double up the teacher has coins of their own', () => {
  const g = gameOf('double'), p = { ...r.newPlay('s', 0, null, g), tv: '2201' };
  assert.equal(prize.teacherPile(p), 500); assert.equal(prize.teacherWorth(p), 500); assert.equal(prize.teacherWorth({ ...p, tv: '0' }), 0); assert.equal(prize.pileOf(p).pile, 100, 'the learner’s coins changed');
});
test('a teacher who only looks on changes nothing, and neither does one who plays beside two learners', () => {
  for (const k of all) for (const people of [[mia, ann], [mia, leo, ann]]) { const g = gameOf(k), p = r.newPlay('s', 0, null, g), i = r.currentWord(g, p); assert.equal(r.turnOf(g, p, i, people), null, k); assert.equal(mate.mateNow(g, p, r.momentOf(g, p, 1), people, 'mia'), null, k); }
  for (const k of all) { const g = gameOf(k), p = r.newPlay('s', 0, null, g); assert.deepEqual(r.tidy(g, p, 1, 'mia', [mia, leo, plays]), r.tidy(g, p, 1, 'mia', [mia, leo, ann]), k); }
});
test('a teacher in a learner’s own copy who doesn’t play only watches: no go is theirs, and the words say whose it is', () => {
  const people = c.withWatcher([mia, ann], 't', true), g = gameOf('noughts', { size: 3 }); g.items = Array.from({ length: 9 }, (_, i) => ({ w: `q${i}`, c: 'yes' }));
  const play = r.newPlay('s', 0, null, g), see = (who) => ({ game: g, play, words: g.items, g: 5, me: who, people: who === 't' ? people : [mia, ann], i: 0, from: 0, ended: false }), kind = m.kindOf('noughts');
  assert.ok(c.mayAnswer(play, [mia, ann], 'mia', 0)); assert.ok(!c.mayAnswer(play, people, 't', 0), 'the teacher answers for the learner');
  assert.equal(kind.reply(see('t'), 'q:4'), play); assert.notEqual(kind.reply(see('mia'), 'q:4'), play);
  assert.equal(kind.plate(see('t')), 'Mia is choosing a square.'); assert.equal(kind.plate(see('mia')), 'Your turn. Choose a square.');
  assert.deepEqual(kind.facts(see('t')).map((f) => f.text.replace(/ \d$/, '')), ['Mia', 'Computer']);
  // One game on the board, a group, a teacher who plays, and a copy with no learner in it: as before.
  for (const [all, own] of [[[mia, ann], false], [two, true], [[ann], true]]) assert.equal(c.watched(c.withWatcher(all, 't', own), 't'), null);
  assert.ok(c.mayAnswer(play, c.withWatcher([mia, ann], 't', false), 't', 0));
  assert.equal(m.rival.seenBy({ won: 'you', title: 'You win', line: 'x', you: 2, it: 1 }, 'Mia').title, 'Mia wins');
});
test('one learner has no final scores: nobody to compare with, and a teacher who played is not in them', () => {
  const g = gameOf('noughts'), p = { ...r.newPlay('s', 0, null, g), d: 9, a: { 0: { q: 1, r: 1 } } }, entry = (copy) => ({ copy, name: copy, here: true, answer: { mini: p } });
  const one = m.finalLines(g, [entry('a')]), both = m.finalLines(g, [entry('a'), entry('b')]);
  assert.equal(one.length, 1); assert.equal(m.allDone([entry('a')], one, 0), false); assert.equal(m.allDone([entry('a'), entry('b')], both, 0), true);
  assert.equal(m.compares(one), false); assert.equal(m.compares(both), true);
});
