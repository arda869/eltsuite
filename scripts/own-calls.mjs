// Calls on our own tool (functions/calls/own-core.js): closes and counts the ones whose people all
// vanished without leaving, and deletes old records. Runs with the scheduled jobs, before video.mjs,
// which adds these minutes to each organisation's call minutes.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { tidyOwnCalls } from '../functions/calls/own-core.js';

initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit', databaseURL: 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app' });
const r = await tidyOwnCalls({ db: getFirestore(), rtdb: getDatabase() });
console.log(`Our own calls: ${r.closed} closed and counted, ${r.deleted} old records deleted.`);
process.exit(0);
