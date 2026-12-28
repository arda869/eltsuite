// Whether somebody has agreed to their words and work going to the companies whose AI we use. They answer once, in a window
// (src/lib/aiYes.tsx), and can change it in Settings: aiAgreements/{uid} is theirs alone to write. Everything that sends
// something to one of those companies asks here first, on the server, whatever the page did: usageContext (every AI action
// with an allowance) and beginAttempt (every request to a provider).
import { HttpsError } from 'firebase-functions/v2/https';

export const AI_ASK = 'ai-permission';
export const askFirst = () => new HttpsError('failed-precondition', 'This uses AI, and you haven’t agreed to that yet. Nothing was sent. You can agree in Settings.', { reason: AI_ASK });
export const saidYes = async (db, uid) => typeof uid === 'string' && !!uid && !uid.includes('/') && (await db.doc(`aiAgreements/${uid}`).get()).get('answer') === 'yes';
export async function needAiYes(db, uid) { if (!(await saidYes(db, uid))) throw askFirst(); }

// Not somebody's words: our own check of a model, and the AI voice, which asks for itself (functions/speech/spoken-words.js),
// because what it says is often another person's: a learner hears their teacher's words.
const ASKS_ITSELF = new Set(['aiRoutingCheck', 'spokenWords']);
export const needsAsking = (feature) => !ASKS_ITSELF.has(feature);
