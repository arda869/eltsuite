// Calls on our own tool (functions/calls/own-core.js): closes and counts the ones whose people all
// vanished without leaving, and deletes old records. Runs with the scheduled jobs, before video.mjs,
// which adds these minutes to each organisation's call minutes.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { tidyOwnCalls } from '../functions/calls/own-core.js';
import { tidyClasses } from '../functions/calls/classCall.js';
import { CLASS_CALLS_PROVEN } from '../functions/calls/keys.js';

initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit', databaseURL: 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app' });
const db = getFirestore(), rtdb = getDatabase();
const r = await tidyOwnCalls({ db, rtdb });
// A class that moved to its Daily room in a lesson is given ours again for the next one. (A class can only be chosen while
// the server has the keys. If they have gone since, joining sends everyone to Daily.)
const changed = await tidyClasses({ db, rtdb, connected: CLASS_CALLS_PROVEN });
console.log(`Class rooms: ${changed} changed tool.`);
console.log(`Our own calls: ${r.closed} closed and counted, ${r.deleted} old records deleted.`);
process.exit(0);
