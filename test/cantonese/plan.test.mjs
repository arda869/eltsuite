// What a practice is made of, the figures on the Progress page, and the words about a syllable.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';

const made = await build({ stdin: { contents: "export * from './src/cantonese/plan'; export * from './src/cantonese/figures'; export * from './src/cantonese/words';", resolveDir: new URL('../..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', external: ['react', 'react/jsx-runtime'], logLevel: 'error' });
// React is found from a file in the project, not from a data: link.
const file = new URL(`./.plan-${process.pid}.mjs`, import.meta.url);
fs.writeFileSync(file, made.outputFiles[0].contents);
const m = await import(file.href).finally(() => fs.rmSync(file, { force: true }));

const NOW = new Date(2027, 0, 20, 12).getTime(), DAY = 864e5;
const phrase = (n, more = {}) => ({ id: 'p' + n, text: '字'.repeat(1 + (n % 3)) + n, jyutping: Array(1 + (n % 3)).fill('bdfghjklmn'[n] + 'aa1').join(' '), english: 'Meaning ' + n, learn: false, tags: [], ...more });
const at = (due, box = 1, seen = 1) => ({ due, box, seen, last: due - DAY, right: seen, wrong: 0 });
const list = Array.from({ length: 9 }, (_, i) => phrase(i));

test('what is due comes first, the longest overdue first, then a few new phrases', () => {
  const speak = { p4: at(NOW - 3 * DAY), p2: at(NOW - DAY), p1: at(NOW + 5 * DAY) };
  const ids = m.planOf(list, speak, {}, 'say', NOW).map((x) => x.id);
  assert.deepEqual(ids.slice(0, 2), ['p4', 'p2']);
  assert.ok(!ids.includes('p1'), 'p1 isn’t due');
  const r = m.readyIn(list, speak, {}, 'say', NOW);
  assert.equal(r.due + r.fresh, ids.length);
  assert.equal(r.due, 2);
});

test('characters are asked only for the phrases they are learnt for, with a spacing of their own', () => {
  const some = list.map((p, i) => ({ ...p, learn: i === 3 })), speak = Object.fromEntries(some.map((p) => [p.id, at(NOW + DAY)]));
  const read = m.planOf(some, speak, { p3: at(NOW - 1) }, 'mix', NOW);
  assert.deepEqual(read.filter((x) => x.way !== 'match').map((x) => [x.way, x.id]), [['read', 'p3']]);
  assert.equal(m.planOf(list, {}, {}, 'read', NOW).length, 0);
  const both = m.planOf(some, {}, {}, 'mix', NOW).filter((x) => x.way !== 'match');
  both.forEach((x, i) => { if (i) assert.notEqual(x.id, both[i - 1].id); });
});

test('a phrase that isn’t finished or was hidden is never asked', () => {
  const some = [phrase(1, { jyutping: '' }), phrase(2, { english: '' }), phrase(3, { hidden: true }), phrase(4)];
  for (const kind of ['mix', 'hear', 'say']) assert.deepEqual([...new Set(m.planOf(some, {}, {}, kind, NOW).map((x) => x.id))], ['p4']);
});

test('the meanings to choose from are all different, and so are the pairs to match', () => {
  const some = [phrase(1, { english: 'Thank you' }), phrase(2, { english: 'thank you' }), phrase(3), phrase(4), phrase(5), phrase(6)];
  const others = m.othersFor(some[0], some).map((p) => p.id);
  assert.equal(others.length, 3);
  assert.ok(!others.includes('p2'));
  const rounds = m.planOf(some, {}, {}, 'match', NOW);
  assert.ok(rounds.length);
  for (const round of rounds) assert.ok(!(round.ids.includes('p1') && round.ids.includes('p2')));
});

test('what didn’t come is asked again a few cards later, twice at most, and before the matching', () => {
  let items = m.planOf(list, {}, {}, 'mix', NOW); const first = items[0], size = items.length;
  items = m.askAgain(items, 0);
  assert.equal(items.length, size + 1);
  const next = items.findIndex((x, i) => i && x.id === first.id);
  assert.ok(next > 1 && items[next].again);
  assert.equal(items.at(-1).way, 'match');
  for (let n = 0; n < 5; n++) { const i = items.findLastIndex((x) => x.id === first.id && x.way !== 'match'); items = m.askAgain(items, i); }
  assert.ok(items.filter((x) => x.id === first.id).length <= 3);
});

const event = (more) => ({ id: 'e', at: NOW, did: 'said', phrase: 'p1', jyutping: 'ngo5 teng1 m4', result: 'clear', hard: [], unsure: [], seconds: 10, ...more });
test('time is counted once, and by the day it was', () => {
  const days = m.lastDays(3, NOW), got = m.daysOf([event(), event({ at: NOW - DAY, seconds: 5 }), event({ did: 'session', phrase: '', seconds: 15 }), event({ at: NOW - 9 * DAY })], days);
  assert.deepEqual(got.map((d) => d.seconds), [0, 5, 10]);
  assert.equal(got[2].phrases.size, 1);
});

test('the tones count only what could be told', () => {
  const t = m.tonesOf([event({ unsure: [1] }), event({ hard: [{ i: 2, syllable: 'm4', what: 'tone', tone: 4, sign: 'high' }] }), event({ unsure: undefined }), event({ hard: [{ i: 0, syllable: 'ngo5', what: 'missing' }] }), event({ hard: [{ i: 0, syllable: 'ngo5', what: 'sound', part: 'start' }] })]);
  assert.deepEqual([t.get(5).told, t.get(5).clear], [3, 3]);
  assert.deepEqual([t.get(1).told, t.get(1).clear], [3, 3]);
  assert.deepEqual([t.get(4).told, t.get(4).clear, t.get(4).signs], [4, 3, { high: 1 }]);
  assert.equal(t.get(2).told, 0);
});

test('a phrase is worth another go until it has come right twice since', () => {
  const run = (...r) => m.troubleOf(r.map((result, i) => event({ did: 'flashcard-say', at: NOW + i, result }))).length;
  assert.equal(run('again', 'again'), 1);
  assert.equal(run('again', 'again', 'got it'), 1);
  assert.equal(run('again', 'again', 'got it', 'right'), 0);
  assert.equal(run('again'), 0);
  assert.equal(run('again', 'matched', 'heard'), 0);
});

test('what was different in a sound is said plainly', () => {
  const say = (s, as, part, missing) => m.soundWords(s, { as, part, missing });
  assert.match(say('sik6', 'si6', 'end'), /end -k is missing/);
  assert.match(say('sik6', undefined, 'end', true), /end -k is missing/);
  assert.equal(say('gaai1', 'gai1', 'vowel'), 'Long aa, not a.');
  assert.match(say('baa1', 'paa1', 'start'), /^Sounded like paa1\./);
  assert.equal(say('baa1'), 'The sound was different.');
});
