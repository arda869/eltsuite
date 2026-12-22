// Removes saved designs from ELT Suite's data, now that the Design app is gone. Nothing runs it:
// it is here for the owner to decide on, and to run by hand.
//
//   node scripts/remove-designs.mjs            what it would delete (changes nothing)
//   node scripts/remove-designs.mjs --confirm  deletes it. This can't be undone.
//
// It deletes:
// - Designs in My Files, for every teacher (sharedDocs of kind design), with everything under them:
//   pages, things on the pages, their own pictures, comments, saved versions and AI results; and
//   their live text (collab/ in the Realtime Database), if there is any.
// - The old AI picture jobs (designerJobs), with their parts.
// It leaves pictures in lessons, documents and My Files (each is a copy of its own), charts and maps
// in lessons, and video characters.
// Run it with the deploy key (GOOGLE_APPLICATION_CREDENTIALS), like the other scripts. The space
// each teacher uses is recounted by scripts/space.mjs on its next run.
import { createRequire } from 'node:module';
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, applicationDefault, deleteApp } = deps('firebase-admin/app');
const { getFirestore } = deps('firebase-admin/firestore');
const { getDatabase } = deps('firebase-admin/database');

const CONFIRM = process.argv.includes('--confirm');
const app = initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit', databaseURL: 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app' });
const db = getFirestore();
const rtdb = getDatabase();
const tally = { designs: 0, liveTexts: 0, jobs: 0 };

try {
  const designs = await db.collection('sharedDocs').where('kind', '==', 'design').get();
  for (const d of designs.docs) {
    tally.designs++;
    console.log(`design  ${d.id}  “${d.get('title') ?? ''}”  owner ${d.get('owner')}`);
    const key = d.get('docKey');
    if (key) {
      const live = rtdb.ref('collab/' + String(key).replace(/[.#$[\]]/g, '_'));
      if ((await live.once('value')).exists()) { tally.liveTexts++; if (CONFIRM) await live.remove(); }
    }
    if (CONFIRM) await db.recursiveDelete(d.ref);
  }
  const jobs = await db.collection('designerJobs').select().get();
  tally.jobs = jobs.size;
  if (CONFIRM) for (const j of jobs.docs) await db.recursiveDelete(j.ref);
  console.log(`\n${CONFIRM ? 'Deleted' : 'Would delete'}: ${tally.designs} designs, ${tally.liveTexts} live texts, ${tally.jobs} AI picture jobs.`);
  if (!CONFIRM) console.log('Nothing was changed. Run again with --confirm to delete. This can’t be undone.');
} finally {
  try { await db.terminate(); } finally { await deleteApp(app); }
}
