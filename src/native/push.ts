// Notifications in the app: the phone's own, through the same service (FCM). A device is saved in the same place and the same
// way as a browser's (pushTokens, lib/push.ts), with `platform: 'ios'`, so the server knows how to write to it, and `app`, which of our two apps it is.
import { deleteDoc, doc, getDocFromServer, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { whichApp } from '../lib/native';
import type { PushState } from '../lib/push';
import { Messaging } from './plugins';

const TOKEN = 'll.push', OFF = 'll.push.disabled', WANT = 'll.push.wanted';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* no storage */ } };
const soon = <T,>(p: Promise<T>, ms = 15000) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(Object.assign(new Error('Timed out'), { code: 'push/timeout' })), ms))]);
const allowed = async () => (await Messaging.checkPermissions()).receive;

export async function pushState(uid?: string): Promise<PushState> {
  const may = await allowed().catch(() => '');
  if (!may) return 'not-ready';
  if (may === 'denied') return 'denied';
  if (may !== 'granted' || read(OFF) === '1') return 'off';
  const token = read(TOKEN), wants = read(WANT);
  if (!token) return wants && wants !== '1' && wants !== uid ? 'off' : 'repair';
  try {
    const saved = await soon(getDocFromServer(doc(db, 'pushTokens', token)), 8000);
    return saved.exists() && saved.data().uid === uid ? 'on' : 'repair';
  } catch (e) { return (e as { code?: string }).code === 'permission-denied' ? 'repair' : 'unavailable'; }
}

async function save(uid: string, key: string, role: string, classId: string) {
  const { token } = await soon(Messaging.getToken());
  await soon(setDoc(doc(db, 'pushTokens', token), { token, uid, key, role, classId, platform: 'ios', app: whichApp(), at: serverTimestamp(), device: navigator.userAgent.slice(0, 160) }));
  const old = read(TOKEN);
  write(TOKEN, token);
  write(OFF, null);
  if (old && old !== token) void deleteDoc(doc(db, 'pushTokens', old)).catch(() => {});
}
let saving: Promise<unknown> = Promise.resolve();
const inTurn = (work: () => Promise<void>) => { const next = saving.catch(() => {}).then(work); saving = next; return next; };

export async function enablePush(uid: string, key: string, role: string, classId = '') {
  if ((await Messaging.requestPermissions()).receive !== 'granted') return false;
  write(WANT, '1');
  write(OFF, null);
  await inTurn(() => save(uid, key, role, classId));
  return true;
}
/** Quietly, on opening the app: never asks. The phone can change its token at any time. */
export async function renewPush(uid: string, key: string, role: string, classId = '') {
  const wants = read(WANT);
  if ((!read(TOKEN) && wants !== '1' && wants !== uid) || read(OFF) === '1' || (await allowed().catch(() => '')) !== 'granted') return;
  await inTurn(async () => { if (read(OFF) !== '1') await save(uid, key, role, classId); }).catch(() => {});
}
export async function disablePush() {
  await saving.catch(() => {});
  const token = read(TOKEN);
  if (token) await deleteDoc(doc(db, 'pushTokens', token));
  await Messaging.deleteToken().catch(() => {});
  write(TOKEN, null);
  write(OFF, '1');
  write(WANT, null);
}
/** Signing out. Never holds it up: with no connection the token still ends on the phone. The choice stays for this person. */
export async function forgetThisDevice(uid: string, ms = 2500) {
  const token = read(TOKEN);
  if (!token) return;
  write(TOKEN, null);
  write(WANT, uid);
  await Promise.race([Promise.allSettled([deleteDoc(doc(db, 'pushTokens', token)), Messaging.deleteToken()]), new Promise((done) => setTimeout(done, ms))]);
}
