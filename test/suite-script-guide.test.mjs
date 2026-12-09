// The AI guidance teachers copy into their own AI chat: its examples must paste as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: ['suiteScript', 'suiteScriptGuide'].map(m => `export * from './src/lib/${m}.ts'`).join('\n') + "\nexport { validateActivity, configFromNode } from './src/communicative/model.ts';", resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'node', write: false, plugins: [{ name: 'offline-task-id', setup(b) {
  b.onResolve({ filter: /^\.\/tasks$/ }, () => ({ path: 'task-id', namespace: 'fixture' }));
  b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const newId = () => crypto.randomUUID()' }));
} }] });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const guide = api.suiteScriptGuide([]);
const elements = [...guide.matchAll(/^@element\([\s\S]*?^\)$/gm)].map(m => m[0]);

test('every communicative activity example pastes and is ready to start', () => {
  const kinds = [];
  for (const example of elements) {
    const { content, errors } = api.parseSuiteScript('SuiteScript v1\n' + example);
    assert.deepEqual(errors, [], example.slice(0, 80));
    const node = content[0];
    assert.equal(node.type, 'communicativeActivity');
    kinds.push(node.attrs.kind);
    // Only the placeholder IDs, which pasting replaces, stand between the example and a startable activity.
    const issues = api.validateActivity(api.configFromNode(node)).filter(issue => issue.field !== 'id');
    assert.deepEqual(issues, [], node.attrs.kind);
    assert.ok(node.attrs.id && node.content.every(card => card.attrs.activityItemId), 'placeholder IDs for pasting to replace');
  }
  assert.deepEqual(kinds, ['findSomeone', 'survey', 'cue']);
});

test('a script in a chat code block pastes the same as the bare script', () => {
  const bare = 'SuiteScript v1\nListen for the @bold("room number").';
  for (const fenced of ['```\n' + bare + '\n```', '```suitescript\n' + bare + '\n```\n', '\n```text\r\n' + bare.replace('\n', '\r\n') + '\r\n```']) {
    assert.ok(api.isSuiteScript(fenced), fenced);
    assert.deepEqual(api.parseSuiteScript(fenced), api.parseSuiteScript(bare));
  }
  assert.ok(!api.isSuiteScript('```\nNot a script\n```'));
  assert.equal(api.unfenceSuiteScript('```js\nconst a = 1\n```'), '```js\nconst a = 1\n```');
});

test('the guidance asks the AI to work with the teacher and check its answer', () => {
  for (const part of ['WORKING WITH THE TEACHER', 'COMMUNICATIVE ACTIVITIES', 'CHECK BEFORE YOU ANSWER', 'one code block']) assert.ok(guide.includes(part), part);
  assert.ok(!/no Markdown fences/.test(guide));
});
