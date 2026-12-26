import test from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, AREA_IDS, CARDS, FIRST_LANGUAGES, areasFor, cardsFor, chosenWords, cleanPractice, kindOf, lengthPair, PROVEN_AREAS, SEVERAL } from '../functions/pronunciation/areas.js';
import { judge } from '../functions/pronunciation/rules.js';
import { checkWording, heardAs, partnerTips, templateFor, wordingInput } from '../functions/pronunciation/wording.js';
import { fromAzure, azureService, soundName, standIn, NotSetUp, speechService } from '../functions/pronunciation/service.js';
import { suggestForTeacher } from '../functions/pronunciation/suggest.js';
import { addTryForLearner } from '../functions/pronunciation/tries.js';
import { bars, measureWords, quality, readWav, toRate, wavOf } from '../functions/pronunciation/measure.js';

// Every sound a tenth of a second unless it says otherwise: 'l iy:0.2 v', and 'iy>ih' for one heard as another ('t>' for one not heard).
const ALL = Object.fromEntries(AREA_IDS.map(a => [a, { on: '2027-01-01' }]).concat([['sounds', {}]]));
const CARD = id => CARDS.find(c => c.id === id);
let clock = 0;
const W = (word, sounds, more = {}) => {
  const start = clock, list = sounds.split(' ').filter(Boolean).map(x => {
    const [what, long] = x.split(':'), [pair, sure] = what.split('@'), [expected, heard] = pair.includes('>') ? pair.split('>') : [pair, pair];
    const s = { expected, heard, confidence: sure ? Number(sure) : 0.95, start: clock, end: clock + Number(long ?? 0.1) }; clock = s.end; return s;
  });
  return { word, start, end: clock, confidence: 0.95, sounds: list, ...more };
};
const said = (...words) => { clock = 0; const list = words.map(w => (typeof w === 'function' ? w() : w)); return { words: list, pauses: [], strongest: null }; };
const P = (p = {}) => cleanPractice({ ...CARDS[0], ...p });
const go = (a, p = P(), o = {}) => judge(a, p, { proven: ALL, ...o });

const early = () => W('early', 'er l iy'), station = () => W('station', 's t ey sh ax n'), they = () => W('they', 'dh ey');
const short = said(they, () => W('live', 'l ih:0.1 v'), station, () => W('but', 'b ah t'), they, () => W('leave', 'l iy>ih:0.1 v'), early);
const good = said(they, () => W('live', 'l ih:0.1 v'), station, () => W('but', 'b ah t'), they, () => W('leave', 'l iy:0.18 v'), early);

test('a long vowel said too short is the one thing to work on, with the word it sounded like', () => {
  const v = go(short);
  assert.equal(v.work.length, 1);
  assert.deepEqual([v.work[0].area, v.work[0].kind, v.work[0].words, v.work[0].partner, v.work[0].unsure], ['vowels', 'too-short', ['leave'], 'live', false]);
  assert.deepEqual(v.clear.words, ['live', 'station']);
  assert.equal(templateFor(v.work[0]), '“Leave” sounded like “live”. Pull your lips wide, like a small smile, and hold the sound for longer: leeeave.');
  assert.equal(heardAs('They live near the station, but they leave early.', v.work), 'They live near the station, but they live early.');
});
test('nothing is found when it was right', () => { const v = go(good); assert.deepEqual(v.work, []); assert.deepEqual(v.unsure, []); });
test('a vowel with another colour and the right length is left alone', () => {
  const v = go(said(they, () => W('live', 'l ih:0.1 v'), () => W('leave', 'l iy>ih:0.18 v'), early));
  assert.deepEqual(v.work, []);
  assert.ok(v.alone.some(a => a.kind === 'vowel-colour' && a.word === 'leave'));
});
test('a short vowel said long is only a comment against its own partner', () => {
  const v = go(said(they, () => W('live', 'l ih>iy:0.2 v'), () => W('leave', 'l iy:0.2 v'), early));
  assert.deepEqual([v.work[0].kind, v.work[0].words], ['too-long', ['live']]);
  const alone = go(said(() => W('big', 'b ih>iy:0.2 g'), () => W('cat', 'k ae t')), P({ pairs: [], text: 'big cat' }));
  assert.ok(alone.work.every(p => p.unsure));
});
test('the shorter vowel before p t k f s is not a mistake', () => {
  // seat is short in time, because of the t: against sit it is long enough.
  const p = P({ text: 'sit on the seat' }), v = go(said(() => W('sit', 's ih:0.07 t'), () => W('on', 'aa n'), () => W('the', 'dh ax'), () => W('seat', 's iy:0.13 t')), p);
  assert.deepEqual(v.work, []);
});
test('bag said like back: the vowel is what to work on', () => {
  const p = P({ pairs: [['bag', 'back']], text: 'my bag is at the back door' });
  const v = go(said(() => W('bag', 'b ae:0.1 g>k'), () => W('back', 'b ae:0.1 k'), () => W('door', 'd ao')), p);
  assert.deepEqual([v.work[0].kind, v.work[0].words, v.work[0].partner], ['too-short', ['bag'], 'back']);
  const fine = go(said(() => W('bag', 'b ae:0.17 g>k'), () => W('back', 'b ae:0.1 k'), () => W('door', 'd ao')), p);
  assert.deepEqual(fine.work, []);
  assert.ok(fine.alone.some(a => a.kind === 'final-voice'));
});

const NEVER = {
  'th said as t f s d z': [() => W('three', 'th>t r iy:0.2'), () => W('think', 'th>f ih ng k'), () => W('month', 'm ah n th>s'), () => W('brother', 'b r ah dh>d ax'), () => W('breathe', 'b r iy:0.2 dh>z')],
  'any r': [() => W('red', 'r>w eh d'), () => W('car', 'k aa:0.2 r>'), () => W('right', 'r>ax ay:0.2 t'), () => W('very', 'v eh r>d iy')],
  'dark l': [() => W('milk', 'm ih l>w k'), () => W('people', 'p iy:0.2 p l>uh')],
  'weak forms and schwa': [() => W('to', 't ax>uw'), () => W('and', 'ae>ax n d>'), () => W('about', 'ax>ah b aw:0.2 t'), () => W('of', 'ah v>f'), () => W('her', 'h> er')],
  'an added little vowel': [() => W('stop', '>eh s t aa p'), () => W('school', 's >ih k uw:0.2 l')],
  'the middle sound of three': [() => W('asked', 'ae s k> t'), () => W('months', 'm ah n th> s')],
  'a t between vowels': [() => W('water', 'w ao:0.2 t>d ax')],
  'p t k after s': [() => W('spin', 's p>b ih n')],
  'other vowel colours': [() => W('cat', 'k ae>eh t'), () => W('bed', 'b eh>ae d')],
};
for (const [name, words] of Object.entries(NEVER)) test('never corrected: ' + name, () => {
  for (const w of words) for (const kind of ['general', 'areas', 'mark']) {
    const a = said(w, () => W('sun', 's ah n'), () => W('dog', 'd aa g')), word = a.words[0].word;
    const v = go(a, P({ pairs: [[word, 'other']], text: `${word} sun dog` }), { kind, areas: AREA_IDS.slice(0, 3) });
    assert.deepEqual(v.work, [], word + ' ' + kind);
    assert.ok(!v.words.some(x => x.word === word && x.ok === false), word);
  }
});

test('p t k at the start: said without the puff of air', () => {
  const p = cleanPractice(CARD('start')), v = go(said(() => W('coat', 'k>g ow:0.2 t'), () => W('town', 't aw:0.2 n'), () => W('packed', 'p ae k t'), () => W('pear', 'p>b eh r')), p);
  assert.deepEqual([v.work[0].area, v.work[0].kind], ['start', 'no-puff']);
  assert.deepEqual(v.work[0].words, ['coat', 'pear']);
  assert.match(templateFor(v.work[0]), /“Coat” sounded like “goat”.*Do the same in “pear”\./);
});
test('b and v, and l and r', () => {
  const v = go(said(() => W('very', 'v>b eh r iy:0.2'), () => W('big', 'b ih g')), cleanPractice(CARD('bv')));
  assert.deepEqual([v.work[0].area, v.work[0].partner], ['bv', 'berry']);
  const l = go(said(() => W('light', 'l>r ay:0.2 t'), () => W('dog', 'd aa g')), P({ pairs: [], text: 'light dog' }));
  assert.deepEqual([l.work[0].area, l.work[0].words], ['sounds', ['light']]); // l said as r is another word; r itself is never corrected
  const r = go(said(() => W('right', 'r>l ay:0.2 t'), () => W('dog', 'd aa g')), P({ pairs: [], text: 'right dog' }));
  assert.equal(r.work[0].area, 'sounds');
});
test('a sound missing from the start of a group is serious, and comes first', () => {
  const v = go(said(() => W('plan', 'p l> ae n'), () => W('very', 'v>b eh r iy:0.2'), () => W('coat', 'k>g ow:0.2 t')), P({ pairs: [], text: 'plan very coat' }));
  assert.equal(v.work[0].kind, 'missing-start');
  assert.equal(v.work.length, 2);
  assert.equal(v.more.length, 1);
});
test('never more than one clear thing and two to work on', () => {
  const v = go(said(() => W('plan', 'p l> ae n'), () => W('best', 'b>v eh s t'), () => W('pack', 'p>b ae k'), () => W('leave', 'l iy>ih:0.08 v'), () => W('live', 'l ih:0.08 v'), () => W('dog', 'd aa:0.2 g')), P());
  assert.ok(v.work.length <= 2); assert.ok(v.clear.words.length <= 2);
});
test('the word that matters', () => {
  const p = cleanPractice(CARD('main')), a = said(() => W('no', 'n ow'), () => W('I', 'ay'), () => W('said', 's eh d'), () => W('two', 't uw:0.2'), () => W('tickets', 't ih k ax t s'));
  assert.deepEqual(go({ ...a, strongest: { index: 4, confidence: 0.9 } }, p).work.map(x => [x.kind, x.words[0], x.other]), [['other-word', 'two', 'tickets']]);
  const right = go({ ...a, strongest: { index: 3, confidence: 0.9 } }, p);
  assert.deepEqual([right.work, right.clear.kind], [[], 'main']);
  assert.equal(templateFor(right.clear), 'You made “two” stand out, so the meaning was clear.');
  assert.deepEqual(go({ ...a, strongest: { index: 4, confidence: 0.9 } }, P({ pairs: [], text: p.text })).work, []); // no word was chosen: nothing is said about it
});
test('stress in long words, by length and strength together', () => {
  const p = cleanPractice(CARD('stress')), syl = (...l) => { let t = 0; return l.map(([d, loudness]) => ({ start: t, end: (t += d), loudness })); };
  const word = list => said(() => W('photography', 'f ax t aa g r ax f iy', { syllables: list }), () => W('hobby', 'h aa b iy'));
  assert.deepEqual(go(word(syl([0.1, 0.8], [0.2, 1.4], [0.1, 0.8], [0.12, 0.7])), p).work, []);
  const v = go(word(syl([0.22, 1.5], [0.1, 0.8], [0.1, 0.8], [0.12, 0.7])), p);
  assert.deepEqual([v.work[0].area, v.work[0].part, v.work[0].heardPart], ['stress', 1, 0]);
  assert.equal(templateFor(v.work[0]), 'The strong part of “photography” is the second part. Say that part louder and longer.');
});

test('not sure goes to the teacher, very unsure says nothing', () => {
  const at = n => go(said(() => W('very', `v>b@${n} eh r iy:0.2`), () => W('big', 'b ih g')), cleanPractice(CARD('bv')));
  assert.equal(at(0.9).work[0].unsure, false);
  assert.equal(at(0.6).work[0].unsure, true); assert.equal(at(0.6).unsure[0].word, 'very');
  assert.deepEqual(at(0.4).work, []);
});
test('an area that isn’t proven is always for the teacher to listen to', () => {
  assert.deepEqual(PROVEN_AREAS, {});
  const v = judge(short, P());
  assert.deepEqual([v.work[0].unsure, v.work[0].unproven], [true, true]);
  assert.equal(judge(short, P(), { kind: 'mark' }).words.find(w => w.word === 'leave').ok, null);
});
test('t and d between consonants are left alone, also from one word to the next', () => {
  const words = { first: 'f er s t>', asked: 'ae s k t>', cold: 'k ow l d>' };
  for (const [w, next] of [['first', () => W('ticket', 't ih k ax t')], ['asked', () => W('for', 'f ao')], ['cold', () => W('milk', 'm ih l k')]]) {
    const v = go(said(() => W(w, words[w]), next, () => W('sun', 's ah n')), P({ pairs: [[w, 'other']], text: `${w} sun` }));
    assert.deepEqual(v.work, [], w); assert.ok(v.alone.some(a => a.word === w), w);
  }
});
test('the end of a word: heard before a vowel, and joined to the next word before a consonant', () => {
  const p = cleanPractice(CARD('ends')), about = () => W('about', 'ax b aw t');
  const v = go(said(() => W('asked', 'ae s k t>'), about, () => W('months', 'm ah n th s>'), () => W('ago', 'ax g ow')), p);
  assert.deepEqual([v.work[0].area, v.work[0].kind, v.work[0].words], ['ends', 'missing-end', ['asked', 'months']]);
  assert.match(templateFor(v.work[0]), /The end of “asked” wasn’t there\./);
  assert.deepEqual(go(said(() => W('big', 'b ih g>'), () => W('glass', 'g l ae s'), () => W('that', 'dh ae t>'), () => W('book', 'b uh k')), P({ pairs: [], text: 'big glass that book' })).work, []);
  const last = go(said(() => W('my', 'm ay'), () => W('seat', 's iy:0.15 t>')), P({ pairs: [], text: 'my seat' }));
  assert.deepEqual([last.work[0].area, last.work[0].unsure], ['ends', true]); // a t with no sound let out, before a pause: only an ear can tell
  const s = go(said(() => W('my', 'm ay'), () => W('house', 'h aw s>')), P({ pairs: [], text: 'my house' }));
  assert.equal(s.work[0].unsure, false);
  for (const l of ['Vietnamese', 'Thai', 'Chinese']) assert.equal(areasFor(l)[0].id, 'ends');
});
test('seat is never too short against leave', () => {
  const p = P({ pairs: [['sit', 'seat'], ['live', 'leave']], text: 'leave your seat' });
  for (const heard of ['iy', 'iy>ih']) {
    const v = go(said(() => W('leave', 'l iy:0.22 v'), () => W('your', 'y ao'), () => W('seat', `s ${heard}:0.12 t`), () => W('now', 'n aw')), p);
    assert.ok(v.work.every(w => w.unsure), heard); // with nothing in the same place to compare with, only the teacher can say
  }
  const both = go(said(() => W('leave', 'l iy:0.22 v'), () => W('sit', 's ih:0.07 t'), () => W('seat', 's iy>ih:0.16 t')), P({ pairs: [['sit', 'seat']], text: 'leave sit seat' }));
  assert.deepEqual(both.work, []);
});
test('vowel advice has something to do with the mouth, and with the length', () => {
  for (const [kind, sound] of [['too-short', 'iy'], ['too-short', 'uw'], ['too-long', 'ih'], ['too-long', 'uh']]) assert.match(templateFor({ kind, sound, words: ['leave'] }), /(lips|mouth).*(longer|shorter)/i);
  assert.doesNotMatch(templateFor({ kind: 'too-short', sound: 'iy', words: ['leave'], partner: 'live' }), /same way/);
});
test('a partner’s tip works both ways round', () => {
  assert.deepEqual(lengthPair('leave', 'Live'), { short: 'live', long: 'leave', sound: 'iy' }); assert.equal(lengthPair('boat', 'vote'), null);
  const [longer, shorter] = partnerTips(lengthPair('live', 'leave'));
  assert.match(longer, /^You said “leave”, but they heard “live”\?.*longer/); assert.match(shorter, /^You said “live”, but they heard “leave”\?.*shorter/);
});
test('repeats, blocks and stretched sounds are never mistakes', () => {
  const p = P({ pairs: [['live', 'leave']], text: 'leave the boat' });
  const held = go(said(() => W('leave', 'l:0.8 iy>ih:0.1 v'), () => W('boat', 'b>v:0.7 ow:0.2 t'), () => W('dog', 'd aa g')), p);
  assert.deepEqual(held.work, []); assert.ok(held.alone.some(a => a.kind === 'held')); assert.equal(go(said(() => W('leave', 'l iy:0.9 v'), () => W('live', 'l ih v')), P(), { kind: 'mark' }).words.find(w => w.word === 'leave').ok, null);
  const again = go(said(() => W('boat', 'b>v ow:0.2 t', { repeated: true }), () => W('dog', 'd aa g')), P({ pairs: [['boat', 'vote']], text: 'boat dog' }), { kind: 'mark' });
  assert.deepEqual([again.work, again.words[0].ok], [[], null]);
  const main = cleanPractice(CARD('main')), a = said(() => W('no', 'n:0.9 ow'), () => W('I', 'ay'), () => W('two', 't uw:0.2'), () => W('three', 'th r iy'));
  assert.deepEqual(go({ ...a, strongest: { index: 0, confidence: 0.95 } }, main).work, []);
  const stopped = said(() => W('very', 'v eh r iy:0.2')); clock += 3; stopped.words.push(W('big', 'b ih g')); stopped.pauses = [{ after: 0, seconds: 3 }];
  assert.deepEqual(go(stopped, cleanPractice(CARD('bv'))).work, []);
  const said2 = fromAzure({ RecognitionStatus: 'Success', NBest: [{ Words: [{ Word: 'b', ErrorType: 'Insertion' }, { Word: 'boat', Offset: 0, Duration: 1e6, Phonemes: [] }, { Word: 'is', Offset: 2e6, Duration: 1e6, Phonemes: [] }] }] });
  assert.deepEqual(said2.words.map(w => !!w.repeated), [true, false]);
});
test('several first languages keep the usual order', () => { assert.equal(SEVERAL, 'Several languages'); assert.deepEqual(cardsFor(SEVERAL).map(c => c.id), AREA_IDS); });
test('certain areas: only those', () => {
  const a = said(() => W('plan', 'p l> ae n'), () => W('very', 'v>b eh r iy:0.2'));
  assert.deepEqual(go(a, P({ pairs: [], text: 'plan very' }), { kind: 'areas', areas: ['bv'] }).work.map(w => w.area), ['bv']);
});
test('a mark counts the chosen words and nothing else', () => {
  const v = go(said(they, () => W('live', 'l ih:0.1 v'), () => W('leave', 'l iy>ih:0.1 v'), () => W('early', 'er>eh l iy'), () => W('vest', 'v>b eh s t')), P({ text: 'they live leave early vest', pairs: [['live', 'leave']] }), { kind: 'mark' });
  assert.deepEqual(v.words.map(w => [w.word, w.ok]), [['live', true], ['leave', false]]);
  assert.ok(v.work.every(w => w.words[0] === 'leave'));
});
test('an empty or a strange result says nothing', () => { for (const a of [null, { words: [] }, said(() => W('live', ''))]) assert.deepEqual(go(a).work, []); });

test('first languages: only areas there are, and only as an order', () => {
  for (const [l, ids] of Object.entries(FIRST_LANGUAGES)) { assert.ok(ids.length && ids.every(i => AREA_IDS.includes(i)), l); assert.equal(areasFor(l).length, AREAS.length); }
  assert.deepEqual(areasFor('Spanish').slice(0, 3).map(a => a.id), ['vowels', 'start', 'bv']);
  assert.deepEqual(areasFor('Several languages'), AREAS); assert.deepEqual(areasFor('Klingon'), AREAS);
  assert.equal(cardsFor('Japanese')[0].id, 'bv');
});
test('the starting practices hold together', () => {
  for (const c of CARDS) { const p = cleanPractice(c); assert.ok(chosenWords(p).length, c.id); assert.ok(p.questions.length && p.talk); if (c.main) assert.equal(p.main, c.main); assert.deepEqual(p.stress, c.stress); }
  assert.deepEqual(cleanPractice({ pairs: [{ a: 'a', b: 'b' }], text: 'x' }).pairs, [['a', 'b']]);
});

test('wording: what is asked, and what is refused', () => {
  const [p] = go(short).work, text = 'They live near the station, but they leave early.', give = t => checkWording({ points: [{ id: p.id, text: t }] }, [p], text)[0];
  assert.equal(wordingInput('A2', [p]).points[0].text, templateFor(p));
  assert.equal(give('“Leave” sounded like “live”. Pull your lips wide and hold the sound for longer.').own, false);
  for (const bad of ['', 'Hold the sound for longer.', '“Leave” sounded like “live”. Your accent is strong.', '“Leave” sounded like “live”. Say “early” too.', '“Leave” sounded like “live”. The station was good too.',
    '“Leave” sounded like “live”. Great!', '“Leave” sounded like “live”. Put your tongue down.', '“Leave” sounded like “live”. That was a mistake.', '“Leave” sounded like “live”. A native speaker holds it.', '“Leave” sounded like “live”. ' + 'Hold the sound. '.repeat(20)])
    { const r = give(bad); assert.equal(r.own, true, bad); assert.equal(r.text, templateFor(p)); }
  assert.deepEqual(checkWording({ points: [{ id: 'new', text: 'Another point.' }] }, [p], text).map(x => x.id), [p.id]);
  assert.equal(checkWording(null, [p], text)[0].own, true);
});
test('our own words never say what feedback is never about', () => {
  for (const kind of ['too-short', 'too-long', 'no-puff', 'missing-start', 'missing-end', 'missing', 'vowel-missing', 'word-missing', 'other-sound', 'other-word', 'other-part', 'new'])
    for (const partner of ['', 'live']) {
      const p = { id: 'x', kind, words: ['leave', 'seat'], partner, sound: 'v', heard: 'b', other: 'early', part: 1 }, t = templateFor(p);
      assert.doesNotMatch(t, /accent|native|undefined|!|schwa|weak/i);
      assert.deepEqual(checkWording({ points: [{ id: 'x', text: t }] }, [p]), [{ id: 'x', text: t, own: false }]);
    }
});

// Recordings made here: a hum with a loudness for each stretch.
const RATE = 16000;
const sound = (...parts) => { const n = parts.reduce((s, [d]) => s + Math.round(d * RATE), 0), out = new Float32Array(n); let i = 0; for (const [d, v] of parts) for (let k = 0; k < Math.round(d * RATE); k++, i++) out[i] = v * Math.sin(i * 0.12) + 0.0004 * Math.sin(i * 1.7); return out; };
test('a recording that can’t be heard well says so', () => {
  const is = (...p) => quality(sound(...p), RATE, 8).problem;
  assert.equal(is([0.3, 0], [2, 0.3], [0.3, 0]), '');
  assert.equal(is([0.3, 0], [2, 0.005], [0.3, 0]), 'quiet');
  assert.equal(is([2.6, 0]), 'empty');
  assert.equal(is([0.3, 0.12], [2, 0.3], [0.3, 0.12]), 'noisy');
  assert.equal(is([2, 0.3], [0.4, 0]), 'cut'); assert.equal(is([0.4, 0], [2, 0.3]), 'cut');
  assert.equal(is([0.5, 0], [0.3, 0.3], [0.5, 0]), 'short');
});
test('a WAV file comes back as it was, at another rate too', () => {
  const s = sound([0.5, 0.4]), r = readWav(wavOf(s)); assert.equal(r.rate, RATE); assert.equal(r.samples.length, s.length); assert.ok(Math.abs(r.samples[500] - s[500]) < 1e-3);
  assert.equal(toRate(new Float32Array(48000), 48000).length, 16000);
  assert.throws(() => readWav(new Uint8Array(60)));
  assert.deepEqual(bars(sound([0.5, 0.1], [0.5, 0.4]), 2), [0.25, 1]);
});
test('which word stands out, against the learner’s own other words', () => {
  const s = sound([0.3, 0.2], [0.05, 0], [0.3, 0.2], [0.05, 0], [0.45, 0.5], [0.3, 0], [0.3, 0.2]), w = (word, start, end) => ({ word, start, end, confidence: 1, sounds: ['a', 'b', 'c'].map(expected => ({ expected })) });
  const m = measureWords({ words: [w('one', 0, 0.3), w('two', 0.35, 0.65), w('three', 0.7, 1.15), w('four', 1.45, 1.75)] }, s, RATE);
  assert.equal(m.strongest.index, 2); assert.ok(m.strongest.confidence > 0.8); assert.deepEqual(m.pauses.map(p => p.after), [2]);
});

const azure = { RecognitionStatus: 'Success', NBest: [{ Words: [
  { Word: 'leave', Offset: 1e6, Duration: 3e6, AccuracyScore: 60, ErrorType: 'Mispronunciation', Phonemes: [
    { Phoneme: 'l', Offset: 1e6, Duration: 1e6, AccuracyScore: 95 },
    { Phoneme: 'iy', Offset: 2e6, Duration: 1e6, PronunciationAssessment: { AccuracyScore: 20, NBestPhonemes: [{ Phoneme: 'ih', Score: 100 }, { Phoneme: 'iy', Score: 15 }] } },
    { Phoneme: 'v', Offset: 3e6, Duration: 1e6, AccuracyScore: 40, NBestPhonemes: [{ Phoneme: 'v', Score: 70 }] }] },
  { Word: 'um', ErrorType: 'Insertion', Offset: 4e6, Duration: 1e6 }, { Word: 'early', ErrorType: 'Omission' }] }] };
test('the speech service’s reply in our own form', () => {
  const [w, gone] = fromAzure(azure).words;
  assert.deepEqual(w.sounds.map(s => [s.expected, s.heard]), [['l', 'l'], ['iy', 'ih'], ['v', 'v']]);
  assert.ok(w.sounds[1].confidence > 0.8); assert.deepEqual([w.start, w.sounds[1].start, w.sounds[1].end], [0.1, 0.2, 0.3]);
  assert.deepEqual([gone.word, gone.missing], ['early', true]);
  assert.equal(fromAzure({ RecognitionStatus: 'NoMatch' }), null); assert.equal(soundName('hh'), 'h'); assert.equal(soundName('zz'), '');
});
test('the service is asked once, with the sentence, and nothing else about the learner', async () => {
  const asked = [], s = azureService({ key: 'k', region: 'northeurope', fetchImpl: async (url, o) => { asked.push({ url, ...o }); return { ok: true, json: async () => azure }; } });
  const out = await s.assess({ audio: wavOf(sound([1, 0.3])), text: 'leave early' });
  assert.equal(asked.length, 1); assert.match(asked[0].url, /^https:\/\/northeurope\.stt\.speech\.microsoft\.com\//);
  assert.equal(JSON.parse(Buffer.from(asked[0].headers['Pronunciation-Assessment'], 'base64')).ReferenceText, 'leave early');
  assert.deepEqual([out.service, out.seconds], ['azure', 1]);
  assert.throws(() => azureService({}), NotSetUp); assert.throws(() => azureService({ key: 'k', region: 'evil.com/x' }), NotSetUp);
  await assert.rejects(speechService({ read: async () => { throw Object.assign(Error('no'), { details: { credentialStatus: 'missing' } }); } }), NotSetUp);
  assert.equal((await standIn({ hi: { words: [] } }).assess({ text: 'hi' })).service, 'stand-in');
});

// The server's side, on a small database in memory.
function store(rows) {
  const at = (o, path) => path.split('.').reduce((x, k) => x?.[k], o), clone = x => structuredClone(x);
  const merge = (a, b) => { for (const [k, v] of Object.entries(b)) if (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype) a[k] = merge(a[k] && typeof a[k] === 'object' ? a[k] : {}, v); else a[k] = v; return a; };
  const snap = path => ({ exists: path in rows, get: k => at(rows[path], k), data: () => clone(rows[path]) });
  const ref = path => ({ path, id: path.split('/').at(-1), get: async () => snap(path), set: async (v, o) => { rows[path] = o?.merge ? merge(rows[path] ?? {}, v) : v; }, collection: name => ({ doc: id => ref(`${path}/${name}/${id}`), where: (k, _, v) => ({ get: async () => ({ docs: Object.keys(rows).filter(p => p.startsWith(`${path}/${name}/`) && at(rows[p], k) === v).map(p => ({ ...snap(p), id: p.split('/').at(-1) })) }) }) }) });
  return { doc: ref, batch: () => { const jobs = []; return { set: (r, v, o) => jobs.push(() => r.set(v, o)), commit: () => Promise.all(jobs.map(j => j())) }; }, runTransaction: work => work({ get: async r => r.get(), set: (r, v, o) => r.set(v, o), update: (r, v) => { for (const [k, x] of Object.entries(v)) { const parts = k.split('.'), last = parts.pop(); let o = rows[r.path]; for (const p of parts) o = o[p] ??= {}; o[last] = x; } } }) };
}
const TEXT = 'They live near the station, but they leave early.';
function world(voice = sound([0.3, 0], [2.4, 0.3], [0.3, 0]), kind = 'general') {
  const node = { type: 'pronunciation', attrs: { id: 'p1', pairs: [{ a: 'live', b: 'leave' }], text: TEXT, feedback: { kind } } }, wav = Buffer.from(wavOf(voice));
  const file = id => ({ [`classes/c/files/${id}`]: { owner: 'mia', type: 'audio/wav', name: 'a.wav', size: wav.length, parts: 1 }, [`classes/c/files/${id}_p0`]: { owner: 'mia', data: wav.toString('base64') } });
  return { 'classes/c': { teacherId: 'ana', coTeachers: { ben: { role: 'co' }, eve: { role: 'viewer' } } }, 'classes/c/members/mia': { learnerId: 'l1' }, 'admin/pronunciation': { on: true },
    'classes/c/items/i': { type: 'lesson' }, 'classes/c/items/i/tasks/t': { content: { type: 'doc', content: [node] } }, ...file('f1'), ...file('f2'),
    'classes/c/answers/t_mia': { learnerUid: 'mia', learnerId: 'l1', itemId: 'i', taskId: 't', checked: true, responses: { p1: { files: [{ id: 'f1' }] } } } };
}
const teacher = { uid: 'ana', token: {} }, mia = { uid: 'mia', token: {} }, ask = { classId: 'c', taskId: 't', learnerUid: 'mia', nodeId: 'p1', fileId: 'f1' };
const run = async (rows, auth, data, service = standIn(() => ({ words: short.words }))) => { let paid = 0; const r = await suggestForTeacher(store(rows), auth, data, { service: async () => service, charge: async () => { paid += 1; }, context: async () => ({}) }); return { r, paid }; };
test('a suggestion waits for the teacher, is charged once, and is never put on the learner’s answer', async () => {
  for (const kind of ['general', 'mark']) {
    const rows = world(undefined, kind), before = structuredClone(rows['classes/c/answers/t_mia']), { r, paid } = await run(rows, teacher, ask);
    assert.equal(paid, 1); assert.equal(r.status, 'ready'); assert.deepEqual(r.work.map(w => [w.words[0], w.unsure]), [['leave', true]]); assert.ok(!('score' in r)); assert.ok(r.clear?.unproven ?? true);
    assert.ok(r.words.length && r.words.every(w => w.ok === null)); // nothing is proven yet: the teacher decides every word of a mark
    assert.ok(r.sounds.words.length); assert.equal(rows['classes/c/sayChecks/t_mia_p1'].tries.f1.status, 'ready'); assert.deepEqual(rows['classes/c/answers/t_mia'], before);
    // It waits in the same place as writing and conversations, and nobody is told: the teacher asked for it.
    const held = rows['classes/c/feedbackChecks/say_t_mia_p1']; assert.deepEqual([held.kind, held.taskKey, held.link, held.uid, held.state, held.draft], ['say', 'say_t_p1', '/pronunciation/check/c/i/t/p1', 'mia', 'waiting', { file: 'f1' }]);
    assert.ok(!Object.keys(rows).some(p => p.includes('/notices/')));
    assert.equal((await run(rows, teacher, ask)).paid, 0);
  }
});
test('only the class’s teachers can ask, only when it is on, and only for a recording that was sent', async () => {
  for (const auth of [mia, { uid: 'eve', token: {} }, { uid: 'someone', token: {} }]) for (const more of [{}, { action: 'heard', written: 'deɪ' }]) await assert.rejects(run(world(), auth, { ...ask, ...more }), { code: 'permission-denied' });
  await assert.rejects(run(world(), null, ask), { code: 'unauthenticated' });
  const off = world(); off['admin/pronunciation'].on = false;
  await assert.rejects(run(off, teacher, ask), { code: 'failed-precondition' }); assert.deepEqual((await run(off, teacher, { action: 'status' })).r, { on: false, ready: false });
  await assert.rejects(run(world(), teacher, { ...ask, fileId: 'f2' }), { code: 'not-found' });
  const suspended = world(); suspended['accounts/ana'] = { suspended: true };
  await assert.rejects(run(suspended, teacher, ask), { code: 'permission-denied' });
  await assert.rejects(suggestForTeacher(store(world()), teacher, ask, { service: async () => { throw new NotSetUp(); }, charge: async () => assert.fail(), context: async () => ({}) }), { code: 'failed-precondition' });
});
test('a teacher’s own symbols are kept with the suggestions, with AI off too, and never on the answer', async () => {
  const rows = world(), before = structuredClone(rows['classes/c/answers/t_mia']); rows['admin/pronunciation'].on = false;
  assert.deepEqual((await run(rows, teacher, { ...ask, action: 'heard', written: ' /deɪ ˈlɪv/ ' })).r, { written: 'deɪ ˈlɪv' });
  assert.equal(rows['classes/c/sayChecks/t_mia_p1'].written.f1, 'deɪ ˈlɪv'); assert.deepEqual(rows['classes/c/answers/t_mia'], before);
  await assert.rejects(run(rows, teacher, { ...ask, action: 'heard', fileId: 'f2', written: 'x' }), { code: 'not-found' });
});
test('a noisy or cut-off recording gets no comment, isn’t sent to the service and costs nothing', async () => {
  for (const [voice, poor] of [[sound([0.3, 0.12], [2.4, 0.3], [0.3, 0.12]), 'noisy'], [sound([2.4, 0.3], [0.3, 0]), 'cut']]) {
    const { r, paid } = await run(world(voice), teacher, ask, { assess: () => assert.fail('it was sent') });
    assert.deepEqual([r.poor, r.work, r.clear, paid], [poor, [], null, 0]);
  }
});
test('a learner records again without waiting, and after feedback when their teacher asks', async () => {
  const rows = world(), more = (fileId = 'f2', auth = mia) => addTryForLearner(store(rows), auth, { ...ask, fileId }, 5), answer = rows['classes/c/answers/t_mia'];
  assert.equal((await more()).saved, true); assert.deepEqual(answer.responses.p1.files.map(f => f.id), ['f1', 'f2']); assert.equal(answer.waiting, true); assert.equal(answer.corrections, undefined);
  await more(); assert.equal(answer.responses.p1.files.length, 2);
  answer.responses.p1.files = [{ id: 'f1' }]; answer.marks = { p1: { say: [{ file: 'f1' }] } };
  await assert.rejects(more(), { code: 'failed-precondition' });
  answer.corrections = { p1: { status: 'open', at: 1 } }; await more(); assert.equal(answer.corrections.p1.status, 'resubmitted');
  rows['classes/c/files/f3'] = { owner: 'other', type: 'audio/wav' }; rows['classes/c/files/f4'] = { owner: 'mia', type: 'audio/wav' };
  await assert.rejects(more('f3'), { code: 'permission-denied' }); await assert.rejects(more('f4', { uid: 'zed', token: {} }), { code: 'permission-denied' });
  rows['classes/c/items/i'].locked = true; await assert.rejects(more('f4'), { code: 'failed-precondition' });
  rows['classes/c/items/i'] = { type: 'exam' }; await assert.rejects(more('f4'), { code: 'failed-precondition' });
});
