// A file or a folder of My Files, put in a class for its learners to open. Nothing is copied: the record of whose it is and
// where it lies is classes/{id}/givenFiles/{itemId}, which no browser reads or writes, and every opening is looked through here
// again. So a file taken out of the folder, a folder deleted, an item hidden or locked, a learner who left and a teacher who no
// longer teaches the class all stop it at once, and learners get this folder and never what is over it or beside it.
export class FilesError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const no = (message, code = 'failed-precondition') => { throw new FilesError(code, message); };
const validId = v => typeof v === 'string' && v.length > 0 && v.length < 150 && !v.includes('/');
const teaches = (cls, uid) => !!cls && !!uid && (cls.teacherId === uid || cls.coTeachers?.[uid]?.role === 'co');
const looksOn = (cls, uid) => teaches(cls, uid) || cls?.coTeachers?.[uid]?.role === 'viewer';
export const MOST_THINGS = 300;
const inside = (path, folder) => path === folder || path.startsWith(folder + '/');
const cleanFolder = v => (typeof v === 'string' && v.length < 600 && v.split('/').every(p => p.trim()) ? v : '');
const there = d => !!d && !d.deletedAt && !d.purgeRequestedAt && !d.purgingAt && d.uploadStatus !== 'uploading';

/** The kinds learners can open from a folder: what was uploaded, recorded or made as a picture. What a teacher writes in an
 *  app (lessons, documents, cards, games) can hold answers and notes, and has its own way into a class. */
const DOCS = ['file', 'pdf'];
const asDoc = (id, d) => ({ id: `d-${id}`, kind: d.kind, name: String(d.title || d.file?.name || 'File'), file: String(d.file?.name ?? ''), type: d.kind === 'pdf' ? 'application/pdf' : String(d.file?.type || 'application/octet-stream'), size: Number(d.file?.bytes) || Math.round((Number(d.size) || 0) * 0.75), folder: String(d.path ?? '') });
const asMedia = (id, a) => ({ id: `a-${id}`, kind: a.kind, name: String(a.name || 'File'), file: '', type: '', size: Number(a.size) || 0, folder: String(a.folder ?? ''), ...(a.link ? { link: String(a.link) } : {}) });

/** Whether this file is one its owner may give: their own, not in a shared folder (that folder's owner or school decides). */
const theirs = (d, uid) => there(d) && d.owner === uid && !d.folder && DOCS.includes(d.kind);

async function thingsIn(db, owner, folder) {
  const [docs, media] = await Promise.all([db.collection('sharedDocs').where('owner', '==', owner).get(), db.collection(`users/${owner}/archive`).get()]);
  return [
    ...docs.docs.filter(d => theirs(d.data(), owner) && inside(String(d.get('path') ?? ''), folder)).map(d => asDoc(d.id, d.data())),
    ...media.docs.filter(d => there(d.data()) && ['image', 'audio', 'video'].includes(d.get('kind')) && inside(String(d.get('folder') ?? ''), folder)).map(d => asMedia(d.id, d.data())),
  ].map(t => ({ ...t, folder: t.folder.slice(folder.length + 1) })).sort((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, MOST_THINGS);
}
async function oneThing(db, owner, id) {
  const [, where, key] = /^([da])-(.+)$/.exec(String(id)) ?? [];
  if (!validId(key)) return null;
  const s = await db.doc(where === 'd' ? `sharedDocs/${key}` : `users/${owner}/archive/${key}`).get(), d = s.data();
  if (where === 'd') return theirs(d, owner) ? { ...asDoc(key, d), data: d } : null;
  return there(d) && ['image', 'audio', 'video'].includes(d.kind) ? { ...asMedia(key, d), data: d } : null;
}

/** A school that keeps files inside itself keeps them out of a class that isn't its own. */
async function mayLeave(db, uid, cls) {
  const org = (await db.doc(`accounts/${uid}`).get()).get('org');
  if (!org || cls.org === org) return;
  if ((await db.doc(`orgs/${org}`).get()).get('outside') === 'org') no('Your organisation keeps its files inside the organisation, and this class isn’t one of its classes. Choose a class of your organisation.', 'permission-denied');
}
async function teacherHere(db, uid, token, classId) {
  if (!uid) no('Sign in first.', 'unauthenticated');
  if (token?.proxyBy) no('You can’t add files in this view.', 'permission-denied');
  const [cls, user, account] = await Promise.all([validId(classId) ? db.doc(`classes/${classId}`).get() : null, db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (user.get('role') !== 'teacher' || account.get('suspended') === true || !teaches(cls?.data(), uid)) no('Only the teachers of this class can do this.', 'permission-denied');
  return cls.data();
}

/** Puts one of the caller's own files or folders in a class. */
export async function giveFiles({ db, uid, token, data, stamp = Date.now() }) {
  const { classId, what, topicId = null } = data ?? {}, cls = await teacherHere(db, uid, token, classId);
  await mayLeave(db, uid, cls);
  let given, title;
  if (what?.folder !== undefined) {
    const folder = cleanFolder(what.folder);
    if (!folder) no('Choose a folder first.', 'invalid-argument');
    const kept = (await db.collection(`users/${uid}/archiveFolders`).get()).docs.some(d => inside(String(d.get('name') ?? ''), folder));
    if (!kept && !(await thingsIn(db, uid, folder)).length) no('This folder isn’t in My Files any more. Choose another folder.');
    given = { kind: 'folder', folder }; title = folder.split('/').pop();
  } else {
    const t = await oneThing(db, uid, what?.id);
    if (!t) no('You can only add a file of your own that isn’t in a shared folder. Choose another file.', 'permission-denied');
    given = { kind: 'file', id: t.id }; title = t.name;
  }
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc();
  const order = (await root.collection('items').get()).docs.reduce((n, d) => Math.max(n, Number(d.get('order')) || 0), -1) + 1;
  const batch = db.batch();
  batch.set(item, { type: 'material', tool: given.kind, topicId: validId(topicId) ? topicId : null, title: String(data?.title ?? '').trim().slice(0, 120) || title, order, hidden: false, locked: false, taskCount: 0, createdAt: stamp });
  batch.set(root.collection('givenFiles').doc(item.id), { ...given, owner: uid, at: Date.now() });
  await batch.commit();
  return { itemId: item.id };
}

/** A copy of the item, in this class or another one, shows the same files: made only by the teacher whose files they are. */
export async function copyFiles({ db, uid, token, data }) {
  const { fromClass, fromItem, classId, itemId } = data ?? {};
  const cls = await teacherHere(db, uid, token, classId);
  if (![fromClass, fromItem, itemId].every(validId)) no('We couldn’t read this copy. Try again.', 'invalid-argument');
  const [was, item] = await Promise.all([db.doc(`classes/${fromClass}/givenFiles/${fromItem}`).get(), db.doc(`classes/${classId}/items/${itemId}`).get()]);
  if (!was.exists || was.get('owner') !== uid) return { copied: false };
  if (item.get('type') !== 'material') no('We couldn’t read this copy. Try again.', 'invalid-argument');
  await mayLeave(db, uid, cls);
  await db.doc(`classes/${classId}/givenFiles/${itemId}`).set({ ...was.data(), at: Date.now() });
  return { copied: true };
}

/** A folder of theirs was renamed or moved: the classes that have it go on showing it. */
export async function movedFolder({ db, uid, token, data }) {
  if (!uid) no('Sign in first.', 'unauthenticated');
  if (token?.proxyBy) no('You can’t change files in this view.', 'permission-denied');
  const from = cleanFolder(data?.from), to = cleanFolder(data?.to);
  if (!from || !to) no('Choose a folder first.', 'invalid-argument');
  const all = await db.collectionGroup('givenFiles').where('owner', '==', uid).get(), mine = all.docs.filter(d => d.get('kind') === 'folder' && inside(String(d.get('folder')), from));
  for (const d of mine) await d.ref.update({ folder: to + String(d.get('folder')).slice(from.length) });
  return { moved: mine.length };
}

async function opened({ db, uid, data }) {
  const { classId, itemId } = data ?? {};
  if (!uid) no('Sign in first.', 'unauthenticated');
  if (!validId(classId) || !validId(itemId)) no('We couldn’t open these files. Go back to the class and try again.', 'invalid-argument');
  const root = db.doc(`classes/${classId}`), [cls, item, given, account] = await Promise.all([root.get(), root.collection('items').doc(itemId).get(), root.collection('givenFiles').doc(itemId).get(), db.doc(`accounts/${uid}`).get()]);
  if (account.get('suspended') === true) no('You can’t open this.', 'permission-denied');
  const teacher = looksOn(cls.data(), uid);
  if (!teacher && !(await root.collection('members').doc(uid).get()).exists) no('You can’t open this.', 'permission-denied');
  if (!item.exists || item.get('type') !== 'material') no('This isn’t in the class any more.');
  if (!teacher) {
    const topic = item.get('topicId') ? await root.collection('topics').doc(item.get('topicId')).get() : null;
    if (item.get('hidden') || item.get('locked') || topic?.get('hidden') || topic?.get('locked')) no('This is closed for now. You can open it when your teacher opens it again.');
  }
  const g = given.data();
  // Its owner has left the class, or took the file away: it is empty for everyone, and says so calmly.
  return { g: g && teaches(cls.data(), g.owner) ? g : null, mine: g?.owner === uid };
}
const shown = ({ data: _data, ...t }) => t; // eslint-disable-line @typescript-eslint/no-unused-vars

/** What is in it now. */
export async function listFiles(ctx) {
  const { g, mine } = await opened(ctx);
  if (!g) return { kind: ctx.data?.kind === 'folder' ? 'folder' : 'file', things: [], mine };
  if (g.kind === 'folder') return { kind: 'folder', things: (await thingsIn(ctx.db, g.owner, g.folder)).map(shown), mine, ...(mine ? { folder: g.folder } : {}) };
  const t = await oneThing(ctx.db, g.owner, g.id);
  return { kind: 'file', things: t ? [shown({ ...t, folder: '' })] : [], mine };
}

/** One part of one thing in it: { data, parts, type }. Parts are numbered from 0. */
export async function readFile(ctx) {
  const { g } = await opened(ctx), { db, data } = ctx, part = Number(data?.part ?? 0);
  const gone = () => no('This file isn’t here any more. Ask your teacher about it.', 'not-found');
  if (!g || !Number.isInteger(part) || part < 0 || part > 400) gone();
  const t = g.kind === 'file' && g.id !== data?.thing ? null : await oneThing(db, g.owner, data?.thing);
  if (!t || (g.kind === 'folder' && !inside(t.folder, g.folder))) gone();
  if (t.id.startsWith('d-')) {
    const id = t.id.slice(2), at = t.kind === 'pdf' ? 'pdf' : 'blob', parts = Number(t.kind === 'pdf' ? (await db.doc(`sharedDocs/${id}/pdf/info`).get()).get('parts') : t.data.file?.parts) || 1;
    const p = part < parts ? await db.doc(`sharedDocs/${id}/${at}/p${part}`).get() : null;
    if (typeof p?.get('data') !== 'string') gone();
    return { data: p.get('data'), parts, type: t.type };
  }
  const home = t.data.home;
  if (!home || !validId(home.mediaId)) gone();
  const place = String(home.classId).startsWith('user:') ? `users/${String(home.classId).slice(5)}/media` : `classes/${home.classId}/media`;
  // Their own files, or a class they taught it in: the record says where it was first uploaded, and it must be theirs to give.
  if (place.startsWith('users/') && place !== `users/${g.owner}/media`) gone();
  if (!place.startsWith('users/') && !teaches((await db.doc(`classes/${home.classId}`).get()).data(), g.owner)) gone();
  const m = (await db.doc(`${place}/${home.mediaId}`).get()).data();
  if (!m) gone();
  if (typeof m.data === 'string' && !m.parts) {
    const [, type, body] = /^data:([^;,]+)[^,]*,(.*)$/s.exec(m.data) ?? [];
    if (part || !body) gone();
    return { data: body, parts: 1, type: m.type || type };
  }
  const parts = Number(m.parts) || 0, p = part < parts ? await db.doc(`${place}/${home.mediaId}_p${(Number(m.first) || 0) + part}`).get() : null;
  if (typeof p?.get('data') !== 'string') gone();
  return { data: p.get('data'), parts, type: m.type || (t.kind === 'video' ? 'video/mp4' : 'audio/mpeg') };
}

const DO = { give: giveFiles, copy: copyFiles, moved: movedFolder, list: listFiles, read: readFile };
export const classFilesCall = ctx => (Object.hasOwn(DO, String(ctx.data?.action)) ? DO[ctx.data.action](ctx) : no('We couldn’t do this. Try again.', 'invalid-argument'));
