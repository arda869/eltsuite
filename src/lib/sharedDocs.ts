import { writeNamedFile } from './fileNames';
import { permissionUid } from './shareIdentity';
import { noteFeature } from '../discovery/store';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Timestamp } from 'firebase/firestore';
import { app, db } from './firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { get } from 'firebase/database';
import { collabRef } from '../collab/provider';
import { newId } from './tasks';
import { NEW_DOC_PT } from '../collab/documentLayout';
import { newMini, type MiniGame } from '../minigames/model';
import { openChat, sendMsg, type Chat, type Person } from './chat';
import type { CollabMode } from '../collab/suggest';

// Collaborative documents a teacher keeps in their files: documents and slides they write with
// colleagues or learners, shared person by person (and in chat), or added to a class.

export type DocRole = 'edit' | 'suggest' | 'comment' | 'view';
export const ROLES: { k: DocRole; label: string; about: string }[] = [
  { k: 'edit', label: 'Can edit', about: 'Write and change anything' },
  { k: 'suggest', label: 'Can suggest and comment', about: 'Changes show as suggestions you accept or reject, and comments can be added' },
  { k: 'comment', label: 'Can comment', about: 'Read and add comments' },
  { k: 'view', label: 'Can view', about: 'Read only' },
];
// Every kind of file has the same three: edit, comment, view. Documents and slides can also suggest.
// Documents: suggesting and commenting are one level. Other files: commenting only.
export const rolesFor = (kind?: string) => (kind === 'doc' || !kind ? ROLES.filter((r) => r.k !== 'comment') : ROLES.filter((r) => r.k !== 'suggest'));
export const modesFor = (r: DocRole): CollabMode[] => (r === 'edit' ? ['edit', 'suggest', 'comment'] : r === 'suggest' ? ['suggest', 'comment'] : r === 'comment' ? ['comment'] : ['view']);

export type SharedDoc = {
  mode?: import('./lessonMode').LessonMode; // lessons: online or face-to-face (lib/lessonMode)
  id: string;
  deletedAt?: number;
  purgeRequestedAt?: number;
  purgingAt?: number;
  owner: string;
  ownerName: string;
  title: string;
  kind: DocKind;
  docKey: string;
  members: Record<string, { role: DocRole; name: string; kind: 'teacher' | 'learner'; linkOnly?: boolean }>;
  memberIds: string[];
  link?: { mode: 'org' | 'anyone'; role?: DocRole; token: string; orgId: string | null; orgName: string; updatedAt: number } | null;
  classes?: Record<string, { role: DocRole; name: string }>;
  size?: number; // bytes the document takes, counted towards the owner's space
  folder?: string; // a shared folder it is in
  ltype?: 'lesson' | 'homework' | 'exam' | 'practice'; // a lesson file: what kind of lesson it becomes in a class
  lessonStyle?: import('./lessonStyle').LessonStyle; // a lesson file: how it looks on screen and on paper (a class uses its own)
  density?: import('./worksheet').Density; // a lesson file: how tightly it sits on screen and on paper (Cozy or Dense)
  originClassId?: string; // file saved from a Class lesson; keep that Class's roster/live flow
  originItemId?: string;
  standaloneLesson?: boolean; // set when a Lesson file is created outside Classes
  path?: string; // the folder in the owner's files
  file?: { name: string; type: string; bytes: number; parts: number; sha256?: string }; // any other file: what was uploaded
  uploadStatus?: 'uploading' | 'ready';
  textSize?: number; // a Collab document made since they start at 10.5 pt (collab/documentLayout.ts); older files have none
  start?: number; // a document made from a Word file: parts of the text it starts with
  mini?: MiniGame; // a minigame: its words and clues, which game and how it is played
  createdBy?: string;
  searchAt?: number; // when its words for search (index/text) last changed
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};

const col = collection(db, 'sharedDocs');
export const docLink = (id: string) => `${window.location.origin}/doc/${id}`;

export type DocKind = 'game' | 'minigame' | 'doc' | 'flash' | 'pd' | 'lesson' | 'pdf' | 'file';
export const KIND_LABEL: Record<DocKind, string> = { game: 'Game', minigame: 'Minigame', doc: 'Collab document', flash: 'Flashcards', pd: 'Reading Journal', lesson: 'Lesson', pdf: 'PDF', file: 'File' };
// What a file is called until its teacher names it.
const untitled = (kind: DocKind) => (kind === 'pd' ? 'Reading Journal' : kind === 'doc' ? 'Untitled document' : `Untitled ${KIND_LABEL[kind].toLowerCase()}`);
export async function newSharedDoc(owner: { uid: string; name: string }, kind: DocKind, title = '', path = '', origin?: { originClassId?: string; originItemId?: string; standaloneLesson?: boolean; mode?: import('./lessonMode').LessonMode; mini?: MiniGame }) {
  const r = doc(col);
  await writeNamedFile(r, { owner: owner.uid, path }, title || untitled(kind), {
    path,
    owner: owner.uid,
    ownerName: owner.name,
    title: title || untitled(kind),
    kind,
    ...(kind === 'lesson' ? { standaloneLesson: origin?.standaloneLesson ?? !origin?.originClassId, ...(origin?.mode ? { mode: origin.mode } : {}) } : {}),
    ...(origin?.originClassId ? { originClassId: origin.originClassId } : {}),
    ...(origin?.originItemId ? { originItemId: origin.originItemId } : {}),
    ...(kind === 'doc' ? { textSize: NEW_DOC_PT } : {}),
    ...(kind === 'file' ? { uploadStatus: 'uploading' } : {}),
    // New flashcard sets take each answer whole: alternatives are listed by the teacher (src/flash/scoring.ts).
    ...(kind === 'flash' ? { flash: { answers: 'whole' } } : {}),
    ...(kind === 'minigame' ? { mini: origin?.mini ?? newMini() } : {}),
    docKey: 'f' + newId() + newId(),
    members: {},
    memberIds: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }, true, true);
  if (kind === 'doc') noteFeature('collab', r.id);
  if (kind === 'pd') noteFeature('reading', r.id);
  return r.id;
}

export function useMyDocs(uid?: string, includeDeleted = false) {
  const [mine, setMine] = useState<SharedDoc[] | null>(null);
  const [withMe, setWithMe] = useState<SharedDoc[] | null>(null);
  // The list couldn't be read: say so and offer to try again, rather than show an empty one.
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    setMine(null);
    setWithMe(null);
    setFailed(false);
    if (!uid) return;
    const map = (s: { docs: { id: string; data: () => unknown }[] }) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharedDoc, 'id'>) })).sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
    const a = onSnapshot(query(col, where('owner', '==', uid)), { includeMetadataChanges: true }, (s) => {
      if (!s.empty || !s.metadata.fromCache) setMine(map(s));
    }, () => (setMine([]), setFailed(true)));
    const b = onSnapshot(query(col, where('memberIds', 'array-contains', uid)), { includeMetadataChanges: true }, (s) => {
      if (!s.empty || !s.metadata.fromCache) setWithMe(map(s));
    }, () => (setWithMe([]), setFailed(true)));
    return () => (a(), b());
  }, [uid, round]);
  const retry = useCallback(() => setRound((n) => n + 1), []);
  const ready = (d: SharedDoc) => d.kind !== 'file' || d.uploadStatus !== 'uploading';
  return useMemo(() => ({ mine: includeDeleted ? mine : mine?.filter((d) => !d.deletedAt && ready(d)) ?? null, withMe: withMe?.filter((d) => !d.deletedAt && ready(d)) ?? null, failed, retry }), [mine, withMe, includeDeleted, failed, retry]);
}

export function useSharedDoc(id?: string, retry = 0) {
  const [d, setD] = useState<SharedDoc | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(col, id),
      (s) => setD(s.exists() ? ({ id: s.id, ...(s.data() as Omit<SharedDoc, 'id'>) } as SharedDoc) : null),
      () => setD(null),
    );
  }, [id, retry]);
  return d;
}

const links = getFunctions(app, 'us-central1');
export const setDocumentLink = async (docId: string, mode: 'off' | 'org' | 'anyone', role: DocRole = 'view') => {
  const result = await httpsCallable<{ docId: string; mode: string; role: DocRole }, { link: SharedDoc['link'] }>(links, 'setSharedDocumentLink')({ docId, mode, role });
  return result.data.link;
};
export const openDocumentLink = async (docId: string, token: string) => {
  await httpsCallable<{ docId: string; token: string }, { opened: boolean }>(links, 'openSharedDocumentLink')({ docId, token });
};
export const documentAccessLink = (d: SharedDoc) => d.link?.token ? `${docLink(d.id)}?share=${encodeURIComponent(d.link.token)}` : '';

export const roleOf = (d: SharedDoc, uid: string): DocRole | null => (d.owner === uid ? 'edit' : d.members?.[uid]?.role ?? null);

export async function renameDoc(id: string, title: string) {
  const ref = doc(col, id); const d = (await getDoc(ref)).data() as SharedDoc;
  if (!d) throw new Error('This file no longer exists.');
  await writeNamedFile(ref, d, title, { updatedAt: serverTimestamp() });
}
export const touchDoc = (id: string) => updateDoc(doc(col, id), { updatedAt: serverTimestamp() }).catch(() => {});
export const removeSharedDoc = (id: string) => updateDoc(doc(col, id), { deletedAt: Date.now(), updatedAt: serverTimestamp() });
export async function restoreSharedDoc(d: SharedDoc) {
  await writeNamedFile(doc(col, d.id), d, d.title, { deletedAt: deleteField(), updatedAt: serverTimestamp() }, false, true);
}
export const requestDocPurge = (id: string) => updateDoc(doc(col, id), { purgeRequestedAt: Date.now() });

export async function shareWith(d: SharedDoc, people: Person[], role: DocRole | ((p: Person, uid: string) => DocRole)) {
  const patch: Record<string, any> = { updatedAt: serverTimestamp() }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const uids = await Promise.all(people.map((p) => permissionUid(db, p)));
  people.forEach((p, i) => {
    patch[`members.${uids[i]}`] = { role: typeof role === 'function' ? role(p, uids[i]) : role, name: p.name, kind: p.role };
    if (p.role === 'learner' && p.key !== uids[i] && d.members?.[p.key]) patch[`members.${p.key}`] = deleteField();
  });
  patch.memberIds = [...new Set([...(d.memberIds ?? []).filter((id) => !people.some((p, i) => p.role === 'learner' && p.key === id && id !== uids[i])), ...uids])];
  await updateDoc(doc(col, d.id), patch);
}
/** Sent in a chat, or as something to copy: people who already have the file keep what they can do with it; the others can view it. */
export async function shareToRead(d: SharedDoc, people: Person[]) {
  // Read afresh: the list of files may be older than a change to who has it.
  const now = { ...d, ...((await getDoc(doc(col, d.id))).data() as Partial<SharedDoc> | undefined) };
  await shareWith(now, people.filter((p) => p.key !== now.owner), (p, uid) => (now.members?.[uid] ?? now.members?.[p.key])?.role ?? 'view');
}
export const setMemberRole = (d: SharedDoc, uid: string, role: DocRole) => updateDoc(doc(col, d.id), { [`members.${uid}.role`]: role, ...(role !== 'view' ? { [`members.${uid}.linkOnly`]: deleteField() } : {}) });
export const unshare = (d: SharedDoc, uid: string) => updateDoc(doc(col, d.id), { [`members.${uid}`]: deleteField(), memberIds: (d.memberIds ?? []).filter((x) => x !== uid) });
export const noteClass = (d: SharedDoc, classId: string, name: string, role: DocRole) => updateDoc(doc(col, d.id), { [`classes.${classId}`]: { role, name }, updatedAt: serverTimestamp() });

// A message with the link, to each person (their own chat with you), or into one chat.
export async function sendDocInChat(d: SharedDoc, me: Person, people: Person[], note = '', copy = false) {
  // With `copy` the link asks at once whether to make a copy of their own.
  const link = docLink(d.id) + (copy ? '?copy' : '');
  const what = d.kind === 'flash' ? 'a flashcard set' : d.kind === 'minigame' ? 'a minigame' : d.kind === 'pd' ? 'my reading notes' : d.kind === 'lesson' ? 'a lesson' : d.kind === 'file' ? 'a file' : 'a document';
  const text = note.trim() || (copy ? `Here’s a copy for you: ${d.title}. Open it and choose “Make my copy”.` : `I shared ${what} with you: ${d.title}.`);
  for (const p of people) {
    const chatId = await openChat(me, [p]);
    const c = { id: chatId, ...((await getDoc(doc(db, 'chats', chatId))).data() as Omit<Chat, 'id'>) } as Chat;
    await sendMsg(c, me, {
      text: `${text} ${link}`,
      // The note in words; the file itself shows as a preview card under it.
      content: note.trim() ? { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: note.trim() }] }] } : null,
      file: { id: d.id, title: d.title, kind: d.kind, ownerName: d.ownerName ?? me.name },
      blocks: 0,
      mentions: [p.key],
    });
  }
}

// How much space a document takes: everything stored for it, measured now and then.
export async function measureDoc(d: SharedDoc, extra = 0) {
  const v = await get(collabRef(d.docKey)).then((s) => s.val()).catch(() => null);
  const size = (v ? JSON.stringify(v).length : 0) + extra;
  if (Math.abs(size - (d.size ?? 0)) > 512) await updateDoc(doc(col, d.id), { size }).catch(() => {});
  return size;
}

// ------------------------------------------------------------------ shared folders
// A folder shared with colleagues or learners: everything in it is shared with everyone in it,
// and belongs to the folder's owner, whose space it uses.

export type SharedFolder = { id: string; owner: string; ownerName: string; name: string; members: SharedDoc['members']; memberIds: string[] };
const fcol = collection(db, 'sharedFolders');

export async function newFolder(owner: { uid: string; name: string }, name: string) {
  const r = await addDoc(fcol, { owner: owner.uid, ownerName: owner.name, name: name.trim() || 'Shared folder', members: {}, memberIds: [], createdAt: serverTimestamp() });
  return r.id;
}
export function useFolders(uid?: string) {
  const [mine, setMine] = useState<SharedFolder[] | null>(null);
  const [withMe, setWithMe] = useState<SharedFolder[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    const map = (s: { docs: { id: string; data: () => unknown }[] }) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharedFolder, 'id'>) }));
    const a = onSnapshot(query(fcol, where('owner', '==', uid)), (s) => setMine(map(s)), () => setMine([]));
    const b = onSnapshot(query(fcol, where('memberIds', 'array-contains', uid)), (s) => setWithMe(map(s)), () => setWithMe([]));
    return () => (a(), b());
  }, [uid]);
  return { mine, withMe };
}
// Docs in a folder: the owner's, plus those shared with me.
export function useFolderDocs(f?: SharedFolder | null, uid?: string) {
  const [list, setList] = useState<SharedDoc[] | null>(null);
  const folderId = f?.id;
  const own = f?.owner === uid;
  useEffect(() => {
    if (!folderId || !uid) return;
    return onSnapshot(
      own ? query(col, where('owner', '==', uid), where('folder', '==', folderId)) : query(col, where('memberIds', 'array-contains', uid), where('folder', '==', folderId)),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SharedDoc, 'id'>) })).filter((d) => !d.deletedAt)),
      () => setList([]),
    );
  }, [folderId, uid, own]);
  return list;
}
// A new file in a folder belongs to the folder's owner and is shared with everyone in it.
export async function newDocInFolder(f: SharedFolder, me: { uid: string; name: string }, kind: DocKind, extra: { ltype?: SharedDoc['ltype']; mode?: SharedDoc['mode']; title?: string; standaloneLesson?: boolean; originClassId?: string; originItemId?: string } = {}) {
  const members = Object.fromEntries(Object.entries(f.members ?? {}).filter(([, m]) => m.kind === 'teacher' || kind === 'doc')) as SharedDoc['members'];
  if (me.uid !== f.owner) members[me.uid] = f.members?.[me.uid] ?? { role: 'edit', name: me.name, kind: 'teacher' };
  delete members[f.owner];
  const r = doc(col);
  await writeNamedFile(r, { owner: f.owner, folder: f.id }, extra.title || untitled(kind), {
    owner: f.owner,
    ownerName: f.ownerName,
    createdBy: me.uid,
    folder: f.id,
    title: extra.title || untitled(kind),
    kind,
    ...(kind === 'doc' ? { textSize: NEW_DOC_PT } : {}),
    ...(kind === 'lesson' ? { standaloneLesson: extra.standaloneLesson ?? !extra.originClassId } : {}),
    ...(kind === 'lesson' && extra.mode ? { mode: extra.mode } : {}),
    ...(extra.originClassId ? { originClassId: extra.originClassId } : {}),
    ...(extra.originItemId ? { originItemId: extra.originItemId } : {}),
    ...(extra.ltype ? { ltype: extra.ltype } : {}),
    docKey: 'f' + newId() + newId(),
    members,
    memberIds: Object.keys(members),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }, true, true);
  return r.id;
}
// Sharing a folder shares everything in it.
export async function shareFolder(f: SharedFolder, people: Person[], role: DocRole, docs: SharedDoc[]) {
  const add: Record<string, { role: DocRole; name: string; kind: 'teacher' | 'learner' }> = {};
  const uids = await Promise.all(people.map((p) => permissionUid(db, p)));
  people.forEach((p, i) => { add[uids[i]] = { role, name: p.name, kind: p.role }; });
  const staleIds = people.flatMap((p, i) => p.role === 'learner' && p.key !== uids[i] ? [p.key] : []);
  const folderMembers = { ...(f.members ?? {}), ...add };
  staleIds.forEach((id) => { delete folderMembers[id]; });
  const memberIds = [...new Set([...(f.memberIds ?? []).filter((id) => !staleIds.includes(id)), ...uids])];
  await updateDoc(doc(fcol, f.id), { members: folderMembers, memberIds });
  // Learners get documents and slides; everything else in the folder is for teachers.
  await Promise.all(
    docs
      .filter((d) => d.owner === f.owner)
      .map((d) => {
        const who = people.map((p, i) => ({ p, uid: uids[i] })).filter(({ p }) => p.role === 'teacher' || d.kind === 'doc');
        if (!who.length) return null;
        const a = Object.fromEntries(who.map(({ uid }) => [uid, add[uid]]));
        const members = { ...(d.members ?? {}), ...a };
        staleIds.forEach((id) => { delete members[id]; });
        return updateDoc(doc(col, d.id), { members, memberIds: [...new Set([...(d.memberIds ?? []).filter((id) => !staleIds.includes(id)), ...who.map(({ uid }) => uid)])] });
      }),
  );
}
export async function unshareFolder(f: SharedFolder, uid: string, docs: SharedDoc[]) {
  const { [uid]: _, ...rest } = f.members ?? {};
  void _;
  await updateDoc(doc(fcol, f.id), { members: rest, memberIds: (f.memberIds ?? []).filter((x) => x !== uid) });
  await Promise.all(docs.filter((d) => d.memberIds?.includes(uid)).map((d) => unshare(d, uid)));
}
export const renameFolder = (f: SharedFolder, name: string) => updateDoc(doc(fcol, f.id), { name: name.trim() || f.name });
export async function moveToFolder(d: SharedDoc, f: SharedFolder | null) {
  if (!f) return writeNamedFile(doc(col, d.id), { ...d, folder: '' }, d.title, { folder: deleteField() }, false, true);
  const members = { ...(d.members ?? {}), ...(f.members ?? {}) };
  await writeNamedFile(doc(col, d.id), { ...d, folder: f.id }, d.title, { folder: f.id, members, memberIds: Object.keys(members) }, false, true);
}
export const removeFolder = (f: SharedFolder) => deleteDoc(doc(fcol, f.id));
// Undo a folder delete: the folder comes back with the same id, and its files go back into it.
export async function restoreFolder(f: SharedFolder, docs: SharedDoc[]) {
  const { id, ...rest } = f;
  await setDoc(doc(fcol, id), JSON.parse(JSON.stringify(rest)));
  for (const d of docs) await moveToFolder(d, f);
}
export async function sendFolderInChat(f: SharedFolder, me: Person, people: Person[], docs: SharedDoc[], note = '') {
  for (const p of people) {
    const chatId = await openChat(me, [p]);
    const c = { id: chatId, ...((await getDoc(doc(db, 'chats', chatId))).data() as Omit<Chat, 'id'>) } as Chat;
    const text = note.trim() || `I shared the folder “${f.name}” with you.`;
    // Teachers open the folder in Files; learners get a link to each file.
    const links = p.role === 'teacher' ? [{ label: `Open ${f.name}`, href: `${window.location.origin}/archive?folder=${f.id}` }] : docs.map((d) => ({ label: d.title, href: docLink(d.id) }));
    await sendMsg(c, me, {
      text: `${text} ${links.map((l) => l.href).join(' ')}`,
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }, ...links.map((l) => ({ type: 'paragraph', content: [{ type: 'text', text: l.label, marks: [{ type: 'link', attrs: { href: l.href } }] }] }))] },
      blocks: 0,
      mentions: [p.key],
    });
  }
}

export async function setDocPath(id: string, path: string) {
  const ref = doc(col, id); const d = (await getDoc(ref)).data() as SharedDoc;
  await writeNamedFile(ref, { ...d, path }, d.title, { path }, false, true);
}
