import { keepKnown, lastKnown } from './lastKnown';
import { useEffect, useMemo, useState } from 'react';
import { arrayRemove, arrayUnion, collection, deleteField, doc, getDocs, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { notSession, type ClassDoc } from './classes';
import { coveredClasses, coversNow, useCoveredClasses } from './cover';
import { serverNow } from './serverTime';

// Co-teachers. The class owner invites another teacher by email. When that teacher signs in,
// the invitation appears on their Classes page and they accept it, which adds them to the class.
// Co-teacher: full access, can teach live. Viewer: read-only. A cover teacher (cover.ts) teaches it on set days.

export type CoRole = 'co' | 'viewer';
export type MyRole = 'owner' | CoRole | 'cover' | null;
export type CoTeacher = { role: CoRole; email: string; name: string };

export const emailKey = (email: string) => email.trim().toLowerCase().replace(/\./g, ',');
export const keyEmail = (k: string) => k.replace(/,/g, '.');

export function roleIn(c: ClassDoc | null | undefined, uid?: string | null): MyRole {
  if (!c || !uid) return null;
  if (c.teacherId === uid) return 'owner';
  return c.coTeachers?.[uid]?.role ?? (coversNow(c, uid, serverNow()) ? 'cover' : null);
}
type Teaches = Pick<ClassDoc, 'teacherId'> & Partial<ClassDoc>;
/** Teaches it: its lessons, marking and teaching live. A cover teacher too, on their days. */
export const canEdit = (c: Teaches | null | undefined, uid?: string | null) => ['owner', 'co', 'cover'].includes(roleIn(c as ClassDoc, uid) ?? '');
/** Looks after it: its settings, code, learners and PINs, and what is deleted. Not a cover teacher. */
export const keepsClass = (c: Teaches | null | undefined, uid?: string | null) => ['owner', 'co'].includes(roleIn(c as ClassDoc, uid) ?? '');

export async function inviteTeacher(c: ClassDoc, email: string, role: CoRole, byName: string) {
  const k = emailKey(email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) throw new Error('That email address doesn’t look right. Check it and try again.');
  await updateDoc(doc(db, 'classes', c.id), { [`invites.${k}`]: { role, by: byName, at: Date.now() }, inviteEmails: arrayUnion(keyEmail(k)) });
}
export async function cancelInvite(c: ClassDoc, email: string) {
  const k = emailKey(email);
  await updateDoc(doc(db, 'classes', c.id), { [`invites.${k}`]: deleteField(), inviteEmails: arrayRemove(keyEmail(k)) });
}
export async function removeCoTeacher(c: ClassDoc, uid: string) {
  await updateDoc(doc(db, 'classes', c.id), { [`coTeachers.${uid}`]: deleteField(), teacherIds: arrayRemove(uid) });
  await syncLiveTeachers(c);
}
export async function changeRole(c: ClassDoc, uid: string, role: CoRole) {
  await updateDoc(doc(db, 'classes', c.id), { [`coTeachers.${uid}.role`]: role });
  await syncLiveTeachers(c);
}

// The invited teacher accepts: they add themselves, which the rules allow when their email is invited.
export async function acceptInvite(c: ClassDoc, me: { uid: string; email: string; name: string }) {
  const k = emailKey(me.email);
  const inv = c.invites?.[k];
  if (!inv) throw new Error('This invitation is no longer open.');
  await updateDoc(doc(db, 'classes', c.id), {
    [`coTeachers.${me.uid}`]: { role: inv.role, email: keyEmail(k), name: me.name },
    teacherIds: arrayUnion(me.uid),
    [`invites.${k}`]: deleteField(),
    inviteEmails: arrayRemove(keyEmail(k)),
  });
}
export async function declineInvite(c: ClassDoc, email: string) {
  return cancelInvite(c, email);
}

// The owner's app keeps the Realtime Database in step, so co-teachers may move the pointer and draw.
export async function syncLiveTeachers(c: ClassDoc) {
  await httpsCallable<{ classId: string }, { owner: string }>(getFunctions(app, 'us-central1'), 'claimLiveClass')({ classId: c.id });
}

// Every class a teacher can open: their own, the ones they were added to, and the ones they cover today.
export function useTeacherClasses(uid?: string | null) {
  const [own, setOwn] = useState<ClassDoc[] | null>(() => lastKnown(`classes own ${uid}`) ?? null);
  const [shared, setShared] = useState<ClassDoc[] | null>(() => lastKnown(`classes shared ${uid}`) ?? null);
  const { classes: covered } = useCoveredClasses(uid);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setOwn(lastKnown(`classes own ${uid}`) ?? null);
    setShared(lastKnown(`classes shared ${uid}`) ?? null);
    if (!uid) return;
    let timer = 0;
    const slow = window.setTimeout(() => setError((e) => e || 'Your classes are taking longer than expected to load. Check your connection and try again.'), 15000);
    const u1 = onSnapshot(
      query(collection(db, 'classes'), where('teacherId', '==', uid)),
      { includeMetadataChanges: true },
      (s) => {
        // An empty local cache is not proof that this account has no classes.
        if (s.empty && s.metadata.fromCache) return;
        clearTimeout(slow);
        setOwn(keepKnown(`classes own ${uid}`, s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassDoc, 'id'>) })).filter(notSession)));
        setError('');
      },
      (e) => {
        console.error(e);
        // Try again on its own a few times (a token refresh or a dropped connection) before saying so.
        if (attempt < 3) timer = window.setTimeout(() => setAttempt((a) => a + 1), 1200 * (attempt + 1));
        else setError('We couldn’t load your classes. Try again.');
      },
    );
    const u2 = onSnapshot(query(collection(db, 'classes'), where('teacherIds', 'array-contains', uid)), { includeMetadataChanges: true }, (s) => {
      if (s.empty && s.metadata.fromCache) return;
      setShared(keepKnown(`classes shared ${uid}`, s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassDoc, 'id'>) })).filter(notSession)));
    }, () => (keepKnown(`classes shared ${uid}`, undefined), setShared([])));
    return () => (u1(), u2(), clearTimeout(timer), clearTimeout(slow));
  }, [uid, attempt]);
  const retry = () => (setError(''), setOwn(null), setShared(null), setAttempt((a) => a >= 3 ? 0 : a + 1));
  const classes = useMemo(() => {
    // None of their own yet: wait to hear about the ones shared with them, so nobody is shown an empty start by mistake.
    if (!own || (!own.length && (!shared || (!shared.length && !covered)))) return null;
    const seen = new Set(own.map((c) => c.id));
    const all = [...own, ...(shared ?? []).filter((c) => !seen.has(c.id))];
    for (const c of all) seen.add(c.id);
    return [...all, ...(covered ?? []).filter((c) => !seen.has(c.id))];
  }, [own, shared, covered]);
  return { classes, error, loading: classes === null, retry };
}

// Invitations waiting for this teacher.
export function useInvites(email?: string | null) {
  const [list, setList] = useState<ClassDoc[]>([]);
  useEffect(() => {
    if (!email) return;
    return onSnapshot(query(collection(db, 'classes'), where('inviteEmails', 'array-contains', email.trim().toLowerCase())), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassDoc, 'id'>) })).filter(notSession)), () => setList([]));
  }, [email]);
  return list;
}

export async function allTeacherClasses(uid: string) {
  const [a, b, covered] = await Promise.all([getDocs(query(collection(db, 'classes'), where('teacherId', '==', uid))), getDocs(query(collection(db, 'classes'), where('teacherIds', 'array-contains', uid))).catch(() => null), coveredClasses(uid)]);
  const seen = new Set<string>();
  const out: ClassDoc[] = [];
  for (const d of [...a.docs, ...(b?.docs ?? [])]) if (!seen.has(d.id)) (seen.add(d.id), out.push({ id: d.id, ...(d.data() as Omit<ClassDoc, 'id'>) }));
  return [...out, ...covered.filter((c) => !seen.has(c.id))].filter(notSession);
}
