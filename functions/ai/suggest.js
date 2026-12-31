// Suggests what an empty task could be, when a teacher opens one. It is sent the level and ages, the lesson's name and a
// short piece of the few tasks around it: no class, no learners, nothing about the teacher. With no answer the cards simply
// don't appear, and the usual ways to start a task are there all the time (quiet.js has the rules these jobs share).
import { onCall } from '../costs/callable.js';
import { quietAnswer } from './quiet.js';
import { checkSuggestions, suggestionInput, suggestionInstructions, suggestionSchema } from './suggest-core.js';

export const HOLD_MICRO_USD = 2000;
const asked = {
  feature: 'taskSuggestions', job: 'task_suggestions', read: suggestionInput, schema: suggestionSchema, instructions: suggestionInstructions, check: checkSuggestions,
  kept: (before) => ({ suggestions: before.get('suggestions') ?? [] }), nothing: { suggestions: [] }, hold: HOLD_MICRO_USD, maxOutputTokens: 700,
};
export const suggestTasks = (req, env) => quietAnswer(req, asked, env);
export const taskSuggestions = onCall({ region: 'us-central1', secrets: [], maxInstances: 5, concurrency: 40, timeoutSeconds: 30 }, (req) => suggestTasks(req));
