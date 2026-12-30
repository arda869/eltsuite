import { useSyncExternalStore } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable, type HttpsCallable } from 'firebase/functions';
import { onDevice } from '../devices/base/where';
import { app, auth, db } from './firebase';

// Agreeing to AI: the one place every AI action passes. Somebody is asked once, before their words or work first go to
// one of the companies whose AI we use, and can change their answer in Settings. Our server asks for the answer too
// (functions/ai/permission.js) and sends nothing without a yes, so a page that forgets to ask only gets “not yet” back.
//
// A learner never agrees: their teacher does, for the class (the same answer). The first time, a learner is only told that
// a computer is helping, and they can turn AI off for themselves in Settings.
//
//   const make = aiCallable<In, Out>('recordingSpeech', { timeout: 110000 });   // an AI job, asked for with its window
//   await withAiYes(() => anyCall());                                              // the same round any other call
//   await askAiYes('voice')                                                    // before the first voice note
//
// The window is src/components/AiYes.tsx.

export type AiAnswer = 'yes' | 'later' | 'told';
/** What our server says stands in the way: they weren't asked, a learner wasn't told, or it isn't theirs to change here. */
export type AiWaits = 'ask' | 'tell' | 'off' | 'teacher';
/** What the window is about: any AI job, or the words of a voice note, which goes either way. */
export type AiAbout = 'ai' | 'voice';
const VERSION = 1;

// ------------------------------------------------------------------ the answer
type Known = { uid: string; answer: AiAnswer | null } | null; // null: not known yet
let known: Known = null, off: (() => void) | null = null;
const hear = new Set<() => void>();
const tell = (k: Known) => { known = k; hear.forEach((f) => f()); };
/** Follows this person's answer for as long as they are signed in. */
export function followAiYes(uid: string | null) {
  off?.(); off = null; tell(null);
  if (!uid) return;
  off = onSnapshot(doc(db, 'aiAgreements', uid), (s) => tell({ uid, answer: (s.data()?.answer as AiAnswer | undefined) ?? null }), () => {});
}
export const aiAnswer = () => (known && known.uid === auth.currentUser?.uid ? known.answer : undefined);
/** Their answer; null when they were never asked; undefined until it is known. */
export const useAiAnswer = () => useSyncExternalStore((f) => { hear.add(f); return () => { hear.delete(f); }; }, aiAnswer, () => undefined);
export async function saveAiAnswer(answer: AiAnswer) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  await setDoc(doc(db, 'aiAgreements', uid), { answer, at: serverTimestamp(), v: VERSION });
  tell({ uid, answer });
}

// ------------------------------------------------------------------ asking
type Ask = (about: AiAbout) => Promise<boolean>;
let show: Ask | null = null, asking: Promise<boolean> | null = null;
export const setAiWindow = (f: Ask | null) => { show = f; };
let learner = false;
export const setAiLearner = (on: boolean) => { learner = on; };
const waitsFor = (e: unknown) => (e as { details?: { who?: AiWaits } } | null)?.details?.who;
/** Opens the window, unless they have agreed. Two jobs at once wait for one answer. */
export function askAiYes(about: AiAbout = 'ai'): Promise<boolean> {
  if (aiAnswer() === 'yes' || (learner && aiAnswer() === 'told')) return Promise.resolve(true);
  if (!show || !auth.currentUser) return Promise.resolve(false);
  return (asking ??= show(about).finally(() => { asking = null; }));
}
export const isAiAsk = (e: unknown) => (e as { details?: { reason?: string } } | null)?.details?.reason === 'ai-permission';
const aiWaitsLine = (who?: AiWaits) => (who === 'teacher' ? 'AI is off in your class. You can do the rest.' : who === 'off' || learner ? 'AI is off for you. You can turn it on in Settings.' : 'Nothing was sent to AI. If you change your mind, start again and choose Agree, or turn AI on in Settings.');
export class AiNotYet extends Error {
  code = 'functions/failed-precondition';
  details = { reason: 'ai-permission' };
  constructor(who?: AiWaits) { super(aiWaitsLine(who)); this.name = 'AiNotYet'; }
}
/** On a device of “As a learner” (src/devices) nothing goes to AI, and this is what it says. */
export const AI_IN_PREVIEW = 'AI doesn’t run in this preview.';
/** Runs AI work once this person has agreed. `first` asks before anything is called, for a job a press has just started.
 *  Without it the server is asked and the window opens only if it says so: many of these calls only look something up. */
export async function withAiYes<T>(work: () => Promise<T>, { first = false } = {}): Promise<T> {
  if (onDevice) return work().catch(() => { throw new Error(AI_IN_PREVIEW); });
  const answer = aiAnswer();
  if (first && !learner && answer !== undefined && answer !== 'yes' && !(await askAiYes())) throw new AiNotYet();
  try { return await work(); } catch (e) {
    if (!isAiAsk(e)) throw e;
    const who = waitsFor(e);
    if (who === 'teacher' || who === 'off') throw new AiNotYet(who);
    // The answer here may be older than the server's: it was changed on another device.
    if (known?.answer === 'yes' || known?.answer === 'told') tell({ ...known, answer: null });
    if (!(await askAiYes())) throw new AiNotYet();
    return work();
  }
}
/** A job on our server that sends something to an AI company. Every AI feature calls its job this way, or with liveCallable. */
export function aiCallable<D = unknown, R = unknown>(job: string, { timeout = 70000 } = {}) {
  let made: HttpsCallable<D, R> | undefined;
  return (data: D) => withAiYes(() => (made ??= httpsCallable<D, R>(getFunctions(app, 'us-central1'), job, { timeout }))(data));
}
