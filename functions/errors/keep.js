// Keeps what broke, one record for each mistake however often it happens. Super admins read the records; only our server
// writes them.
//   appErrors/{id}            the mistake (clean.js says what is in it)
//   appErrorPeople/{id_mark}  that somebody has had this mistake: a mark made from their account and the mistake together, so
//                             it can't be turned back into a person or followed from one mistake to another
//   appErrorDays/{day}        how many new mistakes a day has had, so nobody can fill the list
// All three delete themselves after KEEP_DAYS (firestore.indexes.json).
import { createHash } from 'node:crypto';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { cleanWords, factsOf, factsText, KEEP_DAYS, keyOf, nextRecord, titleOf, worthMail } from './clean.js';

export const NEW_A_DAY = 200;
const DAY = 86_400_000;
const mark = (s) => createHash('sha256').update(s).digest('hex').slice(0, 32);
export const idOf = (f) => mark(keyOf(f));

export async function keepFault(db, f, uid, now = Date.now()) {
  const id = idOf(f), ref = db.doc(`appErrors/${id}`), day = db.doc(`appErrorDays/${new Date(now).toISOString().slice(0, 10)}`);
  const person = uid ? db.doc(`appErrorPeople/${id}_${mark(`${id}:${uid}`)}`) : null, expiresAt = Timestamp.fromMillis(now + KEEP_DAYS * DAY);
  return db.runTransaction(async (tx) => {
    const [was, today, had] = await tx.getAll(ref, day, ...(person ? [person] : []));
    if (!was.exists && Number(today.get('n') ?? 0) >= NEW_A_DAY) return false;
    tx.set(ref, { ...nextRecord(was.exists ? was.data() : null, f, now, !!person && !had.exists), expiresAt });
    if (person && !had.exists) tx.set(person, { expiresAt });
    if (!was.exists) tx.set(day, { n: FieldValue.increment(1), expiresAt }, { merge: true });
    return true;
  });
}
/** Something our server does by itself didn't finish. It never stops the job's own error from going on. */
export async function keepJobFault(name, error, db = getFirestore()) {
  try { await keepFault(db, { kind: 'job', name, words: cleanWords(error?.message ?? error) || 'No reason given', lines: [], place: 'server', who: '', browser: '', build: 0 }, ''); }
  catch (e) { console.error('Could not keep a failed job.', e?.code ?? 'unknown'); }
}

export async function changeFault(db, d, now = Date.now()) {
  if (typeof d?.id !== 'string' || !/^[0-9a-f]{32}$/.test(d.id) || !['open', 'fixed', 'quiet'].includes(d.state)) return false;
  const ref = db.doc(`appErrors/${d.id}`);
  return db.runTransaction(async (tx) => {
    const was = await tx.get(ref);
    if (!was.exists) return false;
    tx.update(ref, { state: d.state, back: false, ...(d.state === 'fixed' ? { fixedAt: now, fixedBuild: was.get('build') ?? 0 } : {}) });
    return true;
  });
}

/** One email for all that is new, an hour apart at least, with everything the records say (clean.js: nothing in them is anybody's). */
export async function mailFaults(db, to, send, now = Date.now()) {
  const last = db.doc('admin/errorMail');
  if (now - Number((await last.get()).get('at') ?? 0) < 3600e3) return 0;
  const list = (await db.collection('appErrors').where('last', '>', now - DAY).orderBy('last', 'desc').limit(200).get()).docs.filter((d) => worthMail(d.data()));
  if (!list.length) return 0;
  await last.set({ at: now });
  const m = faultEmail(list.map((d) => d.data()));
  for (const email of to) await send(email, m);
  for (const d of list) await d.ref.update({ mailedCount: d.get('count') });
  return list.length;
}
export function faultEmail(list) {
  const title = list.length === 1 ? 'Something broke on ELT Suite' : `${list.length} things broke on ELT Suite`, shown = list.slice(0, 20);
  const more = list.length > shown.length ? `And ${list.length - shown.length} more in Super Admin.` : '';
  return {
    subject: list.length === 1 ? `${title}: ${titleOf(list[0])}` : title, title, link: 'https://eltsuite.com/admin?tab=errors', act: 'Open Errors',
    said: [...shown.map(factsText), ...(more ? [more] : [])],
    errors: shown.map((r) => ({ title: titleOf(r), facts: factsOf(r) })), more,
  };
}
