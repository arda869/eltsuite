import { classShut } from '../messages/classChat/shut';
import { startFor, type Ages, type Limits } from '../../functions/messaging/class-rules.js';
import { localDay } from './days';
import { markStep } from '../start/steps';
import {
  getDocFromServer,
  collection,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { countOne } from './limitError';
import { NEW_SELF_PRACTICE } from './itemKind';
import { db } from './firebase';
import type { LessonStyle } from './lessonStyle';
import type { ThemeKey } from './themes';

export type Meeting = { url: string; meetingId?: string; passcode?: string; visibility: 'live' | 'before15' | 'always' };

export type ClassDoc = {
  spelling?: import('../spelling/model').Spelling;
  id: string;
  teacherId: string;
  name: string;
  demo?: boolean; // the sample class (lib/demo.ts)
  level: string;
  trainingProfile?: import('../training/TrainingProfileFields').TrainingProfile;
  learningProfile?: import('../ai/ClassProfileFields').LearningProfile;
  themeColor: ThemeKey;
  lessonStyle?: LessonStyle;
  classCode: string;
  // 'session': a lesson file taught live (lib/lessonSession.ts). Made and deleted by the server; never in a list of classes.
  status: 'active' | 'archived' | 'deleted' | 'session';
  session?: import('./lessonSession').LessonSession;
  learnerCount?: number;
  dates?: { start?: string | null; end?: string | null };
  video?: { url: string; room: string; at?: number; paused?: boolean; own?: string | null; weekUntil?: number | null } | null; // weekUntil: lib/videoStop.ts; paused: the organisation has used its call minutes this month
  // the class's own video room (Daily), made by scripts/video.mjs // the course's first and last day, as YYYY-MM-DD
  meeting?: Meeting | null;
  createdAt?: Timestamp;
  deletedAt?: Timestamp | null;
  codes?: { code: string; meaning: string }[];
  notebook?: { level: 'view' | 'add' | 'all'; review?: boolean; blocked?: string[] }; // who may add to the class notebook
  coTeachers?: Record<string, { role: 'co' | 'viewer'; email: string; name: string }>; // other teachers with access
  teacherIds?: string[]; // co-teacher uids, for queries
  coverTeachers?: import('./cover').Covers; // who teaches it on set days (lib/cover.ts); only the server writes it
  invites?: Record<string, { role: 'co' | 'viewer'; by: string; at: number }>; // keyed by email with . replaced by ,
  inviteEmails?: string[];
  discussion?: import('../../functions/messaging/class-rules.js').ClassDiscussion;
  cover?: string | null; // "preset:<key>" or "media:<id>"
  ages?: import('../../functions/messaging/class-rules.js').Ages; // how old the learners are, as the teacher said: what messages start with, never shown to learners
  messaging?: import('../../functions/messaging/class-rules.js').ClassMessaging; // read through messageRules, with the organisation's limits
  profile?: { photos?: boolean; names?: NameShow }; // learners may upload a photo; how learners' names show to each other
  nicknames?: Record<string, string>; // learner id → nickname, when names show as nicknames
  accounts?: { email?: 'off' | 'optional' | 'required' }; // learners link an email (Google sign-in, email summaries)
  teaching?: { showMarker?: boolean; seeLearners?: boolean }; // while teaching: show learners where I am, show me where learners are
  learnerTools?: Record<string, boolean>; // the text tools learners get when they write
  langs?: string[]; // languages the learners speak, for translations
  liveAudio?: 'self' | 'together' | 'teacher'; // who plays sounds and videos in live lessons
  kind?: ClassKind; // a language class, or a teacher training course
  org?: string; // the organisation it belongs to
  terms?: { learner?: string; learners?: string; teacher?: string; teachers?: string }; // what the class calls its people
  // Learners may print a lesson as a worksheet; key: and its answer key (firestore.rules reads this).
  printing?: { learners?: boolean; key?: boolean };
};

// Messaging for learners: off; only with teachers; in groups the teacher makes; freely with each other.
export type MessagingMode = 'off' | 'teacher' | 'groups' | 'free';
// How a learner's name shows to other learners.
export type NameShow = 'first' | 'initial' | 'full' | 'nick';
export function shownName(name: string, id: string, c?: Pick<ClassDoc, 'profile' | 'nicknames'> | null): string {
  const parts = name.trim().split(/\s+/);
  const how = c?.profile?.names ?? 'full';
  if (how === 'first') return parts[0] ?? name;
  if (how === 'initial') return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0] ?? name;
  if (how === 'nick') return c?.nicknames?.[id]?.trim() || parts[0] || name;
  return name;
}

export type Topic = { id: string; name: string; order: number; hidden?: boolean; locked?: boolean };
export type BoardPage = { id: string; title?: string; from?: string }; // from: the lesson a borrowed page belongs to
// density: how tightly the lesson sits on screen and on paper (Cozy, the default, or Dense), chosen in the Paper view or on the Print screen.
// type: a lesson, self-practice (homework, practice and flashcards: lib/itemKind) a test, or an exam made before exams went.
export type Item = { /** When its words for Search last changed (search/lessonIndex.ts). */ searchAt?: number; remarking?: import('./markingAgain').Remarking; work?: import('./lessonWork').LessonWork | null; density?: import('./worksheet').Density; mode?: import('./lessonMode').LessonMode; spelling?: import('../spelling/model').Spelling; id: string; topicId: string | null; type: 'lesson' | 'homework' | 'exam' | 'practice' | 'flashcards' | 'material'; title: string; /** A PDF given to the class: its task, what to do, and the teacher's file (functions/learning/give-pdf-core.js). */ givenPdf?: { file: string; task: string; say: string; by: string; at: number; /** No checking: learners aren't told which of their answers are right. */ quiet?: boolean }; deck?: import('../flash/deck').Deck; deckUse?: import('../flash/deck').DeckUse; /** On its own in the class: what an app made, one task (itemKind.ts). */ tool?: import('./itemKind').ToolAlone | null; /** The lesson file it was made from (lib/lessonFiles.ts). */ fromFile?: string; /** Which game that is, for a minigame. */ game?: import('../minigames/model').MiniKind; /** A Collab document’s key (src/beside/give.ts). */ docKey?: string; /** A web link. */ link?: { url: string; about: string }; /** A recording or a video: which. */ video?: boolean; /** A note: its words, in place. */ note?: import('@tiptap/react').JSONContent | null; /** A quick question (src/beside/ask.ts). */ ask?: import('../beside/ask').Ask; survey?: import('../surveys/inLesson').ClassSurvey; order: number; hidden: boolean; locked: boolean; createdAt?: Timestamp | null; /** Its tasks were last changed, and by whom (workedAt.ts). */ worked?: import('./workedAt').Worked; suiteScriptMeta?: { level: string; aim: string; minutes: number | null; summary: string; focus: string }; boardPages?: BoardPage[]; exam?: { minutes: number | null; /** A test, not one of the older exams (itemKind.ts). */ test?: true; scripts?: boolean } | null; examReleased?: boolean; due?: number | null; taskCount?: number; lockedTaskOutlines?: { id: string; title: string; order: number; kind: 'task' | 'section' }[]; schedule?: { at: number; url?: string } | null; recapShared?: Record<string, boolean> };

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Mixed'];

// Letters and digits that are hard to confuse when read aloud or typed (no O/0, I/1, etc.).
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const pick = (s: string) => s[Math.floor(Math.random() * s.length)];

export function makeClassCode(name: string) {
  const fromName = name
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .split('')
    .filter((c) => LETTERS.includes(c));
  let letters = fromName.slice(0, 3).join('');
  while (letters.length < 3) letters += pick(LETTERS);
  return `${letters}-${pick(DIGITS)}${pick(DIGITS)}${pick(DIGITS)}`;
}

// Creates the class and reserves a unique class code in one transaction.
export type ClassKind = 'language' | 'training';
export const newClassId = () => doc(collection(db, 'classes')).id;
/** Whether a class we tried to make is there after all: the connection went before its answer came. Asked of the
 *  server: the rules refuse a class that isn't there, and any other error says nothing, so it is passed on and nothing is made. */
export const classIsMade = (id: string) => getDocFromServer(doc(db, 'classes', id)).then((d) => d.exists(), (e) => { if (e?.code === 'permission-denied') return false; throw e; });
// teacherName: learners see it in Messages.
export async function createClass(teacherId: string, input: { teacherName?: string | null; name: string; level: string; ages: Ages; /** What the organisation allows. */ policy?: Limits | null; themeColor: ThemeKey; lessonStyle?: LessonStyle; kind?: ClassKind; org?: string; extra?: Record<string, unknown>; /** Its id, for a window that may have to try again: it is never made twice. */ id?: string; /** Its times in the calendar, made in the same write. */ sessions?: Record<string, unknown>[] }) {
  const classRef = input.id ? doc(db, 'classes', input.id) : doc(collection(db, 'classes'));
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = makeClassCode(input.name);
    const codeRef = doc(db, 'classCodes', code);
    const ok = await runTransaction(db, async (tx) => {
      let existing;
      try {
        existing = await tx.get(codeRef);
      } catch (error) {
        // Another teacher's occupied code is private. Its denied read means
        // this candidate cannot be reserved, so try a new code instead.
        if ((error as { code?: string })?.code === 'permission-denied') return false;
        throw error;
      }
      // An organisation with a limit of classes counts this one in the same write (see firestore.rules).
      const orgRef = input.org ? doc(db, 'orgs', input.org) : null;
      const count = orgRef ? countOne((await tx.get(orgRef)).data(), 'classes') : null;
      // Made already, and only the answer was lost on the way.
      if (existing.exists() && existing.data().classId === classRef.id) return true;
      if (existing.exists()) return false;
      if (orgRef && count !== null) tx.update(orgRef, { 'usage.classes': count });
      tx.set(classRef, {
        teacherId,
        ...(input.teacherName ? { teacherName: input.teacherName } : {}),
        name: input.name,
        level: input.level,
        themeColor: input.themeColor,
        kind: input.kind ?? 'language',
        classCode: code,
        status: 'active',
        learnerCount: 0,
        meeting: null,
        ...(input.org ? { org: input.org } : {}),
        ages: input.ages,
        ...startFor(input.ages, input.policy),
        ...(input.extra ?? {}),
        lessonStyle: input.lessonStyle ?? 'adult',
        createdAt: serverTimestamp(),
      });
      tx.set(codeRef, { classId: classRef.id, teacherId, className: input.name, roster: [], ...(input.org ? { org: input.org } : {}), createdAt: serverTimestamp() });
      input.sessions?.forEach((s, i) => tx.set(doc(db, 'sessions', `${classRef.id}-${i}`), s));
      return true;
    });
    if (ok) {
      if (!input.extra?.demo) markStep('class'); // the demo class isn’t the teacher’s own first class
      return classRef.id;
    }
  }
  throw new Error('We couldn’t find a free class code. Try again.');
}

export async function updateClass(c: ClassDoc, patch: Partial<Pick<ClassDoc, 'spelling' | 'name' | 'trainingProfile' | 'learningProfile' | 'level' | 'themeColor' | 'lessonStyle' | 'meeting' | 'status' | 'codes' | 'notebook' | 'cover' | 'teaching' | 'ages' | 'messaging' | 'discussion' | 'profile' | 'accounts' | 'nicknames' | 'learnerTools' | 'liveAudio' | 'kind' | 'terms' | 'dates' | 'printing'>> | Record<string, unknown>) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'classes', c.id), patch);
  if (patch.name) batch.update(doc(db, 'classCodes', c.classCode), { className: patch.name });
  await batch.commit();
  if (patch.status) classShut(c.id, patch.status === 'archived' ? 'archived' : '', c.name);
}

// Topics and items ------------------------------------------------------------

export async function addTopic(classId: string, name: string, order: number) {
  const ref = doc(collection(db, 'classes', classId, 'topics'));
  await setDoc(ref, { name, order, hidden: false, createdAt: serverTimestamp() });
  return ref.id;
}

export const renameTopic = (classId: string, topicId: string, name: string) =>
  updateDoc(doc(db, 'classes', classId, 'topics', topicId), { name });

export const deleteTopic = (classId: string, topicId: string) => deleteDoc(doc(db, 'classes', classId, 'topics', topicId));

// A new lesson (its type is `mode`) or new self-practice. New exams can't be made: a lesson file that
// was meant to become one (`ltype`) becomes self-practice.
/** A new lesson or self-practice is hidden until the teacher shows it or teaches it live (lib/live.ts): it is empty, or not looked
 *  through yet. Flashcards come with their cards, so they are the learners' at once. */
export async function addItem(classId: string, topicId: string | null, title: string, order: number, asked: Item['type'] = 'lesson', due: number | null = null, extra: Partial<Pick<Item, 'deck' | 'deckUse' | 'mode' | 'schedule' | 'tool' | 'taskCount' | 'fromFile'>> = {}, id?: string) {
  const type = asked === 'exam' ? NEW_SELF_PRACTICE : asked;
  const all = collection(db, 'classes', classId, 'items'), ref = id ? doc(all, id) : doc(all);
  await setDoc(ref, { topicId, type, title, order, hidden: type !== 'flashcards', locked: false, ...(due ? { due } : {}), ...extra, createdAt: serverTimestamp() });
  if (type === 'lesson') markStep('lesson');
  return ref.id;
}

export const updateItem = (classId: string, itemId: string, patch: Partial<Omit<Item, 'id'>>) =>
  updateDoc(doc(db, 'classes', classId, 'items', itemId), patch);

export const deleteItem = (classId: string, itemId: string) => deleteDoc(doc(db, 'classes', classId, 'items', itemId));

/** An archived class is over: its learners read their lessons, work and feedback, and send no more answers (classTakes in firestore.rules). */
export const classIsOver = (c?: Pick<ClassDoc, 'status'> | null) => c?.status === 'archived';
export const CLASS_OVER = 'This class has ended';

/** The demo class (lib/demo.ts). Those made before `demo` was kept are known by their name. */
export const isDemo = (c: Pick<ClassDoc, 'name' | 'demo'>) => !!c.demo || c.name === 'Demo class';

/** Real classes only: a lesson file being taught live has a hidden class of its own. */
export const notSession = (c: { status?: unknown }) => c.status !== 'session';

export async function getClass(classId: string) {
  const s = await getDoc(doc(db, 'classes', classId));
  return s.exists() ? ({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) } as ClassDoc) : null;
}


export const updateTopic = (classId: string, topicId: string, patch: Partial<Omit<Topic, 'id'>>) => updateDoc(doc(db, 'classes', classId, 'topics', topicId), patch);

// What a teacher training course adds, shown when a class is made or changed.
export const TRAINING_ADDS = [
  'Language analysis cards: meaning, form, pronunciation, concept questions, problems and solutions',
  'Lesson plan templates with PPP, test-teach-test, task-based, ESA and skills frameworks',
  'Comments at a moment in a lesson video, for feedback',
  'Loop input: a note to show after you model a technique',
];

// A class's dates, for showing: "1 Sep – 20 Dec 2026", or what there is.
export function classDates(c: Pick<ClassDoc, 'dates'>): string {
  const f = (s?: string | null, year = true) => (s ? new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }) : '');
  const a = c.dates?.start, b = c.dates?.end;
  if (a && b) return `${f(a, a.slice(0, 4) !== b.slice(0, 4))} – ${f(b)}`;
  return a ? `From ${f(a)}` : b ? `Until ${f(b)}` : '';
}
// Whether the course is on today: before it starts, running, or finished.
export const classPhase = (c: Pick<ClassDoc, 'dates'>, today = localDay()): 'soon' | 'on' | 'done' | '' =>
  !c.dates?.start && !c.dates?.end ? '' : c.dates?.start && today < c.dates.start ? 'soon' : c.dates?.end && today > c.dates.end ? 'done' : 'on';
