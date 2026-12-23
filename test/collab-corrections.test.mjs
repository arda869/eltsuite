// Automatic corrections in a document (src/collab/writing/rules.ts), without a browser.
// Run: node test/collab-corrections.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const r = await build({ entryPoints: ['src/collab/writing/rules.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' });
const { fixFor } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
const all = { quotes: true, dashes: true, ellipsis: true, arrows: true, fractions: true, capitals: true, own: [{ from: 'pps', to: 'past perfect simple' }, { from: 'c/w', to: 'classwork' }] };
/** Types it a character at a time, as in the editor. */
const type = (text, on = all, opens = true) => { let s = ''; for (const c of text) { s += c; const f = fixFor(s, on, { opens }); if (f) s = s.slice(0, f.from) + f.text + s.slice(f.to); } return s; };
const cases = [
  ['"Hello," she said.', '“Hello,” she said.'], ["don't", 'don’t'], ["the learners' books", 'The learners’ books'], ["He said 'yes' to them", 'He said ‘yes’ to them'],
  ["rock 'n' roll", 'Rock ’n’ roll'], ["Get 'em now", 'Get ’em now'],
  ['A lesson - a good one', 'A lesson – a good one'], ['wait--what', 'wait–what'], ['wait---what', 'wait—what'], ['well-known', 'well-known'], ['-----', '-----'],
  ['Well... yes', 'Well… yes'], ['Name: ........', 'Name: ........'],
  ['go -> went', 'Go → went'], ['a => b', 'A ⇒ b'], ['x <-> y', 'X ↔ y'],
  ['Add 1/2 a cup', 'Add ½ a cup'], ['On 1/2/2026 we met', 'On 1/2/2026 we met'], ['11/2 days', '11/2 days'],
  ['the end. then we left', 'The end. Then we left'], ['Bring pens, paper, etc. and a book', 'Bring pens, paper, etc. and a book'], ['Use e.g. this one', 'Use e.g. this one'], ['Then i left', 'Then I left'], ['iPhone sales', 'iPhone sales'],
  ['Well… then we left', 'Well… then we left'],
  ['Use the pps here', 'Use the past perfect simple here'], ['Pps is hard', 'Past perfect simple is hard'], ['apps here', 'Apps here'], ['Do c/w first', 'Do classwork first'],
  // Left alone: phonemic text, wrong sentences marked with *, addresses.
  ["*he don't like it. ", "*he don't like it. "], ['Say /ɪt\'s/ again', 'Say /ɪt\'s/ again'], ['see ann@site.com now', 'See ann@site.com now'],
];
for (const [typed, want] of cases) assert.equal(type(typed), want, typed);
assert.equal(type('apple ', all, false), 'apple ', 'a list of words keeps its small letters');
const off = { ...Object.fromEntries(Object.keys(all).map((k) => [k, false])), own: [] };
for (const [typed] of cases) assert.equal(type(typed, off), typed, 'each can be off: ' + typed);
console.log('collab corrections: OK');
