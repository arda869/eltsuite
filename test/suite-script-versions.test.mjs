import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

// Versions in SuiteScript: A/B/C/D and Easier/Standard/Challenge, written one after another.
async function load(entry, name) {
  const built = await build({ entryPoints: [entry], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
  const file = new URL(`./.${name}-bundle.mjs`, import.meta.url);
  await writeFile(file, built.outputFiles[0].text);
  try { return await import(file.href); } finally { await unlink(file); }
}
const B = { ...await load('src/lib/suiteScriptBundle.ts', 'suite-script-versions-bundle'), ...await load('test/old-suitescript.ts', 'suite-script-versions-writer') };

const task = (title, version, body = 'Talk to your partner.') => `@task(\n  title: ${JSON.stringify(title)},\n  kind: "task"${version ? `,\n  version: ${JSON.stringify(version)}` : ''}\n)\n@content()\n${body}\n@endtask()`;
const activity = (...tasks) => `SuiteScript v1\n@activity(\n  title: "Hotel roleplay",\n  level: "B1"\n)\n${tasks.join('\n')}\n@endactivity()`;

test('learner A and B and level versions parse as version sets', () => {
  const { bundle, errors } = B.parseSuiteScriptBundle(activity(task('Warm-up'), task('Roleplay', 'A'), task('Roleplay', 'Learner B'), task('Reading', 'easier'), task('Reading', 'Standard'), task('Reading', 'Challenge'), task('Wrap-up')));
  assert.deepEqual(errors, []);
  assert.deepEqual(bundle.activity.tasks.map(t => t.version ?? null), [null, 'A', 'B', 'Easier', 'Standard', 'Challenge', null]);
  assert.deepEqual(B.suiteScriptVersionSets(bundle.activity.tasks), [[1, 2], [3, 4, 5]]);
});

test('a repeated label starts a new set, so two A/B tasks can follow each other', () => {
  const { bundle, errors } = B.parseSuiteScriptBundle(activity(task('Cards', 'A'), task('Cards', 'B'), task('Questions', 'A'), task('Questions', 'B')));
  assert.deepEqual(errors, []);
  assert.deepEqual(B.suiteScriptVersionSets(bundle.activity.tasks), [[0, 1], [2, 3]]);
});

test('unknown labels and too many versions are explained', () => {
  assert.match(B.parseSuiteScriptBundle(activity(task('Roleplay', 'Customer'), task('Roleplay', 'B'))).errors[0], /Line \d+: Unknown version "Customer"\. Use A, B, C, D or Easier, Standard, Challenge\./);
  const five = B.parseSuiteScriptBundle(activity(task('X', 'A'), task('X', 'B'), task('X', 'C'), task('X', 'D'), task('X', 'Easier')));
  assert.deepEqual(five.errors, []); // the level label starts a new set
  assert.deepEqual(B.suiteScriptVersionSets(five.bundle.activity.tasks), [[0, 1, 2, 3], [4]]);
});

test('versions in a copied script read back', () => {
  const source = activity(task('Roleplay', 'A'), task('Roleplay', 'B'));
  const once = B.parseSuiteScriptBundle(source).bundle;
  const again = B.parseSuiteScriptBundle(B.toSuiteScriptBundle(once)).bundle;
  assert.deepEqual(again.activity.tasks.map(t => t.version), ['A', 'B']);
  assert.match(B.toSuiteScriptBundle(once), /version: "B"/);
});

test('a copied single version still parses and keeps its label', () => {
  const { bundle, errors } = B.parseSuiteScriptBundle(`SuiteScript v1\n${task('Roleplay', 'B')}`);
  assert.deepEqual(errors, []);
  assert.equal(bundle.task.version, 'B');
});
