// Whether somebody has agreed to their words and work going to the companies whose AI we use. They answer once, in a window
// (src/lib/aiYes.tsx), and can change it in Settings: aiAgreements/{uid} is theirs alone to write. Everything that sends
// something to one of those companies asks here first, on the server, whatever the page did: usageContext (every AI action
// with an allowance) and beginAttempt (every request to a provider).
// A learner is never asked to agree: they may be a small child. Their class's own teacher answers for the class, the learner
// is told once (answer: 'told'), and can turn AI off for themselves ('later').
import { HttpsError } from 'firebase-functions/v2/https';

export const AI_ASK = 'ai-permission';
const SAYS = {
  ask: 'This uses AI, and you haven’t agreed to that yet. Nothing was sent. You can agree in Settings.',
  off: 'AI is off for you. Nothing was sent. You can turn it on in Settings.',
  tell: 'This part uses AI. Nothing was sent yet. Try again.',
  teacher: 'Your teacher hasn’t turned AI on for your class. Nothing was sent.',
};
export const askFirst = (who = 'ask') => new HttpsError('failed-precondition', SAYS[who], { reason: AI_ASK, who });
const okId = (v) => typeof v === 'string' && !!v && !v.includes('/');
const answerOf = async (db, uid) => (okId(uid) ? (await db.doc(`aiAgreements/${uid}`).get()).get('answer') : undefined);
/** What stands in the way of sending this person's words to an AI company; '' when nothing does. */
export async function aiWaits(db, uid) {
  if (!okId(uid)) return 'ask';
  const [said, user] = [await answerOf(db, uid), await db.doc(`users/${uid}`).get()];
  if (user.get('role') !== 'learner') return said === 'yes' ? '' : 'ask';
  if (said === 'later') return 'off';
  const classId = user.get('classId'), teacher = okId(classId) ? (await db.doc(`classes/${classId}`).get()).get('teacherId') : null;
  if ((await answerOf(db, teacher)) !== 'yes') return 'teacher';
  return said ? '' : 'tell';
}
export const saidYes = async (db, uid) => (await aiWaits(db, uid)) === '';
export async function needAiYes(db, uid) { const why = await aiWaits(db, uid); if (why) throw askFirst(why); }

// Not somebody's words: our own check of a model, and the AI voice, which asks for itself (functions/speech/spoken-words.js),
// because what it says is often another person's: a learner hears their teacher's words.
const ASKS_ITSELF = new Set(['aiRoutingCheck', 'spokenWords']);
export const needsAsking = (feature) => !ASKS_ITSELF.has(feature);
