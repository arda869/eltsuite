// Super Admin → Emails: the words of the emails we send, changed by a super admin. Only our server writes them, and only
// super admins read them.
//   emailTemplates/{email}               draft (kept as they write), published (what is sent), rev (one more with every save,
//                                        so two people never write over each other)
//   emailTemplates/{email}/versions/{n}  every version published, so an earlier one can come back
//   emailTestUse/{uid}                   how many tests they sent today
// The words that are sent when nothing is published are in the code of each sender.
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { isSuper } from '../safety/people.js';
import { EMAIL } from './catalogue.js';
import { OWN_KEY, ownDef } from './own-def.js';
import { cantPublish, cleanTemplate, renderEmail, TemplateError } from './render.js';

export const TESTS_A_DAY = 20;
const no = (code, text) => { throw new HttpsError(code, text); };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// One of the owner's own emails, while it is there (own.js).
const own = async (db, key) => { const m = typeof key === 'string' && OWN_KEY.exec(key), e = m && await db.doc(`ownEmails/${m[1]}`).get(); return e?.exists && e.data().plan.steps.some((s) => s.id === m[2]) ? ownDef(key, e.data().name) : null; };

export async function emailStudioCore(db, auth, data, { send, now = Date.now() } = {}) {
  if (!auth?.uid || !(await isSuper(db, auth.token))) no('permission-denied', 'Only super admins can change our emails.');
  const def = typeof data?.key === 'string' && Object.hasOwn(EMAIL, data.key) ? EMAIL[data.key] : await own(db, data?.key) ?? no('invalid-argument', 'Choose an email.');
  const clean = (draft) => { try { return cleanTemplate(def, data.template, { draft }); } catch (e) { return no('invalid-argument', e instanceof TemplateError ? e.message : 'We couldn’t read this email. Open the page again.'); } };
  const ref = db.doc(`emailTemplates/${def.key}`), by = String(auth.token?.name || auth.token?.email || '').slice(0, 200);
  // Saved only on top of what they were looking at.
  const save = (change) => db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data() ?? {}, rev = Number(was.rev) || 0;
    if (data.rev !== rev) no('aborted', 'Someone else has changed this email since you opened it. Open the page again to see the newest version.');
    const { version, ...next } = change(was);
    tx.set(ref, { key: def.key, published: was.published ?? null, draft: was.draft ?? null, publishedAt: was.publishedAt ?? 0, publishedBy: was.publishedBy ?? '', ...next, rev: rev + 1, at: now });
    if (version) tx.set(db.doc(`emailTemplates/${def.key}/versions/${String(rev + 1).padStart(6, '0')}`), { ...version, at: now, by });
    return { rev: rev + 1 };
  });
  const ready = (t) => { const why = cantPublish(def, t); if (why) no('failed-precondition', why); };

  if (data.do === 'draft') {
    const t = clean(true);
    return save((was) => ({ draft: same(t, was.published ?? (def.own ? null : def.original)) ? null : t }));
  }
  if (data.do === 'publish') {
    const t = clean(false); ready(t);
    return save(() => ({ published: t, draft: null, publishedAt: now, publishedBy: by, version: { template: t } }));
  }
  if (data.do === 'original' && !def.own) return save((was) => ({ published: null, draft: null, publishedAt: now, publishedBy: by, ...(was.published ? { version: { original: true } } : {}) }));
  if (data.do === 'test') {
    // Only ever to the person who asks.
    const to = String(auth.token?.email ?? ''), t = clean(false), x = def.examples[Number(data.example)] ?? def.examples[0], mail = renderEmail(t, x);
    if (!to) no('failed-precondition', 'Your account has no email address to send a test to.');
    if (!mail.subject) no('failed-precondition', 'Add a subject.');
    const use = db.doc(`emailTestUse/${auth.uid}`), day = new Date(now).toISOString().slice(0, 10);
    await db.runTransaction(async (tx) => {
      const today = await tx.get(use), n = today.get('day') === day ? Number(today.get('n')) || 0 : 0;
      if (n >= TESTS_A_DAY) no('resource-exhausted', `You’ve sent ${TESTS_A_DAY} tests today, which is the most for a day. You can send more tomorrow.`);
      tx.set(use, { day, n: n + 1, expiresAt: Timestamp.fromMillis(now + 2 * 864e5) });
    });
    try { await send({ to, subject: `Test: ${mail.subject}`, html: mail.html, text: mail.text }); }
    catch (e) { console.error('A test email could not be sent:', e?.code ?? 'unknown'); no('unavailable', 'We couldn’t send the test. Try again in a moment.'); }
    return { sentTo: to };
  }
  return no('invalid-argument', 'Choose what to do.');
}
