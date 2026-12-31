// Measures how often the job that chooses a task's Interaction agrees with a teacher, on the sample tasks in
// test/ai/interaction-samples.js. It calls the real service and costs well under a US cent. The owner runs it:
//
//   OPENAI_API_KEY=… node scripts/interaction-check.mjs            (the job's own model)
//   OPENAI_API_KEY=… node scripts/interaction-check.mjs --model <id from functions/ai/models.js>
//
// Nothing is saved and nothing in the live app changes.
import { checkInteraction, interactionInput, interactionInstructions, interactionSchema, WAYS } from '../functions/ai/interaction-core.js';
import { JOB_MODEL, TEXT_MODELS } from '../functions/ai/models.js';
import { SAMPLES } from '../test/ai/interaction-samples.js';

const at = process.argv.indexOf('--model'), model = at > 0 ? process.argv[at + 1] : JOB_MODEL.task_interaction;
if (!process.env.OPENAI_API_KEY) throw Error('Set OPENAI_API_KEY.');
if (TEXT_MODELS[model]?.api !== 'openai') throw Error('Choose an OpenAI model from functions/ai/models.js.');
let right = 0, fine = 0, wrongButSure = 0, failed = 0, input = 0, output = 0;
const times = [];
for (const s of SAMPLES) {
  const sent = interactionInput({ ...s, ways: WAYS }), started = Date.now();
  let got = null;
  try {
    const res = await fetch('https://api.openai.com/v1/responses', { method: 'POST', signal: AbortSignal.timeout(30000), headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, store: false, instructions: interactionInstructions, input: JSON.stringify(sent), max_output_tokens: 400, ...(TEXT_MODELS[model].reasoningEfforts?.includes('none') ? { reasoning: { effort: 'none' } } : {}), text: { format: { type: 'json_schema', name: 'task_interaction', strict: true, schema: interactionSchema } } }) });
    const body = await res.json();
    if (!res.ok) throw Error(body.error?.message ?? res.status);
    input += body.usage?.input_tokens ?? 0; output += body.usage?.output_tokens ?? 0;
    got = checkInteraction(JSON.parse(body.output.flatMap((o) => o.content ?? []).find((c) => c.type === 'output_text').text), sent);
  } catch (e) { console.error(`${s.title}: ${e.message}`); }
  times.push(Date.now() - started);
  if (!got) { failed++; continue; }
  const exact = got.way === s.way, good = exact || s.also.includes(got.way);
  right += exact; fine += good; wrongButSure += !good && got.sure;
  console.log(`${good ? 'ok   ' : 'WRONG'} ${s.title} · expected ${s.way} · got ${got.way}${got.sure ? ' (sure)' : ''} · ${got.reason}`);
}
times.sort((a, b) => a - b);
const r = TEXT_MODELS[model];
console.log(`\n${model}: ${right} of ${SAMPLES.length} as expected, ${fine} acceptable, ${wrongButSure} wrong but sure, ${failed} failed.`);
console.log(`Half came back within ${(times[times.length >> 1] / 1000).toFixed(1)} s. US$${((input * r.input + output * r.output) / 1e6).toFixed(5)} in all.`);
console.log('Good enough: at least 90% acceptable, and none wrong but sure (a sure answer can question the teacher’s own choice).');
