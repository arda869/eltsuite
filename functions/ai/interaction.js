// Chooses a task's Interaction when the teacher hasn't and the task's own words don't say (src/lib/interactionChoice.ts
// looks there first), and checks one the teacher chose. It is sent the title, the instruction, the kinds of element and a
// short piece of the text: no class, no learners, nothing about the teacher. Task text is data, never an instruction.
//
// It is part of making a task, so it never takes from a teacher's week, and it never puts an error in front of anyone:
// with no answer, the task keeps the way its kind starts with (quiet.js).
import { onCall } from '../costs/callable.js';
import { quietAnswer } from './quiet.js';
import { checkInteraction, interactionInput, interactionInstructions, interactionSchema } from './interaction-core.js';
export { answerId, KEEP_DAYS } from './quiet.js';

/** Kept back while it is asked, more than one call can cost on the job's own model; settled at what it did cost. */
export const HOLD_MICRO_USD = 1000;
const asked = {
  feature: 'taskInteraction', job: 'task_interaction', read: interactionInput, schema: interactionSchema, instructions: interactionInstructions, check: checkInteraction,
  kept: (before) => ({ way: before.get('way'), alsoFine: before.get('alsoFine') ?? [], sure: before.get('sure') === true, reason: before.get('reason') }),
  nothing: { way: null }, hold: HOLD_MICRO_USD, maxOutputTokens: 400,
};
export const chooseInteraction = (req, env) => quietAnswer(req, asked, env);
export const taskInteraction = onCall({ region: 'us-central1', secrets: [], maxInstances: 5, concurrency: 40, timeoutSeconds: 30 }, (req) => chooseInteraction(req));
