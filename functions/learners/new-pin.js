import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { isLesson, newPin, passwordFor, someoneElse, stopped, teacherOf, teaches, theirs, uidOf } from './change.js';

// A new PIN for a learner who chose their own PIN or password. The teacher never sees the one the learner chose: it is
// replaced, and the learner is told (`newPin` on their own record, which no teacher can write). It may be given by exactly
// those who can give a new PIN to any other learner: `managesLearners` in firestore.rules, so never a cover teacher.
//
// It only ever changes the account the class made for this learner, which opens this one class. An account somebody signs in
// to in another way (Google, an email address of their own), or that belongs to a teacher, is never changed from here.

const LEARNERS = '@learners.lesson-lit.firebaseapp.com';
const say = (code, message) => new HttpsError(code, message);

/** An admin of the organisation the class belongs to (`runsClass` in firestore.rules). */
async function runs(db, c, auth) {
  const email = String(auth.token?.email ?? '').toLowerCase();
  if (!email || typeof c.org !== 'string' || !c.org || c.org.includes('/')) return false;
  return ((await db.doc(`orgs/${c.org}`).get()).get('adminEmails') ?? []).includes(email);
}

export async function giveNewPin(db, identities, auth, data, now = Date.now()) {
  const { classId, learnerId } = data ?? {};
  await teacherOf(db, auth, classId, learnerId);
  const root = db.doc(`classes/${classId}`), cls = await root.get(), c = cls.data();
  // A class that isn't there and one that isn't theirs get the same answer.
  if (!c || !(teaches(c, auth.uid) || await runs(db, c, auth))) throw say('permission-denied', 'Only a class’s own teachers can give its learners a new PIN.');
  if (isLesson(c) || c.status === 'deleted') throw stopped(`${c.name || 'This class'} is closed, so its learners can’t be changed.`);
  const secretRef = root.collection('secrets').doc(learnerId);
  let pin = newPin(), changed = false;
  try {
    await db.runTransaction(async tx => {
      const [learner, secret] = await Promise.all([tx.get(root.collection('learners').doc(learnerId)), tx.get(secretRef)]);
      if (!learner.exists) throw say('not-found', 'This learner is no longer in the class.');
      const first = String(learner.get('displayName') ?? '').split(' ')[0] || 'This learner', uid = uidOf(learner), userRef = db.doc(`users/${uid}`);
      const own = () => stopped(`${first} signs in with an account of their own, so only ${first} can change it.`);
      if (learner.get('teacherUid') && !secret.get('pin')) throw own();
      const profile = await tx.get(userRef);
      if (!theirs(profile, classId, learnerId)) throw someoneElse();
      const account = await identities.getUser(uid).catch(error => { if (error?.code === 'auth/user-not-found') return null; throw error; });
      if (!account) throw stopped('This learner has no valid sign-in account.');
      if (String(account.email ?? '').toLowerCase() !== `l_${learnerId}${LEARNERS}`.toLowerCase() || (account.providerData ?? []).some(p => p.providerId !== 'password')) throw own();
      if (pin === secret.get('pin')) pin = pin === '9999' ? '1000' : String(Number(pin) + 1);
      tx.set(secretRef, { pin });
      // They are told on the page, unless they never chose one: then it is an ordinary new PIN.
      if (secret.get('own')) tx.update(userRef, { newPin: now }); else if (profile.get('newPin')) tx.update(userRef, { newPin: FieldValue.delete() });
      // The password changes last, just before the write. Every other sign-in stops with it, as with any new PIN.
      await identities.updateUser(uid, { password: passwordFor(c.classCode, pin) });
      changed = true;
    });
  } catch (error) {
    // The one they chose isn't known here and can't be put back, so the new PIN has to be known to the teacher.
    if (!changed || error instanceof HttpsError) throw error;
    await secretRef.set({ pin });
  }
  return { pin };
}

export const giveLearnerPin = onCall({ region: 'us-central1', maxInstances: 5 }, req => giveNewPin(getFirestore(), getAuth(), req.auth, req.data));
