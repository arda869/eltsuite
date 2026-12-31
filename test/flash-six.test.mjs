// The six scoring problems from the flashcard research of 13 December 2026, written again by the
// reviewer from the research's own cases, apart from test/flash-scores.test.mjs. Each one failed on
// main (659d15de), where the rules were in src/flash/study.ts; here they run against the rules every
// study mode now uses (src/flash/scoring.ts, evidence.ts and review.ts).
// Run: node --test test/flash-six.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/flash/scoring.ts'; export * from './src/flash/evidence.ts'; export * from './src/flash/review.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL(`./.flash-six-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const F = await import(target.href);
await unlink(target);

const DAY = 86_400_000;
const t0 = Date.UTC(2026, 11, 18, 10);
// A set made today: answers are taken whole.
const NEW_SET = { answers: 'whole' };
let seq = 0;
const one = (card, o) => ({ id: 's.' + ++seq, card, mode: 'test', kind: 'written', dir: 'back', help: 'none', out: 'right', ...o });
const play = (attempts, start) => attempts.reduce((p, a) => F.applyAttempt(p, a, t0), start);

test('problem 1: a blank true or false answer to a false statement earns nothing', () => {
  // The research: leave a false statement blank and submit; the empty answer was read as “false”.
  const out = F.trueFalseOutcome(undefined, false);
  assert.equal(out, 'skipped');
  assert.equal(F.credited(out), false);
  assert.equal(F.trueFalseOutcome('', false), 'skipped');
  // The score: two questions, both left blank, one of them false. Nothing is right.
  const outs = [F.trueFalseOutcome(undefined, false), F.trueFalseOutcome(undefined, true)];
  assert.equal(outs.filter(F.credited).length, 0);
  // Review: a blank never moves a card up, and a card that was waiting stays where it was.
  const waiting = { box: 2, due: t0 + 2 * DAY, right: 2, wrong: 0, seen: 2 };
  const after = play([one('c', { kind: 'truefalse', help: 'choices', out })], waiting);
  assert.deepEqual([after.box, after.due, after.right, after.wrong, after.seen], [2, t0 + 2 * DAY, 2, 0, 2]);
  assert.equal(after.ev.skipped, 1, 'the blank is counted apart, as not answered');
  // And blanks of every other kind are the same.
  for (const o of [F.writtenOutcome('', 'x'), F.writtenOutcome('  ', 'x'), F.choiceOutcome(undefined, 'x'), F.matchOutcome(undefined, 'c')]) assert.equal(o, 'skipped');
});

test('problem 2: “now or never” is one answer; colour/color only when the teacher lists it', () => {
  const plain = F.ruleFor(NEW_SET, {}, 'word');
  const strict = F.ruleFor(NEW_SET, {}, 'word', true);
  for (const r of [plain, strict]) {
    assert.equal(F.check('now', 'now or never', r), 'wrong');
    assert.equal(F.check('never', 'now or never', r), 'wrong');
    assert.equal(F.check('now or never', 'now or never', r), 'right');
  }
  // Other separators are part of the answer too.
  assert.notEqual(F.check('sofa', 'sofa/couch', plain), 'right');
  assert.notEqual(F.check('yes', 'yes, please', plain), 'right');
  // An alternative counts only when the teacher has listed it, for that field.
  assert.equal(F.check('color', 'colour', F.ruleFor(NEW_SET, {}, 'word', true)), 'wrong');
  assert.equal(F.check('color', 'colour', F.ruleFor(NEW_SET, { alts: { word: ['color'] } }, 'word', true)), 'right');
  // A set made before keeps the older rule until its teacher checks it, so no score changes behind their back.
  assert.equal(F.check('now', 'now or never', F.ruleFor({}, {}, 'word')), 'right');
  assert.deepEqual(F.answersToCheck({ fields: [{ id: 'word', name: 'Front', type: 'text' }], front: ['word'], back: [], look: {} }, [{ id: 'c', f: { word: 'now or never' } }]).map((x) => x.text), ['now or never']);
});

test('problem 3: dessert for desert and affect for effect get no credit as recall', () => {
  for (const [typed, answer] of [['dessert', 'desert'], ['affect', 'effect']]) {
    const out = F.writtenOutcome(typed, answer, F.ruleFor(NEW_SET, {}, 'word'));
    assert.equal(out, 'near', `${typed} for ${answer} is shown as nearly right`);
    assert.equal(F.credited(out), false);
    const p = play([one('c', { out })]);
    assert.deepEqual([p.right, p.box, p.ev.unaided.r, p.ev.near, F.statusOf(p)], [0, 0, 0, 1, 'learning'], `${typed} counted as recall`);
    // Spell asks for the exact form.
    assert.equal(F.check(typed, answer, F.ruleFor(NEW_SET, {}, 'word', true)), 'wrong');
  }
});

test('problem 4: a wrong answer then “I was right” is one attempt with a flag', () => {
  const wrong = one('c', { mode: 'write', out: 'wrong' });
  const p = play([wrong, { ...wrong, ov: true }]);
  assert.equal(p.log.length, 1, 'two attempts were kept for one prompt');
  assert.equal(p.log[0].ov, true);
  assert.equal(p.log[0].id, wrong.id);
  assert.deepEqual([p.seen, p.right, p.wrong], [1, 1, 0]);
  assert.equal(p.ev.override, 1);
  assert.equal(p.ev.unaided.r + p.ev.unaided.w, 0, 'an answer the learner marked right is kept apart from answers on their own');
  // Pressing it twice changes nothing more.
  const q = play([wrong, { ...wrong, ov: true }, { ...wrong, ov: true }]);
  assert.deepEqual([q.log.length, q.seen, q.right, q.ev.override], [1, 1, 1, 1]);
});

test('problem 5: one “I know it” tap counts for no more than choosing and writing the answer', () => {
  // On main a fresh card reached box 2 (known, back in three days) after one tap, and box 1
  // (still learning) after a right choice and a right written answer.
  const tap = play([one('c', { mode: 'flashcards', kind: 'self', out: 'know' })]);
  const work = play([one('c', { mode: 'learn', kind: 'choice', help: 'choices' }), one('c', { mode: 'learn', kind: 'written' })]);
  assert.ok(tap.box <= work.box, `a tap reached box ${tap.box}, choosing and writing box ${work.box}`);
  assert.ok(tap.due <= work.due, 'a tap put the card further away than an answer');
  assert.equal(F.statusOf(tap), 'learning', 'one tap made the card known');
  // Known takes right answers on two different days, whatever they are (test/marks-shown.test.mjs).
  assert.equal(F.statusOf(work), 'learning', 'two answers in one sitting made the card known');
  const next = F.applyAttempt(work, one('c', { mode: 'write', kind: 'written' }), t0 + DAY);
  assert.equal(F.statusOf(next), 'known');
  // The teacher sees them as different things.
  const s = F.summarise({ a: tap, b: next }, ['a', 'b']);
  assert.deepEqual([s.confidence, s.assisted, s.unaided, s.known], [1, 1, 1, 1]);
});

test('problem 6: Review opens what its count says, and new cards are a separate choice', () => {
  const cards = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ id: 'k' + (from + i) }));
  const due = { box: 1, due: t0 - DAY, right: 1, wrong: 0, seen: 1 };
  const dueFor = (list) => Object.fromEntries(list.map((c) => [c.id, due]));
  // Two due and twelve new: Review opens two.
  const a = cards(14), pa = dueFor(a.slice(0, 2));
  const plan = F.reviewPlan(a, pa, { now: t0 });
  assert.equal(plan.due.length, 2);
  assert.equal(plan.fresh.length, 12);
  // None due and six new: Review opens nothing, and offers the six.
  const b = F.reviewPlan(cards(6), {}, { now: t0 });
  assert.deepEqual([b.due.length, b.fresh.length], [0, 6]);
  // Fifteen due: all fifteen.
  const c = cards(15);
  assert.equal(F.reviewPlan(c, dueFor(c), { now: t0 }).due.length, 15);
  // A new card offered at a time is never more than one session's worth.
  assert.ok(F.NEW_PER_SESSION > 0 && F.NEW_PER_SESSION <= 12);
  // Again says when the card comes back.
  assert.equal(F.comesBack(due, 'again', t0), 'later in this review');
});
