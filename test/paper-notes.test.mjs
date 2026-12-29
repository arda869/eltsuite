// What the Add window says about paper, what Schwa says and what is printed are the same thing. Each element is added as the
// editor adds it (test/fixtures/add-contents.json) and laid out for paper. Run: node --test test/paper-notes.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { entryOf } from '../functions/schwa/known.js';
import { PAPER } from '../functions/schwa/naming.js';

const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { flattenTask } = await vite.ssrLoadModule('/src/lib/worksheet.ts'), { ADD_CARDS, paperWord } = await vite.ssrLoadModule('/src/editor/addCatalogue.ts'), { paperKind } = await vite.ssrLoadModule('/src/communicative/paperKinds.ts');
test.after(() => vite.close());
const given = JSON.parse(readFileSync(new URL('./fixtures/add-contents.json', import.meta.url), 'utf8'));
const printed = (content) => flattenTask({ id: 'x', title: '', instructions: '', content: { type: 'doc', content } }, 'adult');
const cards = ADD_CARDS.filter((c) => !c.id.startsWith('mini-')), SAME = 'As on screen.';
// A little text where an element starts empty, and answers where a question needs them.
const words = (...t) => [{ type: 'paragraph', content: t.map((x) => (typeof x === 'string' ? { type: 'text', text: x } : x)) }];
const withData = (key, data) => { const c = structuredClone(given[key].content); c[0].attrs = { ...c[0].attrs, data: { ...c[0].attrs.data, ...data } }; return c; };

test('Schwa has a sentence of its own exactly where the Add window doesn’t say “As on screen.”', () => {
  for (const c of cards) {
    const own = !!PAPER[c.id], cut = /^Cut-out cards/.test(c.onPaper);
    assert.equal(own || cut, c.onPaper !== SAME, `${c.id}: the window says “${c.onPaper}”, Schwa says “${entryOf(`add:${c.id}`).more}”`);
    for (const k of c.kinds) if (PAPER[`${c.id}/${k.key}`]) assert.ok(k.onPaper, `${c.id}/${k.key} is different on paper: give it an onPaper in addCatalogue.data.ts`);
      else assert.ok(!k.onPaper, `${c.id}/${k.key} has a note Schwa doesn’t know: add a sentence in functions/schwa/naming.js`);
  }
  for (const id of Object.keys(PAPER)) assert.ok(cards.some((c) => c.id === id || c.kinds.some((k) => `${c.id}/${k.key}` === id)), id);
});
test('the window’s note and Schwa’s sentence say the same thing', () => {
  const stems = (t) => new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).map((w) => w.slice(0, 4)).filter((w) => !/^(with|that|them|when|your|each|than|this|they|both)$/.test(w)));
  for (const c of cards) for (const [id, note] of [[c.id, c.onPaper], ...c.kinds.filter((k) => k.onPaper).map((k) => [`${c.id}/${k.key}`, k.onPaper])]) {
    if (note === SAME) { assert.match(entryOf(`add:${id}`).more, /the way (you|learners) see|^In the group [^.]+\.( Learners can[^.]+\.)?$/, id); continue; }
    const theirs = stems(note), ours = stems(entryOf(`add:${id}`).more), shared = [...theirs].filter((w) => ours.has(w));
    assert.ok(shared.length >= theirs.size * 0.6, `${id}: “${note}” and “${entryOf(`add:${id}`).more}”`);
  }
});
test('what is cut out is called cut-out, on the card and in its note', () => {
  for (const c of cards) for (const k of c.kinds) {
    const kind = k.key.startsWith('activity-') ? k.key.slice(9) : '', note = k.onPaper ?? c.onPaper, word = paperWord(c, k.key);
    if (word === 'Paper: cut-out cards') assert.match(note, /^Cut-out/, k.key);
    if (/^Cut-out/.test(note)) assert.equal(word, 'Paper: cut-out cards', k.key);
    if (word === 'Screen only') assert.deepEqual(printed(given[k.key]?.content ?? []).blocks, [], k.key);
    if (!kind || !given[k.key] || kind === 'cue' || kind === 'cue-pair') continue;
    const attrs = given[k.key].content[0].attrs;
    assert.equal(paperKind({ kind: attrs.kind, settings: attrs.settings, items: Array(4).fill({}) }).form === 'cards', /^Cut-out/.test(note), `${k.key}: ${note}`);
  }
});
test('on paper each question is as its note says', () => {
  const kinds = (content) => printed(content).blocks.map((b) => b.kind), text = (content) => JSON.stringify(printed(content).blocks);
  // Multiple choice: every option, also when the screen has a menu that opens.
  for (const key of ['radio', 'truefalse', 'notgiven', 'dropdown']) assert.ok(/"(stack|options)":/.test(text(given[key].content)), key);
  assert.deepEqual(kinds(given.match.content), ['match']);
  assert.ok(kinds(given.order.content).includes('lines'), 'Put in order has a line to write on');
  assert.deepEqual(kinds(withData('pq-categorise', {})).slice(-2), ['box', 'table']);
  assert.ok(kinds(withData('pq-odd', { words: ['cat', 'dog', 'car'] })).includes('box'));
  assert.match(text(given['pq-transform'].content), /"blank"/);
  assert.ok(kinds(given['pq-label'].content).includes('box'));
  assert.ok(kinds(given['pq-sentences'].content).includes('lines'));
  assert.match(text(given['pq-pairs'].content), /Circle the word you hear/);
  assert.ok(kinds(given['pq-dictation'].content).includes('lines'));
  assert.ok(kinds(given.writing.content).every((k) => k === 'lines'));
  assert.ok(kinds(given.survey.content).includes('form'));
  assert.deepEqual(kinds(given.drawboard.content), ['draw']);
  assert.match(text(words({ type: 'subst', attrs: { options: ['tea', 'coffee'] } })), /tea.*coffee/);
  // Sounds are drawn on paper too, not only named.
  for (const key of ['phonchart', 'phoncard', 'phonhow']) assert.match(text(given[key].content), /"phon":/, key);
  assert.match(text(given.speaking.content), /Your role/);
});
