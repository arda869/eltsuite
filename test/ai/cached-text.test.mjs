// Our own fixed words at the start of a request may be kept by the provider for half an hour (functions/ai/cached-text.js).
// The words sent and their order never change, nothing a person wrote can be in the part that is kept, and the money
// kept back and the ledger both know what writing it costs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { cacheOn, fixedLength, ourSchema, withCacheMark } from '../../functions/ai/cached-text.js';
import { generate } from '../../functions/ai/provider.js';
import { activityInstructions, activitySchema, taskCreationCatalogue, taskCreationSchema } from '../../functions/ai/activities.js';
import { nativeImportInstructions } from '../../functions/ai/material-contract.js';
import { importModelSchema } from '../../functions/ai/import-model.js';
import { importReviewInstructions, importReviewSchema } from '../../functions/ai/import-review.js';
import { fileTaskCreationContract } from '../../functions/ai/file-task-tools.js';
import '../../functions/ai/task-tools.js';
import { outlineSchema, planSchema } from '../../functions/ai/contract.js';
import { stageContract } from '../../functions/ai/sequence.js';
import { taskMediaGuidance } from '../../functions/ai/task-media.js';
import { RESERVATION_PER_CALL, cacheWriteFits, inputBudgetRate, modelInputLimit, modelOutputLimit, outputBudgetRate, usageCost } from '../../functions/ai/budget.js';
import { TEXT_MODELS } from '../../functions/ai/models.js';
import { calculateCost, normaliseUsage } from '../../functions/costs/pricing.js';

const CANARY = 'Mia Okafor’s own words, 07700 900123';
const taskSource = readFileSync('functions/ai/task-tools.js', 'utf8');
const words = (name) => new Function(`return ${new RegExp(`^const ${name}=(.*);$`, 'm').exec(taskSource)[1]}`)();
const makeTask = () => activityInstructions + words('ONE_ACTIVITY') + words('NATIVE_ELEMENTS') + taskCreationCatalogue(false) + '\n' + taskMediaGuidance;
const file = fileTaskCreationContract();
// What the longest jobs send. Each has something a person wrote in its input, and some have it in the instructions too.
const JOBS = {
  'a task': { name: 'task_activity', schema: taskCreationSchema(false), instructions: makeTask() },
  'a task in My Files': { name: 'file_task_ai', schema: file.schema, instructions: file.instructions },
  'an import': { name: 'rebuild', schema: importModelSchema(false), instructions: nativeImportInstructions, maxOutputTokens: 14000 },
  'an import, looked at again': { name: 'importRepair', schema: importModelSchema(false), instructions: nativeImportInstructions + '\nSOURCE REPAIR: ' + CANARY, maxOutputTokens: 14000 },
  'every task of a lesson': { name: 'activities', schema: stageContract('activities', activitySchema, { stages: [{ id: 'x', title: CANARY, aim: 'a', minutes: 20 }, { id: 'y', title: 'b', minutes: 20 }] }).schema, instructions: taskMediaGuidance + '\n' + activityInstructions + CANARY },
};
async function sentBy(args, on, usage, value = {}) {
  const was = process.env.ELT_AI_CACHE; if (on) process.env.ELT_AI_CACHE = 'on'; else delete process.env.ELT_AI_CACHE;
  let body, error, result; const counts = [];
  try {
    result = await generate({ apiKey: 'x', model: 'gpt-6.1-sol', input: { teacher: CANARY }, ...args, fetchImpl: async (url, options) => {
      const sent = JSON.parse(options.body); if (String(url).includes('input_tokens')) { counts.push(sent); return Response.json({ object: 'response.input_tokens', input_tokens: 30000 }); }
      body = sent; return Response.json({ status: 'completed', model: 'gpt-6.1-sol', output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }], usage });
    } });
  } catch (e) { error = e; } finally { if (was === undefined) delete process.env.ELT_AI_CACHE; else process.env.ELT_AI_CACHE = was; }
  assert.ok(body, error?.message); return { body, counts, result };
}

test('off unless it is turned on, and then the request is what it always was', async () => {
  assert.equal(cacheOn(), false);
  for (const args of Object.values(JOBS)) { const { body } = await sentBy(args, false); assert.equal(typeof body.instructions, 'string'); assert.deepEqual(body.prompt_cache_options, { mode: 'explicit' }); assert.ok(!JSON.stringify(body).includes('prompt_cache_breakpoint')); }
});
test('the same words in the same order, minus the marks; nobody’s words before the mark', async () => {
  for (const [label, args] of Object.entries(JOBS)) {
    const plain = await sentBy(args, false), marked = await sentBy(args, true), [dev, ...after] = marked.body.input;
    assert.equal(dev.role, 'developer', label);
    // Take the marks away and put the words back where they were: the two requests are one, byte for byte.
    const back = { ...marked.body, instructions: dev.content.map((c) => c.text).join(''), input: typeof plain.body.input === 'string' ? after[0].content : after, prompt_cache_options: { mode: 'explicit' } };
    assert.equal(after.length, 1); assert.equal(JSON.stringify(back, Object.keys(back).sort()), JSON.stringify(plain.body, Object.keys(plain.body).sort())); assert.deepEqual(back, plain.body, label);
    assert.deepEqual(marked.counts, plain.counts, 'what is counted is the plain request');
    // Everything up to the mark, with the answer format, which is kept as well.
    const marks = dev.content.filter((c) => c.prompt_cache_breakpoint); assert.equal(marks.length, 1); assert.equal(marks[0], dev.content[0]);
    assert.ok(!(marks[0].text + JSON.stringify(marked.body.text)).includes('Okafor'), label); assert.ok(JSON.stringify(after).includes('Okafor'));
    assert.ok(marks[0].text.length >= 6000);
    if (args.instructions.includes(CANARY)) assert.ok(dev.content[1].text.includes(CANARY)); else assert.equal(dev.content.length, 1, `${label}: all of it is ours`);
  }
});
test('two teachers send the same kept part', async () => {
  const one = await sentBy(JOBS['a task'], true), two = await sentBy({ ...JOBS['a task'], input: { teacher: 'Someone else, another class' } }, true);
  assert.equal(JSON.stringify([one.body.input[0], one.body.text]), JSON.stringify([two.body.input[0], two.body.text])); assert.notEqual(JSON.stringify(one.body.input[1]), JSON.stringify(two.body.input[1]));
});
test('one word that isn’t ours ends the kept part, wherever it stands, or stops it', () => {
  const long = activityInstructions, all = long + '\n' + taskMediaGuidance; assert.equal(fixedLength(all), all.length);
  assert.equal(fixedLength(CANARY + long), 0); assert.equal(fixedLength(long + '\n' + CANARY + taskMediaGuidance), long.length); assert.equal(fixedLength(long.slice(0, -1) + 'x'), 0);
  assert.equal(fixedLength(long + '\n\n\n' + CANARY), long.length, 'nor the line breaks before it');
  for (const schema of [outlineSchema, planSchema, activitySchema]) assert.equal(ourSchema(schema), true);
  for (const bad of [{ enum: [CANARY] }, { properties: { [CANARY]: {} } }, { $defs: { [CANARY]: {} } }, { description: CANARY }, { const: CANARY }]) {
    assert.equal(ourSchema({ type: 'object', ...bad }), false);
    const body = { instructions: long, input: 'x', text: {} }; assert.equal(withCacheMark(body, { type: 'object', ...bad }), body);
  }
  assert.equal(fixedLength(importReviewInstructions), importReviewInstructions.length); assert.equal(withCacheMark({ instructions: importReviewInstructions, input: 'x', text: {} }, importReviewSchema).prompt_cache_options, undefined, 'too short to be worth it');
  const body = { instructions: 'Short and ours.', input: 'x', text: {} }; assert.equal(withCacheMark(body, { type: 'object' }), body); assert.equal(withCacheMark({ ...body, instructions: long }, { type: 'object' }, () => false).instructions, long);
});
test('only constants are registered, as a module loads', () => {
  let found = 0;
  for (const name of readdirSync('functions', { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !f.includes('node_modules') && f !== 'ai/cached-text.js')) {
    const code = readFileSync(`functions/${name}`, 'utf8');
    for (const [line, call] of code.matchAll(/^.*\b(fixedText|fixedSchema)\((?!\)).*$/gm)) {
      if (/^import /.test(line)) continue; found++;
      assert.match(line, new RegExp(`^${call}\\(`), `${name}: at the top level only`);
      // Names from this module, and our own catalogues called with true or false. No text in place, nothing passed in.
      assert.match(line, /^\w+\((?:\.\.\.)?[\w.]+(?:\((?:true|false|\w+)?\))?(?:, ?(?:(?:\.\.\.)?[\w.]+(?:\((?:true|false|\w+)?\))?|\{ \$defs: \{ stageContent: \{\} \} \}|'#\/\$defs\/stageContent'))*\);$/, `${name}: ${line.slice(0, 160)}`);
    }
  }
  assert.ok(found >= 18, String(found));
});
test('the money kept back for a call covers what a write costs, for every OpenAI model', () => {
  for (const model of Object.keys(TEXT_MODELS).filter((m) => ['openai', undefined].includes(TEXT_MODELS[m].api))) {
    const input = modelInputLimit(model), output = modelOutputLimit(model);
    for (const written of [1000, 26000, 60000, input]) for (const out of [Math.min(2000, output), Math.min(14000, output), output]) for (const size of [Math.min(30000, input), input]) {
      const w = Math.min(written, size), used = usageCost({ model, inputTokens: size, outputTokens: out, cacheWriteTokens: w }), real = calculateCost(model, normaliseUsage(model, { usage: { input_tokens: size, output_tokens: out, total_tokens: size + out, input_tokens_details: { cached_tokens: 0, cache_write_tokens: w } } }, { cacheTtl: '30m' })).costMicroUsd;
      assert.ok(Number.isSafeInteger(real) && used >= real, `${model}: ${used} < ${real}`);
      if (cacheWriteFits(model, size, written, out)) assert.ok(used <= RESERVATION_PER_CALL, model);
    }
    assert.equal(usageCost({ model, inputTokens: 1000, outputTokens: 10 }), Math.ceil(1000 * inputBudgetRate(model) + 10 * outputBudgetRate(model)), 'nothing written, nothing changed');
  }
  assert.equal(cacheWriteFits('gpt-6.1-sol', modelInputLimit('gpt-6.1-sol'), 60000, modelOutputLimit('gpt-6.1-sol')), false, 'a full request is sent without a mark');
  assert.throws(() => usageCost({ model: 'gpt-6.1-sol', inputTokens: 10, outputTokens: 1, cacheWriteTokens: 11 }));
});
test('the ledger prices what was written and what was read', () => {
  const at = (details, options) => calculateCost('gpt-6.1-sol', normaliseUsage('gpt-6.1-sol', { usage: { input_tokens: 40000, output_tokens: 1000, total_tokens: 41000, input_tokens_details: details } }, options)).costMicroUsd;
  const plain = at({ cached_tokens: 0 }); assert.equal(plain, 40000 * 2 + 1000 * 10);
  assert.equal(at({ cached_tokens: 0, cache_write_tokens: 26000 }, { cacheTtl: '30m' }), plain + 26000 * 0.5); assert.equal(at({ cached_tokens: 26000 }), plain - 26000 * 1.9);
  assert.equal(at({ cached_tokens: 0, cache_write_tokens: 26000 }), null, 'a write we didn’t ask for has no price until we know its time');
  assert.equal(at({ cached_tokens: 0, cache_write_tokens: 26000 }, { cacheTtl: '12h' }), null);
  assert.equal(at({ cached_tokens: 0, cache_write_tokens: 26000, cache_write_tokens_details: { ttl_30m_tokens: 0, ttl_12h_tokens: 26000 } }, { cacheTtl: '30m' }), plain + 26000 * 3, 'what the provider says comes first');
});
test('what a write cost is in the budget', async () => {
  const sample = (n, root) => { if (n.$ref) return sample(n.$ref.split('/').slice(1).reduce((o, k) => o[k], root), root); if (n.anyOf) return sample(n.anyOf[0], root); if (n.enum) return n.enum[0]; if ('const' in n) return n.const;
    return n.type === 'object' ? Object.fromEntries(Object.entries(n.properties).map(([k, v]) => [k, sample(v, root)])) : n.type === 'array' ? Array.from({ length: n.minItems ?? 0 }, () => sample(n.items, root)) : n.type === 'integer' || n.type === 'number' ? n.minimum ?? 1 : n.type === 'boolean' ? true : 'x'.repeat(Math.max(1, n.minLength ?? 1)); };
  const value = sample(importReviewSchema, importReviewSchema), args = { name: 'importSenseCheck', schema: importReviewSchema, instructions: activityInstructions }, details = { cached_tokens: 0, cache_write_tokens: 8000 };
  assert.equal((await sentBy(args, true, { input_tokens: 9000, output_tokens: 10, input_tokens_details: details }, value)).result.usage.cacheWriteTokens, 8000);
  assert.equal((await sentBy(args, true, { input_tokens: 9000, output_tokens: 10, input_tokens_details: { cached_tokens: 8000 } }, value)).result.usage.cacheWriteTokens, undefined);
});
