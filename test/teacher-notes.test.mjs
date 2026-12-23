// Teacher's notes on paper (src/lib/teacherNotes.ts): the shape of formatted and plain notes, and that no word is lost.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';

const out = await build({ stdin: { contents: "export * from './src/lib/teacherNotes.ts'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', external: ['firebase/*', 'react', 'react-dom', 'react-dom/*', 'react/*', '@tiptap/*'], loader: { '.css': 'empty', '.ttf': 'empty' } });
const { writeFileSync, mkdtempSync, rmSync } = await import('node:fs');
const dir = mkdtempSync('test/.teacher-notes-');
writeFileSync(`${dir}/x.mjs`, out.outputFiles[0].text);
const { noteParts, partBlocks, liftParts, byTask, hasAnswers } = await import(`${process.cwd()}/${dir}/x.mjs`);
rmSync(dir, { recursive: true });
const said = (parts) => parts.map((p) => `${p.role}/${p.label}: ${p.lines.map((l) => (l.kind === 'li' ? (l.n ?? '•') + ' ' : '') + l.text).join(' | ')}`);
const words = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ');

test('plain notes: headings, stages, numbered lines, answers and extra ideas', () => {
  const parts = noteParts({ text: 'Start in pairs.\nProcedure:\n1. Hand out the page.\n2) Write for five minutes.\n- Help them.\nAnswers: 1 went 2 saw\nWatch for: learners who say I have went.\nEarly finishers\nWrite more.' });
  assert.deepEqual(said(parts), ['plain/: Start in pairs.', 'plain/Procedure: 1 Hand out the page. | 2 Write for five minutes. | • Help them.', 'answers/Answers: 1 went 2 saw', 'aside/Watch for: learners who say I have went.', 'aside/Early finishers: Write more.']);
  assert.equal(hasAnswers({ text: 'Answers: 1 went' }), true);
  assert.equal(hasAnswers({ text: 'Ask for answers from pairs.' }), false);
});
test('a sentence with a colon stays a sentence', () => {
  assert.deepEqual(said(noteParts({ text: 'Write these words on the board: go, see, have.' })), ['plain/: Write these words on the board: go, see, have.']);
});
test('notes are escaped, and marks are kept', () => {
  const [p] = noteParts({ doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '<b>x</b> ' }, { type: 'text', text: 'been', marks: [{ type: 'italic' }] }] }] } });
  assert.equal(p.lines[0].html, '&lt;b&gt;x&lt;/b&gt; <i>been</i>');
});
test('lines about a task go to that task, when it exists', () => {
  const { rest, tasks } = byTask(noteParts({ text: 'Lead in: ask.\nTask 1: they write.\nTask 9: nothing.' }), new Set([1]));
  assert.equal(tasks.get(1)[0].html, 'They write.');
  assert.deepEqual(rest[0].lines.map((l) => l.text), ['Lead in: ask.', 'Task 9: nothing.']);
});
test('every prepared lesson’s notes keep all their words, with numbered steps', () => {
  const flat = (n) => (n.text ?? '') + (n.content ?? []).map(flat).join('') + (['paragraph', 'heading'].includes(n.type) ? ' ' : '');
  for (const file of readdirSync('resource-hub/prepared').filter((f) => f.endsWith('.json'))) {
    for (const task of JSON.parse(readFileSync(`resource-hub/prepared/${file}`, 'utf8')).lesson.tasks) {
      if (!task.notes) continue;
      const parts = noteParts({ doc: task.notes }), top = liftParts(parts);
      assert.equal(top.language.length > 0 && top.prepare.length > 0, true, file);
      const printed = words(parts.flatMap(partBlocks).join(' '));
      for (const word of words(flat(task.notes))) assert.ok(printed.includes(word), `${file}: “${word}” is missing`);
      const steps = parts.find((p) => p.label === 'Procedure').lines;
      assert.deepEqual(steps.map((l) => l.n), steps.map((_, i) => i + 1));
    }
  }
});
