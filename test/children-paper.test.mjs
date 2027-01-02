// Paper for a class of children: a question that is the task's title prints, and an answer that is only an emoji is a picture.
// And a song's script waits while its task has gaps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';

// Two files may differ only in the case of their first letter (PageExtras.tsx, pageExtras.ts): each import gets its own.
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path); const path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };
const built = await build({ stdin: { contents: "export { flattenTask } from './src/lib/worksheet.ts'; export { worksheetHtml } from './src/lib/worksheetHtml.ts'; export { picOnly } from './src/lib/picOnly.ts'; export { autoScript, isGap, scriptGapsLine } from './src/lib/scriptGaps.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'text', '.svg': 'text', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' }, plugins: [withoutDesk(), exact], logLevel: 'error' });
const target = new URL('./.children-paper.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const m = await import(target.href).finally(() => unlink(target));
const doc = (...content) => ({ type: 'doc', content }), p = (...content) => ({ type: 'paragraph', content }), t = (text) => ({ type: 'text', text });
const choice = (...options) => ({ type: 'choice', attrs: { id: 'c1', options, correct: 0, display: 'radio' } }), mcq = (prompt) => ({ type: 'mcq', attrs: { id: 'm1', prompt, options: ['🐄', '🐖', '🐑'], correct: 0 } });
const task = (title, instructions, content, more = {}) => ({ id: 't', kind: 'task', title, instructions, content, ...more });
const words = (x) => x.blocks.flatMap((b) => (b.runs ?? []).map((r) => r.t ?? '')).join(' ').trim();

test('the title prints when it is what the task asks', () => {
  const animals = doc(p(choice('🐄', '🐖', '🐑')));
  assert.equal(words(m.flattenTask(task('Find the cow', 'Look and choose.', animals))), 'Find the cow');
  assert.equal(words(m.flattenTask(task('Find the cow', 'Look and choose.', doc(mcq(''))))), 'Find the cow');
  for (const [title, ins, content, more] of [
    ['Animals', 'Look and choose.', doc(p(t('Which is a cow?')), p(choice('🐄', '🐖')))], ['Animals', 'Look and choose.', doc(mcq('Which is a cow?'))], ['Task 2', 'Look and choose.', animals], ['Untitled task', 'Look and choose.', animals],
    ['Find the cow', 'Find the cow.', animals], ['Find the cow', '', animals], ['Animals', 'Write.', doc(p({ type: 'gap', attrs: { id: 'g', answers: ['a'] } }))], ['Find the cow', 'Look and choose.', animals, { keyed: true }],
  ]) assert.ok(!words(m.flattenTask(task(title, ins, content, more))).includes(title), `${title} / ${ins}`);
  assert.equal(words(m.flattenTask(task('Task 2', 'Look and choose.', doc(mcq(''))))), 'Choose an answer.', 'with nothing else to say');
});
test('an answer that is only an emoji', () => {
  for (const x of ['🐄', '🐄🐄', ' 👩‍🏫 ', '👍🏽', '❤️', '🇬🇧', '3️⃣', '🐄 🐖 🐑']) assert.equal(m.picOnly(x), true, x);
  for (const x of ['', 'a', '3', '🐄 cow', 'cow', '🐄🐄🐄🐄', '™', '#']) assert.equal(m.picOnly(x), false, x);
});
test('a Young learner sheet shows it as a picture', () => {
  const pairs = { type: 'match', attrs: { id: 'q', pairs: [{ left: '🐄', right: 'cow' }, { left: 'pig', right: '🐖' }], extras: [] } };
  const html = (lessonStyle) => m.worksheetHtml('Farm', [{ kind: 'task', task: m.flattenTask(task('A', 'Look.', doc(p(t('Find the cow.')), p(choice('🐄', 'a pig')), pairs)), lessonStyle) }], { lessonStyle, header: true, key: false, notes: false, paper: 'A4', media: {}, accent: '#8a6d3b' });
  const young = html('young'), size = /\.pic-w \{ font-size: ([\d.]+)em/;
  assert.equal(young.match(/class="(m-t )?pic-w"/g)?.length, 3); assert.ok(Number(size.exec(young)?.[1]) >= 2); assert.ok(!size.test(html('adult')), 'another style shows it as it was');
});
test('the script of a new recording waits while the task has gaps, and never changes what the teacher chose', () => {
  const song = (attrs) => ({ type: 'media', attrs: { kind: 'audio', scriptMode: 'karaoke', scriptAuto: true, ...attrs } });
  assert.equal(m.autoScript(song(), true), 'after'); assert.equal(m.autoScript(song(), false), null); assert.equal(m.autoScript(song({ scriptMode: 'after' }), false), 'karaoke'); assert.equal(m.autoScript(song({ scriptMode: 'after' }), true), null);
  for (const a of [{ scriptAuto: false }, { scriptAuto: false, scriptMode: 'button' }, { kind: 'video' }]) assert.equal(m.autoScript(song(a), true), null, JSON.stringify(a));
  assert.match(m.scriptGapsLine(song({ scriptMode: 'after' }).attrs, true), /after listening/); assert.match(m.scriptGapsLine({ scriptMode: 'karaoke' }, true), /find the answers/); assert.equal(m.scriptGapsLine({ scriptMode: 'none' }, true), ''); assert.equal(m.scriptGapsLine({ scriptMode: 'karaoke' }, false), '');
  for (const n of [{ type: 'gap' }, { type: 'dropgap' }, { type: 'choice' }, { type: 'pq', attrs: { kind: 'gapped' } }]) assert.ok(m.isGap(n)); assert.ok(!m.isGap({ type: 'mcq' }));
});
