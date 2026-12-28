// Keeps the Resource Hub's small pictures of worksheets the same as the printed page. After a release, for every
// published activity: works out what its printed page is now, with the app's own print code, and makes the saved
// picture again when it is missing or no longer matches (a new edition, or a change to how worksheets look).
//
//   node scripts/hub-pictures.mjs          a rehearsal: says which it would make and writes nothing
//   node scripts/hub-pictures.mjs --save   does it: only in the deploy workflow, or against the emulator
//
// It writes pictures and nothing else (hub-publish/refresh.mjs). A failure leaves the old picture, which the
// Hub doesn't use when it is out of date, so nothing wrong is ever shown.
import { appendFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { openPrintPage } from './hub-publish/browser.mjs';
import { refreshPictures } from './hub-publish/refresh.mjs';

const args = process.argv.slice(2);
const saving = args.includes('--save');
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const inActions = process.env.GITHUB_ACTIONS === 'true';
const inDeploy = inActions && process.env.GITHUB_WORKFLOW === 'Deploy to Firebase' && process.env.GITHUB_REF === 'refs/heads/main';
const say = (line, kind = '') => {
  const text = String(line).replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, '(an address)').replace(/\s+/g, ' ').trim();
  console.log(kind && inActions ? `::${kind} title=Resource Hub pictures::${text}` : text);
  if (inActions && process.env.GITHUB_STEP_SUMMARY) return appendFile(process.env.GITHUB_STEP_SUMMARY, `- ${text}\n`);
};

async function main() {
  if (args.some(arg => arg !== '--save')) throw new Error('Use --save, or nothing for a rehearsal.');
  if (emulator && !/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(emulator)) throw new Error('The emulator must be on this computer.');
  if (saving && !emulator && !inDeploy) throw new Error('Saving runs only in the deploy workflow on main. On a computer, use the emulator, or leave out --save to rehearse.');
  if (!emulator && !process.env.GOOGLE_APPLICATION_CREDENTIALS) { await say('No database here, so there is nothing to check. Nothing was written.'); return; }

  const deps = createRequire(new URL('../functions/package.json', import.meta.url));
  const { initializeApp, applicationDefault } = deps('firebase-admin/app');
  const { getFirestore } = deps('firebase-admin/firestore');
  const projectId = emulator ? process.env.GCLOUD_PROJECT || 'demo-hub-publish' : 'lesson-lit';
  if (emulator && !projectId.startsWith('demo-')) throw new Error('The emulator needs a demo- project.');
  initializeApp(emulator ? { projectId } : { credential: applicationDefault(), projectId });
  const db = getFirestore();
  const all = async path => (await db.collection(path).get()).docs.map(row => row.data());
  const database = {
    editions: () => all('resourceHubPublished'),
    collections: () => all('resourceHubCollectionsPublished'),
    picture: async (place, id) => (await db.doc(`${place}/${id}`).get()).data(),
    // Only while that same edition is still the published one.
    save: (edition, writes) => db.runTransaction(async tx => {
      const live = await tx.get(db.doc(`resourceHubPublished/${edition.id}`));
      if (!live.exists || live.get('edition') !== edition.edition) return false;
      for (const [place, data] of Object.entries(writes)) tx.set(db.doc(`${place}/${edition.id}`), data);
      return true;
    }),
  };

  const { page, close } = await openPrintPage();
  try {
    const ask = name => (edition, collections) => page.evaluate(([call, one, list]) => window.hubPictures[call](one, list ?? []), [name, edition, collections]);
    const done = await refreshPictures({ database, draw: { known: ask('known'), now: ask('now'), make: ask('make') }, saving, say, time: 420_000 });
    await say(`Pictures: ${done.right} already right, ${done.made} ${saving ? 'made' : 'to make'}${done.left ? `, ${done.left} left for the next release` : ''}${done.failed ? `, ${done.failed} we couldn’t make` : ''}.`);
  } finally { await close(); }
}

await main().catch(async error => { await say(`No pictures were made. ${error?.message ?? error} The site’s release is not affected.`, 'error'); process.exitCode = 1; });
// The database keeps its connection open, which would hold the release until the step ran out of time.
process.exit(process.exitCode ?? 0);
