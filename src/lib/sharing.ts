import { siteOrigin } from './site';
import { atOnce, ifLetIn, named, steps } from './atOnce';
import { currentOrg } from './admin';
import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';
import { ownDocuments } from './ownDocuments';
import { allOrNone, notesRef, tasksCol } from './tasks';
import { packActivityPictures, unpackActivityPictures } from '../communicative/privatePictures';
import { forAnyone, partsFor, readTaskParts, versionsIn, writeTaskParts } from './taskParts';
import { mediaDoc } from './media';
import { mediaIds, remap } from './fullcopy';
import { copySoundStems, pieceIds, archiveAdd, archiveGet, loadTeacherManifestStrict, setManifestScript, type ArchiveItem } from './archive';
import { newId } from './tasks';
import { modeOfItem } from './lessonMode';
import { copyOfItem, withoutExam } from './itemKind';
import { loadPlan, placePlan } from './lessonPlanStore';
import { planForCopy, readPlan } from './lessonPlan';

// Colleagues and sharing. Teachers connect through an invitation link (never by searching
// names). A teacher shares a lesson, a task, a shared document or a piece of media as a
// read-only copy: with chosen colleagues, or with anyone who has the link. Whoever receives
// it can look at it, and make their own copy to change.

export type Colleague = { id: string; name: string; email?: string; at?: number; org?: string; orgName?: string; title?: string }; // org: colleagues through an organisation, who cannot be removed
export type ShareKind = 'lesson' | 'task' | 'doc' | 'media';
export type Share = {
  id: string;
  owner: string;
  ownerName: string;
  ownerEmail?: string;
  kind: ShareKind;
  title: string;
  about?: string;
  mode: 'link' | 'people';
  people: string[];
  notes?: boolean; // teacher notes included
  src: { classId?: string; itemId?: string; taskId?: string; docKey?: string; docKind?: 'doc' | 'slides'; archiveId?: string };
  item?: DocumentData; // a lesson's settings
  lessonMode?: string; // kept with a link someone opened, so the list shows a screen or a board
  archive?: Partial<ArchiveItem>; // a piece of media
  count?: number;
  at?: number;
  updated?: number;
};

export const shareLink = (id: string) => `${siteOrigin()}/s/${id}`;
// The sender's name goes after the #: only a teacher who is signed in may read the invitation itself, and whoever opens
// the link should see who sent it. It is never sent to a server.
export const colleagueLink = (token: string, name = '') => `${siteOrigin()}/colleague/${token}${name.trim() ? '#' + encodeURIComponent(name.trim()) : ''}`;
/** The name in such a link: letters only, so it can hold nothing but a name. */
export function nameInLink(hash: string): string {
  try { return decodeURIComponent(hash.replace(/^#/, '')).replace(/[^\p{L}\p{M}’'. -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60); } catch { return ''; }
}
const strip = (d: DocumentData) => Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== undefined && !['createdAt', 'updatedAt', 'teachingAt'].includes(k)));

// Colleagues
export function useColleagues(uid?: string) {
  const [list, setList] = useState<Colleague[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(db, 'users', uid, 'colleagues'), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Colleague, 'id'>) })).sort((a, b) => a.name.localeCompare(b.name))), () => setList([]));
  }, [uid]);
  return list;
}
export async function makeColleagueLink(me: { uid: string; name: string; email: string }) {
  const token = newId() + newId();
  const org = currentOrg();
  await setDoc(doc(db, 'colleagueLinks', token), { from: me.uid, name: me.name, email: me.email, at: Date.now(), ...(org ? { org: org.id, orgOnly: org.outside === 'org' } : {}) });
  return token;
}
export function useMyLinks(uid?: string) {
  const [list, setList] = useState<{ id: string; at: number }[]>([]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(query(collection(db, 'colleagueLinks'), where('from', '==', uid)), (s) => setList(s.docs.map((d) => ({ id: d.id, at: Number(d.data().at ?? 0) })).sort((a, b) => b.at - a.at)), () => setList([]));
  }, [uid]);
  return list;
}
export const dropLink = (token: string) => deleteDoc(doc(db, 'colleagueLinks', token));
export async function readColleagueLink(token: string) {
  const s = await getDoc(doc(db, 'colleagueLinks', token));
  return s.exists() ? (s.data() as { from: string; name: string; email?: string; at: number }) : null;
}
// The invited teacher accepts: each is added to the other's list.
export async function acceptColleague(token: string, me: { uid: string; name: string; email: string }) {
  const l = await readColleagueLink(token);
  if (!l) throw new Error('gone');
  if (l.from === me.uid) throw new Error('self');
  // An organisation may keep its teachers' colleagues inside it.
  const org = currentOrg();
  const link = l as { org?: string; orgOnly?: boolean };
  if ((org?.outside === 'org' && link.org !== org.id) || (link.orgOnly && link.org !== org?.id)) throw new Error('org');
  await setDoc(doc(db, 'users', l.from, 'colleagues', me.uid), { name: me.name, email: me.email, at: Date.now(), via: token });
  await setDoc(doc(db, 'users', me.uid, 'colleagues', l.from), { name: l.name, email: l.email ?? '', at: Date.now(), via: token });
  return l;
}
export async function removeColleague(me: string, other: string) {
  await Promise.all([deleteDoc(doc(db, 'users', me, 'colleagues', other)).catch(() => {}), deleteDoc(doc(db, 'users', other, 'colleagues', me)).catch(() => {})]);
}

// Copies media docs (sounds with their parts) from one space to another, keeping their ids.
async function copyMediaKeep(from: string, to: string, ids: Iterable<string>) {
  // A song's separate tracks come after the song they belong to.
  const seen = new Set<string>();
  for (let now = [...new Set(ids)]; now.length;) {
    const tracks = new Set<string>();
    now.forEach((id) => seen.add(id));
    await atOnce(now, async (id) => {
      const m = await ifLetIn(getDoc(mediaDoc(from, id)));
      if (!m?.exists()) return;
      const d = from.includes(':') ? m.data() : (await loadTeacherManifestStrict(from,id)) ?? m.data();
      await atOnce(pieceIds(id, d), async (piece) => {
        const p = await ifLetIn(getDoc(mediaDoc(from, piece)));
        if (p?.exists()) await setDoc(mediaDoc(to, piece), p.data());
      }, 4);
      if(d.stems)for(const track of [d.stems.vocals,d.stems.instrumental])if(!seen.has(track))tracks.add(track);
      await setDoc(mediaDoc(to, id), strip(d));
    });
    now = [...tracks];
  }
}

// Writes the read-only copy: tasks (with answer keys, and notes if chosen) and their media. A new one is given its link
// afterwards. One that is being updated is read by whoever has its link, so everything of it is read first, its pictures
// and sounds go in beside the old ones, and then the tasks, the plan and the lesson change in one write (`patch`): the
// link has the lesson as it was or as it is now, never some of each, and if any of it fails it stays as it was.
async function fillShare(id: string, s: Omit<Share, 'id'>, patch?: Partial<Share>) {
  const space = 'share:' + id;
  const old = patch ? await getDocs(collection(db, 'shares', id, 'tasks')) : null;
  const kept = new Set<string>();
  let count = 0;
  const last = writeBatch(db), put = (row: ReturnType<typeof doc>, data: DocumentData) => (patch ? void last.set(row, data) : setDoc(row, data));
  if ((s.kind === 'lesson' || s.kind === 'task') && s.src.classId && s.src.itemId) {
    const { classId, itemId } = s.src;
    const snap = await getDocs(query(tasksCol(classId, itemId), orderBy('order')));
    const ids = new Set<string>();
    await atOnce(snap.docs.filter((t) => s.kind !== 'task' || t.id === s.src.taskId), async (t, order) => {
      const [parts, n] = await Promise.all([readTaskParts(classId, itemId, t.id, strip(t.data())), s.notes ? getDoc(notesRef(classId, itemId, t.id)) : Promise.resolve(null)]);
      const { data: all, key } = await packActivityPictures(parts, classId, (picture, d) => setDoc(mediaDoc(space, picture), d)), data = forAnyone(all);
      mediaIds([data, key], ids);
      await put(doc(db, 'shares', id, 'tasks', t.id), { data, key, ...(n?.exists() ? { notes: strip(n.data()) } : {}), order });
      kept.add(t.id);
      if (data.kind !== 'section') count++;
    });
    await copyMediaKeep(classId, space, ids);
    // The lesson plan goes with the notes it is made of, without what is only this class's or this teacher's.
    const plan = s.kind === 'lesson' && s.notes ? await loadPlan(classId, itemId) : null, planRow = doc(db, 'shares', id, 'plan', 'plan');
    if (plan) await put(planRow, planForCopy(readPlan(plan), Object.fromEntries(snap.docs.map((t) => [t.id, t.id])), 'colleague'));
    else last.delete(planRow);
  }
  if (s.kind === 'media' && s.archive?.home) await copyMediaKeep(s.archive.home.classId, space, [s.archive.home.mediaId]);
  if (patch) (old?.docs ?? []).filter((d) => !kept.has(d.id)).forEach((d) => last.delete(d.ref));
  last.update(doc(db, 'shares', id), clean({ ...patch, count }) as DocumentData);
  await last.commit();
}

// Firestore takes no undefined values.
const clean = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, clean(x)]));
  return v;
};
export async function createShare(s: Omit<Share, 'id' | 'at' | 'updated' | 'count'>) {
  const r = await addDoc(collection(db, 'shares'), clean({ ...s, at: Date.now(), updated: Date.now(), count: 0 }) as DocumentData);
  try {
    await fillShare(r.id, { ...s });
  } catch (e) {
    await stopShare(r.id).catch((x) => console.error(x)); // no link to half a lesson
    throw e;
  }
  return r.id;
}
export async function refreshShare(sh: Share) {
  const patch: Partial<Share> = { updated: Date.now() };
  if (sh.kind === 'lesson' && sh.src.classId && sh.src.itemId) {
    const it = await getDoc(doc(db, 'classes', sh.src.classId, 'items', sh.src.itemId));
    if (it.exists()) patch.item = strip(it.data());
  }
  await fillShare(sh.id, { ...sh, ...patch }, patch);
}
export const setShareAccess = (id: string, mode: Share['mode'], people: string[]) => updateDoc(doc(db, 'shares', id), { mode, people });
export async function stopShare(id: string) {
  for (const sub of ['tasks', 'media', 'plan']) {
    const s = await getDocs(collection(db, 'shares', id, sub)).catch(() => null);
    await atOnce(s?.docs ?? [], (d) => deleteDoc(d.ref).catch(() => {}));
  }
  await deleteDoc(doc(db, 'shares', id));
}

export function useMyShares(uid?: string) {
  const [list, setList] = useState<Share[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(query(collection(db, 'shares'), where('owner', '==', uid)), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Share, 'id'>) })).sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0))), () => setList([]));
  }, [uid]);
  return list;
}
// Shared with me: by name, and through links I have opened.
export function useSharedWithMe(uid?: string) {
  const [direct, setDirect] = useState<Share[] | null>(null);
  const [opened, setOpened] = useState<(Partial<Share> & { id: string })[]>([]);
  useEffect(() => {
    if (!uid) return;
    const a = onSnapshot(query(collection(db, 'shares'), where('people', 'array-contains', uid)), (s) => setDirect(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Share, 'id'>) }))), () => setDirect([]));
    const b = onSnapshot(collection(db, 'users', uid, 'received'), (s) => setOpened(s.docs.map((d) => ({ id: d.id, ...(d.data() as Partial<Share>) }))), () => {});
    return () => (a(), b());
  }, [uid]);
  if (direct === null) return null;
  const seen = new Set(direct.map((d) => d.id));
  return [...direct, ...opened.filter((o) => !seen.has(o.id))].sort((x, y) => (y.updated ?? y.at ?? 0) - (x.updated ?? x.at ?? 0));
}
export const rememberShare = (uid: string, s: Share) => setDoc(doc(db, 'users', uid, 'received', s.id), { owner: s.owner, title: s.title, kind: s.kind, ownerName: s.ownerName, about: s.about ?? '', at: Date.now(), updated: s.updated ?? 0, ...(s.archive?.kind ? { archive: { kind: s.archive.kind, ...(s.archive.duration ? { duration: s.archive.duration } : {}) } } : {}), ...(s.kind === 'lesson' && modeOfItem(s.item) ? { lessonMode: modeOfItem(s.item) } : {}) }).catch(() => {});
export const forgetShare = (uid: string, id: string) => deleteDoc(doc(db, 'users', uid, 'received', id)).catch(() => {});

export async function readShare(id: string): Promise<Share | 'denied' | null> {
  try {
    const s = await getDoc(doc(db, 'shares', id));
    return s.exists() ? ({ id: s.id, ...(s.data() as Omit<Share, 'id'>) } as Share) : null;
  } catch {
    return 'denied';
  }
}
export type SharedTask = { id: string; data: DocumentData; key: DocumentData; notes?: DocumentData; order: number };
export async function shareTasks(id: string): Promise<SharedTask[]> {
  const s = await getDocs(collection(db, 'shares', id, 'tasks'));
  return s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharedTask, 'id'>) })).sort((a, b) => a.order - b.order);
}

export const sharePlan = async (id: string): Promise<DocumentData | null> => (await getDoc(doc(db, 'shares', id, 'plan', 'plan')).catch(() => null))?.data() ?? null;

// Making my own copy
async function carry(space: string, toClass: string, values: unknown[]) {
  const ids = new Set<string>();
  values.forEach((v) => mediaIds(v, ids));
  const map: Record<string, string> = {};
  await atOnce([...ids], async (id) => {
    const m = await ifLetIn(getDoc(mediaDoc(space, id)));
    if (!m?.exists()) return;
    const d = m.data();
    const r = doc(collection(db, 'classes', toClass, 'media'));
    const into = pieceIds(r.id, d);
    await atOnce(pieceIds(id, d), async (piece, k) => {
      const p = await ifLetIn(getDoc(mediaDoc(space, piece)));
      if (p?.exists()) await setDoc(doc(db, 'classes', toClass, 'media', into[k]), p.data());
    }, 4);
    const stems=d.stems?await copySoundStems({classId:space,stems:d.stems},toClass):undefined;
    const {script,...publicManifest}=d;
    await setDoc(r, { ...publicManifest, ...(stems?{stems}:{}), createdAt: serverTimestamp() });
    if(Array.isArray(script))await setManifestScript(toClass,r.id,script);
    map[id] = r.id;
  });
  return map;
}
export async function copyTasksInto(sh: Share, tasks: SharedTask[], toClass: string, toItem: string, at?: (part: number) => void) {
  const space = 'share:' + sh.id, picture = async (id: string) => (await getDoc(mediaDoc(space, id)).catch(() => null))?.data();
  tasks = await unpackActivityPictures(tasks, toClass, picture);
  const contents = await ownDocuments(tasks.map((t) => t.data.content));
  tasks = tasks.map((t, i) => (t.data.content ? { ...t, data: { ...t.data, content: contents[i] } } : t));
  const map = await carry(space, toClass, tasks.map((t) => [t.data, t.key]));
  const existing = await getDocs(tasksCol(toClass, toItem));
  const order = existing.docs.reduce((m, d) => Math.max(m, (d.data().order as number) ?? 0), -1) + 1;
  const ids: Record<string, string> = {}, step = steps(tasks.length + 1, at);
  for (const t of tasks) ids[t.id] = doc(tasksCol(toClass, toItem)).id;
  const linked = versionsIn(tasks.map((t) => ({ id: t.id, data: forAnyone(t.data) })), ids, 'another class');
  await allOrNone(toClass, toItem, Object.values(ids), () => atOnce(tasks, async (t, i) => {
    const b = writeBatch(db);
    const { data, key } = await partsFor(toClass, { data: withoutExam(remap(linked[i], map) as DocumentData), key: remap(t.key, map) as DocumentData });
    writeTaskParts(b, toClass, toItem, ids[t.id], { data: { ...data, order: order + i, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, key }, t.notes ? { ...t.notes, updatedAt: serverTimestamp() } : undefined);
    step(await named(linked[i].title, b.commit()));
  }));
  // A whole lesson, made as a lesson of its own, brings its plan. Added to a lesson that has tasks, it keeps that lesson's plan.
  if (sh.kind === 'lesson' && existing.empty) await placePlan(await sharePlan(sh.id), toClass, toItem, ids, 'colleague');
  return tasks.length ? ids[tasks[0].id] : '';
}
export async function copyLessonInto(sh: Share, tasks: SharedTask[], toClass: string, at?: (part: number) => void) {
  const items = await getDocs(collection(db, 'classes', toClass, 'items'));
  const order = items.docs.reduce((m, d) => Math.max(m, (d.data().order as number) ?? 0), -1) + 1;
  const it: DocumentData = copyOfItem((sh.item ?? {}) as DocumentData);
  // The lesson itself is written last: until every task is in, it isn't in the class at all.
  const ref = doc(collection(db, 'classes', toClass, 'items'));
  await copyTasksInto(sh, tasks, toClass, ref.id, at);
  await setDoc(ref, {
    ...it,
    title: sh.title,
    type: it.type ?? 'lesson',
    topicId: null,
    order,
    hidden: true,
    due: null,
    boardPages: [],
    taskCount: tasks.filter((t) => t.data.kind !== 'section' && !t.data.hidden && !(t.data.family && t.data.family !== t.id)).length,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}
// A piece of media into my own archive.
export async function copyMediaToArchive(sh: Share, uid: string) {
  const a = sh.archive;
  if (!a) throw new Error('missing');
  if (a.link || !a.home) return archiveAdd(uid, { kind: a.kind ?? 'video', name: a.name ?? sh.title, folder: '', tags: a.tags ?? [], size: 0, link: a.link, script: a.script, duration: a.duration } as Omit<ArchiveItem, 'id' | 'createdAt'>);
  const space = 'user:' + uid;
  const id = newId() + newId();
  const m = await getDoc(mediaDoc('share:' + sh.id, a.home.mediaId));
  if (!m.exists()) throw new Error('missing');
  const d = m.data();
  const into = pieceIds(id, d);
  for (const [k, piece] of pieceIds(a.home.mediaId, d).entries()) {
    const p = await getDoc(mediaDoc('share:' + sh.id, piece));
    if (p.exists()) await setDoc(mediaDoc(space, into[k]), p.data());
  }
  const stems=d.stems?await copySoundStems({classId:'share:'+sh.id,stems:d.stems},space):undefined;
  await setDoc(mediaDoc(space, id), {...d,...(stems?{stems}:{})});
  return archiveAdd(uid, { kind: a.kind ?? 'image', name: a.name ?? sh.title, folder: '', tags: a.tags ?? [], size: a.size ?? 0, thumb: a.thumb, credit: a.credit, script: a.script, duration: a.duration, home: { classId: space, mediaId: id }, copies: { [space]: id } } as Omit<ArchiveItem, 'id' | 'createdAt'>);
}
export { archiveGet };
