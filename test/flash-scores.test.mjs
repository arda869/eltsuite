// The rules behind flashcard scores, on their own: how an answer is checked (src/flash/scoring.ts),
// what each answer is evidence of (src/flash/evidence.ts) and which cards Review opens
// (src/flash/review.ts). The same six problems as test/flash-trust.mjs, without a browser.
// Run: node --test test/flash-scores.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/flash/scoring.ts'; export * from './src/flash/evidence.ts'; export * from './src/flash/review.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL(`./.flash-scores-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const F = await import(target.href);
await unlink(target);

const WHOLE = { answers: 'whole' };
const OLDER = {};
const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 18, 9);
let n = 0;
const attempt = (o) => ({ id: 'a' + ++n, card: 'c', mode: 'write', kind: 'written', dir: 'front', help: 'none', out: 'right', ...o });
const run = (list, p) => list.reduce((acc, a) => F.applyAttempt(acc, a, now), p);
// The same, with a day between one answer and the next; the last is today.
const runDays = (list, p) => list.reduce((acc, a, i) => F.applyAttempt(acc, a, now - (list.length - 1 - i) * DAY), p);

// ------------------------------------------------------------------ scoring

test('1 a blank is never right, in any kind of question', () => {
  assert.equal(F.check('', 'take off'), 'wrong');
  assert.equal(F.check('   ', 'take off'), 'wrong');
  assert.equal(F.writtenOutcome('', 'take off'), 'skipped');
  assert.equal(F.trueFalseOutcome(undefined, false), 'skipped', 'a blank true or false is not “false”');
  assert.equal(F.trueFalseOutcome('', true), 'skipped');
  assert.equal(F.trueFalseOutcome('false', false), 'right');
  assert.equal(F.trueFalseOutcome('true', false), 'wrong');
  assert.equal(F.choiceOutcome(undefined, 'leave the ground'), 'skipped');
  assert.equal(F.matchOutcome(undefined, 'c1'), 'skipped');
  assert.equal(F.credited('skipped'), false);
});

test('2 an answer is taken whole, with the other answers the teacher lists', () => {
  const whole = F.ruleFor(WHOLE, {}, 'word');
  assert.equal(F.writtenOutcome('now', 'now or never', whole), 'wrong');
  assert.equal(F.writtenOutcome('never', 'now or never', whole), 'wrong');
  assert.equal(F.writtenOutcome('Now or never', 'now or never', whole), 'right');
  assert.equal(F.writtenOutcome('big', 'big / large', whole), 'wrong');
  const alts = F.ruleFor(WHOLE, { alts: { word: ['color'] } }, 'word');
  assert.equal(F.writtenOutcome('color', 'colour', alts), 'right');
  assert.equal(F.writtenOutcome('colour', 'colour', alts), 'right');
  assert.equal(F.writtenOutcome('color', 'colour', F.ruleFor(WHOLE, { alts: { meaning: ['color'] } }, 'word')), 'near', 'alternatives belong to their field: here “color” is only nearly right');
  // Sets made before keep the older rule until their teacher checks them.
  assert.equal(F.writtenOutcome('now', 'now or never', F.ruleFor(OLDER, {}, 'word')), 'right');
});

test('older sets list the answers their teacher should check, with a first guess', () => {
  const cfg = { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }, { id: 'pic', name: 'Picture', type: 'image' }], front: ['word', 'pic'], back: ['meaning'], look: {} };
  const cards = [
    { id: 'c0', f: { word: 'big / large', meaning: 'not small' } },
    { id: 'c1', f: { word: 'now or never', meaning: 'the last chance' } },
    { id: 'c2', f: { word: 'yes, please', meaning: 'a polite yes' } },
    { id: 'c3', f: { word: 'take off', meaning: 'leave the ground', pic: 'data:image/jpeg;base64,a/b' } },
  ];
  const list = F.answersToCheck(cfg, cards);
  assert.deepEqual(list.map((t) => [t.card, t.field, t.guess, t.parts]), [
    ['c0', 'word', 'any', ['big', 'large']],
    ['c1', 'word', 'one', ['now', 'never']],
    ['c2', 'word', 'one', ['yes', 'please']],
  ]);
  assert.deepEqual(F.answersToCheck({ ...cfg, answers: 'whole' }, cards), [], 'a checked set has nothing to check');
});

test('3 a near miss is shown but never credited', () => {
  assert.equal(F.check('dessert', 'desert'), 'close');
  assert.equal(F.writtenOutcome('dessert', 'desert'), 'near');
  assert.equal(F.credited('near'), false);
  assert.equal(F.check('dessert', 'desert', { strict: true }), 'wrong', 'Spell is strict');
  assert.equal(F.check('Désert', 'desert'), 'right', 'accents and capitals don’t matter');
  assert.equal(F.check('can’t', "can't"), 'right', 'curly and straight apostrophes are the same');
  const p = run([attempt({ out: 'near' })]);
  assert.equal(p.right, 0);
  assert.equal(p.box, 0);
  assert.equal(p.ev.near, 1);
  assert.equal(p.ev.streak, 0);
});

// ------------------------------------------------------------------ evidence

test('4 “I was right” changes the attempt it follows: one attempt with a flag', () => {
  const a = attempt({ out: 'wrong' });
  const p = run([a, { ...a, ov: true }]);
  assert.equal(p.seen, 1);
  assert.equal(p.right, 1);
  assert.equal(p.wrong, 0);
  assert.equal(p.ev.override, 1);
  assert.deepEqual(p.ev.unaided, { r: 0, w: 0 }, 'an overridden answer is counted apart');
  assert.equal(p.box, 1, 'the card moves as if it had been right');
  assert.equal(p.log.length, 1);
  assert.equal(p.log[0].ov, true);
  // Changing an older attempt keeps the later ones.
  const b = attempt({ out: 'wrong' }), c = attempt({ out: 'right' });
  const q = run([b, c, { ...b, ov: true }]);
  assert.equal(q.seen, 2);
  assert.equal(q.right, 2);
  assert.equal(q.wrong, 0);
});

test('5 saying you know a card is confidence; answering it right on two days makes it known', () => {
  const tap = run([attempt({ mode: 'flashcards', kind: 'self', help: 'none', out: 'know' })]);
  assert.equal(F.statusOf(tap), 'learning');
  assert.equal(F.saidKnown(tap), true);
  assert.equal(tap.ev.conf.r, 1);
  assert.equal(tap.box, 1, '“I know it” moves a card one box');
  const taps = run([1, 2, 3].map(() => attempt({ mode: 'flashcards', kind: 'self', help: 'none', out: 'know' })));
  assert.equal(F.statusOf(taps), 'learning', 'taps alone never make a card known');
  const learnt = runDays([attempt({ mode: 'learn', kind: 'choice', help: 'choices' }), attempt({ mode: 'learn', kind: 'written', help: 'none' })]);
  assert.equal(F.statusOf(learnt), 'known');
  assert.deepEqual([learnt.ev.assisted.r, learnt.ev.unaided.r], [1, 1]);
  const s = F.summarise({ tap, learnt }, ['tap', 'learnt']);
  assert.ok(s.known === 1 && s.confidence === 1 && s.assisted === 1 && s.unaided === 1);
  // A wrong answer starts the count again; the learner's own judgement doesn't.
  const broken = runDays([attempt({}), attempt({ out: 'wrong' }), attempt({})]);
  assert.equal(F.statusOf(broken), 'learning');
  const mixed = runDays([attempt({}), attempt({ kind: 'self', out: 'again' }), attempt({})]);
  assert.equal(F.statusOf(mixed), 'known');
});

test('help is recorded with each answer', () => {
  assert.equal(F.kindOf({ kind: 'written', help: 'none' }), 'unaided');
  assert.equal(F.kindOf({ kind: 'spell', help: 'none' }), 'unaided');
  assert.equal(F.kindOf({ kind: 'written', help: 'answer' }), 'assisted', 'written after the answer was shown');
  assert.equal(F.kindOf({ kind: 'choice', help: 'choices' }), 'assisted');
  assert.equal(F.kindOf({ kind: 'truefalse', help: 'choices' }), 'assisted');
  assert.equal(F.kindOf({ kind: 'self', help: 'none' }), 'confidence');
});

test('a blank is not seeing the card', () => {
  const p = run([attempt({ mode: 'test', kind: 'truefalse', help: 'choices', out: 'skipped' })]);
  assert.equal(p.seen, 0);
  assert.equal(p.box, 0);
  assert.equal(p.ev.skipped, 1);
  assert.equal(F.statusOf(p), 'new');
  const q = run([attempt({ out: 'skipped' })], { box: 3, due: now + 5 * DAY, right: 3, wrong: 0, seen: 3 });
  assert.equal(q.box, 3);
  assert.equal(q.due, now + 5 * DAY, 'a blank doesn’t move the card in Review');
});

test('progress saved before attempts still reads, as earlier progress', () => {
  const old = { box: 2, due: now - DAY, right: 2, wrong: 0, seen: 2, last: now - 9 * DAY };
  assert.equal(F.statusOf(old), 'known', 'known by its box, as it always was');
  assert.equal(F.earlier(old), true);
  assert.equal(F.statusOf({ box: 1, due: 0, right: 1, wrong: 0, seen: 1 }), 'learning');
  const said = run([attempt({ kind: 'self', out: 'good' })], old);
  assert.deepEqual(said.was, { box: 2, right: 2, wrong: 0, seen: 2 });
  assert.equal(F.statusOf(said), 'known', 'not answered since: still known');
  assert.equal(said.seen, 3, 'the totals carry on');
  const missed = run([attempt({ out: 'wrong' })], old);
  assert.equal(F.statusOf(missed), 'learning');
  assert.equal(F.earlier(missed), true);
  const s = F.summarise({ old }, ['old']);
  assert.deepEqual([s.known, s.earlier, s.confidence, s.assisted, s.unaided], [1, 1, 0, 0, 0]);
});

test('each card keeps only its latest attempts', () => {
  const p = run(Array.from({ length: 9 }, () => attempt({})));
  assert.equal(p.log.length, F.LOG_MAX);
  assert.equal(p.seen, 9);
  assert.equal(p.ev.unaided.r, 9);
});

// ------------------------------------------------------------------ review

test('6 with 2 cards due and 12 new, Review opens the 2 and offers the new ones apart', () => {
  const cards = Array.from({ length: 14 }, (_, i) => ({ id: 'c' + i }));
  const due = { box: 1, due: now - 60_000, right: 1, wrong: 0, seen: 1 };
  const plan = F.reviewPlan(cards, { c0: due, c1: due }, { now });
  assert.deepEqual(plan.due.map((c) => c.id), ['c0', 'c1']);
  assert.equal(plan.fresh.length, 12);
  assert.equal(F.NEW_PER_SESSION, 10);
});

test('Review keeps to starred cards and knows when the next card comes back', () => {
  const cards = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const progress = {
    a: { box: 1, due: now - 1, right: 1, wrong: 0, seen: 1, star: true },
    b: { box: 1, due: now - 1, right: 1, wrong: 0, seen: 1 },
    c: { box: 2, due: now + 3 * DAY, right: 2, wrong: 0, seen: 2, star: true },
  };
  const all = F.reviewPlan(cards, progress, { now });
  assert.deepEqual([all.due.length, all.fresh.length, all.next], [2, 1, now + 3 * DAY]);
  const starred = F.reviewPlan(cards, progress, { now, starred: true });
  assert.deepEqual(starred.due.map((c) => c.id), ['a']);
  assert.deepEqual(starred.fresh, [], 'a new card that isn’t starred isn’t offered');
  assert.equal(F.isDue(progress.a, now), true);
  assert.equal(F.isDue(undefined, now), false, 'a new card is never due');
});

test('each Review button says what it means and when the card comes back', () => {
  assert.deepEqual(F.RATINGS.map((r) => [r.label, r.means]), [
    ['Again', 'I didn’t know it'],
    ['Hard', 'I got it, but it took time'],
    ['Good', 'I got it'],
    ['Easy', 'I knew it at once'],
  ]);
  const p = { box: 1, due: now, right: 1, wrong: 0, seen: 1 };
  assert.deepEqual(F.RATINGS.map((r) => F.comesBack(p, r.k, now)), ['later in this review', 'tomorrow', 'in 3 days', 'in a week']);
  assert.equal(F.comesBack(undefined, 'good', now), 'tomorrow');
  assert.deepEqual([0, 0.4, 1, 2, 7, 16, 35].map((d) => F.whenLabel(now + d * DAY, now)), ['today', 'today', 'tomorrow', 'in 2 days', 'in a week', 'in 16 days', 'in 5 weeks']);
});

test('a test with no questions has no score, not a division by zero', () => {
  // A set whose cards have nothing to ask made a test of no questions, and 0 of 0 became NaN%.
  assert.equal(F.testPercent(0, 0), null);
  assert.equal(F.testPercent(3, 0), null);
  assert.equal(F.testPercent(0, 4), 0);
  assert.equal(F.testPercent(3, 4), 75);
  assert.equal(F.testPercent(4, 4), 100);
  assert.ok([[0, 0], [1, 0], [0, 5], [5, 5]].every(([r, a]) => F.testPercent(r, a) === null || Number.isFinite(F.testPercent(r, a))));
});
