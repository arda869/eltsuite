import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

// Teachers paste whole AI chat answers. The script is found in whatever surrounds it.
const built = await build({ entryPoints: ['src/lib/suiteScriptBundle.ts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
const file = new URL('./.suite-script-paste-anything-bundle.mjs', import.meta.url);
await writeFile(file, built.outputFiles[0].text);
const { parseSuiteScriptBundle } = await import(file.href);
await unlink(file);
const built2 = await build({ entryPoints: ['src/lib/suiteScript.ts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
const file2 = new URL('./.suite-script-paste-anything-core.mjs', import.meta.url);
await writeFile(file2, built2.outputFiles[0].text);
const { unfenceSuiteScript, isSuiteScript, parseSuiteScript } = await import(file2.href);
await unlink(file2);

const text = nodes => JSON.stringify(nodes);

test('a whole chat answer: chatter, a fenced block, more chatter', () => {
  const pasted = 'Sure. Here is your gap fill for B1 learners:\n\n```suitescript\nSuiteScript v1\nListen for the @bold("room number").\n```\n\nLet me know if you want an easier version.';
  assert.equal(unfenceSuiteScript(pasted), 'SuiteScript v1\nListen for the @bold("room number").');
  assert.ok(isSuiteScript(pasted));
  assert.deepEqual(parseSuiteScript(pasted).errors, []);
});

test('a copied chat message without fences: “Copy code” and chatter before the header are dropped', () => {
  const pasted = 'Here you go\nsuitescript\nCopy code\nSuiteScript v1\n@heading("At reception")\nAsk and answer.';
  assert.equal(unfenceSuiteScript(pasted), 'SuiteScript v1\n@heading("At reception")\nAsk and answer.');
});

test('several code blocks from several answers are joined in order with one header', () => {
  const pasted = 'Part one:\n```\nSuiteScript v1\nFirst paragraph.\n```\nAnd part two:\n```text\nSuiteScript v1\nSecond paragraph.\n```';
  assert.equal(unfenceSuiteScript(pasted), 'SuiteScript v1\nFirst paragraph.\nSecond paragraph.');
  const parsed = parseSuiteScript(pasted);
  assert.deepEqual(parsed.errors, []);
  assert.match(text(parsed.content), /First paragraph[\s\S]*Second paragraph/);
});

test('code blocks that are not SuiteScript are ignored', () => {
  const pasted = 'Example in Python:\n```python\nprint(1)\n```\n```\nSuiteScript v1\nOnly this.\n```';
  assert.equal(unfenceSuiteScript(pasted), 'SuiteScript v1\nOnly this.');
});

test('a whole activity pasted with chatter and a fence still opens as an activity', () => {
  const pasted = 'Here is the activity.\n```\nSuiteScript v1\n@activity(\n  title: "Hotel",\n  level: "B1"\n)\n@task(\n  title: "Roleplay",\n  kind: "task",\n  version: "A"\n)\n@content()\nYou are the guest.\n@endtask()\n@task(\n  title: "Roleplay",\n  kind: "task",\n  version: "B"\n)\n@content()\nYou are the receptionist.\n@endtask()\n@endactivity()\n```\nEnjoy the lesson.';
  const { bundle, errors } = parseSuiteScriptBundle(pasted);
  assert.deepEqual(errors, []);
  assert.equal(bundle.activity.tasks.length, 2);
});

test('ordinary text, and a script that is already clean, are left exactly as they are', () => {
  assert.equal(unfenceSuiteScript('Just a sentence.\n```\ncode\n```'), 'Just a sentence.\n```\ncode\n```');
  assert.equal(isSuiteScript('Just a sentence.'), false);
  const clean = 'SuiteScript v1\r\nHello.';
  assert.equal(unfenceSuiteScript(clean), clean);
});
