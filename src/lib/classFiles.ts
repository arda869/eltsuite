import { siteOrigin } from './site';
import { useEffect, useState } from 'react';
import { arrayUnion, collection, deleteField, doc, getDocs, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { allTeacherClasses } from './coteach';
import type { ClassDoc } from './classes';
import type { Person } from './chat';
import { placeCard, sendEach } from './sendMaterial';
import { onModeChange } from './lessonModeSwitch';
import { storedModeOf, type LessonMode } from './lessonMode';

// Lessons in Files: every lesson made in a class appears there by itself, in Classes, then a
// folder for the class and one for each topic. They stay where the class puts them. A lesson can
// be shared with a colleague, who then edits the class's lesson itself.

export type LessonType = 'lesson' | 'homework' | 'exam' | 'practice';
export type ClassLesson = { mode?: LessonMode; type?: LessonType; classId: string; className: string; itemId: string; title: string; topic: string; /** Last worked on, or added to the class. */ at: number; worked?: boolean; editors: Record<string, string>; shared?: boolean; owner?: string; themeColor?: string; schedule?: number; due?: number; /** The lesson file it was made from. */ fromFile?: string };
// schedule: when the lesson is planned to be taught (items' schedule.at); due: self-practice's due date. My Files' Home uses both.

/** `again`: a number that goes up to read the classes once more, after a lesson was copied into one. */
export function useClassLessons(uid?: string, again = 0) {
  const [list, setList] = useState<ClassLesson[] | null>(null);
  const [withMe, setWithMe] = useState<ClassLesson[]>([]);
  useEffect(() => {
    if (!uid) return;
    let dead = false;
    void (async () => {
      const classes = (await allTeacherClasses(uid).catch(() => [] as ClassDoc[])).filter((c) => c.status === 'active');
      const out: ClassLesson[] = [];
      await Promise.all(
        classes.map(async (c) => {
          const [ts, is] = await Promise.all([getDocs(collection(db, 'classes', c.id, 'topics')).catch(() => null), getDocs(collection(db, 'classes', c.id, 'items')).catch(() => null)]);
          const topics = new Map((ts?.docs ?? []).map((d) => [d.id, String(d.data().name ?? 'Topic')]));
          for (const d of is?.docs ?? []) {
            const v = d.data();
            if (v.type === 'material') continue; // a file, a link or a note: nothing of its own to open here
            out.push({ ...(storedModeOf(v) ? { mode: storedModeOf(v) } : {}), type: (v.type ?? 'lesson') as LessonType, classId: c.id, className: c.name, itemId: d.id, title: String(v.title ?? 'Lesson'), topic: v.topicId ? topics.get(v.topicId) ?? '' : '', at: Math.max(v.createdAt?.toMillis?.() ?? 0, v.worked?.at ?? 0), ...(v.worked?.at > (v.createdAt?.toMillis?.() ?? 0) ? { worked: true } : {}), editors: (v.editors ?? {}) as Record<string, string>, themeColor: c.themeColor, ...(v.fromFile ? { fromFile: String(v.fromFile) } : {}), ...(typeof v.schedule?.at === 'number' ? { schedule: v.schedule.at as number } : {}), ...(typeof v.due === 'number' ? { due: v.due as number } : {}) });
          }
        }),
      );
      if (!dead) setList(out);
    })();
    // Lessons colleagues share with me. Each is watched, so a change there (its title or its
    // type) shows here at once.
    const watching = new Map<string, () => void>();
    const shared = new Map<string, ClassLesson>();
    const publish = () => { if (!dead) setWithMe([...shared.values()]); };
    const off = onSnapshot(
      query(collection(db, 'classes'), where('lessonEditorIds', 'array-contains', uid)),
      (s) => {
        const want = new Set<string>();
        for (const c of s.docs) {
          const ids = ((c.data().lessonEditors ?? {})[uid] ?? []) as string[];
          for (const itemId of ids) {
            const key = c.id + '/' + itemId;
            want.add(key);
            if (watching.has(key)) continue;
            const className = String(c.data().name ?? ''), owner = String(c.data().teacherName ?? '');
            watching.set(key, onSnapshot(doc(db, 'classes', c.id, 'items', itemId), (it) => {
              const v = it.data();
              if (!it.exists() || !v || !(uid in (v.editors ?? {}))) shared.delete(key);
              else shared.set(key, { ...(storedModeOf(v) ? { mode: storedModeOf(v) } : {}), type: (v.type ?? 'lesson') as LessonType, classId: c.id, className, itemId, title: String(v.title ?? 'Lesson'), topic: '', at: v.worked?.at ?? 0, ...(v.worked ? { worked: true } : {}), editors: v.editors ?? {}, shared: true, owner });
              publish();
            }, () => { shared.delete(key); publish(); }));
          }
        }
        for (const [key, stop] of watching) if (!want.has(key)) { stop(); watching.delete(key); shared.delete(key); }
        publish();
      },
      () => {},
    );
    // This teacher's own switches, in this tab or another, show in the list straight away.
    const stopModes = onModeChange(({ at, mode }) => {
      if ('fileId' in at || dead) return;
      setList((cur) => cur && cur.map((l) => (l.classId === at.classId && l.itemId === at.itemId ? { ...l, mode } : l)));
    });
    return () => {
      dead = true;
      off();
      stopModes();
      watching.forEach((stop) => stop());
    };
  }, [uid, again]);
  return { list, withMe };
}

// Files learners handed in for "File upload" questions, by class and learner.
export type HandIn = { classId: string; className: string; learner: string; id: string; name: string; type: string; size: number; parts: number; at: number };
export function useHandIns(uid?: string) {
  const [list, setList] = useState<HandIn[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    let dead = false;
    void (async () => {
      const classes = (await allTeacherClasses(uid).catch(() => [] as ClassDoc[])).filter((c) => c.status === 'active');
      const out: HandIn[] = [];
      await Promise.all(
        classes.map(async (c) => {
          const [fs, ls] = await Promise.all([getDocs(collection(db, 'classes', c.id, 'files')).catch(() => null), getDocs(collection(db, 'classes', c.id, 'learners')).catch(() => null)]);
          // A file says who sent it by their account; older ones by their place in the class.
          const names = new Map((ls?.docs ?? []).flatMap((d) => [d.id, d.data().authUid].filter(Boolean).map((k) => [String(k), String(d.data().displayName ?? 'Learner')])));
          for (const d of fs?.docs ?? []) {
            const v = d.data();
            if (typeof v.name !== 'string' || 'part' in v) continue;
            out.push({ classId: c.id, className: c.name, learner: names.get(String(v.learnerId)) ?? names.get(String(v.owner)) ?? 'Learner', id: d.id, name: v.name, type: String(v.type ?? ''), size: Number(v.size) || 0, parts: Number(v.parts) || 1, at: v.createdAt?.toMillis?.() ?? 0 });
          }
        }),
      );
      if (!dead) setList(out);
    })();
    return () => void (dead = true);
  }, [uid]);
  return list;
}

export const lessonLink = (l: { classId: string; itemId: string }) => `${siteOrigin()}/class/${l.classId}/lesson/${l.itemId}`;

// Share one lesson with colleagues: they edit the class's lesson itself.
export async function shareLesson(l: ClassLesson, people: Person[]) {
  const editors = Object.fromEntries(people.map((p) => [p.key, p.name]));
  await updateDoc(doc(db, 'classes', l.classId, 'items', l.itemId), Object.fromEntries(Object.entries(editors).map(([k, v]) => [`editors.${k}`, v])));
  const patch: Record<string, any> = { lessonEditorIds: arrayUnion(...people.map((p) => p.key)) };
  for (const p of people) patch[`lessonEditors.${p.key}`] = arrayUnion(l.itemId);
  await updateDoc(doc(db, 'classes', l.classId), patch);
}
/** The lesson as a card, in the chat with each of them. */
export const sendLessonInChat = (l: ClassLesson, me: Person, people: Person[], note = '') =>
  sendEach(me, people, () => placeCard({ kind: 'lesson', title: l.title, to: new URL(lessonLink(l)).pathname }, me, note.trim() || `I shared the lesson “${l.title}” (${l.className}) with you, so we can work on it together.`, note));
export async function unshareLesson(l: ClassLesson, uid: string) {
  await updateDoc(doc(db, 'classes', l.classId, 'items', l.itemId), { [`editors.${uid}`]: deleteField() });
}
