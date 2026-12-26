// Once, after the release that has suggestions saved by the server (functions/collab/suggest.js):
// 1. works out again who may do what in every shared document, with the code the server uses for every change of sharing
//    (functions/collab/access.js), and writes it where what is kept is different;
// 2. keeps the starting text of the documents learners can only suggest in with the class, as saving the lesson now does;
// 3. gives a class a document of its own, with the words, where an older copy of a lesson left two teachers' classes with
//    the same one. The document stays with the class it was made for (functions/collab/owner.js). Words are copied only
//    where that class could read them until now.
// No document, word or comment is deleted.
//
//   node scripts/collab-suggest-access.mjs           says what it would do and writes nothing
//   node scripts/collab-suggest-access.mjs --write   does it: only in the deploy workflow, or against the emulators
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { inlineDocumentAccess, syncInlineDocumentAccess, syncSharedDocumentAccess } from '../functions/collab/access.js';
import { documentKey, ownerOf } from '../functions/collab/owner.js';

const DONE = 'releaseSteps/collabSuggestAccess';
const only = (modes) => Array.isArray(modes) && modes.includes('suggest') && !modes.includes('edit');
const blocks = (node, out = []) => { if (node?.type === 'collab' && node.attrs?.docKey) out.push(node.attrs); for (const c of node?.content ?? []) blocks(c, out); return out; };
const at = (value, path) => path.reduce((x, k) => x?.[k], value) ?? null;

/** The database as it is, with what would be written kept here instead. */
function rehearsal(realtime) {
  const kept = new Map();
  const node = async (path) => {
    const [root, key, ...rest] = path.split('/'), name = `${root}/${key}`;
    if (!kept.has(name)) kept.set(name, { v: (await realtime.ref(name).get()).val() });
    return { row: kept.get(name), rest };
  };
  const put = (row, rest, value) => { if (!rest.length) return void (row.v = value); let x = (row.v ??= {}); for (const k of rest.slice(0, -1)) x = x[k] ??= {}; if (value === null) delete x[rest.at(-1)]; else x[rest.at(-1)] = value; };
  return { ref: (path) => ({
    get: async () => { const { row, rest } = await node(path), v = structuredClone(at(row.v, rest)); return { val: () => v }; },
    set: async (value) => { const { row, rest } = await node(path); put(row, rest, structuredClone(value)); },
    transaction: async (fn) => { const { row, rest } = await node(path), next = fn(structuredClone(at(row.v, rest))); if (next !== undefined) put(row, rest, structuredClone(next)); return { committed: next !== undefined }; },
  }) };
}
const grantsOf = (access) => Object.fromEntries(Object.entries(access ?? {}).filter(([k, v]) => k !== 'version' && v && Object.keys(v).length).map(([k, v]) => [k, Object.keys(v).sort()]));

/** The same content with one document's key changed. Null when it isn't there. */
function rekey(value, from, to) {
  let found = false;
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
    if (v.type === 'collab' && v.attrs?.docKey === from && !v.attrs.fileDoc) { found = true; return { ...v, attrs: { ...v.attrs, docKey: to } }; }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  const made = walk(value);
  return found ? made : null;
}

/** A class's own document in place of one that belongs to another teacher's class. */
async function ownDocument(db, realtime, key, classId, before, theirs) {
  const old = db.doc(`classes/${classId}/collabs/${key}`), registry = (await old.get()).data(), made = `${key}-${classId}`;
  const teacher = (await db.doc(`classes/${classId}`).get()).data().teacherId;
  const read = async (path) => (await realtime.ref(path).get()).val();
  let words = 0;
  for (const name of Object.keys(await inlineDocumentAccess(db, classId, { ...registry, docKey: key }))) {
    const could = before[name]?.read?.[teacher] || (!theirs.has(name) && (await read(`collab/${name}/who/${teacher}`)) !== null);
    const to = `collab/${made}${name.slice(key.length)}`;
    if (!could || (await read(to)) !== null) continue;
    const { aw: _here, ...kept } = (await read(`collab/${name}`)) ?? {};
    if (Object.keys(kept).length) { await realtime.ref(to).set(kept); words++; }
  }
  await db.doc(`classes/${classId}/collabs/${made}`).set(registry);
  for (const item of (await db.collection(`classes/${classId}/items`).select().get()).docs) for (const task of (await item.ref.collection('tasks').get()).docs)
    for (const d of [task, await task.ref.collection('private').doc('body').get(), ...(await task.ref.collection('versions').get()).docs]) {
      const change = Object.fromEntries(Object.entries(d.data() ?? {}).map(([k, v]) => [k, rekey(v, key, made)]).filter(([, v]) => v));
      if (Object.keys(change).length) await d.ref.update(change);
    }
  await old.delete(); // it is under its new key now
  await syncInlineDocumentAccess(db, realtime, classId, made, Date.now());
  return words;
}

export async function refreshSuggestAccess(db, realtime, { write = false, log = () => {} } = {}) {
  if ((await db.doc(DONE).get()).exists) return { done: true };
  const files = (await db.collection('sharedDocs').select('docKey').get()).docs.filter((d) => documentKey(d.get('docKey')));
  const lessons = (await db.collectionGroup('collabs').select('modes', 'fileDoc', 'start').get()).docs.filter((d) => d.ref.path.startsWith('classes/') && documentKey(d.id));
  const r = { done: false, documents: 0, changed: 0, starts: 0, shared: 0, twoClasses: 0, twoFiles: 0, words: 0 };

  // The starting text, for the documents learners can't start themselves.
  const wanted = new Map();
  for (const d of lessons) if (only(d.get('modes')) && !d.get('fileDoc') && d.get('start') === undefined) { const c = d.ref.parent.parent.id; wanted.set(c, new Map([...(wanted.get(c) ?? []), [d.id, d.ref]])); }
  for (const [classId, refs] of wanted) for (const item of (await db.collection(`classes/${classId}/items`).select().get()).docs) for (const task of (await item.ref.collection('tasks').select('content').get()).docs) for (const a of blocks(task.get('content'))) {
    const ref = refs.get(a.docKey), start = a.start ? JSON.stringify(a.start) : '';
    if (!ref) continue;
    refs.delete(a.docKey); r.starts++;
    if (write) await ref.set({ start: start.length < 400_000 ? start : '', textSize: a.textSize ?? null }, { merge: true });
  }

  const named = new Map();
  const name = (key, sync, classId) => { const n = named.get(key) ?? { syncs: [], files: 0, classes: [] }; n.syncs.push(sync); if (classId) n.classes.push(classId); else if (classId === null) n.files++; named.set(key, n); };
  for (const d of files) name(d.get('docKey'), (rt, now) => syncSharedDocumentAccess(db, rt, d.id, now), null);
  for (const d of lessons) { const c = d.ref.parent.parent.id; name(d.id, (rt, now) => syncInlineDocumentAccess(db, rt, c, d.id, now), d.get('fileDoc') ? undefined : c); }

  const one = async (key, { syncs, files: inFiles, classes }) => {
    const dry = rehearsal(realtime), index = (await dry.ref(`collabAccessIndex/${key}`).get()).val(), before = {}, after = {};
    const keys = new Set([key, ...Object.keys(index?.keys ?? {}), ...Object.values(await Promise.all(classes.map(async (c) => Object.keys(await inlineDocumentAccess(db, c, { ...(await db.doc(`classes/${c}/collabs/${key}`).get()).data(), docKey: key }))))).flat()]);
    for (const k of keys) before[k] = (await dry.ref(`collabAccess/${k}`).get()).val();
    for (const sync of syncs) await sync(dry, Date.now());
    const now = (await dry.ref(`collabAccessIndex/${key}`).get()).val();
    for (const k of new Set([...keys, ...Object.keys(now?.keys ?? {})])) { before[k] ??= null; after[k] = (await dry.ref(`collabAccess/${k}`).get()).val(); }
    const differs = Object.keys(after).some((k) => !isDeepStrictEqual(grantsOf(before[k]), grantsOf(after[k])));
    r.documents++;
    if (differs) r.changed++;
    if (inFiles > 1) r.twoFiles++;
    if (write) { await ownerOf(db, realtime, key, null); if (differs) for (const sync of syncs) await sync(realtime, Date.now()); }
    // Another teacher's class with the same document.
    const home = now?.owner?.record.startsWith('classes/') ? now.owner.record.slice(8) : '', others = [];
    if (home) for (const c of new Set(classes)) if (c !== home && !now.links?.[c]) { const cls = await db.doc(`classes/${c}`).get(); if (cls.exists && cls.get('status') !== 'session') others.push(c); }
    if (!others.length) return;
    r.twoClasses++; r.shared += others.length;
    const theirs = new Set(Object.keys(now.keys ?? {}));
    if (write) for (const c of others) r.words += await ownDocument(db, realtime, key, c, before, theirs);
  };
  let failed = 0;
  const queue = [...named];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let next; (next = queue.shift()); ) try { await one(...next); } catch (e) { failed++; log(String(e?.message ?? e)); } }));
  if (failed) throw Error(`${failed} documents could not be worked out. Run it again.`);
  if (write) await db.doc(DONE).set({ ...r, at: Date.now() });
  return r;
}

export const says = (r, write) => (r.done ? 'Already done.' : [
  `${r.documents} shared documents looked at.`,
  `${write ? 'Access worked out again' : 'Access would be worked out again'}: ${r.changed}.`,
  `Starting texts kept with the class: ${r.starts}.`,
  `Documents named by two teachers’ classes: ${r.twoClasses}. Classes given a document of their own: ${r.shared}${write ? `, with ${r.words} texts copied` : ''}.`,
  `Documents named by more than one file: ${r.twoFiles}. They stay with the file made first.`,
].join('\n'));

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const write = process.argv.includes('--write'), inDeploy = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_WORKFLOW === 'Deploy to Firebase' && process.env.GITHUB_REF === 'refs/heads/main';
  if (write && !inDeploy) throw Error('This writes only from the deploy workflow.');
  const { initializeApp } = await import('../functions/node_modules/firebase-admin/lib/esm/app/index.js');
  const { getFirestore } = await import('../functions/node_modules/firebase-admin/lib/esm/firestore/index.js');
  const { getDatabase } = await import('../functions/node_modules/firebase-admin/lib/esm/database/index.js');
  initializeApp({ projectId: 'lesson-lit', databaseURL: 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app' });
  const r = await refreshSuggestAccess(getFirestore(), getDatabase(), { write, log: (e) => console.error(e) });
  console.log(says(r, write));
  process.exit(0);
}
