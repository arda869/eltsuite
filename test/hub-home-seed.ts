// The Resource Hub home in the mock app: published activities in both collections, a Pick of the week,
// and enough use this month for “Most used this month”. Every title here is made up for the tests.
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../src/lib/firebase';
import { seedFitHub } from './hub-fit-seed';
import { seedPublicHub } from './public-hub-seed';

export async function seedHubHome() {
  await seedFitHub();
  await seedPublicHub();
  const today = new Date().toISOString().slice(0, 10);
  const uses: [string, number][] = [['upr-051', 9], ['otg-061', 7], ['otg-063', 5], ['upr-053', 4], ['otg-062', 3]];
  for (const [id, n] of uses) await setDoc(doc(db, 'resourceHubUsage', id), { days: { [today]: n }, updatedAt: Date.now() });
  await setDoc(doc(db, 'resourceHubSettings', 'pick'), { activityId: 'otg-062', note: 'Every learner asks and answers, and the results give the class something real to talk about.', chosenAt: Date.now(), chosenBy: 'teacher1' });
}
