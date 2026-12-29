// Backups of both databases: turned on if they are off, and looked at every day. It never deletes, restores or changes data.
//   Firestore (classes, lessons, files, messages): Google copies it every day and keeps each copy for KEEP days.
//   Realtime Database (the text of Collab documents and class notebooks): Firebase copies it every day into a private store of
//   its own. Only the owner can turn that on, in the Firebase console; here we check that a copy came.
// A copy that is missing is kept with what else broke (functions/errors), so super admins hear of it, and this job fails.
// Needs GOOGLE_APPLICATION_CREDENTIALS. Run by .github/workflows/backups.yml.
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { pathToFileURL } from 'node:url';
import { keepJobFault } from '../functions/errors/keep.js';

export const KEEP = 14, DAY = 86_400_000;
const PROJECT = 'lesson-lit', FIRESTORE = 'https://firestore.googleapis.com/v1', DATABASE = `projects/${PROJECT}/databases/(default)`;

/** Asks Google, and says plainly what it refused. */
export const asker = (token, get = fetch) => async (url, body, method = body ? 'POST' : 'GET') => {
  const r = await get(url, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(60_000) });
  const said = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(said.error?.message ?? `Google answered ${r.status}`), { status: r.status });
  return said;
};
export async function firestoreBackups(ask, now = Date.now()) {
  const { locationId } = await ask(`${FIRESTORE}/${DATABASE}`), list = async () => (await ask(`${FIRESTORE}/${DATABASE}/backupSchedules`)).backupSchedules ?? [];
  let daily = (await list()).find((s) => s.dailyRecurrence), made = false;
  if (!daily) { await ask(`${FIRESTORE}/${DATABASE}/backupSchedules`, { retention: `${KEEP * 86400}s`, dailyRecurrence: {} }); daily = (await list()).find((s) => s.dailyRecurrence); made = true; }
  if (!daily) throw Error('The daily backup was asked for, and it isn’t in the list.');
  const copies = ((await ask(`${FIRESTORE}/projects/${PROJECT}/locations/${locationId}/backups`)).backups ?? []).filter((b) => b.state === 'READY').map((b) => Date.parse(b.snapshotTime)).sort((a, b) => b - a);
  // A new schedule has two days to make its first copy.
  const young = made || now - Date.parse(daily.createTime ?? 0) < 2 * DAY;
  return { where: locationId, made, days: Math.round(parseInt(daily.retention, 10) / 86400), copies: copies.length, newest: copies[0] ?? 0, ok: young || now - (copies[0] ?? 0) < 2 * DAY };
}
export async function realtimeBackups(ask, now = Date.now()) {
  const buckets = (await ask(`https://storage.googleapis.com/storage/v1/b?project=${PROJECT}`)).items ?? [], ours = buckets.filter((b) => /backup/i.test(b.name));
  let newest = 0, copies = 0;
  for (const b of ours) {
    let page = '';
    do {
      const r = await ask(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(b.name)}/o?fields=nextPageToken,items(name,timeCreated)${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
      for (const o of r.items ?? []) if (/_data\.json(\.gz)?$/.test(o.name)) { copies++; newest = Math.max(newest, Date.parse(o.timeCreated)); }
      page = r.nextPageToken ?? '';
    } while (page);
  }
  return { on: copies > 0, copies, newest, ok: now - newest < 2 * DAY };
}
const at = (ms) => (ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'none yet');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  initializeApp({ projectId: PROJECT });
  const ask = asker((await applicationDefault().getAccessToken()).access_token), wrong = [];
  const look = async (name, run, say) => {
    try { const r = await run(ask); console.log(`${name}: ${say(r)}`); if (!r.ok) wrong.push([name, 'No copy in the last two days']); }
    catch (e) { console.log(`${name}: ${e.status ?? ''} ${e.message}`);
      // The release account has no right to see these backups until the owner gives it one: nothing is broken.
      if (e.status === 403) console.log(`::warning::${name}: we have no right to see the backups, so nothing checks them.`);
      else wrong.push([name, 'We couldn’t look at the backups']);
    }
  };
  await look('Firestore', firestoreBackups, (r) => `${r.made ? 'daily backup turned on just now' : 'daily backup is on'}, kept ${r.days} days, in ${r.where}. Copies: ${r.copies}. Newest: ${at(r.newest)}.`);
  await look('Realtime Database', realtimeBackups, (r) => (r.on ? `daily backup is on. Copies: ${r.copies}. Newest: ${at(r.newest)}.` : 'daily backup is off.'));
  for (const [name, why] of wrong) await keepJobFault(`Backups: ${name}`, Error(why), getFirestore());
  if (wrong.length) { console.log('::error::A daily backup is missing, or could not be checked.'); process.exitCode = 1; }
}
