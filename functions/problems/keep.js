// Report a problem: what a teacher wrote about something that went wrong. Only our server writes it, and only super admins
// read it (Super Admin → Problems).
//   problemReports/{id}  what happened in the teacher's words, their name and email so we can answer, and what the window
//                        showed them: the kind of page, the time, the browser, the size of the screen, the version, and the
//                        error it came after (appErrors, which names the reports in turn)
//   problemUse/{uid}     how many they sent today
// Both delete themselves after 90 days (firestore.indexes.json), and go with the account.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { isBrowser, KEEP_DAYS, PLACES } from '../errors/clean.js';
import { isSuper, whoIs } from '../safety/people.js';

export const A_DAY = 10, MOST = 2000;
const no = (code, text) => { throw new HttpsError(code, text); };

/** What the window sent, checked again. Anything that isn't as we send it is left empty, never kept as it came. */
export function problemOf(d) {
  const text = String(typeof d?.text === 'string' ? d.text : '').replace(/[^\P{C}\n]/gu, '').trim().slice(0, MOST);
  return {
    text, place: typeof d?.place === 'string' && d.place !== 'server' && Object.hasOwn(PLACES, d.place) ? d.place : 'other',
    browser: isBrowser(d?.browser) ? d.browser : '', screen: typeof d?.screen === 'string' && /^\d{2,5} × \d{2,5}$/.test(d.screen) ? d.screen : '',
    build: Number.isSafeInteger(d?.build) && d.build > 0 && d.build < 1e14 ? d.build : 0, error: typeof d?.error === 'string' && /^[0-9a-f]{32}$/.test(d.error) ? d.error : '',
  };
}
export async function keepProblem(db, auth, data, now = Date.now()) {
  const me = await whoIs(db, auth);
  if (me.role !== 'teacher') no('permission-denied', 'Only teachers can report a problem here. Tell your teacher what happened.');
  const p = problemOf(data);
  if (p.text.length < 3) no('invalid-argument', 'Write what happened first.');
  const ref = db.collection('problemReports').doc(), use = db.doc(`problemUse/${me.uid}`), day = new Date(now).toISOString().slice(0, 10), expiresAt = Timestamp.fromMillis(now + KEEP_DAYS * 864e5);
  await db.runTransaction(async tx => {
    const today = await tx.get(use), about = p.error ? await tx.get(db.doc(`appErrors/${p.error}`)) : null, n = today.get('day') === day ? Number(today.get('n')) || 0 : 0;
    if (n >= A_DAY) no('resource-exhausted', `You’ve sent ${A_DAY} reports today, which is the most we take in a day. You can send more tomorrow.`);
    tx.set(use, { day, n: n + 1, expiresAt });
    tx.set(ref, { ...p, error: about?.exists ? p.error : '', at: now, uid: me.uid, name: me.name, email: String(auth.token?.email ?? ''), state: 'open', expiresAt });
    if (about?.exists) tx.update(about.ref, { problems: FieldValue.arrayUnion(ref.id) });
  });
  return { sent: true };
}
export async function changeProblem(db, auth, data) {
  if (!auth || !(await isSuper(db, auth.token))) no('permission-denied', 'Only super admins can change this.');
  if (typeof data?.id !== 'string' || !/^[\w-]{1,60}$/.test(data.id) || !['open', 'answered'].includes(data.state)) no('invalid-argument', 'Choose a report.');
  const ref = db.doc(`problemReports/${data.id}`);
  if (!(await ref.get()).exists) no('not-found', 'We couldn’t find that report. It may have been deleted.');
  await ref.update({ state: data.state });
  return { done: true };
}
/** A teacher's account goes. */
export async function clearProblems(db, uid) {
  for (const d of (await db.collection('problemReports').where('uid', '==', uid).get()).docs) await d.ref.delete();
  await db.doc(`problemUse/${uid}`).delete();
}
