// Phone and computer notifications (web push) for new messages and announcements.
// Runs every 15 minutes from GitHub Actions, with the deploy key. Free: Firebase Cloud Messaging.
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { sendDevices } from '../functions/push-delivery.js';
import { groupName } from '../functions/messaging/group-name.js';
import { whoBlocked } from '../functions/safety/pairs.js';

initializeApp({ credential: applicationDefault(), projectId: 'lesson-lit' });
const db = getFirestore();
const fcm = getMessaging();
const now = Date.now();

const tokens = (await db.collection('pushTokens').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
if (!tokens.length) {
  console.log('No devices with notifications on.');
  process.exit(0);
}
const byKey = new Map();
for (const t of tokens) byKey.set(t.key, [...(byKey.get(t.key) ?? []), t]);

const gone = new Set();
let failures = 0;
async function send(list, n) {
  const data = { title: String(n.title ?? '').slice(0, 80), body: String(n.body ?? '').slice(0, 180), link: String(n.link ?? '/'), tag: String(n.tag ?? 'eltsuite') };
  const result = await sendDevices(list.filter(t => !gone.has(t.id)), data, 86400, {
    send: message => fcm.send(message),
    remove: async id => { await db.collection('pushTokens').doc(id).delete(); gone.add(id); },
  });
  failures += result.failed;
  return result;
}

// New messages: one notification per chat for each member who has not read it yet.
let sent = 0;
const chats = await db.collection('chats').where('lastAt', '>', now - 6 * 3600e3).get();
for (const c of chats.docs) {
  const d = c.data();
  if (!d.last || d.last.deleted || d.shut) continue; // taken back before anyone was told
  const patch = {}, blocked = (d.members ?? []).some((k) => byKey.has(k)) ? await whoBlocked(db, d.members, d.last.by).catch(() => new Set()) : new Set();
  for (const k of d.members ?? []) {
    const list = byKey.get(k);
    if (!list || blocked.has(k) || d.last.by === k || (d.seen?.[k] ?? 0) >= d.lastAt || (d.pushed?.[k] ?? 0) >= d.lastAt) continue;
    const title = d.kind === 'group' ? groupName(d) : d.names?.[d.last.by] ?? 'New message';
    const who = (d.last.name || '').split(' ')[0];
    const result = await send(list, { title, body: d.kind === 'group' ? `${who}: ${d.last.text}` : d.last.text, link: `/messages?c=${c.id}`, tag: 'chat-' + c.id });
    if (result.complete) { patch[`pushed.${k}`] = d.lastAt; sent++; }
  }
  if (Object.keys(patch).length) await c.ref.update(patch);
}

// Announcements sent in the last few hours, once each, to the learners they are for.
const classes = await db.collection('classes').get();
for (const cl of classes.docs) {
  if (cl.data().status === 'session') continue; // a lesson file taught live: it has no announcements
  const anns = await cl.ref.collection('announcements').where('sendAt', '>', now - 3 * 3600e3).get();
  for (const a of anns.docs) {
    const v = a.data();
    if (v.pushed || v.sendAt > now) continue;
    const to = tokens.filter((t) => t.role === 'learner' && t.classId === cl.id && (v.to === 'all' || (Array.isArray(v.to) && v.to.includes(t.key))));
    const result = await send(to, { title: cl.data().name || 'Announcement', body: v.text || '', link: '/', tag: 'ann-' + a.id });
    if (result.complete) { await a.ref.update({ pushed: true }); sent++; }
  }
}

console.log(`Acknowledged ${sent} recipient/announcement batches; removed ${gone.size} old devices.`);
if (failures) { console.error(`${failures} device sends failed; notifications remain eligible for retry.`); process.exitCode = 1; }
