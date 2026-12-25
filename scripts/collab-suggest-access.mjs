// Once, after the release that has suggestions saved by the server (functions/collab/suggest.js): works out again who may
// do what in the documents somebody can only suggest in, with the code the server uses for every change of sharing
// (functions/collab/access.js), and keeps the starting text of those lessons' documents with the class, as saving the
// lesson now does. A document that more than one record names is worked out again too, for the record it was made for
// (functions/collab/owner.js). It adds and replaces grants; no document, word or comment is touched.
//
//   node scripts/collab-suggest-access.mjs           says what it would do and writes nothing
//   node scripts/collab-suggest-access.mjs --write   does it: only in the deploy workflow, or against the emulators
import { pathToFileURL } from 'node:url';
import { syncInlineDocumentAccess, syncSharedDocumentAccess } from '../functions/collab/access.js';

const DONE = 'releaseSteps/collabSuggestAccess';
const only = (modes) => Array.isArray(modes) && modes.includes('suggest') && !modes.includes('edit');
const blocks = (node, out = []) => { if (node?.type === 'collab' && node.attrs?.docKey) out.push(node.attrs); for (const c of node?.content ?? []) blocks(c, out); return out; };

export async function refreshSuggestAccess(db, realtime, { write = false, log = () => {} } = {}) {
  if ((await db.doc(DONE).get()).exists) return { done: true, files: 0, lessons: 0, starts: 0 };
  const allFiles = (await db.collection('sharedDocs').select('docKey', 'members', 'classes').get()).docs;
  const allLessons = (await db.collectionGroup('collabs').select('modes', 'scope', 'fileDoc', 'start').get()).docs.filter((d) => d.ref.path.startsWith('classes/'));
  const named = new Map();
  for (const key of [...allFiles.map((d) => d.get('docKey')), ...allLessons.filter((d) => !d.get('fileDoc')).map((d) => d.id)]) if (key) named.set(key, (named.get(key) ?? 0) + 1);
  const twice = (key) => named.get(key) > 1;
  const files = allFiles
    .filter((d) => twice(d.get('docKey')) || [...Object.values(d.get('members') ?? {}), ...Object.values(d.get('classes') ?? {})].some((m) => m?.role === 'suggest')).map((d) => d.id);
  const lessons = allLessons.filter((d) => ((twice(d.id) && !d.get('fileDoc')) || only(d.get('modes')) || (d.get('scope') === 'solo' && d.get('modes')?.includes('suggest'))));
  // The starting text, for the ones learners can’t start themselves.
  const wanted = new Map();
  for (const d of lessons) if (only(d.get('modes')) && !d.get('fileDoc') && d.get('start') === undefined) { const c = d.ref.parent.parent.id; wanted.set(c, new Map([...(wanted.get(c) ?? []), [d.id, d.ref]])); }
  let starts = 0;
  for (const [classId, refs] of wanted) for (const item of (await db.collection(`classes/${classId}/items`).select().get()).docs) for (const task of (await item.ref.collection('tasks').select('content').get()).docs) for (const a of blocks(task.get('content'))) {
    const ref = refs.get(a.docKey), start = a.start ? JSON.stringify(a.start) : '';
    if (!ref) continue;
    refs.delete(a.docKey); starts++;
    if (write) await ref.set({ start: start.length < 400_000 ? start : '', textSize: a.textSize ?? null }, { merge: true });
  }
  let failed = 0;
  const each = async (job) => { if (write) try { await job(Date.now()); } catch (e) { failed++; log(String(e?.message ?? e)); } };
  for (const id of files) await each((at) => syncSharedDocumentAccess(db, realtime, id, at));
  for (const d of lessons) await each((at) => syncInlineDocumentAccess(db, realtime, d.ref.parent.parent.id, d.id, at));
  if (failed) throw Error(`${failed} documents could not be worked out. Run it again.`);
  if (write) await db.doc(DONE).set({ at: Date.now(), files: files.length, lessons: lessons.length, starts });
  return { done: false, files: files.length, lessons: lessons.length, starts };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const write = process.argv.includes('--write'), inDeploy = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_WORKFLOW === 'Deploy to Firebase' && process.env.GITHUB_REF === 'refs/heads/main';
  if (write && !inDeploy) throw Error('This writes only from the deploy workflow.');
  const { initializeApp } = await import('../functions/node_modules/firebase-admin/lib/esm/app/index.js');
  const { getFirestore } = await import('../functions/node_modules/firebase-admin/lib/esm/firestore/index.js');
  const { getDatabase } = await import('../functions/node_modules/firebase-admin/lib/esm/database/index.js');
  initializeApp({ projectId: 'lesson-lit', databaseURL: 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app' });
  const r = await refreshSuggestAccess(getFirestore(), getDatabase(), { write, log: (e) => console.error(e) });
  console.log(r.done ? 'Already done.' : `${write ? 'Worked out again' : 'Would work out again'}: ${r.files} files and ${r.lessons} lesson documents; ${r.starts} starting texts.`);
  process.exit(0);
}
