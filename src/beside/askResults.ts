import { deleteDoc, doc, getDocs, query, setDoc, where, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { summarise, type SurveyResponse } from '../lib/survey';
import { askQ, type Ask } from './ask';

/** The teacher turned “Learners see the results” on or off: the numbers so far are put there, or taken away. After that the
 *  server counts each answer as it comes (functions/learning/ask.js). */
export async function showResults(classId: string, a: Ask) {
  const at = doc(db, 'classes', classId, 'surveyResults', a.id);
  if (a.show !== 'after') return deleteDoc(at);
  const all = (await getDocs(query(collection(db, 'classes', classId, 'surveyResponses'), where('surveyId', '==', a.id)))).docs.map((d) => d.data() as SurveyResponse);
  await setDoc(at, { summary: summarise([askQ(a)], all), shared: true, answered: true, at: Date.now() });
}
