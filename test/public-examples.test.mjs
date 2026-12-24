// The public site's teaching examples (SOW-011, 2.05): the pronunciation marks in the T1 picture, on the
// old homepage sentence and on the home page's, and the Learner A and Learner B sheets in the T3 picture. The pictures
// are made from test/public-shots-lesson.js (test/public-shots.mjs), so the data is what is checked.
// Pronunciation is standard southern British English, as in the Cambridge dictionary.
// Run: node --test test/public-examples.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAP_A, GAP_B, PHRASES, PRONUNCIATION } from './public-shots-lesson.js';
import { NOTES } from './home-shots-lesson.js';

const VOWEL = /^[iɪeɛæaɑɒɔoʊuʌəɜ]/;
const bare = (ipa) => ipa.replace(/[ˈˌ/]/g, '');
// A link runs a final consonant into a first vowel (good‿idea), or a vowel into a vowel (go‿out):
// either way the next word starts with a vowel sound.
const realLink = (left, right) => !!left && VOWEL.test(bare(right));

// ------------------------------------------------------------------ T1: In my opinion, it’s a good idea.

const SSBE = { in: 'ɪn', my: 'maɪ', opinion: 'əˈpɪnjən', 'it’s': 'ɪts', a: 'ə', good: 'ɡʊd', idea: 'aɪˈdɪə' };
const CONTENT_WORDS = ['opinion', 'good', 'idea'];

// The marked sentence as words, with each mark on the letters it covers.
function marked(paragraph) {
  let sentence = '';
  const runs = [], links = [];
  for (const n of paragraph.content) {
    if (n.type === 'plink') { links.push({ k: n.attrs.k, at: sentence.length }); sentence += ' '; continue; }
    runs.push({ from: sentence.length, to: sentence.length + n.text.length, text: n.text, marks: (n.marks ?? []).filter((m) => m.type !== 'fontStyle') });
    sentence += n.text;
  }
  const words = [...sentence.matchAll(/[A-Za-z’]+/g)].map((m) => ({ word: m[0].toLowerCase(), from: m.index, to: m.index + m[0].length }));
  const wordAt = (i) => words.find((w) => i >= w.from && i < w.to);
  const withMark = (type, test = () => true) => runs.filter((r) => r.marks.some((m) => m.type === type && test(m)));
  return { sentence, runs, links, words, wordAt, withMark };
}
const pron = PRONUNCIATION.content.content;
const line = marked(pron[2]);

test('T1 marks the first phrase of Task 1', () => {
  const [first] = PHRASES.content.content[0].content;
  const phrase = first.content[0].content.map((n) => (n.type === 'gap' ? n.attrs.answers[0] : n.text)).join('');
  assert.equal(line.sentence, phrase);
  assert.equal(line.sentence, 'In my opinion, it’s a good idea.');
});

test('T1: a stress dot over the stressed syllable of every content word, and nowhere else', () => {
  const stressed = line.withMark('sstress').map((r) => [line.wordAt(r.from).word, r.text]);
  assert.deepEqual(stressed, [['opinion', 'pin'], ['good', 'good'], ['idea', 'de']]);
  for (const w of line.words) assert.equal(stressed.filter(([s]) => s === w.word).length, CONTENT_WORDS.includes(w.word) ? 1 : 0, `${w.word} has the wrong number of stress dots`);
});

test('T1: the schwa only where the weak form has /ə/', () => {
  const schwas = line.withMark('speechSound', (m) => m.attrs.k === 'schwa').map((r) => [line.wordAt(r.from).word, r.text]);
  assert.deepEqual(schwas, [['a', 'a']]);
  for (const [word] of schwas) assert.match(SSBE[word], /ə/, `${word} has no /ə/`);
  assert.equal(line.withMark('speechSound', (m) => m.attrs.k !== 'schwa').length, 0, 'no other sound marks');
});

test('T1: linking only where a consonant runs into a vowel, never across the comma', () => {
  const links = line.links.map(({ k, at }) => [k, line.wordAt(at - 1).word, line.wordAt(at + 1).word]);
  assert.deepEqual(links, [['link', 'good', 'idea']]);
  for (const { at } of line.links) {
    const left = line.wordAt(at - 1), right = line.wordAt(at + 1);
    assert.ok(realLink(SSBE[left.word], SSBE[right.word]), `${left.word}‿${right.word} is not a real link`);
    assert.notEqual(line.sentence[at - 1], ',', 'a link across a pause');
  }
});

test('T1: a fall-rise over “opinion”, the end of the first thought group, and pauses only at punctuation', () => {
  const tone = line.withMark('inton');
  assert.equal(tone.map((r) => r.text).join(''), 'opinion');
  assert.deepEqual([...new Set(tone.flatMap((r) => r.marks.filter((m) => m.type === 'inton').map((m) => m.attrs.t)))], ['fallrise']);
  assert.equal(line.sentence[tone.at(-1).to], ',', 'the fall-rise ends where the thought group ends');
  for (const p of pron[2].content.filter((n) => n.type === 'plink' && ['pause', 'stop'].includes(n.attrs.k))) assert.fail(`a pause mark (${p.attrs.k}) in the sentence`);
});

test('T1: four kinds of mark, each named in the instruction', () => {
  const kinds = new Set(line.runs.flatMap((r) => r.marks.map((m) => m.type)));
  assert.deepEqual([...kinds].sort(), ['inton', 'speechSound', 'sstress']);
  const instruction = pron[1].content.map((n) => n.text).join('');
  assert.equal(instruction, 'Listen and repeat. Notice the stress, the intonation, the weak sound and the linking.');
});

test('T1: the IPA for “opinion” and “idea”', () => {
  const ipa = pron[3].content.filter((n) => n.type === 'ipa').map((n) => n.attrs.text);
  assert.deepEqual(ipa, [SSBE.opinion, SSBE.idea]);
  assert.deepEqual(ipa, ['əˈpɪnjən', 'aɪˈdɪə']);
});

// ------------------------------------------------------------------ the old homepage sentence

test('Good teaching is worth sharing: a real link, no schwa where there is none, stress in the IPA', () => {
  const src = readFileSync(new URL('../src/public/LanguageMoment.tsx', import.meta.url), 'utf8');
  const spoken = src.match(/<span className="sr-only">([^<]+)<\/span>/)[1];
  const block = src.match(/<span aria-hidden="true">([\s\S]*?)<\/span>\s*<\/p>/)[1];
  // The marked words as text: ⟦kind:letters⟧ for a sound mark, ‿ for a link.
  const text = block.replace(/\{sd\('(\w+)', '\w+', '([^']*)'\)\}/g, '⟦$1:$2⟧').replace(/<LinkMark k="(\w+)"[^>]*\/>/g, '‿').replace(/\s*\n\s*/g, '').replace(/\{' '\}/g, ' ').replace(/<[^>]+>/g, '');
  assert.equal(text.replace(/⟦\w+:([^⟧]*)⟧/g, '$1').replace(/‿/g, ' '), spoken);
  assert.equal(text, 'Goo⟦drop:d⟧ teaching‿is worth sharing.');
  const ipa = src.match(/<span>\/([^/]+)\/<\/span>/)[1];
  assert.equal(ipa, 'ˈɡʊd ˈtiːtʃɪŋ ɪz ˈwɜːθ ˈʃeərɪŋ');
  const say = Object.fromEntries(spoken.replace('.', '').toLowerCase().split(' ').map((w, i) => [w, ipa.split(' ')[i]]));
  for (const w of ['good', 'teaching', 'worth', 'sharing']) assert.match(say[w], /^ˈ/, `${w} is stressed`);
  assert.doesNotMatch(say.is, /ˈ/, '“is” is not stressed');
  for (const [, l, r] of text.replace(/⟦\w+:([^⟧]*)⟧/g, '$1').matchAll(/(\S+)‿(\S+)/g)) assert.ok(realLink(say[l.toLowerCase()], say[r.toLowerCase()]), `${l}‿${r} is not a real link`);
  for (const [, word] of text.matchAll(/(\S*⟦schwa:[^⟧]*⟧\S*)/g)) assert.fail(`a schwa in “${word}”, which has no /ə/`);
});

// ------------------------------------------------------------------ T3: Learner A and Learner B

// Each sheet's table as rows of cells: { text } or { gap: answers }.
function table(sheet) {
  const t = sheet.content.content.find((n) => n.type === 'table');
  return t.content.map((r) => r.content.map((c) => {
    const [n] = c.content[0].content;
    return n.type === 'gap' ? { gap: n.attrs.answers } : { text: n.text };
  }));
}
const [headA, ...rowsA] = table(GAP_A), [headB, ...rowsB] = table(GAP_B);
const col = Object.fromEntries(headA.map((c, i) => [c.text, i]));

test('T3 is one task in two versions, Learner A and Learner B', () => {
  assert.equal(GAP_A.variant, 'Learner A');
  assert.equal(GAP_B.variant, 'Learner B');
  for (const k of ['title', 'instructions', 'family']) assert.equal(GAP_A[k], GAP_B[k]);
  assert.deepEqual(headA, headB);
  assert.deepEqual(headA.map((c) => c.text), ['Name', 'Topic', 'Opinion', 'Reason']);
  assert.equal(rowsA.length, rowsB.length);
});

test('T3: both learners have every name and topic, so they can ask about anyone', () => {
  for (const [i, row] of rowsA.entries()) for (const c of [col.Name, col.Topic]) {
    assert.ok(row[c].text && rowsB[i][c].text === row[c].text, `row ${i + 1}, ${headA[c].text}`);
  }
});

test('T3: every gap on one sheet is answered on the other, and nothing is missing from both', () => {
  for (const [i, row] of rowsA.entries()) for (const [c, a] of row.entries()) {
    const b = rowsB[i][c];
    assert.ok(!(a.gap && b.gap), `row ${i + 1}, ${headA[c].text} is missing from both sheets`);
    if (a.gap) assert.ok(a.gap.includes(b.text), `Learner B can’t answer A’s gap in row ${i + 1}, ${headA[c].text}`);
    if (b.gap) assert.ok(b.gap.includes(a.text), `Learner A can’t answer B’s gap in row ${i + 1}, ${headA[c].text}`);
  }
});

test('T3: a real gap both ways: each learner needs the other’s information', () => {
  const gaps = (rows) => rows.flat().filter((c) => c.gap).length;
  assert.ok(gaps(rowsA) >= 2, 'Learner A asks too little');
  assert.ok(gaps(rowsB) >= 2, 'Learner B asks too little');
  assert.equal(gaps(rowsA), gaps(rowsB), 'both learners ask as much');
});

test('T3: nothing on a sheet gives its own gaps away', () => {
  // A reason gives its opinion away (“too noisy” means they don’t like it), and an opinion with its
  // reason can give the topic away. So an opinion and its reason are missing together, or not at all.
  for (const [who, rows] of [['A', rowsA], ['B', rowsB]]) for (const [i, row] of rows.entries()) {
    assert.equal(!!row[col.Opinion].gap, !!row[col.Reason].gap, `Learner ${who}, row ${i + 1}: an opinion or reason can be guessed from the other`);
  }
});

test('T3: each sheet’s example question asks about someone that learner needs to ask about', () => {
  for (const [sheet, rows] of [[GAP_A, rowsA], [GAP_B, rowsB]]) {
    const ask = sheet.content.content.map((n) => (n.content ?? []).map((c) => c.text ?? '').join('')).find((t) => t.startsWith('Ask: '));
    const name = ask?.match(/^Ask: What does (\w+) think about…\? Why\?$/)?.[1];
    assert.ok(name, `${sheet.variant} has no example question`);
    const row = rows.find((r) => r[col.Name].text === name);
    assert.ok(row[col.Opinion].gap && row[col.Reason].gap, `${sheet.variant} already knows what ${name} thinks`);
  }
});

// ------------------------------------------------------------------ the home page: It’s a good idea

test('the home page’s sentence is marked for grammar and for sound', () => {
  const s = marked(NOTES.content.content.find((n) => n.content?.some((c) => c.type === 'plink')));
  assert.equal(s.sentence, 'It’s a good idea');
  const label = (t) => s.withMark('glabel', (m) => m.attrs.text === t).map((r) => r.text);
  assert.deepEqual([label('Adj'), label('N')], [['good'], ['idea']]);
  // It’s‿a: a final consonant into a first vowel.
  assert.deepEqual(s.links, [{ k: 'link', at: 4 }]);
  assert.ok(realLink(SSBE['it’s'], SSBE.a));
  assert.deepEqual(s.withMark('speechSound', (m) => m.attrs.k === 'schwa').map((r) => r.text), ['a']);
  assert.equal(s.withMark('inton', (m) => m.attrs.t === 'fall').map((r) => r.text).join(''), 'good idea');
  const shots = readFileSync(new URL('../src/public/homeShots.ts', import.meta.url), 'utf8');
  assert.match(shots, /In “It’s a good idea”, “good” is labelled Adj and “idea” N\. A link joins “It’s” and “a”, a schwa sits over “a” and an arrow falls over “idea”\./);
});
