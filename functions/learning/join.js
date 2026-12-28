import { createHash } from 'node:crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { learnerNamed, plainName } from './learner-name.js';
import { countTry } from './tries.js';

/** The longest name a learner can have: LEARNER_NAME_MAX in src/lib/joining.ts. */
export const NAME_MAX = 100;
/** Tries from one address for one code in five minutes, for a class of up to 33. */
export const TRIES = 100;

export async function resolveLearner(db, { code, name, address }) {
  if (!/^[A-Z]{3}-\d{3}$/.test(code ?? '') || typeof name !== 'string' || !name.trim() || name.length > NAME_MAX)
    throw new HttpsError('invalid-argument', 'Enter the class code and your full name.');
  // A class code must never return a roster. Bound name guesses even when the caller has no account. A whole class
  // can share one address, so a large one has more tries: three for each learner.
  const window = Math.floor(Date.now() / 300000), expiresAt = new Date((window + 2) * 300000);
  const id = value => createHash('sha256').update(value).digest('hex'), plain = plainName(name);
  const person = db.doc(`joinLookupLimits/name_${id(`${address}|${code}|${plain}|${window}`)}`);
  const [all, one, snap] = await Promise.all([
    countTry(db, `joinLookupLimits/ip_${id(`${address}|${code}|${window}`)}`, plain, expiresAt),
    person.set({ count: FieldValue.increment(1), expiresAt }, { merge: true }).then(() => person.get()),
    db.doc(`classCodes/${code}`).get(),
  ]);
  if (all > Math.max(TRIES, (snap.data()?.roster?.length ?? 0) * 3) || (one.data()?.count ?? 0) > 5)
    throw new HttpsError('resource-exhausted', 'You’ve tried too many times. Wait a few minutes.');
  const match = learnerNamed(snap.data()?.roster ?? [], name);
  if (typeof match?.id !== 'string')
    throw new HttpsError('not-found', 'We couldn’t find that class code and name. Check them with your teacher.');
  return { learnerId: match.id, className: String(snap.get('className') ?? '') };
}

export const resolveLearnerSignIn = onCall({ region: 'us-central1', maxInstances: 10 }, req => {
  const address = req.rawRequest?.ip || req.rawRequest?.socket?.remoteAddress || 'unknown';
  return resolveLearner(getFirestore(), { code: req.data?.code, name: req.data?.name, address });
});
