// Pronunciation (src/pronunciation): the callable for suggested feedback. With no speech service, or with suggestions
// switched off, everything else works.
import { addTryForLearner } from './tries.js';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { chargeFeature, usageContext } from '../ai/feature-usage.js';
import { generate } from '../ai/provider.js';
import { speechService } from './service.js';
import { suggestForTeacher } from './suggest.js';
import { WORDING_JOB, wordingInput, wordingInstructions, wordingSchema } from './wording.js';

const reword = async (level, points) => (await generate({ apiKey: undefined, model: 'gpt-6.1-sol', schema: wordingSchema, name: WORDING_JOB, instructions: wordingInstructions, input: wordingInput(level, points) })).value;
const options = { region: 'us-central1', secrets: [], maxInstances: 5, concurrency: 4, timeoutSeconds: 120, memory: '512MiB' };
export const pronunciationSuggest = onCall(options, request => suggestForTeacher(getFirestore(), request.auth, request.data, { service: speechService, word: reword, charge: chargeFeature, context: usageContext }));
export const pronunciationTry = onCall({ region: 'us-central1', maxInstances: 10 }, request => addTryForLearner(getFirestore(), request.auth, request.data));
