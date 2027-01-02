import { siteOrigin } from './site';
import { keepKnown, lastKnown } from './lastKnown';
import { forgetNames, writeNamedFile } from './fileNames';
import { looksOf } from './looks';
import { permissionUid } from './shareIdentity';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocFromServer, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, Timestamp } from 'firebase/firestore';
import { app, auth, db } from './firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { get } from 'firebase/database';
import { collabRef } from '../collab/provider';
import { newId, savable } from './tasks';
import { TOOL, isTool, type ToolContent, type ToolKind, type UsedIn } from '../tools/model';
import { keepFile, madeBlank } from './blankFiles';
import { NEW_DOC_PT } from '../collab/documentLayout';
import { newMini, type MiniGame } from '../minigames/model';
import type { Person } from './chat';
import { fileCard, placeCard, sendEach } from './sendMaterial';
import { folderPeople, folderRole, giveByFolder, giveByName, keepMaker, learnersGet, leftFolder, movedMembers } from './folderAccess';
import type { CollabMode } from '../collab/suggest';

// Collaborative documents a teacher keeps in their files: documents and slides they write with
// colleagues or learners, shared person by person (and in chat), or added to a class.

export type DocRole = 'edit' | 'suggest' | 'comment' | 'view';
export const ROLES: { k: DocRole; label: string; about: string }[] = [
  { k: 'edit', label: 'Can edit', about: 'Write and change anything' },
  { k: 'suggest', label: 'Can suggest and comment', about: 'They can suggest changes for you to accept or reject, and add comments' },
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
  tidied?: boolean; // it went by itself: made, and left with nothing in it (lib/tidyFile.ts). In no list; opening it brings it back
  purgeRequestedAt?: number;
  purgingAt?: number;
  owner: string;
  ownerName: string;
  title: string;
  kind: DocKind;
  docKey: string;
  members: Record<string, { role: DocRole; name: string; kind: 'teacher' | 'learner'; linkOnly?: boolean; /** the shared folder that gave it, and what they had by name before (folderAccess.ts) */ viaFolder?: string; byName?: DocRole }>;
  memberIds: string[];
  link?: { mode: 'org' | 'anyone'; role?: DocRole; token: string; orgId: string | null; orgName: string; updatedAt: number } | null;
  classes?: Record<string, { role: DocRole; name: string }>;
  size?: number; // bytes the document takes, counted towards the owner's space
  folder?: string; // a shared folder it is in
  folderNoted?: string; // that folder's id, when who it gave the file to is noted on `members` (folderAccess.ts)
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
  flash?: Partial<import('./flash').FlashConfig>; // a set of flashcards: its fields and look, and what lists say about it
  mini?: MiniGame; // a minigame: its words and clues, which game and how it is played
  dash?: import('../../functions/surveys/board.js').Board; // the survey's dashboard: its blocks, filters and comparison, never an answer
  survey?: import('../../functions/surveys/model.js').SurveyForm; // a survey: its questions and rules. Its answers are in surveys/{id} (functions/surveys)
  tool?: ToolContent; // a map, a chart, an AI conversation, a writing task or a pronunciation practice (src/tools)
  used?: Record<string, UsedIn>; // the lessons it has been added to, by task
  createdBy?: string;
  searchAt?: number; // when its words for search (index/text) last changed
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};

const col = collection(db, 'sharedDocs');
export const docLink = (id: string) => `${siteOrigin()}/doc/${id}`;

export type DocKind = 'game' | 'minigame' | 'survey' | ToolKind | 'doc' | 'flash' | 'pd' | 'lesson' | 'pdf' | 'file';
export const KIND_LABEL: Record<DocKind, string> = { game: 'Game', minigame: 'Minigame', survey: 'Survey', map: 'Map', chart: 'Chart', talk: 'AI conversation', write: 'Writing task', say: 'Pronunciation practice', doc: 'Collab document', flash: 'Flashcards', pd: 'Reading Journal', lesson: 'Lesson', pdf: 'PDF', file: 'File' };
// What a file is called until its teacher names it.
export const untitled = (kind: DocKind) => (kind === 'pd' ? 'Reading Journal' : kind === 'doc' ? 'Untitled document' : kind === 'talk' ? 'Untitled conversation' : `Untitled ${KIND_LABEL[kind].toLowerCase()}`);
export async function newSharedDoc(owner: { uid: string; name: string }, kind: DocKind, title = '', path = '', origin?: { originClassId?: string; originItemId?: string; standaloneLesson?: boolean; mode?: import('./lessonMode').LessonMode; mini?: MiniGame; survey?: SharedDoc['survey']; tool?: ToolContent; /** It opens as it is: its page needn't ask for what was written a moment ago. Not for one that gets more first. */ toOpen?: boolean }) {
  const r = doc(col), data = {
    path,
    owner: owner.uid,
    ownerName: owner.name,
    title: title || untitled(kind),
    kind,
    ...(kind === 'lesson' ? { standaloneLesson: origin?.standaloneLesson ?? !origin?.originClassId, ...(origin?.mode ? { mode: origin.mode } : {}) } : {}),
    ...(origin?.originClassId ? { originClassId: origin.originClassId } : {}),
    ...(origin?.originItemId ? { originItemId: origin.originItemId } : {}),
    ...(kind === 'doc' ? { textSize: NEW_DOC_PT } : {}),
    ...(kind === 'file' || kind === 'pdf' ? { uploadStatus: 'uploading' } : {}),
    // New flashcard sets take each answer whole: alternatives are listed by the teacher (src/flash/scoring.ts).
    ...(kind === 'flash' ? { flash: { answers: 'whole' } } : {}),
    ...(kind === 'minigame' ? { mini: origin?.mini ?? newMini() } : {}),
    ...(kind === 'survey' && origin?.survey ? { survey: savable(origin.survey) as SharedDoc['survey'] } : {}),
    ...(isTool(kind) && origin?.tool ? { tool: savable(origin.tool) as ToolContent } : {}),
    docKey: 'f' + newId() + newId(),
    members: {},
    memberIds: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const named = await writeNamedFile(r, { owner: owner.uid, path }, title || untitled(kind), data, true, true);
  if (origin?.toOpen) justMade(r.id, { ...data, title: named });
  // Nothing of the teacher's is in it yet: sample words are ours.
  if (origin?.toOpen && ((!title && !origin.mini && !origin.survey && !origin.tool) || origin.mini?.sample)) madeBlank(r.id, { ...data, title: named });
  return r.id;
}
function justMade(id: string, data: Record<string, unknown>) {
  const now = Timestamp.now();
  follow(id, { got: () => {}, no: () => {} }, { ...data, id, createdAt: now, updatedAt: now } as unknown as SharedDoc)();
}

export { looksOf };
const seen = (d: SharedDoc) => { looksOf.set(d.id, { kind: d.kind, sub: d.kind === 'lesson' ? d.mode ?? d.ltype : undefined }); return d; };

/** A file that isn't all there yet is in no list. In a shared folder its size says so: that is the last thing written, and the
 *  one thing the teacher who adds it may still change, because the file belongs to the folder's owner (firestore.rules). */
export const uploaded = (d: Pick<SharedDoc, 'kind' | 'uploadStatus' | 'folder'> & { size?: number }) => (d.kind !== 'file' && d.kind !== 'pdf') || (d.uploadStatus !== 'uploading' && !(d.folder && d.size === 0));
export function useMyDocs(uid?: string, includeDeleted = false) {
  const [mine, setMine] = useState<SharedDoc[] | null>(() => lastKnown(`files own ${uid}`) ?? null);
  const [withMe, setWithMe] = useState<SharedDoc[] | null>(() => lastKnown(`files shared ${uid}`) ?? null);
  // The list couldn't be read: say so and offer to try again, rather than show an empty one.
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    setMine(lastKnown(`files own ${uid}`) ?? null);
    setWithMe(lastKnown(`files shared ${uid}`) ?? null);
    setFailed(false);
    if (!uid) return;
    const map = (s: { docs: { id: string; data: () => unknown }[] }) => s.docs.map((d) => seen({ id: d.id, ...(d.data() as Omit<SharedDoc, 'id'>) })).filter((d) => !d.tidied).sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
    const a = onSnapshot(query(col, where('owner', '==', uid)), { includeMetadataChanges: true }, (s) => {
      if (!s.empty || !s.metadata.fromCache) setMine(keepKnown(`files own ${uid}`, map(s)));
    }, () => (keepKnown(`files own ${uid}`, undefined), setMine([]), setFailed(true)));
    const b = onSnapshot(query(col, where('memberIds', 'array-contains', uid)), { includeMetadataChanges: true }, (s) => {
      if (!s.empty || !s.metadata.fromCache) setWithMe(keepKnown(`files shared ${uid}`, map(s)));
    }, () => (keepKnown(`files shared ${uid}`, undefined), setWithMe([]), setFailed(true)));
    return () => (a(), b());
  }, [uid, round]);
  const retry = useCallback(() => setRound((n) => n + 1), []);
  return useMemo(() => ({ mine: includeDeleted ? mine : mine?.filter((d) => !d.deletedAt && uploaded(d)) ?? null, withMe: withMe?.filter((d) => !d.deletedAt && uploaded(d)) ?? null, failed, retry }), [mine, withMe, includeDeleted, failed, retry]);
}

// One listener for each file, however many parts of the page read it, and it stays a moment after the last one has gone.
// Asking for a file again while the answer “you may not” to the first time is still on its way breaks Firestore for the
// whole page (its own error ca9, “We couldn’t open your work”), so a listener is never dropped before it has an answer.
type Told = { got: (d: SharedDoc | null) => void; no: () => void };
const followed = new Map<string, { told: Set<Told>; last: SharedDoc | null | undefined; stop: () => void; idle: number; answered: boolean }>();
function follow(id: string, told: Told, first?: SharedDoc) {
  const key = `${auth.currentUser?.uid ?? ''} ${id}`;
  let o = followed.get(key);
  if (!o) {
    const made = { told: new Set<Told>(), last: first as SharedDoc | null | undefined, stop: () => {}, idle: 0, answered: false };
    followed.set(key, (o = made));
    made.stop = onSnapshot(doc(col, id), (s) => {
      made.answered = true;
      made.last = s.exists() ? ({ id: s.id, ...(s.data() as Omit<SharedDoc, 'id'>) } as SharedDoc) : null;
      made.told.forEach((t) => t.got(made.last!));
    }, () => { window.clearTimeout(made.idle); if (followed.get(key) === made) followed.delete(key); made.told.forEach((t) => t.no()); });
  } else if (o.last !== undefined) told.got(o.last);
  const mine = o;
  window.clearTimeout(mine.idle);
  mine.told.add(told);
  const leave = (tries = 0) => { mine.idle = window.setTimeout(() => { if (!mine.answered && tries < 10) return leave(tries + 1); if (followed.get(key) === mine) followed.delete(key); mine.stop(); }, 3000); };
  return () => { mine.told.delete(told); if (!mine.told.size && followed.get(key) === mine) leave(); };
}
export function useSharedDoc(id?: string, retry = 0) {
  const [d, setD] = useState<SharedDoc | null | undefined>(() => (id ? followed.get(`${auth.currentUser?.uid ?? ''} ${id}`)?.last : undefined));
  const [back, setBack] = useState(0), had = useRef('');
  useEffect(() => {
    if (!id) return;
    let timer = 0, tries = 0, off = false;
    // A file that was open and closed because access went opens by itself when it returns. Only the server knows that.
    const ask = () => { timer = window.setTimeout(() => { if (off) return; if (document.hidden) return ask(); tries++; getDocFromServer(doc(col, id)).then(() => { if (!off) setBack((n) => n + 1); }, () => { if (!off) ask(); }); }, tries < 75 ? 4000 : 30_000); };
    const leave = follow(id, { got: (x) => { if (x) had.current = id; setD(x); }, no: () => { setD(null); if (had.current === id) ask(); } });
    return () => { off = true; window.clearTimeout(timer); leave(); };
  }, [id, retry, back]);
  return id && d && d.id !== id ? undefined : d; // the file open before this one
}

const links = getFunctions(app, 'us-central1');
export const setDocumentLink = async (docId: string, mode: 'off' | 'org' | 'anyone', role: DocRole = 'view') => {
  keepFile(docId);
  const result = await httpsCallable<{ docId: string; mode: string; role: DocRole }, { link: SharedDoc['link'] }>(links, 'setSharedDocumentLink')({ docId, mode, role });
  return result.data.link;
};
export const openDocumentLink = async (docId: string, token: string) => {
  await httpsCallable<{ docId: string; token: string }, { opened: boolean }>(links, 'openSharedDocumentLink')({ docId, token });
};
export const documentAccessLink = (d: SharedDoc) => d.link?.token ? `${docLink(d.id)}?share=${encodeURIComponent(d.link.token)}` : '';

export const roleOf = (d: SharedDoc, uid: string): DocRole | null => (d.owner === uid ? 'edit' : d.members?.[uid]?.role ?? null);

// Where a file's name is kept: with its shared folder, whoever's file it is, when the person may add to that folder.
// null: the folder is gone, or no longer shared with them.
async function placeOf(d: Pick<SharedDoc, 'owner' | 'folder' | 'path'>) {
  if (!d.folder) return { owner: d.owner, path: d.path };
  const me = auth.currentUser?.uid ?? '', s = await getDoc(doc(db, 'sharedFolders', d.folder)).catch((e) => { if (e?.code === 'permission-denied') return null; throw e; }), f = s?.data() as SharedFolder | undefined;
  return f ? { owner: f.owner === me || f.members?.[me]?.role === 'edit' ? f.owner : d.owner, folder: d.folder } : null;
}
export async function renameDoc(id: string, title: string) {
  keepFile(id);
  const ref = doc(col, id); const d = (await getDoc(ref)).data() as SharedDoc;
  if (!d) throw new Error('We couldn’t find this file. It may have been deleted.');
  await writeNamedFile(ref, (await placeOf(d)) ?? d, title, {}); // a new name doesn't make a file newer, so it keeps its place in the list
}
export const touchDoc = (id: string) => updateDoc(doc(col, id), { updatedAt: serverTimestamp() }).catch(() => {});
export const removeSharedDoc = (id: string) => (forgetNames(), updateDoc(doc(col, id), { deletedAt: Date.now(), updatedAt: serverTimestamp() }));
export async function restoreSharedDoc(d: SharedDoc) {
  const at = await placeOf(d);
  if (at) return writeNamedFile(doc(col, d.id), at, d.title, { deletedAt: deleteField(), tidied: deleteField(), updatedAt: serverTimestamp() }, false, true);
  // Its shared folder went while it was here: it comes back to My Files, where it can be seen.
  const members = movedMembers(d, null);
  return writeNamedFile(doc(col, d.id), { owner: d.owner, path: d.path }, d.title, { deletedAt: deleteField(), tidied: deleteField(), updatedAt: serverTimestamp(), folder: deleteField(), folderNoted: deleteField(), members, memberIds: Object.keys(members) }, false, true);
}
export const requestDocPurge = (id: string) => updateDoc(doc(col, id), { purgeRequestedAt: Date.now() });

export async function shareWith(d: SharedDoc, people: Person[], role: DocRole | ((p: Person, uid: string) => DocRole)) {
  const patch: Record<string, any> = { updatedAt: serverTimestamp() }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const uids = await Promise.all(people.map((p) => permissionUid(db, p)));
  people.forEach((p, i) => {
    // A lesson is its teachers' to change: learners view it, whatever the colleagues chosen with them can do.
    const was = d.members?.[uids[i]], given = giveByName(was, { role: typeof role === 'function' ? role(p, uids[i]) : d.kind === 'lesson' && p.role === 'learner' ? 'view' : role, name: p.name, kind: p.role });
    // Sent to read (shareToRead) to someone a folder lets in: they do as much as before, and can still read it if it leaves the folder.
    patch[`members.${uids[i]}`] = typeof role === 'function' && was?.viaFolder ? { ...given, byName: was.byName ?? 'view' } : given;
    if (p.role === 'learner' && p.key !== uids[i] && d.members?.[p.key]) patch[`members.${p.key}`] = deleteField();
  });
  patch.memberIds = [...new Set([...(d.memberIds ?? []).filter((id) => !people.some((p, i) => p.role === 'learner' && p.key === id && id !== uids[i])), ...uids])];
  await updateDoc(doc(col, d.id), patch);
  // Nobody may have opened this PDF yet: whoever can only read it needs its pages there.
  if (d.kind === 'pdf') await import('../pdf/startPages').then((m) => m.startPages(d)).catch((e) => console.warn('The pages were not put in place', e));
}
/** Sent in a chat, or as something to copy: people who already have the file keep what they can do with it; the others can view it. */
export async function shareToRead(d: SharedDoc, people: Person[]): Promise<number> {
  // A class chat has every learner of the class. One who has never joined has nothing to open it with, and keeps nobody
  // else from getting it. How many they are is given back.
  const all = await Promise.all(people.map(async (p) => (p.role !== 'learner' ? p : permissionUid(db, p).then((authUid) => ({ ...p, authUid }), (e) => { if ((e as Error)?.cause === 'not-joined' && people.length > 1) return null; throw e; }))));
  const here = all.filter((p): p is Person => !!p);
  // Read afresh: the list of files may be older than a change to who has it.
  const now = { ...d, ...((await getDoc(doc(col, d.id))).data() as Partial<SharedDoc> | undefined) };
  await shareWith(now, here.filter((p) => p.key !== now.owner), (p, uid) => (now.members?.[uid] ?? now.members?.[p.key])?.role ?? 'view');
  return all.length - here.length;
}
export const setMemberRole = (d: SharedDoc, uid: string, role: DocRole) => updateDoc(doc(col, d.id), { [`members.${uid}.role`]: role, ...(d.members?.[uid]?.byName ? { [`members.${uid}.byName`]: role } : {}), ...(role !== 'view' ? { [`members.${uid}.linkOnly`]: deleteField() } : {}) });
export const unshare = (d: SharedDoc, uid: string) => updateDoc(doc(col, d.id), { [`members.${uid}`]: deleteField(), memberIds: (d.memberIds ?? []).filter((x) => x !== uid) });
/** Undo of `unshare`: exactly what they had. */
export const shareAgain = (d: SharedDoc, uid: string, was: NonNullable<SharedDoc['members']>[string]) => updateDoc(doc(col, d.id), { [`members.${uid}`]: was, memberIds: arrayUnion(uid) });
export const noteClass = (d: SharedDoc, classId: string, name: string, role: DocRole) => updateDoc(doc(col, d.id), { [`classes.${classId}`]: { role, name }, updatedAt: serverTimestamp() });

/** What a file is called where it is shared: “Shared a PDF: Reading 3”. */
export const sharedWhat = (d: Pick<SharedDoc, 'kind'>) => d.kind === 'flash' ? 'a flashcard set' : d.kind === 'minigame' ? 'a minigame' : d.kind === 'survey' ? 'a survey' : isTool(d.kind) ? `a ${TOOL[d.kind].thing}` : d.kind === 'pd' ? 'my reading notes' : d.kind === 'lesson' ? 'a lesson' : d.kind === 'file' ? 'a file' : d.kind === 'pdf' ? 'a PDF' : 'a document';

// A card to open it, in each person's own chat with you. With `copy` it asks at once whether to make a copy of their own.
export function sendDocInChat(d: SharedDoc, me: Person, people: Person[], note = '', copy = false) {
  const what = sharedWhat(d);
  const text = note.trim() || (copy ? `Here’s a copy for you: ${d.title}. Open it and choose “Make my copy”.` : `Shared ${what}: ${d.title}`);
  // A minigame arrives as a game to play in the chat. Colleagues can open its file from there too.
  // A learner gets nothing but the game: they aren't given the file, so a card for it would open nothing.
  if (d.kind === 'minigame' && (!copy || people.some((p) => p.role === 'learner'))) return sendEach(me, people, async (p, chatId) => {
    const { gameMessage, gameReady } = await import('./chatGames');
    if (copy && p.role === 'teacher') return fileCard(d, me, text, note, true);
    if (p.role === 'learner' && !gameReady(d)) throw new Error('This game can’t be played yet.');
    return gameReady(d) ? gameMessage(d, me, chatId, note, p.role === 'teacher') : fileCard(d, me, text, note);
  });
  return sendEach(me, people, () => fileCard(d, me, text, note, copy));
}

// How much space a document takes: everything stored for it, measured now and then.
export async function measureDoc(d: SharedDoc, extra = 0) {
  const v = await get(collabRef(d.docKey)).then((s) => s.val()).catch(() => null);
  const size = (v ? JSON.stringify(v).length : 0) + (d.tool ? JSON.stringify(d.tool).length : 0) + extra;
  if (Math.abs(size - (d.size ?? 0)) > 512) await updateDoc(doc(col, d.id), { size }).catch(() => {});
  return size;
}

// ------------------------------------------------------------------ shared folders
// A folder shared with colleagues or learners: everything in it is shared with everyone in it. A file stays whose it is,
// whoever's folder it is in, and goes back to them when it leaves. Files that a colleague made in a folder before this
// belong to the folder's owner (`createdBy` says who made them). In an organisation's folder files are always its owner's.

export type SharedFolder = { id: string; owner: string; ownerName: string; name: string; members: SharedDoc['members']; memberIds: string[]; org?: string };
/** A teacher's own shared folders, and colleagues', that they may put files in. */
export const canAddTo = (f: SharedFolder, uid: string) => !f.org && (f.owner === uid || f.members?.[uid]?.role === 'edit');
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
  useEffect(() => {
    if (!folderId || !uid) return;
    // My own files in it, and everyone else's. Shown together, once both are here.
    const parts: (SharedDoc[] | null)[] = [null, null];
    const got = (k: number, docs: SharedDoc[]) => { parts[k] = docs; if (parts[0] && parts[1]) setList([...new Map([...parts[0], ...parts[1]].map((d) => [d.id, d])).values()]); };
    const offs = [where('owner', '==', uid), where('memberIds', 'array-contains', uid)].map((mine, k) => onSnapshot(query(col, mine, where('folder', '==', folderId)),
      (s) => got(k, s.docs.map((d) => seen({ id: d.id, ...(d.data() as Omit<SharedDoc, 'id'>) })).filter((d) => !d.deletedAt && uploaded(d))),
      () => got(k, [])));
    return () => offs.forEach((off) => off());
  }, [folderId, uid]);
  return list;
}
// A new file in a folder is its maker's, and shared with everyone in the folder. In an organisation's folder it is the folder's owner's.
export async function newDocInFolder(f: SharedFolder, me: { uid: string; name: string }, kind: DocKind, extra: { ltype?: SharedDoc['ltype']; mode?: SharedDoc['mode']; title?: string; standaloneLesson?: boolean; originClassId?: string; originItemId?: string; toOpen?: boolean; /** What it starts with: a teacher who can edit in someone else’s folder can’t add these afterwards. */ more?: Record<string, unknown> } = {}) {
  const whose = f.org ? { uid: f.owner, name: f.ownerName } : me;
  const members = giveByFolder({ kind, owner: whose.uid }, folderPeople(f), f.id);
  if (me.uid !== whose.uid) members[me.uid] ??= { role: 'edit', name: me.name, kind: 'teacher' };
  const r = doc(col), data = {
    owner: whose.uid,
    ownerName: whose.name,
    createdBy: me.uid,
    folder: f.id,
    folderNoted: f.id,
    title: extra.title || untitled(kind),
    kind,
    ...(kind === 'doc' ? { textSize: NEW_DOC_PT } : {}),
    ...(kind === 'lesson' ? { standaloneLesson: extra.standaloneLesson ?? !extra.originClassId } : {}),
    ...(kind === 'lesson' && extra.mode ? { mode: extra.mode } : {}),
    ...(extra.originClassId ? { originClassId: extra.originClassId } : {}),
    ...(extra.originItemId ? { originItemId: extra.originItemId } : {}),
    ...(extra.ltype ? { ltype: extra.ltype } : {}),
    ...extra.more,
    docKey: 'f' + newId() + newId(),
    members,
    memberIds: Object.keys(members),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const named = await writeNamedFile(r, { owner: f.owner, folder: f.id }, extra.title || untitled(kind), data, true, true);
  if (extra.toOpen) justMade(r.id, { ...data, title: named });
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
  // Learners get Collab documents; everything else in the folder is for teachers.
  await Promise.all(
    docs
      .map((d) => {
        const who = people.map((p, i) => ({ p, uid: uids[i] })).filter(({ p, uid }) => uid !== d.owner && (p.role === 'teacher' || learnersGet(d.kind)));
        if (!who.length) return null;
        const a = Object.fromEntries(who.map(({ uid }) => [uid, add[uid]]));
        const members = giveByFolder(d, a, f.id);
        staleIds.forEach((id) => { delete members[id]; });
        return updateDoc(doc(col, d.id), { members, memberIds: [...new Set([...(d.memberIds ?? []).filter((id) => !staleIds.includes(id)), ...who.map(({ uid }) => uid)])] });
      }),
  );
}
export async function unshareFolder(f: SharedFolder, uid: string, docs: SharedDoc[]) {
  const { [uid]: _, ...rest } = f.members ?? {};
  void _;
  await updateDoc(doc(fcol, f.id), { members: rest, memberIds: (f.memberIds ?? []).filter((x) => x !== uid) });
  // Their own files leave with them.
  await Promise.all(docs.filter((d) => d.owner === uid).map((d) => moveToFolder(d, null)));
  // Someone who was given a file by name keeps that file.
  await Promise.all(docs.filter((d) => d.owner !== uid && d.memberIds?.includes(uid)).map((d) => {
    const left = leftFolder(d, f.id, uid), members = d.createdBy === uid ? keepMaker(d, left) : left;
    return updateDoc(doc(col, d.id), { members, memberIds: Object.keys(members) });
  }));
  return docs.filter((d) => d.owner !== uid && (d.createdBy === uid || leftFolder(d, f.id, uid)[uid])).map((d) => d.title);
}
// A person's role in the folder, and in the files the folder gave them. The names of files put in the folder
// before it was noted who it gave them to come back: those are left as they are.
export async function setFolderRole(f: SharedFolder, uid: string, role: DocRole, docs: SharedDoc[]): Promise<string[]> {
  await updateDoc(doc(fcol, f.id), { [`members.${uid}.role`]: role });
  const left: string[] = [];
  await Promise.all(docs.map((d) => {
    const members = folderRole(d, f.id, uid, role);
    if (!members) return void left.push(d.title);
    return members[uid] && members[uid].role !== d.members?.[uid]?.role ? updateDoc(doc(col, d.id), { members }) : null;
  }));
  return left;
}
export const renameFolder = (f: SharedFolder, name: string) => updateDoc(doc(fcol, f.id), { name: name.trim() || f.name });
export async function moveToFolder(d: SharedDoc, f: SharedFolder | null) {
  // As it is now, not as the page last showed it: a person added a moment ago in another tab isn't lost.
  const ref = doc(col, d.id), now = { ...d, ...((await getDoc(ref)).data() as Omit<SharedDoc, 'id'>) }, members = f ? movedMembers(now, f) : keepMaker(now, movedMembers(now, null));
  const people = { members, memberIds: Object.keys(members), folder: f ? f.id : deleteField(), folderNoted: f ? f.id : deleteField() };
  // Somebody else's file, out of my folder: it is back in their My Files, and only they can name or move it there.
  if (!f && now.owner !== auth.currentUser?.uid) return updateDoc(ref, people);
  await writeNamedFile(ref, { owner: f && !f.org ? f.owner : now.owner, folder: f?.id ?? '', path: now.path }, now.title, people, false, true);
}
// Undo a move: the folder it was in, and exactly who could open it then.
export async function moveBack(d: SharedDoc) {
  await writeNamedFile(doc(col, d.id), (await placeOf(d)) ?? d, d.title, { members: d.members ?? {}, memberIds: d.memberIds ?? [], folder: d.folder ?? deleteField(), folderNoted: d.folderNoted ?? deleteField() }, false, true);
}
export const removeFolder = (f: SharedFolder) => deleteDoc(doc(fcol, f.id));
// Undo a folder delete: the folder comes back with the same id, and its files go back into it.
export async function restoreFolder(f: SharedFolder, docs: SharedDoc[]) {
  const { id, ...rest } = f;
  await setDoc(doc(fcol, id), JSON.parse(JSON.stringify(rest)));
  // A colleague's file is theirs again, and only they can put it back.
  for (const d of docs.filter((d) => d.owner === f.owner)) await moveBack(d);
}
export function sendFolderInChat(f: SharedFolder, me: Person, people: Person[], docs: SharedDoc[], note = '') {
  const text = note.trim() || `I shared the folder “${f.name}” with you.`;
  return sendEach(me, people, (p) => {
    // Teachers open the folder in Files; learners get a link to each file they can open.
    if (p.role === 'teacher') return placeCard({ kind: 'folder', title: f.name, to: `/archive?folder=${f.id}` }, me, text, note);
    const links = docs.filter((d) => learnersGet(d.kind)).map((d) => ({ label: d.title, href: docLink(d.id) }));
    return {
      text,
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }, ...links.map((l) => ({ type: 'paragraph', content: [{ type: 'text', text: l.label, marks: [{ type: 'link', attrs: { href: l.href } }] }] }))] },
      blocks: 0,
    };
  });
}

export async function setDocPath(id: string, path: string) {
  const ref = doc(col, id); const d = (await getDoc(ref)).data() as SharedDoc;
  await writeNamedFile(ref, { ...d, path }, d.title, { path }, false, true);
}
