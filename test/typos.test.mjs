// The typo fixer (src/spelling/fixEngine.ts): how good it is, held to a least, and what it never touches.
// Run: node --test test/typos.test.mjs. The full report is node test/typo-measure.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { alarms, dataFor, fixer, misspellings, realIn, sentences, slips, tally, texts, type } from './typo-measure.mjs';
import { sureFix } from '../src/spelling/fixEngine.ts';
import { wordBefore } from '../src/spelling/fixText.ts';

const f = fixer(), put = (line, x = f) => type(x, line).text;

test('on real misspellings and slips it has not seen, at least 98 in 100 of its fixes are right, and it finds most of them', () => {
  const real = tally(f, misspellings().filter((_, i) => i % 5 === 0)), keys = tally(f, slips(sentences(), 1, realIn(dataFor())));
  for (const [what, t, least] of [['misspellings', real, 0.72], ['slips', keys, 0.72]]) {
    assert.ok(t.right / (t.right + t.wrong) >= 0.98, `${what}: ${t.right} right and ${t.wrong} wrong.\n${t.bad.join('\n')}`);
    assert.ok(t.right / t.of >= least, `${what}: it found ${t.right} of ${t.of}.`);
  }
});
test('clean teaching text, names, Turkish, other languages, codes and learners’ errors to talk about stay as they are', () => {
  for (const [what, most] of [['sentences', 0], ['names', 1], ['turkish', 1], ['other', 1]]) { const t = alarms(f, texts(what)); assert.ok(t.alarms <= most, `${what}:\n${t.bad.join('\n')}`); }
});
test('each kind of typo', () => {
  for (const [typed, want] of [
    ['I recieved teh book becuase you asked.', 'I received the book because you asked.'], ['Whcih one is yours?', 'Which one is yours?'],
    ['Finish your homwork tomorow.', 'Finish your homework tomorrow.'], ['The studdents are here.', 'The students are here.'], ['Read the nexxt question.', 'Read the next question.'], ['We need more pracrice.', 'We need more practice.'],
    ['I like it alot.', 'I like it a lot.'], ['Look at the end ofthe story.', 'Look at the end of the story.'], ['Open th ebook now.', 'Open the book now.'], ['We dont know, youre right.', "We don't know, you're right."], ['Then i left.', 'Then I left.'], ['See you on wendesday.', 'See you on Wednesday.'],
    ['Teh end.', 'The end.'], ['(teh end)', '(the end)'], ['“Take teh book” she said.', '“Take the book” she said.'],
  ]) assert.equal(put(typed), want);
  // Its own endings: every one of these keys ends a word.
  for (const c of ' .,?!;:)”’') assert.ok(type(f, 'see teh' + c).text.startsWith('see the'), c);
});
test('real words, names, short forms, codes and marked sentences are never changed', () => {
  for (const line of ['Their form was from the trial.', 'I cant wont its were well.', 'Ask Teh and Hte about it.', 'The BBC and NTAO met.', 'Write to ann@teh.org or look in c:\\teh', 'Use #teh and teh_file and B2teh.', '*He recieve teh book.', 'Say /teh/ and [teh] again.', 'a, e, i, o, u', 'The letter i is short.', 'Bugün teh derse geliyor musun?', 'Colour and color, centre and center, realise and realize.', 'She goed there and buyed it.', 'Wordwall, padlet and quizlet help.'])
    assert.equal(put(line), line);
  const us = fixer('en-US'); assert.equal(put('My favourite colour is grey.', us), 'My favourite colour is grey.'); assert.equal(put('We went tothe theatre.', us), 'We went to the theatre.');
  assert.equal(wordBefore('and \uFFFCteh'), null, 'a word that runs on from a gap');
});
test('nothing rude is ever put in', () => { for (const w of ['shti', 'fukc', 'bithc', 'assh', 'crpa']) { const out = f.find({ word: w, before: ['the'] })?.text ?? ''; assert.ok(!/^(?:shit|fuck|bitch|ass|crap)$/.test(out), w); } });
test('the everyday typos are known before the words have come', () => { assert.deepEqual(sureFix({ word: 'Teh', before: [] }), { text: 'The' }); assert.equal(sureFix({ word: 'Teh', before: ['see'] }), null); assert.equal(sureFix({ word: 'constructor', before: [] }), null); });
test('it is quick, and small to fetch', () => {
  const words = slips(sentences(), 3, realIn(dataFor())).slice(0, 300); for (const [before, word] of words) f.find({ word, before });
  const t = performance.now(); for (const [before, word] of words) f.find({ word, before });
  assert.ok((performance.now() - t) / words.length < 25, `${((performance.now() - t) / words.length).toFixed(1)} ms a word`);
  assert.ok(gzipSync(readFileSync('public/typos/en.txt')).length < 220 * 1024);
});
