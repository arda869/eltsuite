// Emoji without a browser: finding every one in the official list, the names of their pictures, skin tones, the old
// icons, short names, search, and what typing a colon does and doesn't do. Run: node test/emoji.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';

const built = await build({ stdin: { contents: `export * from './src/emoji/parse.ts'; export * from './src/emoji/icons.ts'; export * from './src/emoji/data.ts'; export { withEmoji } from './src/emoji/draw.ts'; export { emojiHtml, setHave } from './src/emoji/pictures.ts'; export { renderToStaticMarkup } from 'react-dom/server'; export { createElement, Fragment } from 'react';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'node', loader: { '.css': 'empty' }, logLevel: 'error' });
const mod = { exports: {} };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, (await import('node:module')).createRequire(import.meta.url));
const E = mod.exports, all = readFileSync('test/fixtures/emoji/all.txt', 'utf8').trim().split('\n').map((l) => l.split(' '));

test('every emoji in the official list is one emoji, with the name of its picture', () => {
  assert.equal(all.length, 3963);
  for (const [code, e] of all) {
    assert.deepEqual(E.piecesOf(`a${e}b`), [{ t: 'a' }, { t: e, code }, { t: 'b' }], code);
    assert.ok(E.isEmoji(e), code);
  }
  // Side by side too: nothing runs into its neighbour (two flags are two flags).
  const row = all.map(([, e]) => e);
  assert.deepEqual(E.piecesOf(row.join('')).map((p) => p.t), row);
});
test('joined, toned, keycap and flag', () => {
  const codes = (s) => E.piecesOf(s).filter((p) => p.code).map((p) => p.code);
  assert.deepEqual(codes('👩🏽‍🏫👨‍👩‍👧‍👦❤️‍🔥🏴󠁧󠁢󠁥󠁮󠁧󠁿🇬🇧🇹🇷1️⃣#️⃣👍🏽'), ['1f469-1f3fd-200d-1f3eb', '1f468-200d-1f469-200d-1f467-200d-1f466', '2764-200d-1f525', '1f3f4-e0067-e0062-e0065-e006e-e0067-e007f', '1f1ec-1f1e7', '1f1f9-1f1f7', '31-20e3', '23-20e3', '1f44d-1f3fd']);
  assert.deepEqual(codes('❤ ❤️'), ['2764', '2764']); // a heart without its mark
});
test('ordinary text and the signs the app writes with are left alone', () => {
  for (const s of ['', 'Hello, 10:30', '#1 and *2*', '✓ ✗ ★ ☆ ♪ ✎ → … “ ”', '☺ ♥ ©', '✔ ☎ ❤\uFE0E', 'café £5 日本語']) { assert.equal(E.hasEmoji(s), false, s); assert.deepEqual(E.piecesOf(s), [{ t: s }]); }
});
test('skin tones: every emoji that has them, in each one', () => {
  const real = new Set(all.map(([, e]) => e));
  for (const e of E.rowsOf(E.LIST)) {
    if (!e.tones) assert.equal([1, 2, 3, 4, 5].some((t) => real.has(E.toned(e.char, t)) && E.toned(e.char, t) !== e.char), false, e.char);
    else for (const t of [1, 2, 3, 4, 5]) assert.ok(real.has(E.toned(e.char, t)), e.char + t);
    assert.equal(E.toned(e.char, 0), e.char);
  }
});
test('the old icons and reactions each have an emoji in the list', () => {
  const real = new Set(all.map(([, e]) => e)), was = ['smile', 'grin', 'wink', 'love', 'neutral', 'think', 'wow', 'sad', 'laugh', 'cool', 'thumbsup', 'thumbsdown', 'clap', 'wave', 'check', 'cross', 'question', 'exclaim', 'star', 'heart', 'fire', 'trophy', 'idea', 'book', 'pen', 'speak', 'listen', 'pair', 'group', 'clock', 'search', 'target', 'flag', 'home', 'globe', 'plane', 'food', 'coffee', 'music', 'camera', 'gift', 'sun', 'rain', 'money', 'phone'];
  assert.deepEqual(Object.keys(E.OLD_ICONS), was);
  for (const k of was) assert.ok(real.has(E.OLD_ICONS[k][0]), k);
  assert.equal(new Set(was.map((k) => E.OLD_ICONS[k][0])).size, was.length);
  assert.equal(E.oldIcon('constructor'), undefined);
  assert.equal(E.reactionKey('👍'), 'thumbsup'); assert.equal(E.reactionKey('🎉'), '🎉');
});
test('short names people expect', () => {
  const by = E.bookOf(E.LIST);
  for (const [name, e] of Object.entries({ smile: '😄', smiley: '😃', thumbsup: '👍', '+1': '👍', '-1': '👎', heart: '❤️', tada: '🎉', wave: '👋', clap: '👏', fire: '🔥', 100: '💯', joy: '😂', cry: '😢', pray: '🙏', eyes: '👀', white_check_mark: '✅', x: '❌', rocket: '🚀', slightly_smiling_face: '🙂', gb: '🇬🇧', SMILE: '😄' })) assert.equal(E.byName(by, name)?.char, e, name);
  assert.equal(E.byName(by, 'nosuchname'), undefined);
});
test('search: best first, in teachers’ words, with or without their spaces', () => {
  const by = E.bookOf(E.LIST), top = (q) => E.searchEmoji(by, q, 8).map((e) => e.char);
  for (const [q, e] of [['smiley', '😃'], ['smile', '😄'], ['tick', '✅'], ['welldone', '👏'], ['well_done', '👏'], ['well done', '👏'], ['homework', '📝'], ['thumb', '👍'], ['heart', '❤️'], ['teacher', '🧑‍🏫'], ['+1', '👍'], ['aubergine', '🍆']]) assert.ok(top(q).slice(0, 2).includes(e), q + ': ' + top(q).join(''));
  assert.deepEqual(top('zzzz'), []);
  assert.ok(top('sm').length === 8);
});
test('a colon starts a name only where one could be', () => {
  const name = (s) => E.nameBefore(s)?.name;
  for (const [s, n] of [[':sm', 'sm'], ['Hello :smile', 'smile'], ['(:he', 'he'], ['👍:he', 'he'], ['👍🏽:he', 'he'], ['❤️:he', 'he'], [':+1', '+1'], [':-1', '-1']]) assert.equal(name(s), n, s);
  for (const s of [':', ':s', '10:30', '3:2', 'ratio 16:9', 'Anna:hello', 'Anna: hello', 'https://x', 'C:doc', 'Note: this', 'a ::ab', ':smile face', '/x:ab', ':30', 'https://a.b/c:de']) assert.equal(name(s), undefined, s);
  assert.deepEqual(E.closedName('Well done :tada:'), { from: 10, name: 'tada' });
  assert.equal(E.closedName(':100:')?.name, '100');
  for (const s of ['at 10:30:', 'x:tada:', ':ta da:', '::', '12:30:45:']) assert.equal(E.closedName(s), null, s);
});
test('a typed smiley, and what only looks like one', () => {
  const got = (s, enter) => E.smileyBefore(s, enter)?.emoji;
  for (const [s, e] of [[':)', '🙂'], ['Thanks :)', '🙂'], ['ok ;)', '😉'], ['oh :(', '🙁'], ['ha :D', '😃'], [':-)', '🙂'], [':P', '😛'], ['I <3 ', '❤️']]) assert.equal(got(s), e, s);
  assert.equal(got('I <3', true), '❤️');
  for (const s of ['10:30', '(see 1:2)', 'a:)', 'list:D', ':p', ':d', '<3', 'x <3', '<30 ', 'if n<3 ', '10:D', 'f(x;)', 'http:)', 'a;)']) assert.equal(got(s), undefined, s);
  assert.equal(got('a :)', true), undefined); // already done as it was typed
  assert.deepEqual(E.smileyBefore('I <3 '), { from: 2, to: 4, emoji: '❤️' });
});
test('drawn text keeps its characters, in one piece, and only where a picture can go', () => {
  const { createElement: h, withEmoji, renderToStaticMarkup: html, Fragment } = E, el = (type, props) => html(h(type, withEmoji(type, props)));
  assert.equal(el('p', { children: 'Hi 😀 there' }), '<p><e-text>Hi <e-moji class="e-1f600">😀</e-moji> there</e-text></p>');
  assert.equal(el('b', { children: ['Hi ', '👍🏽', 3] }), '<b>Hi <e-moji class="e-1f44d-1f3fd">👍🏽</e-moji>3</b>');
  assert.equal(el('b', { children: [['a', '🎉']] }), '<b>a<e-moji class="e-1f389">🎉</e-moji></b>');
  assert.equal(el(Fragment, { children: '😀' }), '<e-moji class="e-1f600">😀</e-moji>');
  for (const type of ['option', 'textarea', 'code', 'title', 'text', 'e-moji']) { const p = { children: '😀' }; assert.equal(withEmoji(type, p), p, type); }
  const same = { children: 'No emoji ✓' }; assert.equal(withEmoji('p', same), same);
  const own = { children: '😀' }; assert.equal(withEmoji(() => null, own), own); // a component draws its own words
});
test('printed pages: a picture where there is one, else the character; never in tags, styles or drawings', () => {
  const src = '<style>.a{content:"😀"}</style><p title="😀">Hi 😀 🎉</p><svg><text>😀</text></svg>';
  E.setHave({ v: '', codes: '' }); assert.equal(E.emojiHtml(src), src);
  E.setHave({ v: 'ab', codes: '1f600' });
  assert.equal(E.emojiHtml(src, 'https://x'), src.replace('Hi 😀', 'Hi <img class="e-pic" src="https://x/emoji/1f600.svg?v=ab" alt="😀" style="display:inline-block;width:1.2em;height:1.2em;max-width:none;margin:0 .03em;border:0;border-radius:0;vertical-align:-.25em;object-fit:contain">'));
  // Words already drawn for the screen are drawn once.
  assert.equal(E.emojiHtml('<b><e-text>a <e-moji class="e-1f600">😀</e-moji></e-text></b>').match(/<img/g).length, 1);
  E.setHave({ v: '', codes: '' });
});
test('the list of pictures there are', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'have-')), list = () => JSON.parse(readFileSync(path.join(dir, 'have.json'), 'utf8')), run = () => execFileSync(process.execPath, ['scripts/emoji-have.mjs', dir], { stdio: 'pipe' });
  try {
    run(); assert.deepEqual(list(), { v: '', codes: '' });
    for (const f of ['1f600.svg', '2764.svg', 'smile.svg', 'notes.txt']) writeFileSync(path.join(dir, f), '<svg/>');
    run(); const one = list(); assert.equal(one.codes, '1f600 2764'); assert.match(one.v, /^[0-9a-f]{8}$/);
    writeFileSync(path.join(dir, '2764.svg'), '<svg><!-- new --></svg>'); run(); assert.notEqual(list().v, one.v);
  } finally { rmSync(dir, { recursive: true }); }
  assert.ok(JSON.parse(readFileSync('public/emoji/have.json', 'utf8')).codes !== undefined);
});
test('a message of one to three emoji and nothing else is shown large', () => {
  for (const [s, n] of [['🎉', 1], [' 🎉 ', 1], ['👍🏽', 1], ['👩‍🏫', 1], ['👏❤️⭐', 3], ['👏 ❤️', 2], ['👏👏👏👏', 0], ['Well done 🎉', 0], ['3', 0], ['', 0]]) assert.equal(E.onlyEmoji(s), n, s);
});
