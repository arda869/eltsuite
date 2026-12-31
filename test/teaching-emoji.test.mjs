// Our own teaching emoji without a browser: the table, that only teachers are offered the staffroom ones, and that
// their words, never the private character, leave ELT Suite. Run: node test/teaching-emoji.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { allInWords, inWords, ownEmoji, spoken, TEACHING } from '../functions/emoji/teaching.js';
import { esc } from '../functions/notifications/email-layout.js';
import { esc as oldEsc } from '../scripts/email-layout.mjs';
import { sendDevices } from '../functions/push-delivery.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const built = await build({ stdin: { contents: `export * from './src/emoji/parse.ts'; export * from './src/emoji/data.ts'; export * from './src/emoji/book.ts'; export * from './src/emoji/copy.ts'; export { withEmoji } from './src/emoji/draw.ts'; export { emojiHtml, setHave } from './src/emoji/pictures.ts'; export { officeWords } from './src/lib/officeWords.ts'; export { indexed, search } from './src/search/engine.ts'; export { protect } from './src/lib/plain/syntax.ts'; export { renderToStaticMarkup } from 'react-dom/server'; export { createElement } from 'react';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'node', loader: { '.css': 'empty' }, logLevel: 'error' });
const mod = { exports: {} };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const E = mod.exports, by = (id) => TEACHING.find((e) => e.id === 'teaching-' + id).char, GOT = by('got-it'), LOST = by('im-lost'), PRIVATE = /[\ue000-\uf8ff]/;
const HAVE = JSON.parse(readFileSync('public/emoji/have.json', 'utf8'));

test('the table: one private character each, for ever', () => {
  assert.equal(TEACHING.length, 28);
  assert.deepEqual(TEACHING.map((e) => e.code), Array.from({ length: 28 }, (_, i) => (0xee10 + i).toString(16)));
  // These are in people's messages: a change here changes what somebody wrote.
  assert.equal(TEACHING.map((e) => e.id.slice(9)).join(' '), 'good-try nearly-there say-it-again louder-please think-first your-turn work-in-pairs got-it im-lost still-thinking one-more-time my-hand-is-up tongue-tied finished schwa silent-letter word-stress gap word-order false-friends irregular-verb marking photocopier-jam dry-board-pen lesson-plan flashcards coffee-first bells-gone');
  assert.deepEqual(TEACHING.filter((e) => e.staff).map((e) => e.name), ['Marking', 'Photocopier jam', 'Dry board pen', 'Lesson plan', 'Flashcards', 'Coffee first', 'Bell’s gone']);
  const short = TEACHING.flatMap((e) => e.short), theirs = new Set(E.rowsOf(E.LIST).flatMap((e) => e.short));
  assert.equal(new Set(short).size, short.length);
  assert.deepEqual(short.filter((s) => theirs.has(s)), [], 'no short name is taken from another emoji');
  for (const e of TEACHING) {
    assert.equal(e.char.length, 1); assert.ok(e.name && e.words.length > 2 && !/["<>&|]/.test(e.name));
    assert.ok(E.isEmoji(e.char)); assert.equal(E.codeOf(e.char), e.code);
    for (const s of e.short) assert.equal(E.closedName(`:${s}:`)?.name, s);
    assert.ok(existsSync(`public/emoji/${e.code}.svg`), e.name + ' has its drawing');
    assert.ok(e.char.length <= 32, 'the rules take a reaction of up to 32 characters');
  }
});
test('its words, set apart from the words beside it', () => {
  assert.equal(inWords('Yes ' + GOT), 'Yes (Got it)');
  assert.equal(inWords(`Yes${GOT}thanks`), 'Yes (Got it) thanks');
  assert.equal(inWords(GOT + LOST + '!'), '(Got it) (I’m lost)!');
  assert.equal(inWords('\ueefe'), '(Emoji)', 'one from a newer copy of the app');
  assert.equal(inWords('Plain 😀 \ue000'), 'Plain 😀 \ue000'); assert.equal(inWords(undefined), undefined);
  assert.equal(spoken(`Yes ${GOT}, now you`), 'Yes Got it, now you');
  assert.deepEqual(allInWords({ rows: [[1, GOT]], title: 'a' }), { rows: [[1, '(Got it)']], title: 'a' });
  const same = { a: 1 }; assert.equal(allInWords(same), same);
  assert.equal(ownEmoji('😀'), undefined);
});
test('the picker: first, with a picture, and the staffroom for teachers only', () => {
  const b = E.bookOf(E.LIST), names = (l) => l.filter(E.offered).map((e) => e.name);
  assert.equal(b.groups[0], 'Teaching'); assert.equal(b.groups.length, 10);
  const mine = b.all.filter((e) => e.group === 0);
  E.setHave({ v: '', codes: '' }); assert.deepEqual(names(mine), []);
  E.setHave(HAVE);
  assert.equal(names(mine).length, 21); assert.ok(!names(mine).includes('Marking'));
  assert.ok(!names(E.searchEmoji(b, 'marking')).includes('Marking') && !names(E.searchEmoji(b, 'staffroom')).length);
  E.emojiForTeacher(true); assert.equal(names(mine).length, 28); assert.equal(names(E.searchEmoji(b, 'marking'))[0], 'Marking'); E.emojiForTeacher(false);
  for (const [q, n] of [['lost', 'I’m lost'], ['schwa', 'Schwa'], ['pair work', 'Work in pairs'], ['gap fill', 'Gap'], ['got_it', 'Got it']]) assert.equal(names(E.searchEmoji(b, q))[0], n, q);
  assert.equal(E.byName(b, 'got_it').char, GOT); assert.equal(E.byName(b, 'smile').char, '😄');
});
test('every emoji in the list has our picture, except flags, which are the device’s own', () => {
  E.setHave(HAVE);
  const codes = readFileSync('test/fixtures/emoji/all.txt', 'utf8').trim().split('\n').map((l) => l.split(' ')), flags = new Set(E.LIST.groups.at(-1).of.map((l) => l.split('|')[0]));
  assert.equal(E.LIST.groups.at(-1).name, 'Flags');
  const none = codes.filter(([, e]) => !E.emojiHtml(e).startsWith('<img')).map(([, e]) => e);
  assert.deepEqual(new Set(none), flags);
  for (const [c, e] of codes) assert.equal(existsSync(`public/emoji/${c}.svg`), !flags.has(e), e);
  assert.ok(E.emojiHtml('🏴‍☠️🏳️‍🌈🏁🚩🇬🇧🏴󠁧󠁢󠁷󠁬󠁳󠁿') === '🏴‍☠️🏳️‍🌈🏁🚩🇬🇧🏴󠁧󠁢󠁷󠁬󠁳󠁿');
  assert.ok(E.emojiHtml('🫱🏻‍🫲🏿').includes('/emoji/1faf1-1f3fb-200d-1faf2-1f3ff.svg'));
});
test('on the page: the picture, with its name for a screen reader; its words where no picture can go', () => {
  const { createElement: h, withEmoji, renderToStaticMarkup: html } = E, el = (type, props) => html(h(type, withEmoji(type, props)));
  assert.equal(el('p', { children: 'Yes ' + GOT }), `<p><e-text>Yes <e-moji class="e-ee17 own" role="img" aria-label="Got it">${GOT}</e-moji></e-text></p>`);
  assert.equal(el('option', { children: 'Yes ' + GOT }), '<option>Yes (Got it)</option>');
  assert.equal(el('button', { title: 'Yes ' + GOT, 'aria-label': LOST, children: 'x' }), '<button title="Yes (Got it)" aria-label="(I’m lost)">x</button>');
  assert.equal(el('input', { value: GOT, readOnly: true }), '<input readonly="" value="(Got it)"/>');
});
test('on paper and in a PDF', () => {
  E.setHave(HAVE);
  const page = E.emojiHtml(`<title>Yes ${GOT}</title><p title="${GOT}">Yes ${GOT}</p><svg><text>${LOST}</text></svg>`, 'https://x');
  assert.ok(!PRIVATE.test(page)); assert.match(page, /src="https:\/\/x\/emoji\/ee17\.svg\?v=\w+" alt="\(Got it\)"/); assert.ok(page.includes('<title>Yes (Got it)</title>') && page.includes('<text>(I’m lost)</text>'));
  E.setHave({ v: '', codes: '' }); assert.equal(E.emojiHtml(`<p>Yes ${GOT}</p>`), '<p>Yes (Got it)</p>'); E.setHave(HAVE);
});
test('Word and PowerPoint files', async () => {
  const file = (x) => new Blob([zipSync({ 'word/document.xml': strToU8(`<w:t>Yes${x}</w:t>`), 'word/media/a.png': new Uint8Array([1, 2]) })]);
  const out = unzipSync(new Uint8Array(await (await E.officeWords(file(GOT))).arrayBuffer()));
  assert.equal(strFromU8(out['word/document.xml']), '<w:t>Yes (Got it)</w:t>'); assert.deepEqual([...out['word/media/a.png']], [1, 2]);
  const same = file(''); assert.equal(await E.officeWords(same), same);
});
test('a copy: words outside, the emoji again in our own editors', () => {
  const html = E.ownOut(`<p title="${GOT}">Yes ${GOT}</p>`);
  assert.equal(html, '<p title="(Got it)">Yes <span data-own-emoji="ee17">(Got it)</span></p>');
  assert.equal(E.ownIn(html), `<p title="(Got it)">Yes ${GOT}</p>`);
  assert.equal(E.ownIn('<span data-own-emoji="eefe">(Emoji)</span>'), '<span data-own-emoji="eefe">(Emoji)</span>');
});
test('emails and notifications', async () => {
  assert.equal(esc(`<b>${GOT}`), '&lt;b&gt;(Got it)'); assert.equal(oldEsc(GOT), '(Got it)');
  const sent = [];
  await sendDevices([{ id: 'a', token: 't' }], { title: 'Sofia', body: 'Yes ' + GOT, link: '/' }, 60, { send: async (m) => { sent.push(m); }, remove: async () => {} });
  assert.equal(sent[0].data.body, 'Yes (Got it)'); assert.equal(sent[0].webpush.notification.body, 'Yes (Got it)');
});
test('everything that sends or saves words uses them', () => {
  // The places that write a file, an email or a request of their own: each has to name the words helper.
  for (const f of ['src/collab/word/finish.ts', 'src/slides/pptx.ts', 'src/lib/worksheet.ts', 'src/lessonPlan/planDocx.ts', 'src/lib/reportFiles.ts', 'src/lib/folderExport.ts', 'src/lib/survey.ts', 'src/lib/reports.ts', 'src/lib/callHistory.ts', 'src/quiz/ResultsPage.tsx', 'src/lib/archive.ts', 'src/offline/export.ts', 'src/lib/speech.ts', 'functions/speech/say-text.js', 'functions/notifications/class-emails.js', 'functions/emails/render.js', 'functions/ai/provider.js']) assert.match(readFileSync(f, 'utf8'), /\b(inWords|allInWords|officeWords|spoken)\(/, f);
});
test('search finds it by its words, and text as code keeps it', () => {
  const l = [E.indexed({ key: 'a', group: 'Messages', title: 'Sofia', text: 'Sorry ' + LOST, to: '/', icon: 'x' })];
  const [hit] = E.search(l, 'lost'); assert.equal(hit.e.key, 'a'); assert.equal(hit.snippet.match, 'lost');
  assert.equal(E.protect(`a ${GOT}\ue000`), `a ${GOT}`);
});
