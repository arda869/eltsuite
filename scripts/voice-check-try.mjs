// How well does the real model find misheard words in voice notes? Run by hand, never in a release: it asks the real model
// about the made-up notes in test/speech/misheard-notes.mjs, about 50 short questions. Nobody's messages are used.
//   OPENAI_API_KEY=… node scripts/voice-check-try.mjs
// Found: misheard words put right. Refused: proposals our own rules turned down. Wrong: changes that should not have been made.
import { checkInput, checkInstructions, checkSchema, agreed } from '../functions/messaging/voice-check.js';
import { JOB_MODEL } from '../functions/ai/models.js';
import { NOTES, noteOf } from '../test/speech/misheard-notes.mjs';

const key = process.env.OPENAI_API_KEY, model = process.env.MODEL ?? JOB_MODEL.voice_note_check;
if (!key) { console.error('Set OPENAI_API_KEY first.'); process.exit(1); }
const ask = async (input) => {
  const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ model, store: false, instructions: checkInstructions, input: JSON.stringify(input), reasoning: { effort: 'none' }, max_output_tokens: 400, text: { format: { type: 'json_schema', name: 'voice_note_check', strict: true, schema: checkSchema } } }) });
  if (!r.ok) throw Error(`The model answered ${r.status}.`);
  return JSON.parse((await r.json()).output.flatMap((o) => o.content ?? []).find((c) => c.type === 'output_text').text);
};
let found = 0, misheard = 0, wrong = 0, refused = 0, failed = 0;
for (const note of NOTES) {
  const { w, u } = noteOf(note), [text, , wants, names = []] = note;
  misheard += wants.filter(Boolean).length;
  try {
    const answer = await ask(checkInput(w, u, [], names)), got = agreed(w, u, answer, names);
    refused += answer.words.length - Object.keys(got).length;
    u.forEach((i, k) => { if (wants[k] && got[i] === wants[k]) found++; else if (got[i]) { wrong++; console.log(`Wrong: ${text} became ${got[i]}`); } else if (wants[k]) console.log(`Not found: ${text}`); });
  } catch (e) { failed++; console.log(`No answer: ${text} (${e.message})`); }
}
console.log(`${model}: found ${found} of ${misheard}. Wrong: ${wrong}. Proposals our rules refused: ${refused}. No answer: ${failed}.`);
