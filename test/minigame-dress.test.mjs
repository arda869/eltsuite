// The formatting and pictures of a minigame's words: old games stay as they were, the plain words win, nothing unknown gets
// through, and nothing that would give an answer away is shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const load = async (contents) => { const out = await build({ stdin: { contents, resolveDir: 'src/minigames', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' }); return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64')); };
const D = await load("export * from './dress'; export { playable, wholeItems } from './model'; export { questionOf, gatesOf } from './dashRules';");
const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) } : {}) });
const doc = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
const PIC = 'media:cat1', PIC2 = 'media:dog1';
const texts = (nodes) => nodes.map((n) => n.text ?? n.type).join('');

test('a game saved before is played exactly as it was', () => {
  const items = [{ w: ' ticket ', c: ' You need one for the train. ' }, { w: 'went | goed', c: 'She … home.', p: [PIC] }, { w: 'alone', c: '' }];
  assert.deepEqual(D.playable(items, 'popup'), [{ w: 'ticket', c: 'You need one for the train.' }, { w: 'went', c: 'She … home.', p: [PIC] }]);
  assert.equal(D.wardrobeOf({ game: 'popup', items: [items[0]] }), null, 'nothing to look up for a plain game');
  assert.equal(D.wardrobeOf({ game: 'popup', items: [{ w: 'a', c: 'b', p: [''] }] }), null);
});
test('formatting is kept beside the words, and the plain words win when they differ', () => {
  const it = { w: 'photograph', c: 'You take it.', rich: { w: doc(t('photo', 'bold'), t('graph')) } };
  assert.deepEqual(D.richLine(it, 'w'), [t('photo', 'bold'), t('graph')]);
  assert.equal(D.richLine({ ...it, w: 'photographs' }, 'w'), null, 'changed somewhere else');
  assert.equal(D.richLine(it, 'c'), null);
  assert.equal(D.richLine({ w: 'photo', c: '', rich: { w: doc(t('photo')) } }, 'w'), null, 'a document with no marks says nothing');
  assert.equal(D.wardrobeOf({ game: 'popup', items: [{ ...it, w: 'photographs' }] }), null);
});
test('what was saved is read through a list of what is known', () => {
  const bad = { type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'text', text: 'safe', marks: [{ type: 'bold', attrs: { onclick: 'x' } }, { type: 'link', attrs: { href: 'javascript:alert(1)' } }, { type: 'constructor' }, { type: 'textColor', attrs: { color: 'red;background:url(x)' } }] },
    { type: 'image', attrs: { src: 'x' } }, { type: 'constructor', attrs: {} }, { type: 'ipa', attrs: { text: '/seɪf/', listen: 'audio', audioId: 'a1', accent: 'XX' } }] }] };
  assert.deepEqual(D.cleanNodes(bad), [
    { type: 'text', text: 'safe', marks: [{ type: 'bold' }, { type: 'textColor', attrs: { color: 'grey' } }] },
    { type: 'ipa', attrs: { text: 'seɪf', accent: 'RP', showAccent: false, listen: 'off' } }]);
  for (const x of [null, 7, 'text', [], { type: 'doc' }, { content: 'x' }, { type: 'doc', content: [null, { type: 'paragraph', content: [{ type: 'text' }] }] }]) assert.deepEqual(D.cleanNodes(x), [], JSON.stringify(x));
  let deep = t('x'); for (let i = 0; i < 40; i++) deep = { type: 'paragraph', content: [deep] };
  assert.deepEqual(D.cleanNodes(deep), []);
  assert.equal(D.goodPicture('javascript:alert(1)'), ''); assert.equal(D.goodPicture('data:image/svg+xml;base64,AAAA'), ''); assert.equal(D.goodPicture('media:../x'), ''); assert.equal(D.goodPicture(PIC), PIC); assert.equal(D.goodPicture('//evil.example/x.png'), '');
});
test('a pronunciation beside a word is not part of the word, and alone it is', () => {
  const ipa = (text) => ({ type: 'ipa', attrs: { text, accent: 'RP' } });
  assert.equal(D.docWords(doc(t('ship '), ipa('ʃɪp'))), 'ship');
  assert.equal(D.docWords(doc(ipa('ʃɪp'))), '/ʃɪp/');
  assert.equal(D.docWords(doc(ipa('ʃɪp'), t(' | '), ipa('ʃiːp'))), '/ʃɪp/ | /ʃiːp/');
  assert.equal(D.docWords(doc(t('went '), { type: 'sym', attrs: { text: 'V2', shape: 'box' } })), 'went', 'a symbol is never an answer');
  assert.equal(D.docWords(doc({ type: 'stress', attrs: { syllables: ['pho', 'to'], stressed: 0 } })), 'photo');
});
test('each answer keeps its own formatting', () => {
  const it = { w: 'played | plaied | plaid', c: 'We … tennis.', rich: { w: doc(t('play'), t('ed', 'bold'), t(' | pla'), t('ied', 'bold'), t(' | pla'), t('id', 'bold')) } };
  const w = D.wardrobeOf({ game: 'track', items: [it] });
  assert.deepEqual(w.w('played').nodes, [t('play'), t('ed', 'bold')]); assert.deepEqual(w.w('plaied').nodes, [t('pla'), t('ied', 'bold')]); assert.equal(w.w('tennis'), undefined);
});
test('formatting or a picture on one answer only never points at it', () => {
  const only = { w: 'played | plaied', c: 'We … tennis.', rich: { w: doc(t('played', 'bold'), t(' | plaied')) } };
  assert.equal(D.wardrobeOf({ game: 'track', items: [only] })?.w('played')?.nodes, undefined); assert.equal(D.unfair('track', only), 'formatting');
  const pics = { w: 'It has whiskers.', c: 'cat | dog', cp: [PIC] };
  assert.equal(D.wardrobeOf({ game: 'noughts', items: [pics] })?.c('cat'), undefined); assert.equal(D.unfair('noughts', pics), 'pictures');
  assert.equal(D.wardrobeOf({ game: 'noughts', items: [{ ...pics, cp: [PIC, PIC2] }] }).c('dog').pic, PIC2); assert.equal(D.unfair('noughts', { ...pics, cp: [PIC, PIC2] }), '');
  const ship = { w: 'ship', c: 'sheep, chip', p: [PIC] };
  assert.equal(D.wardrobeOf({ game: 'safari', items: [ship] })?.w('ship'), undefined); assert.equal(D.wardrobeOf({ game: 'safari', items: [{ ...ship, cp: [PIC2, PIC2] }] }).w('sheep').pic, PIC2);
  const odd = { w: 'apple, pear, *carrot', c: 'It is a vegetable.', rich: { w: doc(t('apple, pear, *'), t('carrot', 'bold')) } };
  assert.equal(D.wardrobeOf({ game: 'odd', items: [odd] })?.w('carrot')?.nodes, undefined);
  const all = D.wardrobeOf({ game: 'odd', items: [{ ...odd, rich: { w: doc(t('apple', 'bold'), t(', '), t('pear', 'bold'), t(', '), t('*carrot', 'bold')) } }] });
  assert.deepEqual(all.w('carrot').nodes, [t('carrot', 'bold')], 'and never the star');
});
test('words that are the answer wait until the item is over', () => {
  const it = { w: 'photographer', c: 'pho-TO-gra-pher', rich: { w: doc(t('pho'), t('to', { type: 'sstress', attrs: { l: 'strong', s: 'dot' } }), t('grapher')) } };
  assert.equal(D.wardrobeOf({ game: 'drums', items: [it] }).w('photographer').late, true);
  assert.equal(D.wardrobeOf({ game: 'popup', items: [it] }).w('photographer').late, undefined);
  const bug = { w: 'She goes home.', c: 'She go home.', rich: { c: doc(t('She '), t('go', 'bold'), t(' home.')) } };
  assert.equal(D.wardrobeOf({ game: 'bugs', items: [bug] }).c('She go home.').late, true);
  const train = { w: 'She often reads. / Often she reads.', c: '', rich: { w: doc(t('She '), t('often', 'bold'), t(' reads. / Often she reads.')) } };
  assert.equal(texts(D.wardrobeOf({ game: 'train', items: [train] }).w('She often reads.').nodes), 'She often reads.');
});
test('a clue can be a picture alone, where there is a clue', () => {
  const it = { w: 'cat', c: '', cp: [PIC] };
  assert.equal(D.playable([it], 'popup').length, 1); assert.equal(D.playable([it], 'sort').length, 0); assert.equal(D.playable([it], 'drums').length, 0); assert.equal(D.playable([{ w: 'cat', c: '' }], 'popup').length, 0);
  assert.deepEqual(D.clueOf('popup', it), { pic: PIC, alt: 'Picture clue', only: true }); assert.equal(D.clueOf('popup', { ...it, about: { c0: { alt: 'A small animal asleep' } } }).alt, 'A small animal asleep');
  assert.equal(D.questionOf(it).ask, '', 'never the answer itself');
});
test('a picture is put in its place, and taken out, with what is said about it', () => {
  const it = { w: 'cat | dog', c: 'A pet' }, one = D.withPicture(it, 'w', 1, PIC2, { alt: 'A brown dog' });
  assert.deepEqual(one, { ...it, p: ['', PIC2], about: { w1: { alt: 'A brown dog' } } }); assert.deepEqual(D.withPicture(one, 'w', 1, ''), it);
  assert.deepEqual(D.partsIn('odd', 'w', { w: 'apple, , *carrot', c: '' }), [{ w: 'apple', k: 0 }, { w: 'carrot', k: 2 }]); assert.deepEqual(D.partsIn('noughts', 'c', { w: 'x', c: 'went / had gone' }), [{ w: 'went / had gone', k: 0 }]);
  const dress = (k, about) => D.wardrobeOf({ game: k, items: [{ w: 'cat', c: 'A pet', p: [PIC], ...(about ? { about: { w0: about } } : {}) }] }).w('cat');
  assert.equal(dress('popup').only, undefined, 'a picture with its word'); assert.equal(dress('popup', { words: false }).only, true); assert.equal(dress('missing').only, true, 'as it always was'); assert.equal(dress('missing', { words: true }).only, undefined);
});
