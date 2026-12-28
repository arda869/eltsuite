// “What to do”, the card beside every activity, names the stage the learner is in: it never tells a
// learner to guess while they are still writing, or to answer after they have handed in.
// Run with: node --test test/communicative-what-now.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export { whatNow } from './src/communicative/whatNow.ts'; export * from './test/communicative-fixtures.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const { whatNow, communicativeFixture, configFromNode, initialActivity, transition } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const teacher = { id: 't', teacher: true }, people = [{ id: 'a', name: 'Mia' }, { id: 'b', name: 'Leo' }];
const run = (kind) => { const c = configFromNode(communicativeFixture(kind), 'groups'); let s = initialActivity(c, people, () => 0.4); s = transition(c, s, { type: 'start' }, teacher, 1, () => 0.4); return { c, s }; };

test('Guess my answers: write first, then guess once the charts are swapped', () => {
  let { c, s } = run('guessChart');
  assert.match(whatNow(c, s, 'a').text, /^Write a short answer/);
  assert.doesNotMatch(whatNow(c, s, 'a').text, /Guess/);
  assert.match(whatNow(c, s, 't', true).text, /write their answers/);
  s = transition(c, s, { type: 'swap' }, teacher, 2, () => 0.4);
  assert.match(whatNow(c, s, 'a').text, /^What do you think each answer means/);
  s = transition(c, s, { type: 'reveal' }, teacher, 3, () => 0.4);
  assert.equal(whatNow(c, s, 'a').kicker, 'Together');
});

test('Compare accounts: answer alone, wait once handed in, then read both', () => {
  const { c, s } = run('compareAccounts');
  assert.match(whatNow(c, s, 'a').text, /^Answer on your own/);
  assert.match(whatNow(c, { ...s, completed: ['a'] }, 'a').text, /handed in\. Wait for your partner/);
  assert.match(whatNow(c, { ...s, completed: ['a'] }, 'b').text, /^Answer on your own/);
  assert.match(whatNow(c, { ...s, completed: ['a', 'b'] }, 'a').text, /^Read both accounts/);
});

test('a learner who has finished or passed on is not told to carry on', () => {
  for (const kind of ['survey', 'findSomeone', 'formFill', 'logicGrid', 'languageMaze']) {
    const { c, s } = run(kind);
    assert.doesNotMatch(whatNow(c, s, 'a').text, /finished/, kind);
    assert.match(whatNow(c, { ...s, completed: ['a'] }, 'a').text, /^You’ve finished/, kind);
  }
  const pw = run('passWrite');
  assert.match(whatNow(pw.c, { ...pw.s, passed: ['a'] }, 'a').text, /passed it on/);
  assert.match(whatNow(pw.c, { ...pw.s, passed: ['a'] }, 'b').text, /^Write your part/);
});

test('Sealed bids follows the teacher’s steps', () => {
  const { c, s } = run('sealedBids');
  assert.ok(s.auction, 'the auction starts with the activity');
  assert.match(whatNow(c, { ...s, auction: { ...s.auction, step: 'ready' } }, 'a').text, /Wait for your teacher to open/);
  assert.match(whatNow(c, { ...s, auction: { ...s.auction, step: 'open' } }, 'a').text, /^Decide on your own/);
  assert.match(whatNow(c, { ...s, auction: { ...s.auction, step: 'closed' } }, 'a').text, /closed/);
  // In teams the team bids together, so it never says to decide alone.
  const teams = { ...s, people: s.people.map((p, n) => ({ ...p, teamId: n % 2 ? 'blue' : 'red' })), auction: { ...s.auction, step: 'open' } };
  assert.match(whatNow(c, teams, teams.people[0].id).text, /^Agree on a bid with your team/);
});

test('What to do says what learners really do', () => {
  // Snap is about calling Snap, a survey is answered for yourself, and a form is not always about a partner.
  // (Snap's deal needs a real shuffle, so its running state is given here.)
  assert.match(whatNow(configFromNode(communicativeFixture('snap'), 'groups'), { phase: 'running', people, completed: [] }, 'a').text, /Call Snap/);
  assert.match(whatNow(configFromNode(communicativeFixture('goFish'), 'groups'), { phase: 'running', people, completed: [] }, 'a').text, /Ask one person for something you need/);
  assert.doesNotMatch(whatNow(run('survey').c, run('survey').s, 'a').text, /classmates|their answers/);
  assert.doesNotMatch(whatNow(run('formFill').c, run('formFill').s, 'a').text, /partner/);
  // Counters on a board moves counters along lines: nothing is covered.
  assert.match(whatNow(configFromNode(communicativeFixture('counters'), 'groups'), { phase: 'running', people, completed: [] }, 'a').text, /Move a counter/);
});
