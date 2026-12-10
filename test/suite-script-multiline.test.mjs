import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

// A whole lesson or task opens in SuiteScript even when a task holds a command written over many
// lines, such as a board game. Only section and task markers are read line by line.
const built = await build({ entryPoints: ['src/lib/suiteScriptBundle.ts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
const file = new URL('./.suite-script-multiline-bundle.mjs', import.meta.url);
await writeFile(file, built.outputFiles[0].text);
const { parseSuiteScriptBundle, toSuiteScriptBundle } = await import(file.href);
await unlink(file);
const built2 = await build({ entryPoints: ['src/lib/suiteScriptFormat.ts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
const file2 = new URL('./.suite-script-multiline-format.mjs', import.meta.url);
await writeFile(file2, built2.outputFiles[0].text);
const { formatSuiteScript } = await import(file2.href);
await unlink(file2);
// As the editor shows it: formatted, so long commands run over several lines.
const shown = (bundle) => formatSuiteScript(toSuiteScriptBundle(bundle), {}, bundle.kind);

const board = { type: 'communicativeActivity', attrs: { id: 'opinion-board', kind: 'board', instruction: 'Roll the die and move.', settings: { mode: 'groups', mover: 'die' } }, content: [
  { type: 'pickCard', attrs: { title: 'Should children have a mobile phone?' } },
  { type: 'pickCard', attrs: { title: 'Is city life better than village life?' } },
] };
const task = (title, content) => ({ title, kind: 'task', instructions: [{ type: 'paragraph', content: [{ type: 'text', text: 'Play in groups.' }] }], content, teacherNotes: [], paperInstructions: [] });
const lesson = { kind: 'activity', activity: { title: 'Expressing opinions', tasks: [task('Useful language', [{ type: 'paragraph', content: [{ type: 'text', text: 'Talk.' }] }]), task('What do you think?', [board]), task('Wrap-up', [{ type: 'paragraph', content: [{ type: 'text', text: 'Done.' }] }])] } };

test('a lesson with a board game opens and reads back', () => {
  const source = shown(lesson);
  assert.match(source, /@(question|element)\(\n/, 'the board game is written over several lines');
  const { bundle, errors } = parseSuiteScriptBundle(source);
  assert.deepEqual(errors, []);
  assert.equal(bundle.activity.tasks.length, 3);
  assert.equal(bundle.activity.tasks[1].content[0].type, 'communicativeActivity');
  assert.equal(bundle.activity.tasks[1].content[0].content.length, 2);
});

test('a single task with a board game reads back', () => {
  const { bundle, errors } = parseSuiteScriptBundle(shown({ kind: 'task', task: task('What do you think?', [board]) }));
  assert.deepEqual(errors, []);
  assert.equal(bundle.task.content[0].attrs.kind, 'board');
});

test('a task left open still says so', () => {
  const source = shown(lesson).replace('@endtask()\n@task(', '@task(');
  const { errors } = parseSuiteScriptBundle(source);
  assert.match(errors[0], /Close the current task with @endtask\(\) first/);
});
