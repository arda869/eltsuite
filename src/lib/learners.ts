// Learner accounts.
//
// Learners never use email. Behind the scenes each learner gets a Firebase Auth
// email/password account with a made-up address and a password made from the
// class code and their PIN. Accounts are created from the teacher's browser
// using a second Firebase app instance, so the teacher stays signed in.
// (A later phase replaces this with Cloud Functions custom tokens.)

import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import { setDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth as mainAuth } from './firebase';
import { useEffect, useState } from 'react';
import { arrayRemove, arrayUnion, collection, deleteField, doc, getDoc, updateDoc, increment, onSnapshot, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { firebaseConfig } from './firebaseConfig';
import type { ClassDoc } from './classes';
import { inOrder } from './atOnce';
import { LEARNER_NAME_MAX } from './joining';
import { countOne, LimitError } from './limitError';
import { knowNames } from '../spelling/keptWords';

export const LEARNER_DOMAIN = 'learners.lesson-lit.firebaseapp.com';

export type Learner = { id: string; displayName: string; authUid: string; langs?: string[]; teacherUid?: string }; // teacherUid: a teacher in a training class

const ID_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newLearnerId = () => Array.from({ length: 12 }, () => ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)]).join('');
export const newPin = () => String(Math.floor(1000 + Math.random() * 9000));

export const learnerEmail = (learnerId: string) => `l_${learnerId}@${LEARNER_DOMAIN}`;
export const learnerPassword = (classCode: string, pin: string) => `${classCode.toUpperCase()}#${pin}`;
export const isLearnerEmail = (email?: string | null) => !!email && email.toLowerCase().endsWith('@' + LEARNER_DOMAIN);

async function withSecondaryAuth<T>(fn: (auth: ReturnType<typeof getAuth>) => Promise<T>) {
  const app = initializeApp(firebaseConfig, 'secondary-' + Math.random().toString(36).slice(2));
  const auth = getAuth(app);
  try {
    return await fn(auth);
  } finally {
    try {
      await signOut(auth);
    } catch {
      /* ignore */
    }
    await deleteApp(app);
  }
}

/** A sign-in made with a class code and a PIN, as proof for our server that they are right (functions/learning/learning-core.js).
 *  It is made beside the person's own sign-in and is gone straight after `use`. */
export const learnerProof = <T,>(learnerId: string, classCode: string, secret: string, use: (proof: string) => Promise<T>) =>
  withSecondaryAuth(async (auth) => use(await (await signInWithEmailAndPassword(auth, learnerEmail(learnerId), learnerPassword(classCode, secret))).user.getIdToken()));

// from: for a teacher training class, the sign-in id of the teacher each name belongs to.
// added: given by the caller to know who is in the class already when one of the others fails.
// The sign-in accounts are made a few at a time, and each learner is put in the class only once those before them in the
// list are. So the class list keeps the teacher's order, and when one can't be added, nobody after them is either.
export async function addLearners(c: ClassDoc, names: string[], from: Record<string, string> = {}, added: { name: string; pin: string; id: string }[] = []) {
  const list = names.map((raw) => ({ raw, displayName: raw.trim().slice(0, LEARNER_NAME_MAX) })).filter((x) => x.displayName);
  if (!list.length) return added;
  // An organisation with a limit of learners: check before making the sign-in accounts.
  let closed = false; // a co-teacher from another organisation can't see this one, or count in it
  const orgSnap = c.org ? await getDoc(doc(db, 'orgs', c.org)).catch((e) => { closed = e?.code === 'permission-denied'; return null; }) : null;
  const orgRef = orgSnap?.exists() && countOne(orgSnap.data(), 'learners') !== null ? orgSnap.ref : null;
  await inOrder(list, ({ raw, displayName }, _, before) => {
    const learnerId = newLearnerId(), pin = newPin();
    return withSecondaryAuth(async (auth) => {
      const cred = await createUserWithEmailAndPassword(auth, learnerEmail(learnerId), learnerPassword(c.classCode, pin));
      try {
        await before();
        // Keep the new sign-in session until every associated record is committed.
        await runTransaction(db, async (tx) => {
          const count = orgRef ? countOne((await tx.get(orgRef)).data(), 'learners') : null;
          tx.set(doc(db, 'classes', c.id, 'learners', learnerId), { displayName, authUid: cred.user.uid, ...(from[raw] ? { teacherUid: from[raw] } : {}), createdAt: serverTimestamp() });
          tx.set(doc(db, 'classes', c.id, 'secrets', learnerId), { pin });
          tx.set(doc(db, 'classes', c.id, 'members', cred.user.uid), { learnerId, displayName });
          tx.set(doc(db, 'users', cred.user.uid), { role: 'learner', classId: c.id, learnerId, displayName });
          tx.update(doc(db, 'classCodes', c.classCode), { roster: arrayUnion({ id: learnerId, name: displayName }) });
          tx.update(doc(db, 'classes', c.id), { learnerCount: increment(1) });
          if (orgRef && count !== null) tx.update(orgRef, { 'usage.learners': count });
        });
        added.push({ name: displayName, pin, id: learnerId });
      } catch (error) {
        // Authentication and Firestore cannot share a transaction. Undo the account
        // while this secondary sign-in is still available to us.
        try { await cred.user.delete(); }
        catch (rollbackError) { console.error('Could not undo learner sign-in creation', learnerId, rollbackError); }
        if (closed && (error as { code?: string }).code === 'permission-denied') throw new LimitError(`Only teachers from this class’s organisation can add learners to it, because the organisation has a limit. Ask the class’s teacher to add them.`);
        throw error;
      }
    });
  }, 5, true);
  return added;
}

export async function resetPin(c: ClassDoc, learner: Learner, oldPin: string) {
  const pin = newPin();
  await withSecondaryAuth(async (auth) => {
    const cred = await signInWithEmailAndPassword(auth, learnerEmail(learner.id), learnerPassword(c.classCode, oldPin));
    await updatePassword(cred.user, learnerPassword(c.classCode, pin));
    try {
      await setDoc(doc(db, 'classes', c.id, 'secrets', learner.id), { pin });
    } catch (error) {
      try { await updatePassword(cred.user, learnerPassword(c.classCode, oldPin)); }
      catch (rollbackError) { console.error('Could not restore previous learner PIN', learner.id, rollbackError); }
      throw error;
    }
  });
  return pin;
}

// Why the current PIN or password wasn’t taken: a lost connection is never called a wrong PIN.
export const secretProblem = (code = '') =>
  code === 'auth/network-request-failed' ? 'No connection. Check your internet and try again. Your PIN or password hasn’t changed.'
    : code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes, then try again.'
      : 'That’s not your current PIN or password.';

// A learner sets their own PIN or a longer password. The teacher no longer sees it: the
// secrets record only says that the learner chose their own.
export type OwnSecret = { kind: 'pin' | 'password' };
export async function changeMySecret(o: { classId: string; classCode: string; learnerId: string; current: string; next: string; kind: 'pin' | 'password' }) {
  const u = mainAuth.currentUser;
  if (!u || !u.email) throw new Error('Sign in again.');
  if (o.kind === 'pin' && !/^\d{4}$/.test(o.next)) throw new Error('A PIN is 4 numbers.');
  if (o.kind === 'password' && o.next.length < 8) throw new Error('Use at least 8 characters.');
  try {
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, learnerPassword(o.classCode, o.current)));
  } catch (e) {
    throw new Error(secretProblem((e as { code?: string }).code));
  }
  await updatePassword(u, learnerPassword(o.classCode, o.next));
  try {
    await setDoc(doc(db, 'classes', o.classId, 'secrets', o.learnerId), { own: true, kind: o.kind, at: Date.now() });
  } catch (error) {
    try { await updatePassword(u, learnerPassword(o.classCode, o.current)); }
    catch (rollbackError) { console.error('Could not restore previous learner secret', o.learnerId, rollbackError); }
    throw error;
  }
  // They have their own again: the line about the teacher's new PIN goes.
  void newPinSeen(u.uid).catch(() => {});
}
/** When a teacher last gave them a new PIN in place of their own, until they have read it. Written by the server. */
export const newPinSeen = (uid: string) => updateDoc(doc(db, 'users', uid), { newPin: deleteField() });

export async function removeLearner(c: ClassDoc, learner: Learner, _pin: string) {
  // Server deletion is idempotent, so a failed Firestore batch can be retried
  // even when the sign-in account was already removed on the first attempt.
  await httpsCallable<{ classId: string; learnerId: string }, { deleted: boolean }>(getFunctions(app, 'us-central1'), 'deleteLearnerIdentity')({ classId: c.id, learnerId: learner.id });
  const batch = writeBatch(db);
  batch.delete(doc(db, 'classes', c.id, 'learners', learner.id));
  batch.delete(doc(db, 'classes', c.id, 'secrets', learner.id));
  batch.delete(doc(db, 'classes', c.id, 'members', learner.authUid));
  batch.delete(doc(db, 'users', learner.authUid));
  batch.update(doc(db, 'classCodes', c.classCode), { roster: arrayRemove({ id: learner.id, name: learner.displayName }) });
  batch.update(doc(db, 'classes', c.id), { learnerCount: increment(-1) });
  await batch.commit();
}

// A learner who was moved to another class: their work here keeps their name (classes/{c}/movedLearners).
export type MovedLearner = Learner & { toClassId: string; toName: string; at: number };

const ask = <T,>(name: string, data: object) => httpsCallable<object, T>(getFunctions(app, 'us-central1'), name)(data).then((r) => r.data);
/** A new name, everywhere the class shows it (functions/learners/change.js). */
export const renameLearner = (classId: string, learnerId: string, name: string) => ask<{ name: string }>('renameLearner', { classId, learnerId, name });
/** A place in another class, with a new PIN. Safe to ask again. */
export const moveLearner = (classId: string, learnerId: string, toClassId: string) => ask<{ name: string; pin: string }>('moveLearner', { classId, learnerId, toClassId });
/** A new PIN for a learner who chose their own. Only the server can: nobody else knows the old one (functions/learners/new-pin.js). */
export const giveLearnerPin = (classId: string, learnerId: string) => ask<{ pin: string }>('giveLearnerPin', { classId, learnerId });
/** Why the server said no, in its own words; empty when it couldn't be reached. */
export const changeProblem = (e: unknown) => (/(already-exists|failed-precondition|resource-exhausted|invalid-argument|permission-denied|not-found)$/.test((e as { code?: string })?.code ?? '') && /[ .]/.test((e as Error).message) ? (e as Error).message : '');

export const learnersCol = (classId: string) => collection(db, 'classes', classId, 'learners');
export const secretsCol = (classId: string) => collection(db, 'classes', classId, 'secrets');

// Class list (names only) from the class code record, readable by everyone in the class.
/** A class's learners, for its teachers. Null while they load. */
export function useLearners(classId: string) {
  const [got, setGot] = useState<{ classId: string; list: Learner[] } | null>(null);
  useEffect(() => (classId ? onSnapshot(collection(db, 'classes', classId, 'learners'), (s) => setGot({ classId, list: s.docs.map((d) => ({ ...(d.data() as Omit<Learner, 'id'>), id: d.id })) }), () => setGot({ classId, list: [] })) : undefined), [classId]);
  return got?.classId === classId ? got.list : null;
}
// The typo fixer leaves their names alone.
const named = <T extends { name: string }[]>(list: T) => { knowNames(list); return list; };
export function useClassmates(classCode?: string) {
  const [list, setList] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!classCode) return;
    // Live, so someone who joins after the lesson has started shows at once.
    return onSnapshot(doc(db, 'classCodes', classCode),
      (s) => setList([...named((s.data()?.roster ?? []) as { id: string; name: string }[])].sort((a, b) => a.name.localeCompare(b.name))),
      () => setList([]));
  }, [classCode]);
  return list;
}
