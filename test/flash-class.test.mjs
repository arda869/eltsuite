// Flashcards in a class, without a browser (SOW-003, part 3): what counts as done and who is done
// (src/flash/classReport.ts), practice time, the class average for each word, the hardest phrases as
// learners who missed out of learners who tried, the task made from chosen phrases
// (src/flash/reuse.ts), answers from a race or a game kept apart (src/flash/evidence.ts) and the
// rules of the Flashcards race (src/flash/race.ts).
// Run: node --test test/flash-class.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/flash/classReport.ts'; export * from './src/flash/evidence.ts'; export * from './src/flash/reuse.ts'; export * as race from './src/flash/race.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL(`./.flash-class-${process.pid}.mjs`, import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const F = await import(target.href);
await unlink(target);

const now = Date.UTC(2026, 11, 18, 9);
let n = 0;
const attempt = (o) => ({ id: 'a' + ++n, card: 'c', mode: 'write', kind: 'written', dir: 'front', help: 'none', out: 'right', ...o });
const run = (list, p) => list.reduce((acc, a) => F.applyAttempt(acc, a, now), p);
// Right yesterday, and right again today.
const knownCard = () => F.applyAttempt(F.applyAttempt(undefined, attempt(), now - F.DAY), attempt(), now);
const ids = ['c1', 'c2', 'c3'];

// ------------------------------------------------------------------ what counts as done

test('the teacher chooses what counts as done; a set given before that keeps “every card right twice”', () => {
  assert.deepEqual(F.cleanDone(undefined), { k: 'known' });
  assert.deepEqual(F.cleanDone({ k: 'something else' }), { k: 'known' });
  assert.deepEqual(F.cleanDone({ k: 'opened' }), { k: 'opened' });
  assert.deepEqual(F.cleanDone({ k: 'test', pct: 80 }), { k: 'test', pct: 80 });
  assert.deepEqual(F.cleanDone({ k: 'test', pct: 250 }), { k: 'test', pct: 100 });
  assert.deepEqual(F.cleanDone({ k: 'test' }), { k: 'test', pct: 80 }, 'a Test score with no number is 80%');
  // A Test score can only count while Test is one of the ways learners have.
  assert.deepEqual(F.cleanDone({ k: 'test', pct: 80 }, false), { k: 'known' });
  assert.equal(F.doneChoice({ k: 'test', pct: 80 }), 'A Test score of 80%');
  assert.equal(F.doneLabel({ k: 'known' }), 'every card right twice');
});

test('who is done follows the rule: opened it, every card right twice, or 80% in Test', () => {
  const opened = { cards: {} };
  const allKnown = { cards: { c1: knownCard(), c2: knownCard(), c3: knownCard() } };
  const twoKnown = { cards: { c1: knownCard(), c2: knownCard() } };
  assert.equal(F.learnerStatus({ k: 'opened' }, null, ids), 'not started');
  assert.equal(F.learnerStatus({ k: 'opened' }, opened, ids), 'done');
  assert.equal(F.learnerStatus({ k: 'known' }, opened, ids), 'started');
  assert.equal(F.learnerStatus({ k: 'known' }, twoKnown, ids), 'started');
  assert.equal(F.learnerStatus({ k: 'known' }, allKnown, ids), 'done');
  const rule = { k: 'test', pct: 80 };
  assert.equal(F.learnerStatus(rule, allKnown, ids), 'started', 'knowing every card is not a Test score');
  assert.equal(F.learnerStatus(rule, { cards: {}, test: { best: 79, last: 79, n: 3, at: now } }, ids), 'started');
  assert.equal(F.learnerStatus(rule, { cards: {}, test: { best: 80, last: 40, n: 3, at: now } }, ids), 'done', 'the best score counts, not the latest');
  assert.equal(F.STATUS_LABEL.started, 'Started');
});

test('a set due tomorrow can be finished in one sitting, and its cards are known only after a second day', () => {
  const today = () => run([attempt(), attempt()]), rec = { cards: { c1: today(), c2: today(), c3: today() } };
  assert.equal(F.isDone({ k: 'known' }, rec, ids), true);
  assert.equal(F.leftToDo({ k: 'known' }, rec, ids), 'You’ve finished this set.');
  assert.equal(F.statusOf(rec.cards.c1), 'learning', 'two answers in one sitting made the card known');
  // Two in a row: right, wrong, right isn't finished, nor is saying “I know it” twice.
  const missed = run([attempt(), attempt({ out: 'wrong' }), attempt()]), said = run([1, 2].map(() => attempt({ kind: 'self', out: 'know' })));
  for (const c3 of [missed, said]) assert.equal(F.isDone({ k: 'known' }, { cards: { ...rec.cards, c3 } }, ids), false);
});

test('a Test score counts only when the test asked about enough of the set', () => {
  assert.equal(F.testNeeds(4), 4);
  assert.equal(F.testNeeds(24), 10);
  // 3 questions on a set of 24: kept as the latest score, never the best.
  let t = F.withTest(null, 100, 3, 24, now);
  assert.deepEqual(t, { best: 0, last: 100, n: 3, at: now });
  t = F.withTest(t, 80, 10, 24, now + 1);
  assert.deepEqual(t, { best: 80, last: 80, n: 10, at: now + 1 });
  t = F.withTest(t, 50, 10, 24, now + 2);
  assert.deepEqual(t, { best: 80, last: 50, n: 10, at: now + 2 }, 'a worse test later doesn’t take the best score away');
  assert.deepEqual(F.withTest(null, 100, 0, 4, now), { best: 0, last: 100, n: 0, at: now }, 'a test that asked nothing is never the best');
  // Two copies (this device and the saved record): the best of both and the later test.
  assert.deepEqual(F.mergeTest({ best: 60, last: 60, n: 10, at: 5 }, { best: 90, last: 40, n: 10, at: 9 }), { best: 90, last: 40, n: 10, at: 9 });
  assert.deepEqual(F.mergeTest(null, { best: 90, last: 40, n: 10, at: 9 }), { best: 90, last: 40, n: 10, at: 9 });
  assert.equal(F.mergeTest(null, undefined), null);
});

test('what is left to do is said in words a learner can read', () => {
  const twoKnown = { cards: { c1: knownCard(), c2: knownCard() } };
  assert.equal(F.leftToDo({ k: 'known' }, twoKnown, ids), 'To finish, answer each card right twice. 1 card to go.');
  assert.equal(F.leftToDo({ k: 'known' }, { cards: {} }, ids), 'To finish, answer each card right twice. 3 cards to go.');
  assert.equal(F.leftToDo({ k: 'test', pct: 80 }, { cards: {}, test: { best: 60, last: 60, n: 3, at: now } }, ids), 'To finish, get 80% or more in Test. Your best is 60%.');
  assert.equal(F.leftToDo({ k: 'test', pct: 80 }, { cards: {} }, ids), 'To finish, get 80% or more in Test.');
  assert.equal(F.leftToDo({ k: 'test', pct: 80 }, { cards: {}, test: { best: 90, last: 90, n: 3, at: now } }, ids), 'You’ve finished this set.');
});

// ------------------------------------------------------------------ practice time

test('practice time counts the gaps between taps, not a device left open', () => {
  assert.equal(F.practised(1000, 6000), 5000);
  assert.equal(F.practised(1000, 1000 + F.IDLE_MS), F.IDLE_MS);
  assert.equal(F.practised(1000, 1001 + F.IDLE_MS), 0, 'more than two minutes with nothing pressed isn’t practice');
  assert.equal(F.practised(6000, 1000), 0, 'a clock that went back adds nothing');
  assert.equal(F.timeLabel(0), 'None yet');
  assert.equal(F.timeLabel(undefined), 'None yet');
  assert.equal(F.timeLabel(20_000), 'Under a minute');
  assert.equal(F.timeLabel(18 * 60_000), '18 min');
  assert.equal(F.timeLabel(65 * 60_000), '1 h 5 min');
  assert.equal(F.timeLabel(120 * 60_000), '2 h');
  assert.equal(F.averageTime([{ time: 10 * 60_000 }, { time: 20 * 60_000 }, {}]), 10 * 60_000, 'the average is over the learners who have started');
  assert.equal(F.averageTime([]), 0);
});

// ------------------------------------------------------------------ each word in the class

test('the hardest phrases count learners, not answers: six wrong answers by one learner are one learner', () => {
  // Ana misses c1 six times. Ben and Cem get it right first time. Dee has not tried it.
  const wrongSix = run(Array.from({ length: 6 }, () => attempt({ card: 'c1', out: 'wrong' })));
  const records = [
    { cards: { c1: wrongSix } },
    { cards: { c1: run([attempt({ card: 'c1' })]) } },
    { cards: { c1: run([attempt({ card: 'c1' })]), c2: run([attempt({ card: 'c2', out: 'wrong' })]) } },
    { cards: {} },
  ];
  const [c1, c2, c3] = F.wordStats(records, ids);
  assert.equal(c1.tried, 3, 'three learners tried c1');
  assert.equal(c1.missed, 1, 'six wrong answers by one learner count as one learner');
  assert.equal(F.missedLabel(c1), '1 of 3 learners missed it');
  assert.equal(F.missedShort(c1), '1 of 3 missed');
  assert.equal(c2.tried, 1);
  assert.equal(F.missedLabel(c2), '1 of 1 learner missed it');
  assert.equal(c3.tried, 0, 'a card nobody tried has no one who missed it');
  assert.equal(c1.started, 4, 'learners who opened the set but didn’t try the card stay apart from those who tried');
  assert.deepEqual(F.hardestWords([c1, c2, c3]).map((s) => s.id), ['c2', 'c1'], 'only phrases someone missed are listed; with as many learners missing each, the larger share first');
});

test('the hardest phrases put the ones most learners missed first', () => {
  const stats = [
    { id: 'a', tried: 1, missed: 1, known: 0, started: 8, average: 0 },
    { id: 'b', tried: 8, missed: 5, known: 1, started: 8, average: 0.3 },
    { id: 'c', tried: 6, missed: 5, known: 1, started: 8, average: 0.3 },
    { id: 'd', tried: 8, missed: 0, known: 8, started: 8, average: 1 },
  ];
  assert.deepEqual(F.hardestWords(stats).map((s) => s.id), ['c', 'b', 'a']);
  assert.deepEqual(F.hardestWords(stats, 2).map((s) => s.id), ['c', 'b']);
});

test('who missed a phrase is decided by their first answer; “I know it”, a race and a game are not answers', () => {
  // Right first, wrong later: not counted as missed. Wrong first, right later: still missed first.
  assert.equal(F.firstAnswer(run([attempt(), attempt({ out: 'wrong' })])), 'right');
  assert.equal(F.firstAnswer(run([attempt({ out: 'wrong' }), attempt(), attempt()])), 'missed');
  assert.equal(F.firstAnswer(run([attempt({ out: 'near' })])), 'missed', 'a near miss is a miss');
  assert.equal(F.firstAnswer(run([attempt({ kind: 'self', out: 'know' })])), null, 'the learner’s own judgement is not an answer');
  assert.equal(F.firstAnswer(run([attempt({ out: 'skipped' })])), null, 'a blank is not an answer');
  assert.equal(F.firstAnswer(run([attempt({ out: 'wrong', src: 'race' })])), null, 'a race is play');
  assert.equal(F.firstAnswer(run([attempt({ out: 'wrong', src: 'game', kind: 'match', help: 'choices' })])), null, 'a game is play');
  // “I was right” changes the first answer it follows.
  const wrong = attempt({ out: 'wrong' });
  assert.equal(F.firstAnswer(run([wrong, { ...wrong, ov: true }])), 'right');
  // Earlier progress: any wrong answer counts as missed, as how they were given isn't known.
  assert.equal(F.firstAnswer({ box: 1, due: 0, right: 3, wrong: 1, seen: 4 }), 'missed');
  assert.equal(F.firstAnswer({ box: 2, due: 0, right: 2, wrong: 0, seen: 2 }), 'right');
  assert.equal(F.firstAnswer(undefined), null);
});

test('the class average for each word is how well the learners who have started know it', () => {
  const records = [{ cards: { c1: knownCard() } }, { cards: { c1: run([attempt()]) } }, { cards: {} }, { cards: { c1: run([attempt({ out: 'wrong' })]) } }];
  const [c1] = F.wordStats(records, ['c1']);
  // known 1, right once 0.5, not started 0, seen and wrong 0.2 → 1.7 of 4
  assert.equal(Math.round(c1.average * 1000), 425);
  assert.equal(c1.known, 1);
  assert.equal(F.wordStats([], ['c1'])[0].average, 0);
});

test('the cards behind a count are the ones with that status', () => {
  const cards = [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }];
  const progress = { c1: knownCard(), c2: run([attempt({ out: 'wrong' })]) };
  assert.deepEqual(F.inBucket(cards, progress, 'known').map((c) => c.id), ['c1']);
  assert.deepEqual(F.inBucket(cards, progress, 'learning').map((c) => c.id), ['c2']);
  assert.deepEqual(F.inBucket(cards, progress, 'new').map((c) => c.id), ['c3']);
  assert.equal(F.BUCKET_LABEL.learning, 'Still learning');
});

// ------------------------------------------------------------------ a race and a game are kept apart

test('an answer in a race or a game has its own label and tally, and changes nothing else', () => {
  const before = run([attempt()]); // written right once, on their own: box 1, streak 1
  const after = run([
    attempt({ mode: 'race', kind: 'choice', help: 'choices', src: 'race' }),
    attempt({ mode: 'race', kind: 'choice', help: 'choices', src: 'race', out: 'wrong' }),
    attempt({ mode: 'match', kind: 'match', help: 'choices', src: 'game' }),
  ], before);
  assert.deepEqual(after.ev.race, { r: 1, w: 1 });
  assert.deepEqual(after.ev.game, { r: 1, w: 0 });
  for (const k of ['box', 'due', 'right', 'wrong', 'seen']) assert.equal(after[k], before[k], `${k} must not move`);
  assert.deepEqual(after.ev.unaided, before.ev.unaided, 'a race is never an answer written on their own');
  assert.deepEqual(after.ev.assisted, before.ev.assisted, 'nor an answer with help');
  assert.equal(after.ev.streak, before.ev.streak);
  assert.equal(F.statusOf(after), F.statusOf(before));
  assert.ok(after.log.every((l) => !l.src || l.src === 'race' || l.src === 'game'));
  assert.equal(after.log.filter((l) => l.src === 'race').length, 2, 'the answers are labelled as race answers');
});

test('two right answers in a race never make a card known, and a card only raced is still not started', () => {
  const raced = run([attempt({ src: 'race', kind: 'choice', help: 'choices' }), attempt({ src: 'race', kind: 'choice', help: 'choices' })]);
  assert.equal(F.statusOf(raced), 'new');
  assert.equal(F.known(raced), false);
  assert.equal(F.earlier(raced), false, 'race answers are not earlier progress');
  const s = F.summarise({ c1: raced }, ['c1']);
  assert.deepEqual(s.race, { r: 2, w: 0 });
  assert.deepEqual(s.game, { r: 0, w: 0 });
  assert.equal(s.unaided, 0);
  assert.equal(s.assisted, 0);
  assert.equal(s.known, 0);
});

test('a race answer saved again with the same id is one answer, and a blank adds nothing', () => {
  const a = attempt({ src: 'race', kind: 'choice', help: 'choices', out: 'wrong' });
  let p = run([a, a, a]);
  assert.deepEqual(p.ev.race, { r: 0, w: 1 });
  p = run([{ ...a, out: 'right' }], p);
  assert.deepEqual(p.ev.race, { r: 1, w: 0 }, 'the same answer, changed, is still one answer');
  p = run([attempt({ src: 'race', kind: 'choice', help: 'choices', out: 'skipped' })], p);
  assert.deepEqual(p.ev.race, { r: 1, w: 0 });
});

// ------------------------------------------------------------------ a task from chosen phrases

const phrases = [
  { id: 'c1', front: 'put off', back: 'move something to a later time' },
  { id: 'c2', front: 'call off', back: 'decide that something will not happen' },
  { id: 'c3', front: 'bring forward', back: 'move something to an earlier time' },
];
const fixedRand = () => 0.42;
let idN = 0;
const fixedId = () => 'id' + ++idN;

test('a quick quiz on three chosen phrases holds exactly those three', () => {
  const draft = F.quizTask(phrases, 'Changing plans', fixedRand, fixedId);
  assert.equal(draft.title, 'Quick quiz: Changing plans');
  assert.deepEqual(F.phrasesIn(draft).sort(), ['bring forward', 'call off', 'put off']);
  const choices = draft.content.content.flatMap((p) => p.content ?? []).filter((x) => x.type === 'choice');
  assert.equal(choices.length, 3, 'one question for each phrase');
  for (const [i, c] of choices.entries()) assert.equal(c.attrs.options[c.attrs.correct], phrases[i].front, 'the right answer is the phrase for the meaning asked');
  // The meanings are the questions. The task numbers them, so no number is typed in.
  assert.deepEqual(draft.content.content.filter((p) => p.content?.[0]?.type === 'text').map((p) => p.content[0].text), phrases.map((p) => p.back));
  const text = JSON.stringify(draft.content);
  for (const p of phrases) assert.ok(text.includes(p.back));
});

test('a pair task on chosen phrases shares exactly those between learner A and learner B', () => {
  const draft = F.pairTask(phrases, 'Changing plans', fixedId);
  assert.equal(draft.title, 'Pair task: Changing plans');
  assert.deepEqual(F.phrasesIn(draft).sort(), ['bring forward', 'call off', 'put off']);
  const cards = draft.content.content[0].attrs.cards;
  assert.deepEqual(cards.map((c) => c.kicker), ['Learner A', 'Learner B']);
  assert.deepEqual(cards.map((c) => c.points.length), [2, 1]);
  const one = F.pairTask(phrases.slice(0, 1), 'Changing plans', fixedId);
  assert.equal(one.content.content[0].attrs.cards.length, 1, 'one phrase is one card for both');
  assert.deepEqual(F.phrasesIn(one), ['put off']);
});

test('a task made from class results takes only phrases: no names and no scores can go in', () => {
  // The only things a draft is made from are the phrases and the set's name.
  const withExtras = phrases.map((p) => ({ ...p, learner: 'Mia Hart', missed: 5, tried: 8, score: '63%' }));
  for (const kind of ['quiz', 'pair']) {
    const text = JSON.stringify(F.taskFrom(kind, withExtras, 'Changing plans'));
    assert.ok(!/Mia|Hart|\b63\b|missed|tried|score/.test(text), `${kind}: something other than the phrases went into the task`);
  }
});

test('a selection that can’t make a task says why, before anything is made', () => {
  assert.deepEqual(F.reuseProblems('quiz', []), ['Choose at least one phrase.']);
  assert.deepEqual(F.reuseProblems('pair', phrases), []);
  assert.deepEqual(F.reuseProblems('quiz', phrases), []);
  assert.match(F.reuseProblems('quiz', phrases.slice(0, 1))[0], /at least two phrases/);
  assert.match(F.reuseProblems('quiz', [...phrases, { id: 'c4', front: 'set off', back: '' }])[0], /“set off” has no meaning on the card/);
  assert.deepEqual(F.reuseProblems('pair', [...phrases, { id: 'c4', front: 'set off', back: '' }]), [], 'a pair task needs no meaning');
  assert.match(F.reuseProblems('quiz', [...phrases, { id: 'c9', front: 'Put off', back: 'delay' }])[0], /in the list twice/);
  assert.match(F.reuseProblems('pair', [{ id: 'p', front: ' ', back: 'a picture card' }])[0], /no words on the front/);
});

// ------------------------------------------------------------------ the Flashcards race

const R = F.race;
const learners = ['l1', 'l2', 'l3', 'l4', 'l5'];
const raceCards = [
  { id: 'c1', prompt: 'move something to a later time', answer: 'put off' },
  { id: 'c2', prompt: 'decide that something will not happen', answer: 'call off' },
  { id: 'c3', prompt: 'move something to an earlier time', answer: 'bring forward' },
  { id: 'c4', prompt: '', answer: 'no prompt' },
  { id: 'c5', prompt: 'the same answer again', answer: 'Put off' },
];

test('teams are mixed, nearly equal, and every learner is in exactly one', () => {
  const teams = R.makeTeams(learners, 2, () => 0.3);
  assert.deepEqual(Object.values(teams).map((t) => t.members.length).sort(), [2, 3]);
  assert.deepEqual(Object.values(teams).flatMap((t) => t.members).sort(), learners);
  assert.deepEqual(Object.values(teams).map((t) => t.name), ['Orange', 'Blue']);
  assert.equal(Object.keys(R.makeTeams(['l1', 'l2'], 4)).length, 2, 'never more teams than learners');
  assert.equal(R.teamOf({ teams }, 'l1')[1].members.includes('l1'), true);
  assert.equal(R.teamOf({ teams }, 'nobody'), undefined);
  assert.ok(!R.TEAM_NAMES.some((name) => /green|red/i.test(name)), 'no red or green team: those mean wrong and right');
});

test('race questions are sent without saying which answer is right, and never offer the same answer twice', () => {
  const { qs, key } = R.raceQuestions(raceCards, 12, () => 0.7);
  assert.ok(qs.length >= 3);
  assert.ok(!qs.some((q) => q.card === 'c4'), 'a card with nothing to show is left out');
  for (const q of qs) {
    assert.ok(q.options.includes(key[q.card]), 'the right answer is among the choices');
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, q.options.length, 'no answer is offered twice');
    assert.ok(q.options.length >= 2 && q.options.length <= 4);
    assert.deepEqual(Object.keys(q).sort(), ['card', 'options', 'prompt'], 'the question holds no answer');
  }
  assert.equal(R.raceQuestions(raceCards, 2).qs.length, 2);
  assert.equal(R.raceQuestions(raceCards.slice(0, 1)).qs.length, 0, 'one card alone has nothing to choose between');
});

const baseRace = (over = {}) => ({
  id: 'r1', deckKey: 'n_d1', itemId: 'i1', title: 'Changing plans', who: 'own', ask: 'back', i: 0, phase: 'question', startedAt: 1000, seconds: 20, at: now,
  teams: { t0: { name: 'Orange', color: '#c9772f', members: ['l1', 'l2'] }, t1: { name: 'Blue', color: '#2f5fa8', members: ['l3', 'l4', 'l5'] } },
  qs: [{ card: 'c1', prompt: 'move something to a later time', options: ['put off', 'call off'] }, { card: 'c2', prompt: 'x', options: ['put off', 'call off'] }],
  ...over,
});
const uidToLearner = { u1: 'l1', u2: 'l2', u3: 'l3', u4: 'l4', u5: 'l5' };
const learnerOf = (uid) => uidToLearner[uid];

test('each learner on their own phone: a team gains the share of its members who were right', () => {
  const r = baseRace({ answers: { u1: { q0: { v: 'put off', t: 3000 } }, u2: { q0: { v: 'call off', t: 4000 } }, u3: { q0: { v: 'Put off', t: 2000 } }, u4: { q0: { v: 'put off', t: 5000 } }, u5: { q0: { v: 'put off', t: 6000 } }, stranger: { q0: { v: 'put off', t: 1500 } } } });
  const s = R.scoreQuestion(r, 'put off', learnerOf);
  assert.deepEqual(s.gained, { t0: 50, t1: 100 });
  assert.deepEqual(s.scores, { t0: 50, t1: 100 });
  assert.deepEqual(s.results, { u1: true, u2: false, u3: true, u4: true, u5: true }, 'someone who is not on the class list scores nothing');
  assert.deepEqual(R.answeredCount(r, learnerOf), { answered: 5, of: 5 });
  // A blank is not right, and a learner who didn't answer holds the team's share down.
  const quiet = R.scoreQuestion(baseRace({ answers: { u3: { q0: { v: 'put off', t: 2000 } } } }), 'put off', learnerOf);
  assert.deepEqual(quiet.gained, { t0: 0, t1: 33 });
});

test('a learner who isn’t in the lesson is not waited for, and doesn’t hold their team’s share down', () => {
  const r = baseRace({ answers: { u1: { q0: { v: 'put off', t: 3000 } }, u3: { q0: { v: 'put off', t: 2000 } } } });
  const here = new Set(['l1', 'l3', 'l4']);
  assert.deepEqual(R.scoreQuestion(r, 'put off', learnerOf, here).gained, { t0: 100, t1: 50 }, 'l2 and l5 have left; l4 is here and didn’t answer');
  assert.deepEqual(R.answeredCount(r, learnerOf, here), { answered: 2, of: 3 });
  assert.deepEqual(R.answeredCount({ ...r, who: 'team' }, learnerOf, new Set(['l1'])), { answered: 2, of: 2 }, 'a team that answered still counts');
});

test('learners who join later open the teams that were asked for, then go to the smallest', () => {
  let teams = R.makeTeams([], 3);
  teams = R.joinTeams(teams, ['l1'], 3);
  assert.deepEqual(Object.values(teams).map((t) => t.members), [['l1']]);
  teams = R.joinTeams(teams, ['l2', 'l3', 'l4', 'l1'], 3);
  assert.deepEqual(Object.values(teams).map((t) => [t.name, t.members.length]), [['Orange', 2], ['Blue', 1], ['Purple', 1]]);
  teams = R.joinTeams(teams, ['l5']);
  assert.deepEqual(Object.values(teams).map((t) => t.members.length), [2, 2, 1], 'once the race is on, nobody opens a team');
  assert.deepEqual(R.joinTeams({ t0: { name: 'Orange', color: '#c9772f' } }, ['l1'], 0).t0.members, ['l1'], 'an empty list is not kept in the live state');
});

test('one device for each team: the team’s first answer is its answer, and nothing is kept for a learner', () => {
  const r = baseRace({ who: 'team', answers: { u3: { q0: { v: 'call off', t: 2000 } }, u4: { q0: { v: 'put off', t: 2500 } }, u1: { q0: { v: 'put off', t: 9000 } } } });
  const s = R.scoreQuestion(r, 'put off', learnerOf);
  assert.deepEqual(s.gained, { t0: 100, t1: 0 }, 'Blue’s first answer was wrong; a later right one doesn’t count');
  assert.deepEqual(R.answeredCount(r, learnerOf), { answered: 2, of: 2 });
});

test('the standing puts the highest score first, and the faster team first when scores are the same', () => {
  const r = baseRace({ scores: { t0: 150, t1: 150 }, times: { t0: 9000, t1: 4000 } });
  assert.deepEqual(R.standing(r).map((x) => [x.id, x.place]), [['t1', 1], ['t0', 2]]);
  assert.deepEqual(R.standing(baseRace({ scores: { t0: 200, t1: 150 } })).map((x) => x.id), ['t0', 't1']);
  assert.deepEqual(R.standing(baseRace({ scores: { t0: 100, t1: 100 }, times: { t0: 5, t1: 5 } })).map((x) => x.place), [1, 1], 'a true tie shares the place');
  assert.equal(R.progressOf(baseRace({ scores: { t0: 100 } }), 't0'), 0.5);
  assert.equal(R.placeLabel(1), '1st');
  assert.equal(R.placeLabel(2), '2nd');
  assert.equal(R.placeLabel(3), '3rd');
  assert.equal(R.placeLabel(4), '4th');
});

test('a race left open is over after a while, so learners are never held on an old one', () => {
  assert.equal(R.raceIsOn(baseRace(), now + 60_000), true);
  assert.equal(R.raceIsOn(baseRace(), now + R.RACE_STALE + 1), false);
  assert.equal(R.raceIsOn(null), false);
  assert.equal(R.isRight('', 'put off'), false);
  assert.equal(R.isRight(' PUT OFF ', 'put off'), true);
});

test('a set that was only opened has no answers yet: it is started, and every count is still right', () => {
  const opened = { firstAt: now, lastAt: now };
  assert.equal(F.learnerStatus({ k: 'known' }, opened, ['c0', 'c1']), 'started');
  assert.equal(F.isDone({ k: 'opened' }, opened, ['c0']), true);
  assert.match(F.leftToDo({ k: 'known' }, opened, ['c0', 'c1']), /2 cards to go/);
  assert.deepEqual(F.wordStats([opened], ['c0']).map((w) => [w.tried, w.missed, w.known]), [[0, 0, 0]]);
});
