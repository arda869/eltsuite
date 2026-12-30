// “Take a picture with your phone”, in Import a task. The teacher's computer opens a session; their phone, told by a
// notification or by scanning a code, sends its pictures to that session; the computer that opened it shows them.
//
// phonePictures/{id}            { uid, title, room, keys, expiresAt, openedAt, doneAt, sends }
// phonePictures/{id}/pictures   { uid, data, n, at }, deleted as soon as the computer has the picture
//
// The code is a long random word. Only its hash is kept, as the session's id. With the code a phone can read the
// lesson's name and add pictures, up to the session's number, for ten minutes: nothing else, and nothing is read
// back. Everything is written here; the teacher's own browser may read its own session and pictures (firestore.rules).
import { createHash, randomBytes } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from '../errors/schedule.js';
import { sendDevices } from '../push-delivery.js';
import { cleanJpeg } from './jpeg.js';

export const LASTS = 10 * 60_000;
export const MOST = 6;
export const MAX_BYTES = 400_000;
const MOST_SENDS = 5;

const hash = code => createHash('sha256').update(code).digest('hex');
const isCode = value => typeof value === 'string' && /^[\w-]{43}$/.test(value);
const isId = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const isKey = value => typeof value === 'string' && /^[\w-]{8,40}$/.test(value);
const stop = (code, message, why) => new HttpsError(code, message, { why });
const ended = () => stop('not-found', 'This code has expired. Get a new code on your computer.', 'ended');
const sessions = db => db.collection('phonePictures');

async function clear(db, ref) {
  // The session first: nothing can be added to it after that, so nothing is left behind.
  await ref.delete();
  const rows = await ref.collection('pictures').get();
  await Promise.all(rows.docs.map(d => d.ref.delete()));
}

/** The teacher's phones, from the devices they turned notifications on for. A computer isn't one. */
export const phonesOf = devices => devices.filter(d => /iphone|ipod|ipad|android|mobile/i.test(String(d.device ?? '')));

async function tellPhones(db, uid, code, title, left, send) {
  try {
    const found = await db.collection('pushTokens').where('key', '==', uid).limit(30).get();
    const phones = phonesOf(found.docs.map(d => ({ ...d.data(), id: d.id })).filter(d => d.uid === uid));
    if (!phones.length) return false;
    const data = { title: 'Take a picture for your lesson', body: `Press to open the camera. ${title}`.trim().slice(0, 180), link: `/camera#${code}`, tag: 'camera' };
    const done = await sendDevices(phones, data, Math.max(1, Math.round(left / 1000)), { send, remove: id => db.collection('pushTokens').doc(id).delete() });
    return done.accepted > 0;
  } catch {
    // The code on the screen does the same job.
    console.warn('phone_picture_notification_failed');
    return false;
  }
}

async function start(db, auth, input, now, send) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const room = Number(input.room);
  if (!Number.isInteger(room) || room < 1 || room > MOST) throw new HttpsError('invalid-argument', 'You can add up to six pictures. Remove one first.');
  const [profile, account] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (auth.token?.proxyBy || profile.get('role') !== 'teacher' || account.get('suspended') === true) throw new HttpsError('permission-denied', 'Only teachers can import a task.');
  // One at a time: a new code ends the one before.
  const before = await sessions(db).where('uid', '==', uid).get();
  await Promise.all(before.docs.map(d => clear(db, d.ref)));
  const code = randomBytes(32).toString('base64url'), id = hash(code);
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 120) : '';
  await sessions(db).doc(id).create({ uid, title, room, keys: [], expiresAt: now + LASTS, openedAt: 0, doneAt: 0, sends: 1 });
  return { id, code, lasts: LASTS, sent: await tellPhones(db, uid, code, title, LASTS, send) };
}

// What only the teacher who opened the session can do with it.
async function owned(db, auth, id) {
  if (!auth?.uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const snap = isId(id) ? await sessions(db).doc(id).get() : null;
  if (!snap?.exists || snap.get('uid') !== auth.uid) throw ended();
  return snap;
}
async function again(db, auth, input, now, send) {
  if (!isCode(input.code)) throw ended();
  const { ref } = await owned(db, auth, hash(input.code));
  const s = await db.runTransaction(async tx => {
    const row = (await tx.get(ref)).data();
    if (!row || row.doneAt || row.expiresAt <= now) throw ended();
    if (row.sends >= MOST_SENDS) throw stop('resource-exhausted', 'We’ve sent a few notifications already. Scan the code with your phone.', 'sends');
    tx.update(ref, { sends: row.sends + 1 });
    return row;
  });
  return { sent: await tellPhones(db, auth.uid, input.code, s.title, s.expiresAt - now, send) };
}
async function got(db, auth, input) {
  const keys = Array.isArray(input.keys) ? input.keys.filter(isKey).slice(0, MOST) : [];
  const { ref } = await owned(db, auth, input.id);
  await Promise.all(keys.map(key => ref.collection('pictures').doc(key).delete()));
  return { ok: true };
}
async function end(db, auth, input) {
  await clear(db, (await owned(db, auth, input.id)).ref);
  return { ok: true };
}

// What the code opens, without signing in.
async function withCode(db, input, now, work) {
  if (!isCode(input.code)) throw ended();
  const ref = sessions(db).doc(hash(input.code));
  return db.runTransaction(async tx => {
    const s = (await tx.get(ref)).data();
    if (!s || s.doneAt || s.expiresAt <= now) throw ended();
    return work(tx, ref, s);
  });
}
const open = (db, input, now) => withCode(db, input, now, (tx, ref, s) => {
  if (!s.openedAt) tx.update(ref, { openedAt: now });
  return { title: s.title, left: s.room - s.keys.length, sent: s.keys.length, lasts: s.expiresAt - now };
});
async function add(db, input, now) {
  if (!isCode(input.code)) throw ended();
  const { key, picture } = input;
  if (!isKey(key) || typeof picture !== 'string') throw stop('invalid-argument', 'We couldn’t read that picture. Take another one.', 'picture');
  if (picture.length > Math.ceil(MAX_BYTES / 3) * 4) throw stop('invalid-argument', 'That picture is too large. Take another one.', 'large');
  // The code is checked before the picture is read, and again as it is kept.
  await withCode(db, input, now, () => null);
  const clean = /^[A-Za-z0-9+/]+={0,2}$/.test(picture) ? cleanJpeg(new Uint8Array(Buffer.from(picture, 'base64'))) : null;
  if (!clean) throw stop('invalid-argument', 'We couldn’t read that picture. Take another one.', 'picture');
  const data = Buffer.from(clean.bytes).toString('base64');
  return withCode(db, input, now, (tx, ref, s) => {
    // Sent again after a lost connection: it is there already.
    if (s.keys.includes(key)) return { left: s.room - s.keys.length };
    if (s.keys.length >= s.room) throw stop('resource-exhausted', 'You can’t add more pictures to this import. Choose Done.', 'full');
    tx.create(ref.collection('pictures').doc(key), { uid: s.uid, data, n: s.keys.length, at: now });
    tx.update(ref, { keys: [...s.keys, key] });
    return { left: s.room - s.keys.length - 1 };
  });
}
const done = (db, input, now) => withCode(db, input, now, (tx, ref) => { tx.update(ref, { doneAt: now }); return { ok: true }; });

export async function phonePictureService(db, auth, data, { now = Date.now(), send } = {}) {
  const input = data && typeof data === 'object' ? data : {};
  switch (input.action) {
    case 'start': return start(db, auth, input, now, send);
    case 'again': return again(db, auth, input, now, send);
    case 'got': return got(db, auth, input);
    case 'end': return end(db, auth, input);
    case 'open': return open(db, input, now);
    case 'add': return add(db, input, now);
    case 'done': return done(db, input, now);
    default: throw new HttpsError('invalid-argument', 'Choose what to do.');
  }
}

/** Sessions past their time go, with any picture the computer never collected. */
export async function tidyPhonePictureSessions(db, now = Date.now()) {
  const old = await sessions(db).where('expiresAt', '<=', now).limit(300).get();
  await Promise.all(old.docs.map(d => clear(db, d.ref)));
  return old.size;
}

export const phonePictures = onCall({ region: 'us-central1', maxInstances: 20, memory: '512MiB', timeoutSeconds: 60, invoker: 'public' }, req =>
  phonePictureService(getFirestore(), req.auth, req.data, { send: message => getMessaging().send(message) }));
export const tidyPhonePictures = onSchedule('Tidying: pictures from phones', { schedule: 'every 10 minutes', region: 'us-central1', maxInstances: 1, retryCount: 1 }, async () => {
  const n = await tidyPhonePictureSessions(getFirestore());
  if (n) console.log('Phone picture sessions tidied', n);
});
