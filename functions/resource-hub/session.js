// A lesson file taught live. The server makes a hidden class (status `session`) that holds one copy of
// the lesson, so the teacher and the learners use the very same screens as in Classes. Learners join
// with a six-digit code and get an account of their own that works only in this class.
//
// Browsers can never make one of these classes, change who is in it or delete it (firestore.rules).
// The service takes its databases and the sign-in service as arguments and uses only web crypto, so
// the tests and the browser stand-ins run this same code.
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { mergeKey, splitKey } from '../ai/import-question-core.js';
import { countTry } from '../learning/tries.js';
import { documentKey, ownerOf } from '../collab/owner.js';
import { cleanName, newCode, uniqueName } from '../quiz/engine.js';
import { coversNow, grantedNow } from '../learning/cover-rules.js';
import { asCoTeachers, forgetCalls, putOn, setTeacher, stillTaught, takeOff, teachesCall } from './call-lesson.js';

const ID = /^[A-Za-z0-9_-]{1,150}$/;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
export const CODE_MS = 4 * HOUR;
export const SESSION_MS = 8 * HOUR;
/** Learners’ screens keep their last shared answers in this time, then their accounts go. */
export const GRACE_MS = 10 * MINUTE;
export const KEEP_MS = 30 * DAY;
export const MAX_SEATS = 100;
const MAX_TASKS = 60;
/** How often a lesson taught in a call is looked at, so that it ends with the call. */
export const CALL_CHECK_MS = 5 * MINUTE;
const MOST_IN_ONE = 900_000;
const JOIN_WINDOW_MS = 10 * MINUTE;
const SEATS_AT_ONCE = 100;
export const MAX_JOINS_PER_ADDRESS = 240;
const LEARNER_DOMAIN = 'learners.lesson-lit.firebaseapp.com';
const LAYOUTS = ['two', 'two-wide', 'media'];
const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] };

const fail = (code, message) => { throw new HttpsError(code, message); };
const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const idOf = (value, what) => typeof value === 'string' && ID.test(value) ? value : fail('invalid-argument', `Choose a valid ${what}.`);
const codeRef = (db, code) => db.doc(`resourceLessonCodes/${code}`);
const baseRef = (db, classId) => db.doc(`classes/${classId}/sessionPrivate/source`);

function randomId(length, letters = 'abcdefghjkmnpqrstuvwxyz23456789') {
  // Bytes past the last whole round of letters are left out, so every letter is as likely.
  const top = 256 - (256 % letters.length);
  let out = '';
  while (out.length < length) for (const byte of globalThis.crypto.getRandomValues(new Uint8Array(length * 2))) {
    if (byte < top && out.length < length) out += letters[byte % letters.length];
  }
  return out;
}
async function sha256(text) {
  const bytes = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
/** The same words whatever order the keys were saved in, with empty settings left out. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter(key => value[key] !== undefined && value[key] !== null).map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value ?? null);
}
const mapStrings = (value, map) => {
  if (typeof value === 'string') return map(value);
  if (Array.isArray(value)) return value.map(child => mapStrings(child, map));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, mapStrings(child, map)]));
  return value;
};
/** f(0) to f(n - 1), four at a time: the parts of a file are large, so never all of them at once. */
async function fewAtOnce(n, f, most = 4) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(most, n) }, async () => { while (next < n) await f(next++); }));
}
/** In pieces, so a long lesson never makes one write too large. */
async function writeAll(db, writes, size = 100) {
  for (let i = 0; i < writes.length; i += size) {
    const batch = db.batch();
    for (const [ref, data, options] of writes.slice(i, i + size)) { if (data === null) batch.delete(ref); else if (options) batch.set(ref, data, options); else batch.set(ref, data); }
    await batch.commit();
  }
}

// ------------------------------------------------------------------ who may teach

async function teacher(db, auth) {
  if (!auth?.uid || auth.token?.proxyBy || String(auth.token?.email ?? '').toLowerCase().endsWith('@' + LEARNER_DOMAIN)) fail('unauthenticated', 'Sign in as a teacher.');
  const [profile, account] = await Promise.all([db.doc(`users/${auth.uid}`).get(), db.doc(`accounts/${auth.uid}`).get()]);
  if (!profile.exists || profile.get('role') !== 'teacher' || account.get('suspended') === true) fail('permission-denied', 'Teachers only.');
  return auth.uid;
}
/** In a call, whoever can open a file can teach it: the lesson is a copy, and the file itself stays closed to everybody else. */
async function openFile(db, uid, fileId) {
  const snap = await db.doc(`sharedDocs/${fileId}`).get(), file = snap.data();
  if (!snap.exists || file.deletedAt || file.purgeRequestedAt || file.purgingAt) fail('not-found', 'We couldn’t open this file. It may have been deleted.');
  if (file.owner !== uid && !file.members?.[uid]) fail('permission-denied', 'You can’t open this file, so you can’t teach it.');
  return file;
}
async function teachableFile(db, uid, fileId, toOpen = false) {
  const snap = await db.doc(`sharedDocs/${fileId}`).get();
  const file = snap.data();
  if (!snap.exists || file.kind !== 'lesson' || file.standaloneLesson !== true || file.deletedAt || file.purgeRequestedAt || file.purgingAt || file.sourceClassId || file.originClassId || file.classId)
    fail('not-found', 'We couldn’t open this lesson file. Open it from My Files and try again.');
  if (file.owner !== uid && (toOpen ? !file.members?.[uid] : file.members?.[uid]?.role !== 'edit')) fail('permission-denied', 'You need editing access to teach this lesson file.');
  if (file.mode === 'printouts') fail('failed-precondition', 'You can’t teach a lesson with printouts live. Change the lesson type first.');
  return file;
}
/** shared: in a call, the others who teach there can end what is on. */
async function ownSession(db, auth, classId, shared = false) {
  const uid = await teacher(db, auth);
  const snap = await db.doc(`classes/${idOf(classId, 'lesson')}`).get();
  if (!snap.exists || snap.get('status') !== 'session' || !snap.get('session') || (snap.get('teacherId') !== uid && !(shared && snap.get('session').call && snap.data().coTeachers?.[uid]?.role === 'co'))) fail('not-found', 'We couldn’t open this live lesson.');
  return { uid, ref: snap.ref ?? db.doc(`classes/${classId}`), data: snap.data(), session: snap.get('session') };
}

// ------------------------------------------------------------------ the lesson’s own files

/** Everything a piece of a lesson points to: sounds and pictures, PDFs, private activity pictures, shared documents. */
export function lessonRefs(value) {
  const media = new Map(), pdfs = new Set(), privatePictures = new Set(), documents = new Map();
  const visit = (node, space) => {
    if (typeof node === 'string') {
      const text = node.replace(/^pdf-page:\d+:/, '');
      if (text.startsWith('media:')) { if (!media.has(text.slice(6))) media.set(text.slice(6), space); }
      else if (text.startsWith('file:') && ID.test(text.slice(5))) pdfs.add(text.slice(5));
      else if (text.startsWith('private-activity:')) privatePictures.add(text);
      return;
    }
    if (Array.isArray(node)) { for (const child of node) visit(child, space); return; }
    if (!node || typeof node !== 'object') return;
    const here = typeof node.space === 'string' && node.space ? node.space : space;
    if (node.type === 'collab' && node.attrs?.docKey) documents.set(node.attrs.docKey, node.attrs);
    for (const [key, child] of Object.entries(node)) {
      if ((key === 'audioId' || key === 'media') && typeof child === 'string' && ID.test(child)) { if (!media.get(child)) media.set(child, here); }
      else visit(child, here);
    }
  };
  visit(value, '');
  return { media, pdfs, privatePictures, documents };
}

const mediaPath = (space, id) => space.startsWith('user:') ? `users/${space.slice(5)}/media/${id}` : space.startsWith('doc:') ? `sharedDocs/${space.slice(4)}/media/${id}` : `classes/${space}/media/${id}`;
// Beside a lesson file somebody shared (learning/shared-lesson.js), what is said in a sound is kept apart as in a class.
const scriptPath = (space, id) => `${space.startsWith('doc:') ? `sharedDocs/${space.slice(4)}` : `classes/${space}`}/mediaScripts/${id}`;

/** One sound, picture or PDF with all its parts, under the same id. Its script stays private in a class. */
async function copyMedia(db, from, to, id, nested = false) {
  const source = await db.doc(mediaPath(from, id)).get();
  if (!source.exists) return false;
  const { script, from: _from, ...manifest } = source.data(); void _from;
  if (manifest.kind === 'audio' || manifest.kind === 'pdf') await fewAtOnce(manifest.parts ?? 0, async n => {
    const part = (Number(manifest.first) || 0) + n; // a replaced recording’s pieces don’t start at 0
    const piece = await db.doc(mediaPath(from, `${id}_p${part}`)).get();
    if (piece.exists) await db.doc(mediaPath(to, `${id}_p${part}`)).set(piece.data());
  });
  if (!nested && manifest.stems) for (const key of ['vocals', 'instrumental']) if (ID.test(manifest.stems[key] ?? '')) await copyMedia(db, from, to, manifest.stems[key], true);
  const fromClass = !from.includes(':') || from.startsWith('doc:'), toClass = !to.includes(':');
  const kept = fromClass ? (await db.doc(scriptPath(from, id)).get()).data()?.script ?? script : script;
  if (toClass) {
    if (Array.isArray(kept)) await db.doc(scriptPath(to, id)).set({ script: kept, aiGenerated: manifest.aiGenerated === true, updatedAt: Date.now() });
    await db.doc(mediaPath(to, id)).set(manifest);
  } else await db.doc(mediaPath(to, id)).set({ ...manifest, ...(Array.isArray(kept) ? { script: kept } : {}) });
  return true;
}
async function copyFirst(db, spaces, to, id) {
  for (const space of spaces) if (space && await copyMedia(db, space, to, id)) return true;
  return false;
}
/** A PDF from My Files, copied into the class so learners can read it there. */
async function copyPdfFile(db, uid, fileId, classId) {
  const [file, info] = await Promise.all([db.doc(`sharedDocs/${fileId}`).get(), db.doc(`sharedDocs/${fileId}/pdf/info`).get()]);
  if (!file.exists || !info.exists || (file.get('owner') !== uid && !file.data().members?.[uid])) return '';
  const id = `pdf-${fileId}`.slice(0, 140);
  const parts = Number(info.get('parts') ?? 0);
  if (!parts) return '';
  // New pages on their way in (src/pdf/versions.ts): the file is still the version kept before them.
  const rev = Number(info.get('rev')) || 0, kept = info.get('writing') && (await db.doc(`sharedDocs/${fileId}/pdf/v${rev}`).get()).exists;
  let whole = true;
  await fewAtOnce(parts, async part => {
    if (!whole) return;
    const piece = await db.doc(`sharedDocs/${fileId}/pdf/${kept ? `v${rev}-${part}` : `p${part}`}`).get();
    if (!piece.exists) { whole = false; return; }
    await db.doc(mediaPath(classId, `${id}_p${part}`)).set({ ...piece.data(), part });
  });
  if (!whole) return '';
  await db.doc(mediaPath(classId, id)).set({ kind: 'pdf', title: String(file.get('title') ?? 'PDF').slice(0, 160), size: 0, parts, bytes: Number(info.get('bytes') ?? 0), pages: plain(info.get('pages') ?? []) });
  return id;
}
async function copyPicture(db, from, to, assetId) {
  const source = await db.doc(`${from}/activityMedia/${assetId}`).get();
  const chunks = source.get('chunks');
  if (!source.exists || !Number.isInteger(chunks) || chunks < 1 || chunks > 4) return false;
  await fewAtOnce(chunks, async n => db.doc(`${to}/activityMedia/${assetId}/chunks/${n}`).set((await db.doc(`${from}/activityMedia/${assetId}/chunks/${n}`).get()).data() ?? {}));
  await db.doc(`${to}/activityMedia/${assetId}`).set(source.data());
  return true;
}
/** The user or class a “private-activity” address belongs to, and the picture’s id. */
function pictureHome(address, fallback) {
  const parts = address.slice('private-activity:'.length).split(':');
  const scope = parts.length > 1 ? parts[0] : fallback, assetId = parts.at(-1);
  // One a colleague added to a lesson file shared with them is beside that lesson.
  const lesson = scope.startsWith('lesson~') ? scope.slice(7) : '';
  if (lesson) return ID.test(assetId) && ID.test(lesson) ? { root: `sharedDocs/${lesson}`, space: `doc:${lesson}`, assetId } : null;
  const user = scope.startsWith('user~') ? scope.slice(5) : '';
  if (!ID.test(assetId) || !ID.test(user || scope)) return null;
  return { root: user ? `users/${user}` : `classes/${scope}`, space: user ? `user:${user}` : scope, assetId };
}

// ------------------------------------------------------------------ rows and tasks

const ROW_EXTRAS = ['print', 'identity', 'interaction', 'interactionBy', 'interactionNote', 'colScroll', 'spelling', 'afterCheck', 'showScore', 'ylIcon'];
/** What a teacher can change in a task, and so what goes back to the lesson file. */
const words = task => ({ kind: task.kind, title: task.title ?? '', instructions: task.instructions ?? '', instrDoc: task.instrDoc ?? null, content: task.kind === 'section' ? null : task.content ?? EMPTY, notes: task.notes ?? '', notesDoc: task.notesDoc ?? null, print: task.print ?? null, layout: task.layout && task.layout !== 'single' ? task.layout : null, colScroll: task.colScroll ?? null, identity: task.identity ?? null });
const fingerprint = task => sha256(canonical(words(task)));

async function fileRows(db, fileId) {
  const [rows, notes] = await Promise.all([db.collection(`sharedDocs/${fileId}/tasks`).get(), db.collection(`sharedDocs/${fileId}/taskNotes`).get()]);
  const noteOf = Object.fromEntries(notes.docs.map(note => [note.id, note.data()]));
  return rows.docs.map(row => ({ ...row.data(), id: row.id, notes: String(noteOf[row.id]?.text ?? ''), notesDoc: noteOf[row.id]?.doc ?? null }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
/** The session’s tasks as they are now, put back together with their answers, notes and versions. */
async function sessionRows(db, classId, itemId, back) {
  const tasks = await db.collection(`classes/${classId}/items/${itemId}/tasks`).get();
  const rows = await Promise.all(tasks.docs.map(async task => {
    const at = `classes/${classId}/items/${itemId}/tasks/${task.id}/private/`;
    const [key, activities, body, notes] = await Promise.all(['key', 'activities', 'body', 'notes'].map(part => db.doc(at + part).get()));
    const data = task.data();
    const nodes = Object.fromEntries(Object.entries(activities.data()?.nodes ?? {}).map(([id, node]) => [id, { kind: 'activity', node }]));
    const content = body.data()?.content ?? data.content;
    const whole = data.kind === 'section' || !content ? content : mergeKey(content, { ...(key.data() ?? {}), ...nodes });
    return mapStrings(plain({ ...data, createdAt: undefined, updatedAt: undefined, id: task.id, content: whole ?? null, notes: String(notes.data()?.text ?? ''), notesDoc: notes.data()?.doc ?? null }), back);
  }));
  return rows.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

// ------------------------------------------------------------------ start

async function claimCode(db, classId, itemId, now, lasts = CODE_MS) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = newCode();
    const taken = await db.runTransaction(async tx => {
      const prior = await tx.get(codeRef(db, code));
      if (prior.exists && (prior.get('expiresAt') ?? 0) > now) return true;
      tx.set(codeRef(db, code), { classId, itemId, expiresAt: now + lasts, deleteAt: new Date(now + lasts + DAY) });
      return false;
    });
    if (!taken) return code;
  }
  return fail('resource-exhausted', 'We couldn’t make a lesson code. Try again. Your lesson is still here.');
}
const sessionsOf = async (db, uid, fileId) => (await db.collection('classes').where('teacherId', '==', uid).where('status', '==', 'session').where('session.fileId', '==', fileId).get()).docs;

async function start(db, auth, data, now, context) {
  const uid = await teacher(db, auth), call = data.call ? await teachesCall(db, uid, data.call, now) : null;
  // Anything but a lesson is taught in a call as a lesson with one task, which the app puts together as when it adds the same thing to a lesson.
  const one = call && data.task ? oneTask(data.task) : null;
  const fileId = one && !data.fileId ? '' : idOf(data.fileId, 'lesson file');
  const opened = one && fileId ? await openFile(db, uid, fileId) : null;
  const file = one ? { owner: opened?.owner ?? uid, members: opened?.members, title: one.title, mode: 'online' } : await teachableFile(db, uid, fileId, !!call);
  const rows = one ? [one] : await fileRows(db, fileId);
  const tasks = rows.filter(row => row.kind !== 'section');
  if (!tasks.some(task => !task.hidden)) fail('failed-precondition', 'Add a task to this lesson first, then teach it live.');
  if (rows.length > MAX_TASKS || tasks.some(task => !ID.test(task.id) || (task.content && task.content.type !== 'doc'))) fail('failed-precondition', `A live lesson can have up to ${MAX_TASKS} tasks. Make a shorter copy and teach that.`);
  const source = await sha256(canonical(rows.map(row => ({ ...words(row), id: row.id, order: row.order, hidden: !!row.hidden, family: row.family, variant: row.variant }))) + canonical([file.title, file.mode, file.lessonStyle, file.density]));

  // The same lesson, still being taught (another tab, a reload): go back to it. An untouched one is replaced.
  for (const old of await sessionsOf(db, uid, fileId)) {
    const session = old.get('session');
    if (session.endedAt || session.expiresAt <= now) continue;
    // In a call it is the call’s own: one taught there before is ended when the new one is on.
    if (!call && session.call) continue;
    if (call && !(session.callAt === call.at && call.on?.classId === old.id && session.source === source)) continue;
    if (!(old.get('learnerCount') > 0) && session.source !== source) { await closeSession(db, old.id, old.data(), now); continue; }
    let code = session.code;
    if (session.codeExpiresAt <= now) {
      code = await claimCode(db, old.id, session.itemId, now);
      await db.doc(`classes/${old.id}`).update({ 'session.code': code, 'session.codeExpiresAt': now + CODE_MS });
    }
    return { classId: old.id, itemId: session.itemId, code, resumed: true };
  }

  const classId = randomId(20), itemId = randomId(16);
  const refs = lessonRefs(rows);
  // Only media the teacher, the file’s owner or the people it is shared with put there can come along.
  const people = [...new Set([file.owner, uid, file.createdBy, ...Object.keys(file.members ?? {})].filter(Boolean))];
  const spaces = [...(opened ? [`doc:${fileId}`] : []), ...people.map(person => `user:${person}`)];
  const mine = async space => {
    if (!space || space.includes(':')) return spaces.includes(space) || space === `doc:${fileId}`;
    if (!ID.test(space)) return false;
    const cls = await db.doc(`classes/${space}`).get();
    return cls.exists && (cls.get('teacherId') === uid || !!cls.data().coTeachers?.[uid] || coversNow(cls.data(), uid));
  };
  const forward = new Map();
  const copied = [];
  await Promise.all([...refs.media].map(async ([id, space]) => {
    if (await copyFirst(db, [...(await mine(space) ? [space] : []), ...spaces.filter(other => other !== space)], classId, id)) copied.push(id);
  }));
  const pdfs = [...refs.pdfs], pictures = [...refs.privatePictures];
  await fewAtOnce(pdfs.length, async n => {
    const id = pdfs[n], copy = await copyPdfFile(db, uid, id, classId);
    if (copy) { forward.set(`file:${id}`, `media:${copy}`); copied.push(copy); }
  }, 2);
  await fewAtOnce(pictures.length, async n => {
    const address = pictures[n], home = pictureHome(address, `user~${file.owner}`);
    if (home && await mine(home.space) && await copyPicture(db, home.root, `classes/${classId}`, home.assetId)) forward.set(address, `private-activity:${classId}:${home.assetId}`);
  });
  // A document written together starts fresh in every live lesson, from its starting text.
  const documents = [];
  for (const [key, attrs] of refs.documents) {
    if (!ID.test(key) || key.length > 100) continue;
    const linked = typeof attrs.fileDoc === 'string' && ID.test(attrs.fileDoc) ? attrs.fileDoc : '';
    if (linked) {
      const shared = await db.doc(`sharedDocs/${linked}`).get();
      if (shared.exists && (shared.get('owner') === uid || shared.data().members?.[uid]?.role === 'edit')) {
        const modes = Array.isArray(attrs.modes) ? attrs.modes : ['edit'];
        await db.doc(`sharedDocs/${linked}`).update({ [`classes.${classId}`]: { role: modes.includes('edit') ? 'edit' : modes.includes('suggest') ? 'suggest' : modes.includes('comment') ? 'comment' : 'view', name: 'Live lesson' } });
        documents.push([key, attrs, linked]);
      }
      continue;
    }
    const fresh = `${key}-${classId}`;
    forward.set(key, fresh);
    documents.push([fresh, attrs, '']);
    // The starting text comes along when this teacher may read it where it is.
    const reads = grantedNow((await context.realtime.ref(`collabAccess/${key}~t/read/${uid}`).get()).val());
    const template = reads && (await context.realtime.ref(`collab/${key}~t`).get()).val();
    if (template) await context.realtime.ref(`collab/${fresh}~t`).set({ ...(template.u ? { u: template.u } : {}), ...(template.snap ? { snap: template.snap } : {}) });
  }
  const onward = text => {
    if (forward.has(text)) return forward.get(text);
    const page = /^(pdf-page:\d+:)(.+)$/.exec(text);
    return page && forward.has(page[2]) ? page[1] + forward.get(page[2]) : text;
  };
  const back = Object.fromEntries([...forward].map(([from, to]) => [to, from]));

  const families = new Map();
  for (const row of rows) if (row.family) families.set(row.family, [...(families.get(row.family) ?? []), row]);
  const at = FieldValue.serverTimestamp();
  const lesson = `classes/${classId}/items/${itemId}`;
  const writes = [];
  let order = 0;
  for (const row of rows) {
    const ref = db.doc(`${lesson}/tasks/${row.id}`);
    if (row.kind === 'section') { writes.push([ref, { kind: 'section', title: row.title ?? '', instructions: row.instructions ?? '', content: EMPTY, order: order++, hidden: !!row.hidden, locked: !!row.locked, anchor: row.anchor || row.id, createdAt: at }]); continue; }
    const family = row.family ? families.get(row.family) : [], isVersion = family.length > 1, main = isVersion ? family.find(member => member.id === row.family) ?? family[0] : null, other = isVersion && main !== row;
    const { content, key, activities } = splitKey(mapStrings(plain(row.content ?? EMPTY), onward));
    const extras = Object.fromEntries(ROW_EXTRAS.filter(name => row[name] !== undefined && row[name] !== null).map(name => [name, mapStrings(plain(row[name]), onward)]));
    writes.push([ref, {
      kind: 'task', title: row.title || 'Untitled task', instructions: row.instructions ?? '',
      ...(row.instrDoc ? { instrDoc: mapStrings(plain(row.instrDoc), onward) } : {}),
      content: other ? null : content, order: order++, hidden: !!row.hidden, locked: !!row.locked,
      ...(isVersion ? { family: main.id, variant: row.variant || String.fromCharCode(65 + family.indexOf(row)) } : {}),
      ...(isVersion && !other ? { variants: family.filter(member => member !== row).map(member => member.id), dist: { mode: 'same', sameId: row.id } } : {}),
      ...(other ? { restricted: true, allowed: [] } : {}),
      ...(LAYOUTS.includes(row.layout) ? { layout: row.layout } : {}),
      anchor: row.anchor || row.id, ...extras, createdAt: at,
    }]);
    writes.push([db.doc(`${lesson}/tasks/${row.id}/private/key`), plain(key)], [db.doc(`${lesson}/tasks/${row.id}/private/activities`), { nodes: plain(activities) }]);
    if (other) writes.push([db.doc(`${lesson}/tasks/${row.id}/private/body`), { content }]);
    if (row.notes || row.notesDoc) writes.push([db.doc(`${lesson}/tasks/${row.id}/private/notes`), { text: row.notes, ...(row.notesDoc ? { doc: plain(row.notesDoc) } : {}), updatedAt: at }]);
  }
  const seen = new Set();
  const taskCount = tasks.filter(task => !task.hidden && (!task.family || (!seen.has(task.family) && seen.add(task.family)))).length;
  const title = String(file.title ?? '').trim().slice(0, 160) || 'Lesson';
  writes.push([db.doc(lesson), { topicId: null, type: 'lesson', title, order: 0, hidden: false, locked: false, taskCount, ...(file.mode ? { mode: file.mode } : {}), ...(file.density ? { density: file.density } : {}), ...(file.spelling ? { spelling: plain(file.spelling) } : {}), createdAt: at }]);
  for (const [key, attrs, linked] of documents) writes.push([db.doc(`classes/${classId}/collabs/${key}`), { title: attrs.title || 'Shared document', kind: attrs.kind || 'doc', scope: attrs.scope || 'group', groupSet: '', modes: attrs.modes ?? ['edit'], fileDoc: linked, start: attrs.start && !linked ? JSON.stringify(attrs.start).slice(0, 400_001).replace(/^.{400001}$/s, '') : '', textSize: attrs.textSize ?? null, updatedAt: at }]);
  await writeAll(db, writes, 20);

  const hashes = {};
  for (const row of await sessionRows(db, classId, itemId, text => back[text] ?? backPage(back, text))) hashes[row.id] = await fingerprint(row);
  await baseRef(db, classId).set({ hashes, back: JSON.stringify(back), media: copied, order: rows.map(row => row.id) });

  // The class itself comes last: until it is there, nothing of this can be opened.
  // In a call nobody types the code: it lasts as long as the lesson, so that people can come late.
  const codeLasts = call ? SESSION_MS : CODE_MS, code = await claimCode(db, classId, itemId, now, codeLasts);
  const classCode = `session-${randomId(40)}`;
  const coTeachers = call && await asCoTeachers(db, call, uid);
  const batch = db.batch();
  batch.set(db.doc(`classCodes/${classCode}`), { classId, teacherId: uid, className: 'Live lesson', roster: [], createdAt: at });
  batch.set(db.doc(`classes/${classId}`), {
    teacherId: uid, name: 'Live lesson', level: '', themeColor: file.themeColor ?? 'flame', kind: 'language', classCode, status: 'session', learnerCount: 0, meeting: null,
    lessonStyle: ['young', 'exam'].includes(file.lessonStyle) ? file.lessonStyle : 'adult', messaging: { mode: 'off', learnerElements: false }, discussion: { learnersStart: false }, ...(call ? { coTeachers } : {}),
    session: { fileId, itemId, title, org: (await db.doc(`users/${uid}`).get()).get('org') ?? null, code, codeExpiresAt: now + codeLasts, startedAt: now, endedAt: null, expiresAt: now + SESSION_MS, deleteAt: now + SESSION_MS + KEEP_MS, nextAt: now + (call ? CALL_CHECK_MS : SESSION_MS), source, ...(call ? { call: call.ids, callAt: call.at, from: call.from, thing: String(data.kind ?? 'lesson').slice(0, 20) } : {}) },
    createdAt: at,
  });
  await batch.commit();
  await context.realtime.ref(`classOwners/${classId}`).set(uid);
  if (call) {
    if (Object.keys(coTeachers).length) await context.realtime.ref(`classTeachers/${classId}`).set(Object.fromEntries(Object.keys(coTeachers).map(id => [id, true])));
    const on = { classId, itemId, code, title, kind: String(data.kind ?? 'lesson').slice(0, 20), by: uid, byName: String((await db.doc(`users/${uid}`).get()).data()?.displayName ?? '').slice(0, 80) || 'Your teacher', at: now };
    const close = async id => { const snap = await db.doc(`classes/${id}`).get(); if (snap.exists && snap.get('session')) await closeSession(db, id, snap.data(), now); };
    let put;
    try { put = await putOn(db, uid, call, on); } catch (error) { await close(classId); throw error; }
    // Who teaches was changed meanwhile: the lesson follows what the record says now.
    if (canonical(put.teachers) !== canonical(call.teachers)) {
      const now_ = await asCoTeachers(db, { ...call, teachers: put.teachers }, uid);
      await db.doc(`classes/${classId}`).update({ coTeachers: now_ });
      await context.realtime.ref(`classTeachers/${classId}`).set(Object.fromEntries(Object.keys(now_).map(id => [id, true])));
    }
    if (put.before && put.before.classId !== classId) await close(put.before.classId);
  }
  return { classId, itemId, code, resumed: false };
}
function oneTask(given) {
  const text = (value, most) => String(value ?? '').slice(0, most), content = plain(given.content);
  if (content?.type !== 'doc' || !Array.isArray(content.content) || !content.content.length || JSON.stringify(content).length > MOST_IN_ONE) fail('invalid-argument', 'We couldn’t teach this one live. It may be too long. Open it and make it shorter, then try again.');
  return { id: randomId(12), kind: 'task', title: text(given.title, 160).trim() || 'Untitled', instructions: text(given.instructions, 400), content, notes: '', notesDoc: null, order: 0, hidden: false, locked: false };
}
const backPage = (back, text) => { const page = /^(pdf-page:\d+:)(.+)$/.exec(text); return page && back[page[2]] ? page[1] + back[page[2]] : text; };

// ------------------------------------------------------------------ join

async function limitJoins(db, address, name, now) {
  // A whole school can share one address, so a full class fits, while guesses at codes run out.
  const window = Math.floor(now / JOIN_WINDOW_MS);
  if (await countTry(db, `resourceLessonJoinLimits/${await sha256(`${address}|${window}`)}`, name, new Date((window + 2) * JOIN_WINDOW_MS)) > MAX_JOINS_PER_ADDRESS)
    fail('resource-exhausted', 'Too many people are joining on this connection. Wait a few minutes, then try again.');
}

// People join in the same second. Those who come while one write is on its way go in together in the next, so the
// last of a full class waits a moment and not for everybody before them.
const seats = new Map();
function takeSeat(db, classId, person, check) {
  const line = seats.get(classId) ?? { waiting: [], busy: false };
  seats.set(classId, line);
  return new Promise((ok, no) => {
    line.waiting.push({ ...person, check, ok, no });
    if (!line.busy) void seatThem(db, classId, line);
  });
}
async function seatThem(db, classId, line) {
  line.busy = true;
  while (line.waiting.length) {
    const group = line.waiting.splice(0, SEATS_AT_ONCE);
    try {
      const said = await db.runTransaction(tx => seatGroup(db, tx, classId, group), { maxAttempts: 10 });
      group.forEach((person, i) => (said[i].error ? person.no(said[i].error) : person.ok(said[i])));
    } catch (error) { group.forEach(person => person.no(error)); }
  }
  seats.delete(classId);
}
/** What each of them gets: a name and the lesson, or why not. */
async function seatGroup(db, tx, classId, group) {
  const ref = db.doc(`classes/${classId}`), snap = await tx.get(ref), codes = db.doc(`classCodes/${snap.data()?.classCode ?? 'none'}`);
  const roster = [...((await tx.get(codes)).data()?.roster ?? [])], first = roster.length, at = FieldValue.serverTimestamp();
  const said = group.map(person => {
    try {
      const c = person.check(snap, roster.length - first), name = uniqueName(person.name, roster.map(one => one.name));
      roster.push({ id: person.learnerId, name });
      tx.set(db.doc(`classes/${classId}/learners/${person.learnerId}`), { displayName: name, authUid: person.uid, createdAt: at });
      tx.set(db.doc(`classes/${classId}/members/${person.uid}`), { learnerId: person.learnerId, displayName: name });
      tx.set(db.doc(`users/${person.uid}`), { role: 'learner', classId, learnerId: person.learnerId, displayName: name });
      return { itemId: c.session.itemId, name };
    } catch (error) { return { error }; }
  });
  if (roster.length > first) {
    tx.update(codes, { roster });
    tx.update(ref, { learnerCount: (snap.data().learnerCount ?? 0) + roster.length - first });
  }
  return said;
}

async function join(db, data, now, context) {
  const code = String(data.code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) fail('invalid-argument', 'Type the six numbers of the lesson code.');
  const cleaned = cleanName(data.name);
  if (cleaned.error) fail('invalid-argument', String(data.name ?? '').trim() ? 'Choose a different name.' : 'Type your name.');
  if (context.ip) await limitJoins(db, context.ip, cleaned.name, now);
  const claim = await codeRef(db, code).get();
  if (!claim.exists || (claim.get('expiresAt') ?? 0) <= now) fail('not-found', 'We can’t find a lesson with that code. Check the number on your teacher’s screen.');
  if (claim.get('runId')) return { legacy: true }; // a lesson started before this version: it finishes on its own screen
  const classId = idOf(claim.get('classId'), 'lesson'), ref = db.doc(`classes/${classId}`);
  const check = (snap, more = 0) => {
    const c = snap.data(), session = c?.session;
    if (!c || c.status !== 'session' || !session || session.code !== code || session.endedAt || session.expiresAt <= now || session.codeExpiresAt <= now) fail('not-found', 'This lesson has ended.');
    if ((c.learnerCount ?? 0) + more >= MAX_SEATS) fail('resource-exhausted', 'This lesson is full. Tell your teacher.');
    return c;
  };
  check(await ref.get());

  const learnerId = randomId(12), uid = randomId(28), password = randomId(48), email = `l_${learnerId}@${LEARNER_DOMAIN}`;
  await context.identities.createUser({ uid, email, password, displayName: cleaned.name });
  try {
    const { itemId, name } = await takeSeat(db, classId, { name: cleaned.name, learnerId, uid }, check);
    return { email, password, classId, itemId, name };
  } catch (error) {
    await context.identities.deleteUser(uid).catch(() => {});
    throw error;
  }
}

// ------------------------------------------------------------------ end, and what happens later

async function closeSession(db, classId, data, now) {
  const session = data.session;
  if (session.endedAt) return session;
  const next = { ...session, code: null, endedAt: now, deleteAt: now + KEEP_MS, nextAt: now + GRACE_MS };
  if (session.code) {
    const claim = await codeRef(db, session.code).get();
    if (claim.exists && claim.get('classId') === classId) await codeRef(db, session.code).delete();
  }
  const live = db.doc(`classes/${classId}/live/state`);
  if ((await live.get()).data()?.teaching) await live.set({ teaching: false, sync: false, board: null, groupsOn: null, compare: null, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await takeOff(db, session.call, classId);
  await db.doc(`classes/${classId}`).update({ 'session.code': null, 'session.endedAt': next.endedAt, 'session.deleteAt': next.deleteAt, 'session.nextAt': next.nextAt });
  return next;
}

async function changesIn(db, classId, session) {
  const base = (await baseRef(db, classId).get()).data();
  if (!base) return { base: null, rows: [], changed: [], added: [], moved: false };
  const back = JSON.parse(base.back || '{}');
  const rows = await sessionRows(db, classId, session.itemId, text => back[text] ?? backPage(back, text));
  const changed = [], added = [];
  for (const row of rows) {
    if (!base.hashes[row.id]) added.push(row);
    else if (base.hashes[row.id] !== await fingerprint(row)) changed.push(row);
  }
  const now = rows.map(row => row.id).filter(id => base.hashes[id]);
  const moved = canonical(now) !== canonical((base.order ?? []).filter(id => now.includes(id)));
  return { base, rows, changed, added, moved };
}

/** Changes made while teaching go into the lesson file. Its earlier words stay in each task’s Version history. */
async function keep(db, auth, data) {
  const { uid, ref, session } = await ownSession(db, auth, data.classId);
  const classId = ref.id ?? data.classId;
  await teachableFile(db, uid, session.fileId);
  const { base, rows, changed, added, moved } = await changesIn(db, classId, session);
  const wanted = [...changed, ...added];
  if (!base || (!wanted.length && !moved)) return { kept: 0 };
  // New sounds and pictures go to this teacher’s own space, as when they are added in the file itself.
  const known = new Set(base.media ?? []), mine = `user:${uid}`, home = new Map();
  const refs = lessonRefs(wanted);
  for (const id of refs.media.keys()) if (!known.has(id)) await copyMedia(db, classId, mine, id);
  for (const address of refs.privatePictures) {
    const picture = pictureHome(address, classId);
    if (picture?.space === classId && await copyPicture(db, `classes/${classId}`, `users/${uid}`, picture.assetId)) home.set(address, `private-activity:user~${uid}:${picture.assetId}`);
  }
  const ownSpace = node => {
    if (Array.isArray(node)) return node.map(ownSpace);
    if (!node || typeof node !== 'object') return node;
    const out = Object.fromEntries(Object.entries(node).map(([key, child]) => [key, ownSpace(child)]));
    if (typeof out.media === 'string' && out.media && !known.has(out.media) && !out.space) out.space = mine;
    return out;
  };
  const path = `sharedDocs/${session.fileId}/tasks`, at = FieldValue.serverTimestamp(), writes = [];
  const place = Object.fromEntries(rows.map((row, index) => [row.id, index]));
  const profile = await db.doc(`users/${uid}`).get();
  const before = Object.fromEntries((await fileRows(db, session.fileId)).map(row => [row.id, row]));
  for (const row of wanted) {
    const next = ownSpace(mapStrings(row, text => home.get(text) ?? text)), old = before[row.id];
    if (old && old.kind !== 'section') writes.push([db.doc(`${path}/${row.id}/versions/${randomId(20)}`), { title: old.title ?? '', instructions: old.instructions ?? '', instrDoc: old.instrDoc ?? null, content: old.content ?? EMPTY, by: String(profile.get('displayName') ?? 'You'), at }]);
    writes.push([db.doc(`${path}/${row.id}`), {
      kind: next.kind === 'section' ? 'section' : 'task', title: next.title ?? '', instructions: next.instructions ?? '', instrDoc: next.instrDoc ?? null, content: next.content ?? EMPTY,
      print: next.print ?? null, layout: LAYOUTS.includes(next.layout) ? next.layout : null, colScroll: next.colScroll ?? null, identity: next.identity ?? null, order: place[row.id],
      ...(old ? {} : { hidden: !!next.hidden, locked: !!next.locked, anchor: next.anchor || row.id, ...Object.fromEntries(['interaction', 'interactionBy', 'interactionNote'].filter(name => next[name]).map(name => [name, next[name]])), ...(next.family ? { family: next.family, variant: next.variant ?? '' } : {}), ...(next.variants?.length ? { variants: next.variants, dist: { mode: 'same', sameId: row.id } } : {}) }),
    }, { merge: true }]);
    if ((old?.notes ?? '') !== next.notes || canonical(old?.notesDoc) !== canonical(next.notesDoc)) writes.push([db.doc(`sharedDocs/${session.fileId}/taskNotes/${row.id}`), { text: next.notes, doc: next.notesDoc ?? null, updatedAt: at }]);
  }
  if (moved || added.length) for (const row of rows) if (before[row.id] && !wanted.some(one => one.id === row.id)) writes.push([db.doc(`${path}/${row.id}`), { order: place[row.id] }, { merge: true }]);
  writes.push([db.doc(`sharedDocs/${session.fileId}`), { updatedAt: at }, { merge: true }]);
  await writeAll(db, writes, 20);
  // Asked again, there is nothing left to keep.
  const hashes = { ...base.hashes };
  for (const row of wanted) hashes[row.id] = await fingerprint(row);
  await baseRef(db, classId).update({ hashes, order: rows.map(row => row.id) });
  return { kept: wanted.length || 1 };
}

async function end(db, auth, data, now) {
  const { uid, ref, data: c, session } = await ownSession(db, auth, data.classId, true);
  const classId = ref.id ?? data.classId;
  const closed = await closeSession(db, classId, c, now);
  const { changed, added, moved } = await changesIn(db, classId, session);
  // The file may be gone, or no longer shared for editing: then there is nowhere to keep them.
  const open = uid === c.teacherId && !!session.fileId && await teachableFile(db, c.teacherId, session.fileId).then(() => true, () => false);
  return { fileId: session.fileId, learners: c.learnerCount ?? 0, deleteAt: closed.deleteAt, changed: open ? changed.length + added.length || (moved ? 1 : 0) : 0 };
}

async function history(db, auth, data) {
  const uid = await teacher(db, auth);
  const sessions = await sessionsOf(db, uid, idOf(data.fileId, 'lesson file'));
  return { sessions: sessions.map(snap => { const s = snap.get('session'); return { classId: snap.id, itemId: s.itemId, title: s.title, startedAt: s.startedAt, endedAt: s.endedAt ?? null, deleteAt: s.deleteAt, learners: snap.get('learnerCount') ?? 0, open: !s.endedAt }; }).filter(s => s.open || s.learners > 0).sort((a, b) => b.startedAt - a.startedAt) };
}

/** The organiser says who teaches in the call. What a person was teaching ends when they are a learner again. */
async function teachers(db, auth, data, now, context) {
  const uid = await teacher(db, auth), { end: classId } = await setTeacher(db, context.realtime, uid, data, now);
  if (classId) { const snap = await db.doc(`classes/${classId}`).get(); if (snap.exists && snap.get('session')) await closeSession(db, classId, snap.data(), now); }
  return { ended: !!classId };
}

export async function lessonSessionService(db, auth, data, now = Date.now(), context = {}) {
  switch (data?.action) {
    case 'start': return start(db, auth, data, now, context);
    case 'join': return join(db, data, now, context);
    case 'end': return end(db, auth, data, now);
    case 'keep': return keep(db, auth, data);
    case 'history': return history(db, auth, data);
    case 'teacher': return teachers(db, auth, data, now, context);
    default: return fail('invalid-argument', 'Choose what to do with the lesson.');
  }
}

// ------------------------------------------------------------------ the scheduled job

/** Learners’ accounts go; their names, answers and the shared copies stay for Teaching history. */
export async function removeGuests(db, classId, context) {
  const members = await db.collection(`classes/${classId}/members`).get();
  const learners = await db.collection(`classes/${classId}/learners`).get();
  const uids = new Set([...members.docs.map(member => member.id), ...learners.docs.map(learner => learner.get('authUid'))].filter(Boolean));
  for (const uid of uids) {
    // Only an account made for this lesson is ever removed.
    const profile = await db.doc(`users/${uid}`).get();
    if (profile.exists && (profile.get('role') !== 'learner' || profile.get('classId') !== classId)) continue;
    try { await context.identities.deleteUser(uid); } catch (error) { if (error?.code !== 'auth/user-not-found') throw error; }
    if (profile.exists) await db.recursiveDelete(db.doc(`users/${uid}`));
    await db.doc(`classes/${classId}/members/${uid}`).delete();
  }
}

export async function deleteSession(db, classId, context) {
  const ref = db.doc(`classes/${classId}`), snap = await ref.get(), realtime = context.realtime;
  if (snap.exists && snap.get('status') !== 'session') return false;
  await removeGuests(db, classId, context);
  for (const entry of (await db.collection(`classes/${classId}/collabs`).get()).docs) {
    if (entry.get('fileDoc')) { await db.doc(`sharedDocs/${entry.get('fileDoc')}`).update({ [`classes.${classId}`]: FieldValue.delete() }).catch(() => {}); continue; }
    // Only documents that began in this lesson go with it.
    const kept = documentKey(entry.id) && await ownerOf(db, realtime, entry.id, { record: ref.path, by: snap.get('teacherId'), made: entry.createTime?.toMillis?.() ?? Date.now() });
    if (kept?.owner.record !== ref.path) continue;
    const keys = Object.keys(kept.keys ?? {});
    for (const key of new Set([entry.id, `${entry.id}~t`, ...keys])) if (key.startsWith(entry.id)) { await realtime.ref(`collab/${key}`).remove(); await realtime.ref(`collabAccess/${key}`).remove(); }
    await realtime.ref(`collabAccessIndex/${entry.id}`).remove();
  }
  const code = snap.exists ? snap.data().session?.code : null;
  if (code) { const claim = await codeRef(db, code).get(); if (claim.exists && claim.get('classId') === classId) await codeRef(db, code).delete(); }
  for (const node of ['sessions', 'copies', 'collabLocks', 'classOwners', 'classTeachers']) await realtime.ref(`${node}/${classId}`).remove();
  // Games played in the lesson have runs of their own, with the learners’ names.
  for (const run of (await db.collection('quizRuns').where('classId', '==', classId).get()).docs) {
    if (run.get('code')) { const claim = await db.doc(`quizCodes/${run.get('code')}`).get(); if (claim.exists && claim.get('runId') === run.id) await db.doc(`quizCodes/${run.get('code')}`).delete(); }
    await realtime.ref(`quizLive/${run.id}`).remove();
    await db.recursiveDelete(db.doc(`quizRuns/${run.id}`));
  }
  await db.doc(`learningLiveSessions/${classId}`).delete();
  // The class goes last, so a run that stops half-way is picked up again.
  if (snap.exists && snap.get('classCode')) await db.doc(`classCodes/${snap.get('classCode')}`).delete();
  for (const part of await ref.listCollections()) await db.recursiveDelete(part);
  await ref.delete();
  return true;
}

/** Every few minutes: end lessons left open, remove learners’ accounts after the lesson, delete old lessons. */
export async function tidySessions(db, now, context) {
  const due = await db.collection('classes').where('session.nextAt', '<=', now).get();
  const done = { ended: 0, guests: 0, deleted: 0, failed: 0 };
  for (const snap of due.docs) {
    try {
      const data = snap.data(), session = data.session;
      if (data.status !== 'session' || !session) continue;
      const call = !session.endedAt && session.call && session.expiresAt > now && await stillTaught(db, snap.id, session, now);
      if (call) await db.doc(`classes/${snap.id}`).update({ 'session.nextAt': Math.min(now + CALL_CHECK_MS, session.expiresAt), 'session.call': call });
      else if (session.endedAt && session.deleteAt <= now) { await deleteSession(db, snap.id, context); done.deleted++; }
      else if (!session.endedAt) { await closeSession(db, snap.id, data, now); done.ended++; }
      else { await removeGuests(db, snap.id, context); await db.doc(`classes/${snap.id}`).update({ 'session.nextAt': session.deleteAt }); done.guests++; }
    } catch (error) { done.failed++; console.error('A finished live lesson could not be tidied; it is tried again next time', snap.id, error); }
  }
  await forgetCalls(db, now);
  return done;
}
