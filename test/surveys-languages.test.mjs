// A survey in several languages: the page's own words in every language, the lines of a survey beside their translations,
// which languages can be sent, and what may be seen of written answers that AI translated (functions/surveys).
// Run: node --test test/surveys-languages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { cleanSurvey, questionsOf } from '../functions/surveys/model.js';
import { firstOf, hasPage, isLanguage, LANGUAGES, looksEnglish, openLanguages, pairOf } from '../functions/surveys/languages.js';
import { fill, KEPT_ENGLISH, marksOf, PAGE_EN, PAGE_KEYS } from '../functions/surveys/page-words.js';
import { checkDraft, checkedNow, cleanLangs, draftInput, draftParts, howFar, inWords, linedUp, readyCodes, readyWords, withLines, wordsForPage } from '../functions/surveys/translation.js';
import { BATCH, checkSaid, FAILED, fromKey, inTheirLanguage, saidInput, saidParts, UNREAD, WAITS, withoutFewLanguages } from '../functions/surveys/said.js';
import { peopleTable, textKey, totalsTable, wholeView } from '../functions/surveys/results.js';

// The app offers only the languages in this list. The tests below try them all.
const OFFERED = [...openLanguages]; for (const l of LANGUAGES) openLanguages.add(l.code);
const DIR = new URL('../src/surveys/words/', import.meta.url), files = readdirSync(DIR).filter(f => f.endsWith('.json'));

test('every language with a page of its own has every word, with its numbers, and nothing left in English', () => {
  assert.deepEqual(files.map(f => f.slice(0, -5)).sort(), LANGUAGES.filter(l => l.page && l.code !== 'en').map(l => l.code).sort());
  for (const f of files) {
    const w = JSON.parse(readFileSync(new URL(f, DIR), 'utf8'));
    assert.deepEqual(Object.keys(w).sort(), [...PAGE_KEYS].sort(), f);
    for (const k of PAGE_KEYS) {
      assert.ok(w[k].trim(), `${f} ${k}`); assert.equal(marksOf(w[k]), marksOf(PAGE_EN[k]), `the numbers in ${f} ${k}`); assert.doesNotMatch(w[k], /\{(?!n\}|a\}|b\})/, `${f} ${k}`);
      if (/^\p{Script=Latin}/u.test(w[k]) && w[k].split(' ').length > 4) assert.notEqual(w[k], PAGE_EN[k], `${f} ${k} is still English`);
    }
    // The promises are never the same line: who sees the name, and that nobody does.
    assert.notEqual(w.anon, w.named, f); assert.notEqual(w.anonWho, w.named, f);
  }
  for (const k of KEPT_ENGLISH) assert.ok(PAGE_EN[k], k);
  assert.equal(new Set(LANGUAGES.map(l => l.code)).size, LANGUAGES.length); assert.equal(new Set(LANGUAGES.map(l => l.own)).size, LANGUAGES.length);
  assert.match(fill(PAGE_EN.named, { Who: 'Pat' }), /^Pat can see/);
});

test('a language that no native speaker has checked is never sent, however ready its maker says it is', () => {
  assert.deepEqual(OFFERED, ['en']);
  const s = checkedNow(all(S(), 'tr'), 'Name', 'tr'); assert.deepEqual(readyCodes(s, 'Name'), ['en', 'tr']);
  openLanguages.delete('tr');
  try { assert.equal(howFar(s, 'Name', s.langs[0]).ready, false); assert.deepEqual(readyCodes(s, 'Name'), ['en']); assert.deepEqual(readyWords(s, 'Name'), {}); } finally { openLanguages.add('tr'); }
});

test('the first page starts in a language the browser asks for', () => {
  assert.equal(firstOf(['en', 'tr', 'ar'], ['ar-EG', 'en']), 'ar'); assert.equal(firstOf(['en', 'tr'], ['de', 'tr-TR']), 'tr'); assert.equal(firstOf(['en', 'tr'], ['de']), '');
  assert.equal(firstOf(['zh', 'zh-Hant'], ['zh-TW']), 'zh-Hant'); assert.deepEqual(pairOf('en+tr'), ['en', 'tr']); assert.equal(isLanguage('xx'), false); assert.equal(hasPage('so'), false);
});

const S = () => cleanSurvey({ intro: 'Hello', sections: [{ id: 's1', title: '', text: '', questions: [{ id: 'q1', type: 'single', prompt: 'Which?', options: ['Red', 'Blue', 'Green'], other: true }, { id: 'q2', type: 'grid', prompt: 'How true?', rows: ['I speak', 'I read'], options: ['No', 'Yes'] }, { id: 'q3', type: 'text', prompt: 'Why?' }] }], end: { title: 'Thanks', text: '' } });
const all = (s, code) => withLines(s, 'Name', code, Object.fromEntries(linedUp(s, 'Name', { code, words: {} }).map(l => [l.key, `${code}:${l.text}`])));

test('a language is ready only when its maker says so, and a changed line asks to be looked at again', () => {
  let s = all(S(), 'tr'); const at = () => howFar(s, 'Name', s.langs[0]);
  assert.equal(at().ready, false); assert.deepEqual(readyCodes(s, 'Name'), ['en']); s = checkedNow(s, 'Name', 'tr'); assert.ok(at().ready); assert.deepEqual(readyCodes(s, 'Name'), ['en', 'tr']);
  // Choices that move take their words with them.
  const q = s.sections[0].questions[0]; q.options = ['Green', 'Red', 'Blue']; assert.ok(at().ready); assert.deepEqual(questionsOf(inWords(s, readyWords(s, 'Name').tr))[0].options, ['tr:Green', 'tr:Red', 'tr:Blue']);
  q.options = ['Green', 'Dark red', 'Blue']; assert.deepEqual([at().changed + at().missing, at().ready], [1, false]); assert.deepEqual(readyWords(s, 'Name'), {}); assert.equal(checkedNow(s, 'Name', 'tr'), null, 'never checked over a changed line');
  const line = linedUp(s, 'Name', s.langs[0]).find(l => l.text === 'Dark red'); s = withLines(s, 'Name', 'tr', { [line.key]: 'tr:Dark red' }); assert.ok(at().ready, 'the rest was checked before');
  assert.ok(!('checked' in readyWords(s, 'Name').tr)); assert.deepEqual(howFar(s, 'Another name', s.langs[0]).changed, 1);
});

test('AI’s lines are a draft, and a language that isn’t ours brings the page’s words with it', () => {
  let s = S(); const parts = draftParts(s, 'Name', 'so'), lines = parts.flat(), sent = draftInput(s, 'so', lines);
  assert.equal(sent.to, 'Somali'); assert.ok(sent.lines.every(l => Object.keys(l).join() === 'n,about,text')); assert.equal(lines.filter(l => l.part === 'page').length, PAGE_KEYS.length);
  assert.equal(draftParts(s, 'Name', 'tr').flat().filter(l => l.part === 'page').length, 0);
  const place = lines.findIndex(l => l.key === 'w.place'), got = checkDraft({ lines: [{ n: 1, text: ' Magac ' }, { n: 1, text: 'twice' }, { n: 999, text: 'x' }, { n: place + 1, text: 'without its number' }] }, lines);
  assert.deepEqual(got, { [lines[0].key]: 'Magac' });
  s = withLines(s, 'Name', 'so', { [lines[0].key]: ['Magac', 1] }); assert.equal(linedUp(s, 'Name', s.langs[0])[0].state, 'draft');
  // What somebody puts in the file by hand.
  assert.deepEqual(cleanLangs([{ code: 'xx', words: {} }, { code: 'tr', checked: 'yes', words: { a: ['m', 'T', 5], 'b c': ['m', 'x'], d: 'x', e: ['m', ' '] } }, { code: 'tr' }]), [{ code: 'tr', checked: false, words: { a: ['m', 'T'] } }]);
});

test('what a total means stays off the page people answer on', () => { assert.deepEqual(wordsForPage({ tr: { 'p.a.name': 'Secret', intro: 'Merhaba' } }), { tr: { intro: 'Merhaba' } }); });

test('plain English isn’t sent, and what may not be English is', () => {
  for (const t of ['I want to speak more in the class', 'More games please', '10', '😀']) assert.ok(looksEnglish(t), t);
  for (const t of ['Daha çok konuşmak istiyorum', 'Me gusta mucho la clase', 'أريد أن أتحدث', 'Ich möchte mehr sprechen', 'Oyun']) assert.ok(!looksEnglish(t), t);
});

// ------------------------------------------------------------------ written answers
const def = S(), row = (t, l = 'tr', more = {}) => ({ f: 'c1', d: '2026-12-01', l, a: 0, answers: { q3: t }, ...more });
const known = (list) => new Map(list.map(([t, x]) => [textKey(t), x])), yes = () => true;
const tr = n => Array.from({ length: n }, (_, i) => `Türkçe ${i}`), en = n => Array.from({ length: n }, (_, i) => `I like the lesson and the games ${i}`), ar = n => Array.from({ length: n }, (_, i) => `عربي ${i}`);
const say = (texts, l) => known(texts.map(t => [t, { l, t: `In English ${textKey(t)}` }]));
const read = (texts, k, more = {}) => inTheirLanguage(texts.map(t => row(t)), def, { to: 'en', known: k, anonymous: true, may: yes, ...more });

test('with names: the translation, with what was written or why there is none', () => {
  const texts = ['Türkçe', 'yine Türkçe', 'daha Türkçe', 'I like the games', 'gizli Türkçe'], k = known([[texts[0], { l: 'tr', t: 'Turkish' }], [texts[2], { f: 3 }]]), rows = texts.map(t => row(t));
  const got = inTheirLanguage(rows, def, { to: 'en', known: k, anonymous: false, may: r => r !== rows[4] }), a = got.rows.map(r => [r.answers.q3, r.answers[fromKey('q3')]]);
  assert.deepEqual(a, [['Turkish', 'Türkçe'], ['yine Türkçe', WAITS], ['daha Türkçe', FAILED], ['I like the games', undefined], ['gizli Türkçe', UNREAD]]); assert.equal(got.waiting, 1);
});

test('anonymous: nothing of a question shows until all of it is ready, and never how much waits', () => {
  const texts = [...tr(6), ...en(6)], got = read(texts, say(tr(5), 'tr'));
  assert.deepEqual(got.held, ['q3']); assert.equal(got.waiting, 1); assert.ok(got.rows.every(r => !r.answers.q3)); assert.equal(read(texts, new Map()).waiting, 1, 'the same for one or for many');
});

test('anonymous: the originals only where five or more used every language, without the link too', () => {
  const seen = got => got.rows.filter(r => r.answers[fromKey('q3')]).length, none = got => { assert.equal(seen(got), 0); assert.doesNotMatch(JSON.stringify(got.rows.map(r => r.answers)), /Türkçe|عربي/); };
  const k = (a, b) => new Map([...say(tr(a), 'tr'), ...say(ar(b), 'ar')]);
  assert.equal(seen(read([...tr(5), ...ar(5), ...en(5)], k(5, 5))), 10);
  none(read([...tr(4), ...en(8)], k(4, 0))); none(read([...tr(9), ...ar(1)], k(9, 1))); none(read([...tr(6), ...en(2)], k(6, 0)));
  // Answers from a link could be the teacher's own.
  none(inTheirLanguage([...tr(3).map(t => row(t)), ...tr(6).slice(3).map(t => row(t, 'tr', { f: 'link' })), ...en(6).map(t => row(t))], def, { to: 'en', known: k(6, 0), anonymous: true, may: yes }));
  // One AI couldn't read, or may not, is left out, and takes every original with it.
  const lost = read([...tr(6), ...en(6), 'çözülemez'], new Map([...say(tr(6), 'tr'), ...known([['çözülemez', { f: 3 }]])])); none(lost); assert.equal(lost.rows.filter(r => r.answers.q3).length, 12); assert.doesNotMatch(JSON.stringify(lost.rows), /çözülemez/);
  // Nothing on a row says that it was translated.
  assert.equal(new Set(read([...tr(4), ...en(8)], k(4, 0)).rows.map(r => Object.keys(r.answers).join())).size, 1);
});

test('anonymous and never translated: a language that fewer than five used is kept back', () => {
  const rows = [...tr(3).map(t => row(t, 'tr')), ...en(6).map(t => row(t, 'en'))], got = withoutFewLanguages(rows, def, r => r.l);
  assert.equal(got.filter(r => r.answers.q3).length, 6); assert.equal(got.length, 9, 'their other answers still count');
});

test('AI gets a number and the words, forty at a time, and its reply is checked', () => {
  const texts = new Map(Array.from({ length: 90 }, (_, i) => [`k${i}`, `Ayşe ${i}`])), parts = saidParts(texts, t => t.replace('Ayşe', '[name]')), sent = saidInput(parts[0], 'English');
  assert.deepEqual(parts.map(p => p.length), [BATCH, BATCH, 10]); assert.deepEqual(Object.keys(sent), ['into', 'answers']); assert.ok(sent.answers.every(a => Object.keys(a).join() === 'n,text')); assert.doesNotMatch(JSON.stringify(sent), /Ayşe|k\d/);
  const p = [{ key: 'a', text: 'Merhaba' }, { key: 'b', text: 'Hello' }, { key: 'c', text: '???' }, { key: 'd', text: 'Evet' }];
  assert.deepEqual(checkSaid({ answers: [{ n: 1, language: 'TR', text: 'Hello\u202e' }, { n: 1, language: 'tr', text: 'again' }, { n: 2, language: 'en-GB', text: '' }, { n: 3, language: 'und', text: '' }, { n: 4, language: 'tr', text: '' }, { n: 9, language: 'tr', text: 'x' }] }, p, 'en'), { a: { l: 'tr', t: 'Hello' }, b: { l: 'en' }, c: { l: 'und' } }, 'one without a translation is tried again');
});

test('a spreadsheet has the translation and what was written, and says which is AI’s', () => {
  const people = peopleTable(def, [{ n: 'Ana', f: 'c1', t: 0, answers: { q3: 'More games', 'q3:from': '=Más juegos' } }, { n: 'Bo', f: 'c1', t: 0, answers: { q3: 'More books' } }], { place: () => 'B1', zone: 'UTC', into: 'English', langs: () => 'Spanish' });
  assert.deepEqual(people[0].slice(-2), ['Why? (in English, translated by AI)', 'Why? (as written)']); assert.deepEqual(people[1].slice(-2), ['More games', '=Más juegos']); assert.deepEqual(people[2].slice(-2), ['More books', 'More books']); assert.ok(people[0].includes('Language'));
  const rows = read([...tr(4), ...en(8)], say(tr(4), 'tr')).rows, sheet = JSON.stringify(totalsTable(def, wholeView(def, rows), 'English')); assert.match(sheet, /translated by AI/); assert.doesNotMatch(sheet, /Türkçe|As written/);
});
