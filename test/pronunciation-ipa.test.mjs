import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOUNDS, judge } from '../functions/pronunciation/rules.js';
import { AREA_IDS, cleanPractice, wordsOf } from '../functions/pronunciation/areas.js';
import { fromAzure, soundName } from '../functions/pronunciation/service.js';
import { SYMBOL, SOUND_SYMBOLS, cleanWritten, lineText, phrasesOf, soundsIn, soundsOf, typedLines } from '../functions/pronunciation/ipa.js';

const files = {};
const dictOf = text => Object.fromEntries(wordsOf(text).map(({ word }) => { const l = word[0]; files[l] ??= JSON.parse(readFileSync(`public/words/${l}.json`, 'utf8')); return [word, (files[l][word] ?? '').split(' ')[0]]; }));
const usual = (text, main) => phrasesOf({ text, dict: dictOf(text), main }).map(p => lineText(p.usual)).join(' | ');
/** 'leave=l iy>ih v' for each word; '|' is a pause, and '+0.1' a small gap before a word. */
const hear = (...words) => {
  let t = 0; const out = [], pauses = [];
  for (const w of words) {
    if (w === '|') { pauses.push({ after: out.length - 1, seconds: 0.5 }); t += 0.5; continue; }
    const [word, rest] = w.split('='), gap = word.startsWith('+') ? 0.08 : 0; t += gap; const start = t;
    const sounds = rest.split(' ').filter(Boolean).map(x => { const [pair, c] = x.split('@'), [e, h] = pair.includes('>') ? pair.split('>') : [pair, pair]; const s = { expected: e, heard: h, confidence: Number(c ?? 0.95), ...(c === '0.6' ? { close: true } : {}), start: t, end: t + 0.1 }; t += 0.1; return s; });
    out.push({ word: word.replace('+', ''), start, end: t, confidence: 0.95, sounds });
  }
  return { words: out, pauses, strongest: null };
};
const look = (a, main) => { const text = a.words.map(w => w.word).join(' '); return phrasesOf({ text, dict: dictOf(text), main, heard: soundsOf(a) }); };
const diffs = line => line.flatMap(w => w.segs.filter(s => s.diff).map(s => s.t));

test('every sound the service can name has one symbol of ours, and every symbol is one the picker has', () => {
  assert.deepEqual([...SOUNDS].filter(s => !SYMBOL[s]), []);
  const want = { iy: 'iː', ih: 'ɪ', uh: 'ʊ', uw: 'uː', eh: 'e', ax: 'ə', er: 'ɜː', ao: 'ɔː', ae: 'æ', ah: 'ʌ', aa: 'ɑː', ey: 'eɪ', ay: 'aɪ', oy: 'ɔɪ', ow: 'əʊ', aw: 'aʊ', p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'ɡ', f: 'f', v: 'v', th: 'θ', dh: 'ð', s: 's', z: 'z', sh: 'ʃ', zh: 'ʒ', ch: 'tʃ', jh: 'dʒ', m: 'm', n: 'n', ng: 'ŋ', l: 'l', r: 'r', w: 'w', y: 'j', h: 'h' };
  assert.deepEqual(SYMBOL, want);
  for (const s of SOUND_SYMBOLS) assert.deepEqual(soundsIn(s), [{ t: s }], s);
  for (const [theirs, ours] of [['hh', 'h'], ['axr', 'ə'], ['dx', 't'], ['AH0', 'ʌ'], ['el', 'l']]) assert.equal(SYMBOL[soundName(theirs)], ours, theirs);
  for (const s of ['ɒ', 'i', 'u', 'ɪə', 'eə', 'ʊə']) assert.ok(SOUND_SYMBOLS.includes(s), s); // British sounds the service has no name for
});
test('the usual line is connected speech', () => {
  assert.equal(usual('first ticket'), 'ˈfɜːs ˈtɪkɪt');
  assert.equal(usual('ten people'), 'ˈtem ˈpiːpəl');
  assert.equal(usual('leave early'), 'ˈliːv‿ˈɜːli');
  assert.equal(usual('better idea'), 'ˈbetər‿aɪˈdɪə');
  assert.equal(usual('see it'), 'ˈsiː‿ʲɪt'); assert.equal(usual('go out'), 'ˈɡəʊ‿ʷˈaʊt'); assert.equal(usual('the end'), 'ði‿ʲˈend');
  assert.equal(usual('a cup of tea'), 'ə ˈkʌp‿əv ˈtiː'); assert.equal(usual('ten cups'), 'ˈteŋ ˈkʌps'); assert.equal(usual('big glass'), 'ˈbɪɡ‿ˈɡlɑːs');
  assert.equal(usual('What is it for'), 'ˈwɒt‿ɪz‿ɪt fɔː'); // full at the end
  assert.equal(usual('They live near the station, but they leave early.'), 'ðeɪ ˈlɪv ˈnɪə ðə ˈsteɪʃən | bət ðeɪ ˈliːv‿ˈɜːli');
});
test('what was heard, in the phrases the learner made, with only the sound that differs picked out', () => {
  const [one, two] = look(hear('they=dh>d ey', 'live=l ih v', '|', 'but=b ah t', 'they=dh ey', 'leave=l iy>ih v', 'early=er l iy'));
  assert.equal(lineText(one.heard), 'deɪ ˈlɪv'); assert.deepEqual([diffs(one.usual), diffs(one.heard)], [['ð'], ['d']]);
  assert.equal(lineText(two.usual), 'bət ðeɪ ˈliːv‿ˈɜːli'); assert.equal(lineText(two.heard), 'bət ðeɪ ˈlɪv‿ˈɜːli'); assert.deepEqual([diffs(two.usual), diffs(two.heard)], [['iː'], ['ɪ']]);
  assert.ok(two.start > one.end && two.end > two.start);
});
test('two sounds as likely as each other are “Not sure”, and a word nobody could hear shows nothing', () => {
  const [p] = look(hear('leave=l iy>ih@0.6 v', 'early=er l iy'));
  assert.equal(lineText(p.heard), 'ˈl?v‿ˈɜːli'); assert.deepEqual([diffs(p.usual), p.heard[0].segs[1].ask], [[], true]);
  const bad = hear('leave=l@0.1 iy>ih@0.1 v@0.1', 'early=er l iy'); bad.words[0].confidence = 0.1;
  assert.ok(look(bad)[0].heard[0].unclear); assert.equal(lineText(look(bad)[0].heard), '… ˈɜːli');
  const gone = hear('leave=l iy v', 'early=er l iy'); gone.words[0] = { word: 'leave', missing: true, sounds: [] };
  assert.equal(lineText(look(gone)[0].heard), 'ˈɜːli');
});
test('a variety with no names for its sounds shows only the usual line, cut where the learner paused', () => {
  const said = fromAzure({ RecognitionStatus: 'Success', NBest: [{ Words: [{ Word: 'leave', Offset: 1e6, Duration: 4e6, AccuracyScore: 90, Phonemes: [{ Phoneme: '', Offset: 1e6, Duration: 1e6, AccuracyScore: 90 }] }, { Word: 'early', Offset: 5e6, Duration: 4e6, AccuracyScore: 90, Phonemes: [{ AccuracyScore: 80 }] }] }] });
  const [p] = phrasesOf({ text: 'leave early', dict: dictOf('leave early'), heard: soundsOf({ ...said, pauses: [] }) });
  assert.equal(p.heard, null); assert.equal(lineText(p.usual), 'ˈliːv‿ˈɜːli'); assert.ok(p.end > p.start);
});
// Each way of joining, and the same words kept apart.
const JOINS = {
  'first ticket': [['first=f er s t>', 'ticket=t ih k ax t'], ['+first=f er s t', '+ticket=t ih k ax t']],
  'ten people': [['ten=t eh n>m', 'people=p iy p ax l'], ['ten=t eh n', '+people=p iy p ax l']],
  'ten cups': [['ten=t eh n>ng', 'cups=k ah p s'], ['ten=t eh n', '+cups=k ah p s']],
  'leave early': [['leave=l iy v', 'early=er l iy'], ['leave=l iy v', '+early=er l iy']],
  'better idea': [['better=b eh t ax r', 'idea=ay d iy ax'], ['better=b eh t ax r>', '+idea=ay d iy ax']],
  'see animals': [['see=s iy', 'animals=>y ae n ax m ax l z'], ['see=s iy', '+animals=ae n ax m ax l z']],
  'go outside': [['go=g ow', 'outside=>w aw t s ay d'], ['go=g ow', '+outside=aw t s ay d']],
  'big glass': [['big=b ih g>', 'glass=g l ae s'], ['big=b ih g', '+glass=g l ae s']],
  'bus stop': [['bus=b ah s', 'stop=s> t aa p'], ['bus=b ah s', '+stop=s t aa p']],
  'good boy': [['good=g uh d>b', 'boy=b oy'], ['good=g uh d', '+boy=b oy']],
  'white bread': [['white=w ay t>p', 'bread=b r eh d'], ['white=w ay t', '+bread=b r eh d']],
  'this shop': [['this=dh ih s>sh', 'shop=sh aa p'], ['this=dh ih s', '+shop=sh aa p']],
  'miss shops': [['miss=m ih s>sh', 'shops=sh aa p s'], ['miss=m ih s', '+shops=sh aa p s']],
  'found you': [['found=f aw n d>jh', 'you=y> uw'], ['found=f aw n d', '+you=y uw']],
  'met you': [['met=m eh t>ch', 'you=y>ch uw>ax'], ['met=m eh t', '+you=y uw']],
  'asked for': [['asked=ae s k> t', 'for=f ao r'], ['asked=ae s k t', '+for=f ao r']],
  'tell him': [['tell=t eh l', 'him=hh>'.replace('hh>', 'h> ih m')], ['tell=t eh l', '+him=h ih m']],
};
const ALL = Object.fromEntries([...AREA_IDS, 'sounds'].map(a => [a, {}]));
test('no kind of join is ever a mistake or picked out, and neither is keeping the words apart', () => {
  for (const [text, both] of Object.entries(JOINS)) for (const [n, words] of both.entries()) {
    const a = hear(...words), v = judge(a, cleanPractice({ text, pairs: [], main: '' }), { proven: ALL }), [p] = look(a);
    assert.deepEqual(v.work, [], `${text} ${n}`); assert.deepEqual([diffs(p.usual), diffs(p.heard)], [[], []], `${text} ${n}: ${lineText(p.heard)}`);
  }
});
test('a join is shown as heard only when something shows it', () => {
  const at = (text, n) => lineText(look(hear(...JOINS[text][n]))[0].heard);
  assert.deepEqual([at('leave early', 0), at('leave early', 1)], ['ˈliːv‿ˈɜːli', 'ˈliːv ˈɜːli']);
  assert.deepEqual([at('first ticket', 0), at('first ticket', 1)], ['ˈfɜːs ˈtɪkɪt', 'ˈfɜːst ˈtɪkɪt']);
  assert.deepEqual([at('ten people', 0), at('ten people', 1)], ['ˈtem ˈpiːpəl', 'ˈten ˈpiːpəl']);
  assert.deepEqual([at('better idea', 0), at('better idea', 1)], ['ˈbetər‿aɪˈdɪə', 'ˈbetə aɪˈdɪə']);
  assert.deepEqual([at('see animals', 0), at('see animals', 1)], ['ˈsiː‿ʲˈænɪməlz', 'ˈsiː ˈænɪməlz']);
  assert.deepEqual([at('go outside', 0), at('big glass', 0), at('big glass', 1)], ['ˈɡəʊ‿ʷˈaʊtsaɪd', 'ˈbɪ‿ˈɡlɑːs', 'ˈbɪɡ ˈɡlɑːs']);
});
test('a sound that isn’t part of any join is still picked out', () => {
  const [p] = look(hear('plan=p l> ae n', 'bread=b r eh d'));
  assert.deepEqual([lineText(p.heard), diffs(p.usual)], ['ˈpæn ˈbred', ['l']]);
});
test('what the teacher writes is kept clean and set against the usual line', () => {
  const text = 'They live near the station, but they leave early.', phrases = phrasesOf({ text, dict: dictOf(text) });
  assert.equal(cleanWritten(' /deɪ lɪv/ <b>|</b> '), 'deɪ lɪv b|b'); assert.equal(cleanWritten('x'.repeat(900)).length, 600);
  const [a, b] = typedLines(phrases, 'deɪ ˈlɪv ˈnɪə ðə ˈsteɪʃən | bət ðeɪ ˈlɪv‿ˈɜːli'), d = l => l.flatMap(p => p.segs ?? []).filter(s => s.diff).map(s => s.t);
  assert.deepEqual([diffs(a.usual), d(a.heard), diffs(b.usual), d(b.heard)], [['ð'], ['d'], ['iː'], ['ɪ']]);
  const one = typedLines(phrases, 'ðeɪ lɪv nɪə ðə steɪʃən bət ðeɪ liːv ɜːli'); assert.equal(one.length, 1); assert.deepEqual([diffs(one[0].usual), d(one[0].heard)], [[], []]);
  const careful = typedLines(phrasesOf({ text: 'ten people', dict: dictOf('ten people') }), 'ten piːpəl'); assert.deepEqual(d(careful[0].heard), []);
});
