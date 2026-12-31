// “ELT Suite news and tips”: whether a teacher gets the emails the owner makes, and the link in each of them that stops them.
// What a teacher who never chose gets is in news-default.js. The emails a teacher needs (invitations, sign-in links, unread messages) never ask this.
//   users/{uid}.news = { on, at, from: 'settings' | 'link' }   what the teacher chose, and when
//   emailNews/{uid}  = { key, last }   the secret in their links, and when the last of these emails went. Server only
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { SITE } from '../notifications/email-layout.js';

const FN = 'https://us-central1-lesson-lit.cloudfunctions.net/emailNewsStop';
const query = (uid, key, id) => new URLSearchParams({ u: uid, k: key, e: id }).toString();
/** page: the link in the email, a page with one button (a mail scanner that opens links stops nothing). press: what mail apps’ own Unsubscribe calls. */
export const stopLinks = (uid, key, id) => ({ page: `${SITE}/news/stop?${query(uid, key, id)}`, press: `${FN}?${query(uid, key, id)}` });
export const stopHeaders = (press) => ({ 'List-Unsubscribe': `<${press}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });

/** The secret in this teacher's links, made once. */
export async function keyOf(db, uid) {
  const ref = db.doc(`emailNews/${uid}`);
  return db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data() ?? {};
    if (was.key) return was.key;
    const key = randomBytes(18).toString('base64url');
    tx.set(ref, { ...was, key });
    return key;
  });
}
const isId = (v) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
/** Stops the emails for whoever this link belongs to. false: the link isn't one of ours. Pressing it again changes nothing. */
export async function stopNews(db, { u, k, e } = {}, now = Date.now()) {
  if (!isId(u) || !isId(k)) return false;
  const mine = await db.doc(`emailNews/${u}`).get();
  if (!mine.exists || !same(mine.get('key') ?? '', k)) return false;
  const user = db.doc(`users/${u}`), sent = isId(e) ? db.doc(`ownEmails/${e}/people/${u}`) : null;
  await db.runTransaction(async (tx) => {
    const [profile, row, email] = await Promise.all([tx.get(user), sent ? tx.get(sent) : null, sent ? tx.get(db.doc(`ownEmails/${e}`)) : null]);
    if (!profile.exists || profile.get('role') !== 'teacher') return;
    if (profile.data().news?.on !== false) tx.update(user, { news: { on: false, at: now, from: 'link' } });
    // Which email made them stop: once for each teacher.
    if (email?.exists && row?.exists && row.data().sent && !row.data().stopped) { tx.update(sent, { stopped: now }); tx.update(email.ref, { 'counts.stopped': (Number(email.data().counts?.stopped) || 0) + 1 }); }
  });
  return true;
}
/** The address mail apps call, and the page's button. */
export async function newsStopRequest(db, req, res) {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.set('Allow', 'POST').status(405).end(); return; }
  try { const ok = await stopNews(db, { u: req.query.u, k: req.query.k, e: req.query.e }); res.status(ok ? 200 : 404).json({ stopped: ok }); }
  catch (error) { console.error('News and tips could not be stopped:', error?.code ?? 'unknown'); res.status(500).json({ stopped: false }); }
}
