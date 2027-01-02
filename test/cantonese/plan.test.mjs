// What a practice is made of, the figures on the Progress page, and the words about a syllable.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';
import { bothLevel, levelOf, sayingFrom, sayingsIn, sayLevel } from '../../functions/cantonese/levels.js';

const made = await build({ stdin: { contents: "export * from './src/cantonese/plan'; export * from './src/cantonese/figures'; export * from './src/cantonese/words'; export * from './src/cantonese/spacing'; export * from './src/cantonese/chunks';", resolveDir: new URL('../..', import.meta.url).pathname, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', external: ['react', 'react/jsx-runtime'], logLevel: 'error' });
// React is found from a file in the project, not from a data: link.
const file = new URL(`./.plan-${process.pid}.mjs`, import.meta.url);
fs.writeFileSync(file, made.outputFiles[0].contents);
const m = await import(file.href).finally(() => fs.rmSync(file, { force: true }));

const NOW = new Date(2027, 0, 20, 12).getTime(), DAY = 864e5;
const phrase = (n, more = {}) => ({ id: 'p' + n, text: '字'.repeat(1 + (n % 3)) + n, jyutping: Array(1 + (n % 3)).fill('bdfghjklmn'[n] + 'aa1').join(' '), english: 'Meaning ' + n, learn: false, tags: [], ...more });
const at = (due, box = 1, seen = 1) => ({ due, box, seen, last: due - DAY, right: seen, wrong: 0 });
const list = Array.from({ length: 9 }, (_, i) => phrase(i));

const known = (say = {}, hear = {}, read = {}) => ({ say, hear, read }), both = (more) => Object.fromEntries(list.map((p) => [p.id, at(NOW + 2 * DAY)]).concat(Object.entries(more ?? {})));
const cards = (items) => items.filter((x) => x.way !== 'match' && x.way !== 'meet');

test('what is due comes first, the longest overdue first, then a few new phrases', () => {
  const say = { p4: at(NOW - 3 * DAY), p2: at(NOW - DAY), p1: at(NOW + 5 * DAY) };
  const items = m.planOf(list, known(say), 'say', NOW), ids = cards(items).map((x) => x.id);
  assert.deepEqual(ids.slice(0, 2), ['p4', 'p2']);
  assert.ok(!ids.includes('p1'), 'p1 isn’t due');
  const r = m.readyIn(list, known(say), 'say', NOW);
  assert.equal(r.due + r.fresh, ids.length);
  assert.equal(r.due, 2);
});

test('a new phrase is taught first, and asked aloud later in the same practice', () => {
  for (const [kind, ask] of [['mix', 'say'], ['say', 'say'], ['hear', 'choice']]) {
    const items = m.planOf(list, known(), kind, NOW), fresh = [...new Set(items.flatMap((x) => (x.way === 'match' ? [] : [x.id])))];
    assert.equal(fresh.length, 5, 'a few at a time');
    for (const id of fresh) {
      const mine = items.map((x, i) => [x, i]).filter(([x]) => x.id === id);
      assert.deepEqual(mine.map(([x]) => x.way), ['meet', ask], `${kind} ${id}`);
      assert.ok(mine[1][1] - mine[0][1] > 1, `${kind} ${id}: something comes between`);
    }
  }
  assert.equal(m.planOf([list[0], list[1]], known(), 'mix', NOW)[0].way, 'meet');
});

test('saying and hearing come back each on its own day, and never one right after the other', () => {
  const say = both({ p3: at(NOW - 1), p5: at(NOW - 2) }), hear = both({ p3: at(NOW - 5), p6: at(NOW - 1) }), items = m.planOf(list, known(say, hear), 'mix', NOW), all = cards(items);
  assert.deepEqual(all.map((x) => (x.way === 'say' ? 'say ' : 'hear ') + x.id).sort(), ['hear p3', 'hear p6', 'say p3', 'say p5']);
  all.forEach((x, i) => { if (i) assert.notEqual(x.id, all[i - 1].id); });
  assert.deepEqual(m.readyIn(list, known(say, hear), 'mix', NOW), { due: 4, fresh: 0, next: NOW + 2 * DAY });
  assert.deepEqual(cards(m.planOf(list, known(say, hear), 'say', NOW)).map((x) => x.id), ['p5', 'p3']);
  // Followed by ear, and never said: saying it is waiting, and it isn't new.
  assert.deepEqual(m.readyIn([list[1]], known({}, { p1: at(NOW + DAY) }), 'mix', NOW), { due: 1, fresh: 0, next: NOW + DAY });
});

test('characters are asked only for the phrases they are learnt for, with a spacing of their own', () => {
  const some = list.map((p, i) => ({ ...p, learn: i === 3 })), k = known(both(), both(), { p3: at(NOW - 1) });
  assert.deepEqual(cards(m.planOf(some, k, 'mix', NOW)).map((x) => [x.way, x.id]), [['read', 'p3']]);
  assert.equal(m.planOf(list, known(), 'read', NOW).length, 0);
  assert.ok(!m.planOf(some, known(), 'mix', NOW).some((x) => x.way === 'read'), 'a new phrase is heard and said first');
});

test('a phrase that isn’t finished or was hidden is never asked', () => {
  const some = [phrase(1, { jyutping: '' }), phrase(2, { english: '' }), phrase(3, { hidden: true }), phrase(4)];
  for (const kind of ['mix', 'hear', 'say']) assert.deepEqual([...new Set(m.planOf(some, known(), kind, NOW).map((x) => x.id))], ['p4']);
});

test('the meanings to choose from are all different, and so are the pairs to match', () => {
  const some = [phrase(1, { english: 'Thank you' }), phrase(2, { english: 'thank you' }), phrase(3), phrase(4), phrase(5), phrase(6)];
  const others = m.othersFor(some[0], some).map((p) => p.id);
  assert.equal(others.length, 3);
  assert.ok(!others.includes('p2'));
  const rounds = m.planOf(some, known(), 'match', NOW);
  assert.ok(rounds.length);
  for (const round of rounds) assert.ok(!(round.ids.includes('p1') && round.ids.includes('p2')));
});

const answers = (...ids) => ids.map((id) => ({ id, text: '好' + id, jyutping: 'hou2', english: 'Answer' + id, when: '', by: 'ai', back: null }));
test('people answer only phrases that were met, one new answer for each phrase, three in a practice, and each comes back by itself', () => {
  const some = list.map((p, i) => ({ ...p, replies: i < 6 ? answers('a' + i, 'b' + i) : undefined })), met = Object.fromEntries(some.slice(0, 5).map((p) => [p.id, at(NOW + 2 * DAY)]));
  const replies = (k, kind) => m.planOf(some, k, kind, NOW).filter((x) => x.way === 'reply').map((x) => [x.id, x.reply]);
  assert.deepEqual(replies(known(), 'mix'), [], 'nobody answers a phrase that is new');
  const first = replies(known(met, met), 'mix'); assert.equal(first.length, 3); assert.ok(first.every(([, r]) => r.startsWith('a')), 'the most usual answer first'); assert.equal(new Set(first.map(([id]) => id)).size, 3);
  assert.equal(replies(known(met, met), 'reply').length, 5); assert.equal(replies(known(met, met), 'say').length, 0, 'following an answer is hearing');
  // One that was followed has its own day; then the next one is new.
  const later = { ...met, 'p0~a0': at(NOW - DAY), 'p1~a1': at(NOW + 3 * DAY) };
  assert.deepEqual(replies(known(met, later), 'reply')[0], ['p0', 'a0']); assert.ok(!replies(known(met, later), 'reply').some(([, r]) => r === 'a1')); assert.ok(replies(known(met, later), 'reply').some(([, r]) => r === 'b1'));
  const r = m.readyIn(some, known(met, later), 'reply', NOW); assert.equal(r.due, 1); assert.equal(r.due + r.fresh, m.planOf(some, known(met, later), 'reply', NOW).length);
  const plan = m.planOf(some, known(met, later), 'reply', NOW), again = m.askAgain(plan, 0); assert.equal(again.length, plan.length + 1); assert.deepEqual(m.cardsIn(again), m.cardsIn(plan)); assert.equal(again.find((x) => x.again).reply, 'a0');
  assert.equal(m.planOf(some.slice(0, 3), known(met, met), 'reply', NOW).length, 0, 'too few meanings to choose from');
});
test('what somebody could have answered: the other answers first, never one that means the same', () => {
  const some = list.map((p, i) => ({ ...p, replies: i < 2 ? answers('a' + i, 'b' + i) : undefined })); some[0].replies[1].english = 'AnswerA0';
  const o = m.otherAnswers(some[0], some[0].replies[0], some); assert.deepEqual([...o].sort(), ['Answera1', 'Answerb1']);
  assert.equal(m.otherAnswers(list[0], answers('x')[0], list).length, 2, 'phrases when there is nothing else');
});
test('a wrong choice is never also a fair meaning of what was said', () => {
  for (const [a, b] of [['Not yet', 'No, I haven’t'], ['That’s all right', 'You’re welcome'], ['It doesn’t matter', 'No problem'], ['Yes, I have. And you?', 'Yes, it is'], ['Thanks a lot', 'Thank you'], ['OK, see you tomorrow', 'See you later'], ['I’m eating now', 'I have eaten'], ['Good morning', 'Hello'], ['It’s over there', 'Over there, on the left']]) assert.ok(!m.unlike(a, b), `${a} / ${b}`);
  for (const [a, b] of [['Not yet', 'Let’s eat together tomorrow'], ['Yes, I have', 'Twenty-eight dollars'], ['Straight on, then left', 'It’s over there']]) assert.ok(m.unlike(a, b), `${a} / ${b}`);
  const r = (id, text, english, more) => ({ id, text, jyutping: 'x1', english, when: '', by: 'ai', back: null, ...more }), p = { ...phrase(1), replies: [r('1', '唔使', 'That’s all right', { not: ['It’s too expensive', 'You’re welcome'] }), r('2', '唔使客氣', 'Don’t mention it')] }, other = { ...phrase(2), english: 'It doesn’t matter', replies: [r('3', '唔緊要', 'It doesn’t matter'), r('4', '二十蚊', 'Twenty dollars')] };
  for (let k = 0; k < 30; k++) assert.deepEqual(m.otherAnswers(p, p.replies[0], [p, other]).sort(), ['It’s too expensive', 'Twenty dollars']);
  assert.equal(m.otherAnswers({ ...p, replies: [p.replies[1]] }, p.replies[1], []).length, 2, 'always something to choose from');
});
test('a reply that wasn’t followed is no trouble with the phrase', () => {
  const e = (more) => ({ at: NOW, phrase: 'p1', did: 'reply-heard', result: 'wrong', hard: [], ...more });
  assert.deepEqual(m.troubleOf([e({ reply: 'a' }), e({ reply: 'a', at: NOW + 1 })]), []); assert.equal(m.troubleOf([e({ did: 'choice' }), e({ did: 'choice', at: NOW + 1 })]).length, 1);
});

test('no pair of a board stands side by side at the start', () => {
  for (let n = 0; n < 200; n++) { const [a, b] = m.deal(['a', 'b', 'c', 'd', 'e']); assert.deepEqual([...b].sort(), ['a', 'b', 'c', 'd', 'e']); a.forEach((x, i) => assert.notEqual(x, b[i])); }
});

test('what didn’t come is asked again a few cards later, twice at most, and before the matching; the count stays', () => {
  let items = m.planOf(list, known(both({ p0: at(NOW - 9), p2: at(NOW - 8), p3: at(NOW - 7), p4: at(NOW - 6), p5: at(NOW - 5) }), both()), 'mix', NOW); const first = items[0], size = items.length, count = m.cardsIn(items);
  items = m.askAgain(items, 0);
  assert.equal(items.length, size + 1);
  assert.deepEqual(m.cardsIn(items), count);
  const next = items.findIndex((x, i) => i && x.id === first.id);
  assert.ok(next > 1 && items[next].again);
  assert.equal(items.at(-1).way, 'match');
  for (let n = 0; n < 5; n++) { const i = items.findLastIndex((x) => x.id === first.id && x.way !== 'match'); items = m.askAgain(items, i); }
  assert.ok(items.filter((x) => x.id === first.id).length <= 3);
  // Meeting a phrase is no card of its own in the count.
  const fresh = m.planOf(list, known(), 'mix', NOW);
  assert.equal(m.cardsIn(fresh).length, fresh.filter((x) => x.way !== 'meet').length);
});

const answer = (n, out = 'good') => ({ id: 'a' + n, card: 'p1', mode: 'learn', kind: 'self', dir: 'back', help: 'none', out });
test('saying is known only after good recordings on two different days; judging it oneself isn’t enough', () => {
  let p; for (let d = 0; d < 40; d += 4) p = m.after('say', p, answer(d), { now: NOW + d * DAY });
  assert.equal(sayLevel(p), 1);
  assert.ok(p.due - (NOW + 36 * DAY) <= 3 * DAY, 'and it comes back within three days');
  p = m.saidWell(p, NOW + 40 * DAY); p = m.saidWell(p, NOW + 40 * DAY);
  assert.equal(p.said.length, 1);
  p = m.saidWell(m.after('say', p, answer(41), { now: NOW + 40 * DAY }), NOW + 44 * DAY);
  p = m.after('say', p, answer(45), { now: NOW + 44 * DAY });
  assert.equal(sayLevel(p), 2);
  let h; for (let d = 0; d < 40; d += 4) h = m.after('hear', h, answer(d), { now: NOW + d * DAY });
  assert.equal(levelOf(h), 3);
  assert.equal(bothLevel(undefined, h), 1);
});

test('known, but something in it was off: it comes back tomorrow, and goes no further', () => {
  const was = { ...at(NOW, 3, 5), said: ['a', 'b', 'c'] }, next = m.after('say', was, answer(1), { missed: true, now: NOW });
  assert.deepEqual([next.box, next.due], [3, NOW + DAY]);
  assert.ok(m.after('say', was, answer(1), { now: NOW }).due > NOW + 6 * DAY);
});

test('a record from before has one level: hearing keeps it, saying starts from what was said, never higher', () => {
  const old = at(NOW + 9 * DAY, 4, 8), said = (...r) => sayingsIn(r.map(([d, result, did = 'said']) => ({ at: NOW - d * DAY, did, result })));
  const level = (...r) => sayLevel(sayingFrom(old, said(...r)));
  assert.equal(sayingFrom(old, said()), undefined);
  assert.equal(level([3, 'some parts unclear']), 1);
  assert.equal(level([3, 'got it', 'flashcard-say'], [1, 'got it', 'flashcard-say']), 1);
  assert.equal(level([9, 'clear'], [5, 'clear'], [1, 'clear']), 3);
  assert.equal(level([9, 'clear'], [5, 'clear'], [1, 'some parts unclear']), 1);
  assert.equal(sayLevel(sayingFrom(at(NOW, 1, 2), said([9, 'clear'], [5, 'clear'], [1, 'clear']))), 1, 'never higher than it was');
  assert.equal(said([1, 'right', 'choice']).length, 0);
});

test('a long phrase is broken between its chunks, never inside one', () => {
  const breaks = (t) => { const all = [...t].filter((c) => /\p{Script=Han}/u.test(c)), ok = m.chunksOf(t); return all.map((c, i) => (i && ok.has(i) ? '|' : '') + c).join(''); };
  assert.equal(breaks('今日好熱呀'), '今日|好熱呀');
  assert.ok(!/唔\||\|呀|\|咗|洗手\|間|邊\|度/.test(breaks('洗手間喺邊度呀？') + breaks('你食咗飯未呀？') + breaks('我聽唔明')));
  // Rows as near to equal as the chunks allow.
  assert.deepEqual(m.splitRows([60, 60, 60, 60, 60], 2, 200, (i) => (i === 2 ? 0 : 1)), [2, 5]);
  assert.deepEqual(m.splitRows([60, 60, 60, 60, 60, 60], 2, 400, (i) => (i === 1 ? 0 : 0.5)), [3, 6]);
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
  // And one whose last recording had something in it, a sound or a tone, whatever came before.
  const off = { i: 0, syllable: 'sik6', what: 'sound', part: 'end', missing: true }, got = m.troubleOf([event({ at: NOW, result: 'clear' }), event({ at: NOW + 1, result: 'some parts unclear', hard: [off] }), event({ phrase: 'p2', at: NOW, result: 'some parts unclear', hard: [off] }), event({ phrase: 'p2', at: NOW + 1, result: 'clear' })]);
  assert.deepEqual(got.map((x) => x.id), ['p1']);
});

test('one thing to listen for next: what went wrong most, a tone or a sound', () => {
  const tone = (syllable, sign) => ({ i: 0, syllable, what: 'tone', tone: Number(syllable.at(-1)), sign }), k = { i: 0, syllable: 'sik6', what: 'sound', part: 'end', missing: true };
  assert.equal(m.listenNext([tone('bui1', 'low'), tone('teng1', 'low'), k]), 'Listen for tone 1 next time. It was often too low.');
  assert.equal(m.listenNext([k, k, tone('bui1', 'low')]), 'Listen for the end -k next time, as in sik6. Stop the sound short.');
  assert.equal(m.listenNext([tone('bui1', 'low')]), 'Listen for tone 1 next time. It was too low in bui1.');
  assert.equal(m.listenNext([{ i: 1, syllable: 'm4', what: 'stop' }]), '');
  const s = m.soundsOf([event({ hard: [k] }), event({ hard: [k] }), event()]);
  assert.deepEqual(s.map((x) => [x.name, x.n]), [['the end -k', 2]]);
});

test('what was different in a sound is said plainly, with what to do about an end that is stopped short', () => {
  const say = (s, as, part, missing) => m.soundWords(s, { as, part, missing });
  assert.equal(say('sik6', 'si6', 'end'), 'Stop the sound short. Don’t let the k out.');
  assert.equal(say('faat3', undefined, 'end', true), 'Stop the sound short. Don’t let the t out.');
  assert.match(say('zung1', 'zu1', 'end'), /end -ng is missing/);
  assert.equal(m.soundSign('sik6', { part: 'end', missing: true }), 'Stop short');
  assert.equal(say('gaai1', 'gai1', 'vowel'), 'Long aa, not a.');
  assert.match(say('baa1', 'paa1', 'start'), /^Sounded like paa1\./);
  assert.equal(say('baa1'), 'The sound was different.');
});

test('a tone’s advice says which way to go, the height first', () => {
  const sign = (sign, begin) => m.signWords(2, { kind: 'off', sign, begin });
  assert.deepEqual([sign('high'), sign('low'), sign('rise'), sign('rise', 'high'), m.signWords(4, { kind: 'off', sign: 'fall' })], ['Go lower', 'Go higher', 'Let it rise', 'Start lower', 'Let it fall']);
  const say = (tone, sign, begin) => m.toneAdvice(tone, { kind: 'off', sign, begin });
  assert.equal(say(5, 'rise', 'high'), 'Start lower, then let it rise a little.');
  assert.equal(say(2, 'rise', 'high'), 'Start lower, then let it rise.');
  // The words beside a syllable and the sentence above never say two different things.
  for (const tone of [1, 2, 3, 4, 5, 6]) for (const s of ['high', 'low', 'rise', 'fall', 'level']) for (const b of [undefined, 'high', 'low']) { const v = { kind: 'off', sign: s, begin: b }, short = m.signWords(tone, v).replace('Keep level', 'Keep it level'); assert.ok(m.toneAdvice(tone, v).startsWith(short), `${tone} ${s} ${b}: ${short} / ${m.toneAdvice(tone, v)}`); }
  assert.equal(say(1, 'low'), 'Go higher, and stay up there.');
  assert.equal(say(6, 'high'), 'Go lower, and keep it level.');
  for (const t of [1, 2, 3, 4, 5, 6]) for (const g of ['high', 'low', 'rise', 'fall', 'level']) for (const b of ['high', 'low', undefined]) assert.match(say(t, g, b), /^[A-Z].*\.$/);
});

const clear = { missing: false, tone: { kind: 'clear' }, sound: { kind: 'clear' } }, tone = (by, sign = 'low') => ({ ...clear, tone: { kind: 'off', sign, by } }), sound = { ...clear, sound: { kind: 'off', part: 'end', missing: true } };
test('one thing to do at a time: the sounds first, then the tone that was furthest off, then a pause', () => {
  const all = ['hou2', 'hou2', 'sik6'], next = (v, stops = []) => { const n = m.nextStep(all, v, stops); return [n.kind, n.i, n.before + (n.i === undefined ? '' : m.whichOne(all, n.i)) + n.after]; };
  assert.deepEqual(next([tone(2), tone(5), clear]), ['tone', 1, 'The sounds are clear. Now the tone of the second hou2.']);
  assert.deepEqual(next([tone(2), clear, sound]), ['sound', 2, 'First, the end of sik6.']);
  assert.deepEqual(next([clear, clear, sound]), ['sound', 2, 'The tones are clear. Now the end of sik6.']);
  assert.deepEqual(next([clear, { ...clear, missing: true }, sound]), ['missing', 1, 'We didn’t hear the second hou2.']);
  assert.deepEqual(next([clear, clear, clear], [1]), ['pause', 2, 'You paused before sik6. Try it in one go.']);
  assert.deepEqual(next([clear, clear, { ...clear, tone: { kind: 'unsure' } }]), ['unsure', 2, 'We couldn’t hear the tone of sik6 well. Say it once more.']);
  assert.equal(next([clear, clear, clear])[0], 'good');
});
