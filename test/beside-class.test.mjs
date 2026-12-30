// What stands beside the lessons in a class: what counts as work, a note's words, a link's address and a quick question.
// Run with: node --test test/beside-class.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const noFirebase = { name: 'no-firebase', setup(b) {
  b.onResolve({ filter: /\/firebase$/ }, () => ({ path: 'firebase', namespace: 'none' }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const app = {}, db = {}, rtdb = {}, auth = {}, storage = {};' }));
} };
const bundle = await build({ stdin: { contents: "export * from './src/lib/itemKind.ts'; export * from './src/beside/ask.ts'; export * from './src/beside/link.ts'; export { cleanNote, noteTitle, noteWords } from './src/beside/noteText.tsx'; export { countWords } from './src/lib/classList.ts'; export { hostOf } from './src/editor/linkUrl.ts';", resolveDir: process.cwd() }, plugins: [noFirebase],
  bundle: true, write: false, outdir: 'unused', format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('materials and a quick question are never work, whatever they are', () => {
  for (const [tool, label] of [['doc', 'Collab document'], ['pdf', 'PDF'], ['link', 'Web link'], ['media', 'Recording or video'], ['file', 'File'], ['folder', 'Folder'], ['note', 'Note'], ['ask', 'Quick question'], ['survey', 'Survey']]) {
    const item = { type: 'material', tool };
    assert.equal(m.toolOf(item), tool); assert.equal(m.kindLabel(item), label); assert.ok(m.isMaterial(item)); assert.ok(!m.isWork(item)); assert.ok(m.isAlone(item)); assert.equal(m.feedbackOf(item), null); assert.ok(m.KIND_ICON[m.kindOfItem(item)]);
  }
  assert.ok(m.isWork({ type: 'practice', tool: 'doc' }), 'a document learners write in is handed in'); assert.equal(m.toolOf({ type: 'practice', givenPdf: { file: 'f' } }), 'pdf');
  assert.equal(m.kindLine({ type: 'material', tool: 'media', video: true }), 'Video'); assert.equal(m.kindLine({ type: 'material', tool: 'media', video: false }), 'Recording');
  assert.deepEqual(['doc', 'pdf', 'link', 'media'].map((tool) => m.kindNoun({ type: 'material', tool, video: false })), ['Collab document', 'PDF', 'web link', 'recording']);
});
test('a class with materials only isn’t empty, and they are not self-practice', () => {
  assert.equal(m.countWords([{ type: 'material' }]), 'Materials only'); assert.equal(m.countWords([{ type: 'material' }, { type: 'practice' }]), '1 self-practice'); assert.equal(m.countWords([{ type: 'lesson' }, { type: 'material' }]), '1 lesson, none planned'); assert.equal(m.countWords([]), 'No lessons yet');
});
test('a link is https, and nothing else', () => {
  assert.equal(m.linkUrl(' https://example.com/a?b=1 '), 'https://example.com/a?b=1'); assert.equal(m.linkUrl('example.com/a'), 'https://example.com/a');
  for (const bad of ['', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'ftp://example.com', 'https://', 'two words']) assert.equal(m.linkUrl(bad), '', bad);
  assert.ok(!m.linkUrl('http://example.com').startsWith('http:'));
});
test('a note keeps bold, italic and links, and nothing else that was pasted', () => {
  const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks } : {}) }), note = m.cleanNote({ type: 'doc', content: [
    { type: 'heading', content: [t('Big')] }, { type: 'image', attrs: { src: 'https://example.com/x.png' } },
    { type: 'paragraph', attrs: { textAlign: 'center' }, content: [t('Read ', { type: 'bold' }, { type: 'highlight' }), t('this', { type: 'link', attrs: { href: 'https://example.com/', onclick: 'x' } }), t('bad', { type: 'link', attrs: { href: 'javascript:alert(1)' } })] }, { type: 'paragraph' }] });
  assert.deepEqual(note, { type: 'doc', content: [{ type: 'paragraph', content: [t('Read ', { type: 'bold' }), t('this', { type: 'link', attrs: { href: 'https://example.com/' } }), t('bad')] }] });
  assert.equal(m.noteTitle(note), 'Read thisbad'); assert.equal(m.noteTitle(null), 'Note'); assert.ok(m.noteTitle({ type: 'doc', content: [{ type: 'paragraph', content: [t('word '.repeat(40))] }] }).length <= 60);
});
test('a quick question has a question and two to six choices that are not the same', () => {
  const ask = (q, ...options) => ({ id: 'a', q, options, show: 'after' });
  assert.equal(m.askLacks(ask('', 'a', 'b')), 'Write the question first.'); assert.equal(m.askLacks(ask('Q', 'a', ' ')), 'Write two choices or more.'); assert.equal(m.askLacks(ask('Q', 'Yes', 'yes ')), 'Two choices are the same. Change one of them.'); assert.equal(m.askLacks(ask('Q', 'a', 'b')), '');
  assert.equal(m.cleanAsk(ask(' Q  ? ', ...'abcdefgh')).options.length, 6); assert.deepEqual(m.askQ(ask('Q', 'a', 'b')), { id: 'q', type: 'single', prompt: 'Q', options: ['a', 'b'] });
});
