// The Cantonese page's functions. Every one is for the owner's own account only (owner.js), and what they cost is counted
// under one name in AI costs. Nothing said, typed or recorded is ever logged.
import { HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { selectCostFeature } from '../costs/context.js';
import { fillPhrases } from './fill.js';
import { hearPhrase } from './hear.js';
import { ownerOf, useOne } from './owner.js';
import { suggestReplies } from './replies.js';
import { sheetWork } from './sheet.js';
import { speakPhrase } from './speak.js';
import { listVoices } from './voices.js';

const ownersOnly = (options, work) => onCall({ region: 'us-central1', secrets: [], maxInstances: 2, concurrency: 8, memory: '512MiB', ...options }, async req => {
  const uid = ownerOf(req.auth), db = getFirestore();
  selectCostFeature('cantonese', uid);
  try { return await work(db, uid, req.data ?? {}); } catch (e) {
    if (e instanceof HttpsError) throw e;
    console.error('cantonese_failed', e?.reason ?? e?.name ?? '');
    throw new HttpsError('unavailable', 'That didn’t work just now. Nothing is lost. Try again in a moment.');
  }
});
export const cantoneseFill = ownersOnly({ timeoutSeconds: 180 }, fillPhrases);
export const cantoneseReplies = ownersOnly({ timeoutSeconds: 180 }, suggestReplies);
export const cantoneseSpeak = ownersOnly({ timeoutSeconds: 120 }, speakPhrase);
export const cantoneseHear = ownersOnly({ timeoutSeconds: 90 }, hearPhrase);
export const cantoneseVoices = ownersOnly({ timeoutSeconds: 60 }, async (db, uid) => { await useOne(db, uid, 'voices'); return listVoices(); });
export const cantoneseSheet = ownersOnly({ timeoutSeconds: 300 }, sheetWork);
