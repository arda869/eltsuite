// The words we don't allow: whole words only, and the list is never in the app. The words here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { blankWords, entriesOf, hasWords, hiddenWords, patternOf, wordsIn } from '../functions/safety/words.js';
import { REASONS, reportEmail } from '../functions/safety/reports.js';

const p = patternOf(['zorblat', 'plim plam', 'crun']);
test('a word counts on its own, with a plural or in capitals, and never inside another word', () => {
  for (const x of ['zorblat', 'A ZORBLAT.', 'zorblats', '“crun”', 'plim-plam', 'plimplam', 'crun,crun', 'z0rbl@t', 'cruuuun', 'line\ncrun']) assert.ok(hasWords(p, x), x);
  for (const x of ['crunch', 'scrunch', 'crunchy', 'uncrun', 'cruun', 'plim. The end', 'plam', 'çrun', 'Scunthorpe', '', null]) assert.ok(!hasWords(p, x), String(x));
  assert.equal(patternOf([]), ''); assert.ok(!hasWords('', 'zorblat'));
});
test('a list can be pasted with new lines or commas, and nothing in it is read as a pattern', () => {
  assert.deepEqual(entriesOf('Zorblat, plim  plam\n\n crun;zorblat'), ['zorblat', 'plim plam', 'crun']);
  assert.deepEqual(entriesOf('.*\n(a|b)+\nx'), []);
  assert.ok(patternOf(Array.from({ length: 600 }, (_, n) => 'zorblat' + n)).length > 0);
});
test('the shown words count too: letters put in bold one by one are one word, two paragraphs are two', () => {
  const t = (text) => ({ type: 'text', text }), doc = (...content) => ({ type: 'doc', content: content.map((c) => ({ type: 'paragraph', content: c })) });
  assert.ok(hiddenWords(p, { text: 'Hello', content: doc([t('zor'), t('blat')]) }));
  assert.ok(!hiddenWords(p, { text: 'zorblat', content: doc([t('zorblat')]) }), 'the rules have refused this one already');
  assert.ok(!hiddenWords(p, { text: 'Hello', content: doc([t('zor')], [t('blat')]) }));
  assert.equal(wordsIn(null), '');
  assert.deepEqual(blankWords(p, ['You', 'zorblat!', 'there']), ['You', '•••', 'there']);
});
test('the browser asks the server about words and never has the list', () => {
  const files = (d) => readdirSync(d).flatMap((f) => { const at = d + '/' + f; return statSync(at).isDirectory() ? files(at) : /\.tsx?$/.test(f) ? [at] : []; });
  for (const f of files('src')) assert.ok(!/safety\/(words|word-list)|filters\/(words|next)/.test(readFileSync(f, 'utf8')), `${f} reads the list.`);
});
test('the companies in the AI window are the ones on the page of services we use', () => {
  const ask = readFileSync('src/components/AiYes.tsx', 'utf8'), page = readFileSync('src/public/Trust.tsx', 'utf8'), list = page.slice(page.indexOf("path: '/services-we-use'"), page.indexOf("path: '/data-processing'"));
  for (const name of ['OpenAI', 'Google', 'Anthropic', 'ElevenLabs', 'Microsoft', 'Runway']) { assert.ok(ask.includes(name), name); assert.match(list, new RegExp(`<td>[^<]*${name}`)); }
});
test('an email about a report has no names and none of its words', () => {
  const r = { kind: 'message', className: 'B1 Evening', orgName: 'Harbour School', org: 'o1', reason: REASONS[0], by: { name: 'Mia' }, about: { name: 'Leo' }, note: 'Every day', copy: [{ text: 'You are stupid' }] };
  for (const suite of ['suite', 'org', 'class']) for (const late of [true, false]) assert.ok(!/Mia|Leo|stupid|Every day/.test(JSON.stringify(reportEmail({ ...r, late }, suite))));
  assert.match(reportEmail(r, 'org').link, /org-admin\?org=o1&tab=reports$/); assert.match(reportEmail(r, 'suite').link, /\/admin\?tab=reports$/);
});
