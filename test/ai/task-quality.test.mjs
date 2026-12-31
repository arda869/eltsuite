import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { TEXT_ACTIONS, GATED_ACTIONS, PROVEN_MODELS, provenRouting } from '../../functions/ai/models.js';
import { liveRoutingFor, LIVE_ROUTING_DOCUMENT } from '../../functions/ai/live-routing.js';
import { generate } from '../../functions/ai/provider.js';
import { taskCreationGuidance, creationGuidanceFor } from '../../functions/ai/creation-guidance.js';
import { fileTaskCreationContract } from '../../functions/ai/file-task-tools.js';
import { asProven } from './proven-fixture.mjs';

const dbWith = data => ({ doc(path) { assert.equal(path, LIVE_ROUTING_DOCUMENT); return { get: async () => ({ exists: true, data: () => data }) }; } });
const schema = { type: 'object', additionalProperties: false, required: ['ok'], properties: { ok: { type: 'string', maxLength: 10 } } };
const openaiReply = { ok: true, json: async () => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: '{"ok":"yes"}' }] }], usage: { input_tokens: 10, output_tokens: 10 } }) };
async function sent(name, input = {}, extra = {}) {
  const calls = [];
  await generate({ apiKey: 'test', name, schema, input, instructions: 'Keep this action and output contract.', ...extra,
    fetchImpl: async (url, options) => { calls.push({ url, body: JSON.parse(options.body) }); return openaiReply; } });
  assert.equal(calls.length, 1);
  return calls[0];
}

test('task jobs run on their default model until another model passes the side-by-side test', async () => {
  assert.deepEqual([...GATED_ACTIONS].sort(), ['activities', 'editorial_repair', 'review', 'task_edit', 'task_keys']);
  assert.deepEqual(PROVEN_MODELS, {}, 'record a pass here only with its side-by-side result');
  const saved = { routes: {}, thinking: {} };
  for (const id of GATED_ACTIONS) { saved.routes[id] = 'deepseek-v4-pro'; saved.thinking[id] = 'max'; }
  saved.routes.teaching_dialogue = 'deepseek-v4-pro';
  for (const id of GATED_ACTIONS) {
    const action = TEXT_ACTIONS.find(entry => entry.id === id);
    const route = await liveRoutingFor(id, undefined, { db: dbWith(saved) });
    assert.equal(route.model, action.defaultModel, id);
    assert.equal(route.effort, action.defaultReasoningEffort, id + ' keeps the default thinking level');
  }
  assert.equal((await liveRoutingFor('teaching_dialogue', undefined, { db: dbWith(saved) })).model, 'deepseek-v4-pro', 'other jobs keep their saved route');
  assert.deepEqual(saved.routes.activities, 'deepseek-v4-pro', 'the stored settings are not changed');
  assert.ok(!Object.hasOwn(provenRouting(saved).routes, 'activities'));
});

test('a recorded pass lets a saved route run a task job', async () => {
  await asProven({ activities: 'deepseek-v4-pro' }, async () => {
    const route = await liveRoutingFor('activities', undefined, { db: dbWith({ routes: { activities: 'deepseek-v4-pro' }, thinking: { activities: 'high' } }) });
    assert.deepEqual(route, { model: 'deepseek-v4-pro', effort: 'high' });
    assert.ok(TEXT_ACTIONS.find(action => action.id === 'activities').models.includes('deepseek-v4-pro'));
  });
  assert.ok(!TEXT_ACTIONS.find(action => action.id === 'activities').models.includes('deepseek-v4-pro'));
});

test('a task request with an unproven saved route goes to the default provider', async () => {
  const call = await sent('activities', { brief: { level: 'B1' } }, { routingDb: dbWith({ routes: { activities: 'deepseek-v4-pro' }, thinking: { activities: 'medium' } }) });
  assert.match(call.url, /api\.openai\.com/);
  assert.equal(call.body.model, 'gpt-6.1-sol');
  assert.equal(call.body.reasoning.effort, 'low');
});

test('task design principles reach the jobs that make a task, once, and nowhere else', async () => {
  for (const name of ['activities', 'task_ideas', 'task_edit']) {
    const { body } = await sent(name, { brief: { level: 'B1' } });
    assert.equal(body.instructions.split('TASK DESIGN PRINCIPLES').length, 2, name);
    assert.ok(body.instructions.startsWith('Keep this action and output contract.'));
    assert.deepEqual(JSON.parse(body.input), { brief: { level: 'B1' } }, 'guidance is never sent as data');
  }
  for (const name of ['review', 'editorial_repair', 'task_keys', 'outline', 'plan', 'rebuild', 'importRepair', 'teaching_dialogue']) {
    const { body } = await sent(name);
    assert.doesNotMatch(body.instructions, /TASK DESIGN PRINCIPLES/, name);
  }
  const training = await sent('activities', { trainingProfile: { programme: 'Teacher development' } });
  assert.doesNotMatch(training.body.instructions, /TASK DESIGN PRINCIPLES/, 'teacher-training sessions keep their own standard');
  assert.equal(creationGuidanceFor('activities', {}), taskCreationGuidance);
});

test('the principles stay short and never add work', () => {
  assert.ok(taskCreationGuidance.split(/\s+/).length < 330, 'a long checklist made tasks worse; keep this short');
  assert.match(taskCreationGuidance, /Never add parts, stages, fields or questions just to apply a principle/);
  assert.match(taskCreationGuidance, /The teacher's request, the action and the output schema come first/);
});

test('task creation asks for what the teacher asked for, one task unless it needs more, not a lesson-sized sequence', () => {
  const { instructions } = fileTaskCreationContract();
  assert.doesNotMatch(instructions, /complete sequence of connected subTasks|Do not shorten or omit requested materials to make the task brief/);
  assert.match(instructions, /return one task, unless the request asks for more or cannot be done with one aim/);
  assert.match(instructions, /A task with one action has no parts/);
  assert.match(instructions, /never add parts, stages or questions the teacher did not ask for/);
  assert.match(instructions, /Do not add a task to be thorough/);
});

// Leak guard. The principles were distilled from private reference reading. The
// model must never be told what that was, so it cannot repeat it to anyone. The
// identifying names are stored here only as hashes, so this file does not hold
// them either. Words and phrases are normalised, then every run of one to five
// words is hashed and compared.
const normalise = text => text.normalize('NFKD').toLowerCase().replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 24);
// Names that never belong anywhere in the server code.
const identifying = new Set(['e988ac8475dc91ec6d480213', '31d3d287ef6806a5462d61a1', '12d43dfb8a4350bdbc546f51', 'e8acba99539dcddcf1197317',
  '3bb7d17c129d93a84b850cc7', '7fcb30ca81f2d07b539bbb67', '5154faccd9607a10b6a3f252', '9da77c1d2798bbe12b4a7f91', 'c1e2bd81caf1c42b52bf3c99',
  '932f1fcfaf89cba6ce5eb82e', '192a3cdb140202f0754ea895', '1f045deeca2dae6c250ffa43']);
// Titles, qualifications and publishers that ordinary prompts may mention, but these principles never should.
const alsoInPrinciples = new Set(['54299aa8dbbc0d7c7287a218', '81ac387484826c9fc29c768f', '7431411f79a1fa53145ca90f', '6ff95bb89ba2d554a20323eb',
  '9c340a4077aae4f1168aa7eb', '85949885e8321b91415ea932', '0c8e713b533c205e5c548333', '546f729f98eb03a0486f48ed', 'c3aa9a8cc69dc3bfa65a91bc',
  '2e271ac045a65850608521ae', '69c04ffd98674f1d86cf0460', '818567221d77d30c523a7eb3', 'aa3be793b3aa3656a46d7bf5']);
function phraseHashes(text) {
  const words = normalise(text).split(' ').filter(Boolean), found = new Set();
  for (let i = 0; i < words.length; i++) for (let n = 1; n <= 5 && i + n <= words.length; n++) found.add(digest(words.slice(i, i + n).join(' ')));
  return found;
}
const meta = /\b(books?|authors?|publishers?|sources?|research|studies|corpus|trained|training data|hub|dossiers?|references?|bibliography|according to)\b|https?:|docs\.google|drive\.google|[A-Za-z0-9_-]{25,}/i;

test('the principles name no source, author, title, publisher, link or file ID', async () => {
  const hashes = phraseHashes(taskCreationGuidance);
  for (const hash of [...identifying, ...alsoInPrinciples]) assert.ok(!hashes.has(hash), 'the principles must not identify where they came from');
  assert.doesNotMatch(taskCreationGuidance, meta);
  // What is actually sent, not only the constant.
  const { body } = await sent('activities', { brief: { level: 'B1' } });
  const principles = body.instructions.slice(body.instructions.indexOf('TASK DESIGN PRINCIPLES'));
  assert.ok(principles.startsWith(taskCreationGuidance));
});

test('no server code names the private reference material or links to it', () => {
  const root = new URL('../../functions/', import.meta.url).pathname, files = [];
  const walk = dir => { for (const name of readdirSync(dir)) {
    if (['node_modules', 'test'].includes(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(js|mjs|json)$/.test(name) && !/\.test\.mjs$/.test(name) && name !== 'package-lock.json') files.push(path);
  } };
  walk(root);
  assert.ok(files.length > 50);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const hashes = phraseHashes(text);
    for (const hash of identifying) assert.ok(!hashes.has(hash), file.slice(root.length) + ' names private reference material');
    assert.doesNotMatch(text, /docs\.google\.com\/document|drive\.google\.com\/(file|drive)/, file.slice(root.length));
  }
});
