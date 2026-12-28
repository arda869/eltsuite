import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

// Get started: nine things that make ELT Suite useful, on the home screen. Each opens the place where
// it is done with a short guide in the corner. A step ticks itself when it is done (some from what is
// already there, like a class; others when they happen, like a search) and stays on the list, ticked,
// to open again. The list can be hidden, and brought back in Settings.
// Kept on the teacher's own profile: users/{uid}.start = { done: { [step]: time }, hidden }.

export type StepId = 'class' | 'learners' | 'lesson' | 'files' | 'doc' | 'record' | 'activity' | 'hub' | 'search';
// app: the app the step is done in. A step whose app is off for this teacher is left out.
export type Step = { id: StepId; app?: string; title: string; about: string; to: string; tips: string[] };

export const STEPS: Step[] = [
  { id: 'class', app: 'classes', title: 'Make your first class', about: 'A home for one group of learners.', to: '/classes', tips: ['Press Make a class and give it a name and a level.', 'Choose a colour and a cover. Your printed worksheets will have them too.'] },
  { id: 'learners', app: 'classes', title: 'Add your learners', about: 'Add their names and each one gets a PIN.', to: '/classes', tips: ['In your class, open Learners and press Add learners. Write one name on each line.', 'Each learner gets a PIN. Choose Print PIN cards to print a card for each one.', 'They sign in with the class code, their name and their PIN. They don’t need an email address.'] },
  { id: 'lesson', app: 'classes', title: 'Write your first lesson', about: 'Tasks for the screen and for paper, in one lesson.', to: '/classes', tips: ['Open a class and press Make a lesson.', 'Type / in a task to add gaps, matching, pictures and more.', 'Switch to Paper to see the printed lesson.'] },
  { id: 'files', app: 'files', title: 'Keep a picture in My Files', about: 'Upload a picture once and use it again in any lesson.', to: '/my-files', tips: ['Press New, then Upload, and choose a picture from your computer.', 'Make folders for your units. The last folder you used opens first.'] },
  { id: 'doc', app: 'collab', title: 'Write a Collab document', about: 'Write together, with comments and suggestions.', to: '/collab', tips: ['Make a document and press Share to invite a colleague.', 'If you add questions, they print as a worksheet with an answer key.'] },
  { id: 'record', app: 'media', title: 'Record a listening', about: 'Record your voice, tidy the sound and add a script. The words light up as they’re read.', to: '/media', tips: ['Press Record and read your script aloud.', 'Trim the start and end, then save. You’ll find the recording in My Files.'] },
  { id: 'activity', app: 'classes', title: 'Try a speaking activity', about: 'Find someone who, bingo, cue cards and more.', to: '/classes', tips: ['In a lesson, press Add to task and look under Communicative activities.', 'When you teach live, learners see their own cards on their devices.'] },
  { id: 'hub', app: 'resourcehub', title: 'Find a lesson in the Resource Hub', about: 'Ready-made lessons to copy into a class.', to: '/resource-hub', tips: ['Search by topic or level.', 'Press Copy to a class to make your own copy. Then you can change it.'] },
  { id: 'search', title: 'Find anything with Ctrl+K', about: 'Search files, messages, lessons and learners.', to: '', tips: ['Press Ctrl+K (⌘K on a Mac) on any screen.', 'Type a few letters of each word. Results match every word you type.'] },
];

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
