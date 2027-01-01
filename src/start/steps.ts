import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { isDemo } from '../lib/classes';

// Get started: the five steps from a new account to a learner's first answer, on the home screen. Each opens the place
// where it is done with a short guide at the top of the page. A step ticks itself when it is done (some from what is already
// there, like a class; others when they happen, like a link that is copied) and stays ticked. The list goes for good
// when it is finished or closed; one that was closed can be brought back in Settings.
// Kept on the teacher's own profile: users/{uid}.start = { done: { [step]: time }, hidden }. Older profiles may also
// have ticks for steps the list no longer has.

export type StepId = 'class' | 'learners' | 'lesson' | 'link' | 'answer';
/** `at`: its place in the teacher's class. Without a class yet, a step opens Classes. */
export type Step = { id: StepId; title: string; about: string; at?: string; tips: string[] };

export const STEPS: Step[] = [
  { id: 'class', title: 'Make a class', about: 'A home for one group of learners.', tips: ['Press Make a class and give it a name and a level.', 'Choose a colour and a cover. Your printed worksheets will have them too.'] },
  { id: 'learners', title: 'Add a learner', about: 'Add names, and each learner gets a PIN.', at: '?tab=learners&add=1', tips: ['In your class, open Learners and press Add learners. Write one name on each line.', 'Learners sign in with the class code, their name and their PIN. They don’t need an email address.'] },
  { id: 'lesson', title: 'Choose a ready lesson', about: 'It’s copied into your class, and you can change your copy.', at: '', tips: ['Open your class and add one of the ready lessons.', 'You can start with an empty lesson too.'] },
  { id: 'link', title: 'Send the learners’ link', about: 'Learners open it to join your class.', at: '?invite=1', tips: ['Press Copy the link and paste it into a message to your learners.', 'In the room, show the QR code or print the PIN cards.'] },
  { id: 'answer', title: 'See an answer', about: 'Learners’ answers come to you as they work.', at: '', tips: ['Show the lesson first: press ••• beside it and choose Show to learners. Then ask a learner to open it and answer a question.', 'In your class, press ••• beside the lesson and choose Results.'] },
];
const OLD: string[] = ['files', 'record', 'activity', 'hub', 'search'];
/** Everything on the list has been done, or was on the list before it had these five steps. */
export const isFinished = (done: Record<string, unknown>) => STEPS.every((x) => done[x.id]) || OLD.every((x) => done[x]);

export type StartState = { done: Partial<Record<StepId, number>>; hidden: boolean };
const EMPTY: StartState = { done: {}, hidden: false };

export function useStart(uid?: string | null) {
  const [s, setS] = useState<StartState | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (d) => {
      const x = (d.data()?.start ?? {}) as Partial<StartState>;
      setS({ done: x.done ?? {}, hidden: !!x.hidden });
    }, () => setS(EMPTY));
  }, [uid]);
  return s;
}

// Tick a step. Cheap to call often: each step is written once per device.
const sent = new Set<string>();
export function markStep(id: StepId) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const key = uid + ':' + id;
  if (sent.has(key)) return;
  sent.add(key);
  try { if (localStorage.getItem('ll.start.' + key)) return; localStorage.setItem('ll.start.' + key, '1'); } catch { /* fine */ }
  void updateDoc(doc(db, 'users', uid), { ['start.done.' + id]: Date.now() }).catch(() => { sent.delete(key); try { localStorage.removeItem('ll.start.' + key); } catch { /* fine */ } });
}

/** The teacher copied or showed how learners get in. The demo class doesn’t count. */
export const sentLink = (c: { name: string; demo?: boolean }) => { if (!isDemo(c)) markStep('link'); };

export function setStartHidden(hidden: boolean) {
  const uid = auth.currentUser?.uid;
  if (!uid) return Promise.resolve();
  return updateDoc(doc(db, 'users', uid), { 'start.hidden': hidden });
}

// The guide for the step being tried, shown on the page it opens.
const GUIDE = 'll.startGuide';
export const guideFor = () => { try { return (sessionStorage.getItem(GUIDE) || '') as StepId | ''; } catch { return ''; } };
export const setGuide = (id: StepId | '') => { try { if (id) sessionStorage.setItem(GUIDE, id); else sessionStorage.removeItem(GUIDE); } catch { /* fine */ } window.dispatchEvent(new Event(GUIDE)); };
export const GUIDE_EVENT = GUIDE;
