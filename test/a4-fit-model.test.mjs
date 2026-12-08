import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/lib/a4Fit.ts'; export * from './src/lib/paperPlacement.ts'; export * from './src/lib/questions.ts'; export * from './src/lib/suiteScript.ts'; export * from './src/lib/collectionHeader.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL('./.a4-fit-model.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const { a4Images, a4ExportTasks, applyImagePlacement, paperPlacement, splitKey, mergeKey, parseSuiteScript, toSuiteScript, COLLECTION_LEVEL_COLOURS, collectionLevel } = await import(target.href);
await unlink(target);
const placement = { widthMm: 84, heightMm: 63, fit: 'contain', lockAspect: true, clearanceMm: 2 };
const brief = { kind: 'image', style: 'Suite Ink', size: '4:3', use: 'print', alt: 'Two bags', scene: 'Two bags on a counter', variant: 'Learner B', only: 'A red tag', same: 'Bag shapes', absent: '', placement };
const draft = { kind: 'task', task: { title: 'Lost property', kind: 'task', instructions: [], teacherNotes: [], paperInstructions: [], content: [{ type: 'paragraph', content: [{ type: 'mediaBrief', attrs: { id: 'scene-b', brief } }] }, { type: 'paragraph', content: [{ type: 'text', text: 'Describe the difference without showing your picture.' }] }] } };

test('placement round-trips through SuiteScript and stays attached to the correct placeholder', () => {
  const parsed = parseSuiteScript(toSuiteScript(draft.task.content));
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.content[0].content[0].attrs.brief.placement, placement);
  const image = a4Images(draft)[0];
  const next = applyImagePlacement(draft, image, { ...placement, widthMm: 100, heightMm: 75, xMm: 13, yMm: 40, page: 2 });
  assert.equal(a4Images(next)[0].placement.page, 2);
  assert.equal(a4Images(draft)[0].placement.widthMm, 84, 'Changing layout must not mutate the previous revision');
  assert.equal(next.task.content[1].content[0].text, draft.task.content[1].content[0].text, 'A layout correction must retain learning content');
  assert.equal(a4ExportTasks(next)[0].content.content[0].content[0].type, 'picture');
  assert.equal(next.task.content[0].content[0].type, 'mediaBrief', 'Measuring must not generate or replace an asset');
});

test('a finished asset retains its brief only in the private teacher key, even without an ID', () => {
  for (const id of ['finished-picture', undefined]) {
    const picture = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { ...(id ? { id } : {}), src: 'media:picture', alt: 'Two bags', placement, generatedBrief: brief } }] }] };
    const split = splitKey(picture);
    assert(!JSON.stringify(split.content).includes('red tag'));
    assert(!JSON.stringify(split.content).includes('generatedBrief'));
    assert.deepEqual(split.content.content[0].content[0].attrs.placement, placement);
    const restored = mergeKey(split.content, split.key);
    assert.deepEqual(restored.content[0].content[0].attrs.generatedBrief, brief);
  }
});

test('physical geometry rejects malformed, partial and unsafe coordinates', () => {
  for (const patch of [{ widthMm: 0 }, { heightMm: Infinity }, { page: 1.5 }, { xMm: 13 }, { xMm: -1, yMm: 20 }, { fit: 'script' }, { unknown: 'value' }]) assert.throws(() => paperPlacement({ ...placement, ...patch }));
  assert.deepEqual(Object.keys(COLLECTION_LEVEL_COLOURS), ['A1', 'A2', 'A2/B1', 'B1', 'B2', 'C1']);
  assert.equal(collectionLevel('A2–B1'), 'A2/B1');
});

test('fit preview preserves existing image presets until an explicit placement is applied', () => {
  const current = structuredClone(draft);
  current.task.content[0].content[0] = { type: 'picture', attrs: { src: 'media:existing', size: 'full', w: 0, alt: 'Original picture' } };
  const image = a4ExportTasks(current)[0].content.content[0].content[0];
  assert.equal(image.attrs.size, 'full');
  assert.equal(image.attrs.placement, undefined);
});
