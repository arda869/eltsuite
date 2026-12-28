import {HttpsError } from 'firebase-functions/v2/https';
import {onCall} from '../costs/callable.js';
import { validateSpeech } from './contract.js';
import { generateSpeech } from './provider.js';
import { authorizeTeacher, reserveSpeech } from './access.js';
import { getVoiceConfiguration } from './voices.js';
import { getFirestore } from 'firebase-admin/firestore';
import { liveMediaModelFor } from '../ai/live-routing.js';
export { recordingTranscript } from './transcribe.js';
export const recordingVoiceOptions = onCall({ region: 'us-central1', secrets: [], maxInstances: 3, concurrency: 4, timeoutSeconds: 30, memory: '256MiB' }, async req => {
  await authorizeTeacher(req);
  try {
    return await getVoiceConfiguration();
  } catch (e) { throw new HttpsError('unavailable', e.message); }
});
export const recordingSpeech = onCall({ region: 'us-central1', secrets: [], maxInstances: 3, concurrency: 4, timeoutSeconds: 100, memory: '256MiB' }, async req => {
  const uid = await authorizeTeacher(req);
  let request;
  try { request = validateSpeech(req.data); } catch (e) { throw new HttpsError('invalid-argument', e.message); }
  let charged = false; // said with a failure, so the page can say it too
  try {
    const model = await liveMediaModelFor('recording_speech', 'gpt-realtime-2.1-mini');
    if (request.expectedModel && request.expectedModel !== model) throw new HttpsError('failed-precondition', 'The voice model has changed. Reload the voice choices before creating this take.');
    await reserveSpeech(req.auth, 'speech', { size: request.text.length });
    charged = true;
    return await generateSpeech(undefined, request, { modelResolver: async () => model });
  }
  catch (e) { if (e instanceof HttpsError) throw e; throw new HttpsError(e.code === 'speech-route-changed' ? 'failed-precondition' : 'unavailable', e.message, { charged }); }
});
