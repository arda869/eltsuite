import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';

// The numbers of a quick question in a class (src/beside/ask.ts), for the learners who have answered it. Learners never read
// one another's answers, so the server counts them: how many chose each one, and nothing that says who.
export async function countAsk(db, classId, response) {
  const itemId = response?.itemId, surveyId = response?.surveyId;
  if (typeof itemId !== 'string' || !itemId || itemId.includes('/')) return false;
  const root = db.doc(`classes/${classId}`), ask = (await root.collection('items').doc(itemId).get()).get('ask');
  if (!ask || ask.id !== surveyId) return false;
  const to = root.collection('surveyResults').doc(surveyId);
  // Two learners who answer at once are both counted: the second count reads them again.
  await db.runTransaction(async t => {
    const all = await t.get(root.collection('surveyResponses').where('surveyId', '==', surveyId)), counts = ask.options.map(() => 0);
    let n = 0;
    for (const r of all.docs) { const v = r.get('answers')?.q; if (Number.isInteger(v) && counts[v] !== undefined) { counts[v]++; n++; } }
    t.set(to, { summary: ask.show === 'after' ? { q: { counts, n } } : {}, shared: ask.show === 'after', answered: true, at: Date.now() });
  });
  return true;
}

export const askAnswered = onDocumentWritten({ document: 'classes/{classId}/surveyResponses/{id}', region: 'us-central1', maxInstances: 10 }, event =>
  countAsk(getFirestore(), event.params.classId, event.data?.after?.data() ?? event.data?.before?.data()));
