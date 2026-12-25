import { createHash } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

/** The longest name a learner can have: LEARNER_NAME_MAX in src/lib/joining.ts. */
export const NAME_MAX = 100;
const normalName = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
/** A name as people and phones write it: any apostrophe or dash, capitals (also I, İ and ı) and spaces. Letters keep their accents. */
export const looseName = value => normalName(String(value ?? '').replace(/\u00b4/g, "'")).replace(/i\u0307|\u0131/g, 'i').replace(/\s*[\u0027\u0060\u02b9\u02bb\u02bc\u2018\u2019\u201b\u2032\uff07]\s*/g, "'").replace(/\s*[-\u2010-\u2015\u2212]\s*/g, '-');
/** The one learner with this name: written the same, else the only one it could be. Never a guess between two. */
export function learnerNamed(roster, name) {
  for (const as of [normalName, looseName]) {
    const found = roster.filter(entry => as(entry.name) === as(name));
    if (found.length) return found.length === 1 ? found[0] : null;
  }
  return null;
}

export async function resolveLearner(db, { code, name, address }) {
  if (!/^[A-Z]{3}-\d{3}$/.test(code ?? '') || typeof name !== 'string' || name.length < 2 || name.length > NAME_MAX)
    throw new HttpsError('invalid-argument', 'Enter the class code and your full name.');
  // A class code must never return a roster. Bound name guesses even when the caller has no account.
  const window = Math.floor(Date.now() / 300000);
  const id = value => createHash('sha256').update(value).digest('hex');
  const shared = db.doc(`joinLookupLimits/ip_${id(`${address}|${code}|${window}`)}`);
  const person = db.doc(`joinLookupLimits/name_${id(`${address}|${code}|${looseName(name)}|${window}`)}`);
  await db.runTransaction(async tx => {
    const [all, one] = await Promise.all([tx.get(shared), tx.get(person)]);
    if ((all.data()?.count ?? 0) >= 100 || (one.data()?.count ?? 0) >= 5)
      throw new HttpsError('resource-exhausted', 'Too many tries. Please wait a few minutes.');
    const patch = { count: FieldValue.increment(1), expiresAt: new Date((window + 2) * 300000) };
    tx.set(shared, patch, { merge: true });
    tx.set(person, patch, { merge: true });
  });
  const snap = await db.doc(`classCodes/${code}`).get();
  const match = learnerNamed(snap.data()?.roster ?? [], name);
  if (typeof match?.id !== 'string')
    throw new HttpsError('not-found', 'We couldn’t match that class code and name. Check with your teacher.');
  return { learnerId: match.id, className: String(snap.get('className') ?? '') };
}

export const resolveLearnerSignIn = onCall({ region: 'us-central1', maxInstances: 10 }, req => {
  const address = req.rawRequest?.ip || req.rawRequest?.socket?.remoteAddress || 'unknown';
  return resolveLearner(getFirestore(), { code: req.data?.code, name: req.data?.name, address });
});
