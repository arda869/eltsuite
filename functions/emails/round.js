// The owner's own emails going out (Super Admin → Emails → Your emails): every 15 minutes our server sees who comes in, and sends
// what is due. Everything is looked at again just before each email goes: that the email is still on, that this teacher may get it
// and wants it, that the filters are still true. The email is written down as sent before it is sent, so nothing can go twice,
// even when a run stops half-way. No open tracking: we know what we sent and what was refused at once, and who pressed Stop.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { cleanTemplate, leftOut, renderEmail } from './render.js';
import { holds, UNITS } from './filters.js';
import { APART, cleanPlan, linksFor, MOST_A_DAY, ownDef, planNeeds, wordsKey } from './own-def.js';
import { audience, hadAll } from './own.js';
import { factsOf, fillOf, personOf, whyNot } from './people.js';
import { keyOf, stopHeaders, stopLinks } from './news.js';

const DAY = 864e5, AGAIN = 36e5; // looks back an hour further each time: a record can arrive late, and nobody comes in twice
const ms = (t) => (typeof t === 'number' ? t : t?.toMillis?.() ?? 0), refuse = (w) => { throw new Error(w); };
const demo = (c) => !!c.demo || c.name === 'Demo class' || c.status === 'session';
const wait = (step) => step.n * UNITS[step.u];
const classesOf = async (db, uid) => (await db.collection('classes').where('teacherId', '==', uid).get()).docs.filter((c) => !demo(c.data()));

/** The teachers it has happened to between two moments. */
export async function happened(db, when, from, to) {
  const back = (when.n ?? 0) * DAY, a = from - AGAIN - back, b = to - back, at = (t) => Timestamp.fromMillis(t), uids = new Set();
  const between = (q, f = 'createdAt') => q.where(f, '>', at(a)).where(f, '<=', at(b)).get();
  if (when.e === 'joined' || when.e === 'noClass') {
    for (const d of (await between(db.collection('users'))).docs) if (d.data().role === 'teacher' && (when.e === 'joined' || !(await classesOf(db, d.id)).length)) uids.add(d.id);
  } else if (when.e === 'quiet') {
    for (const d of (await db.collection('usage').where('last', '>', a).where('last', '<=', b).get()).docs) if (d.data().role === 'teacher') uids.add(d.id);
  } else if (when.e === 'newClass' || when.e === 'firstClass') {
    for (const d of (await between(db.collection('classes'))).docs) {
      const c = d.data();
      if (demo(c) || !c.teacherId || uids.has(c.teacherId)) continue;
      if (when.e === 'newClass' || (await classesOf(db, c.teacherId)).every((x) => x.id === d.id || ms(x.data().createdAt) >= ms(c.createdAt))) uids.add(c.teacherId);
    }
  } else {
    // A learner, or the report our server starts when a live lesson ends. The first one in any class of this teacher.
    const [name, mine] = when.e === 'firstLearner' ? ['learners', () => true] : ['learningReports', (d) => d.id.startsWith('live_')], owners = new Set();
    for (const d of (await between(db.collectionGroup(name))).docs) { const c = mine(d) && (await d.ref.parent.parent.get()).data(); if (c?.teacherId && !demo(c)) owners.add(c.teacherId); }
    for (const uid of owners) {
      const before = await Promise.all((await classesOf(db, uid)).map((c) => c.ref.collection(name).where('createdAt', '<=', at(a)).get()));
      if (!before.some((s) => s.docs.some(mine))) uids.add(uid);
    }
  }
  return [...uids];
}

/** A teacher comes in at the first email of the series. Once for each time the email is started. */
const enter = (db, ref, email, uid, now) => db.runTransaction(async (tx) => {
  const at = ref.collection('people').doc(uid), was = (await tx.get(at)).data();
  if (was?.run === email.run) return false;
  tx.set(at, { uid, run: email.run, i: 0, next: now + wait(email.plan.steps[0]), sent: was?.sent ?? {}, log: was?.log ?? [], ...(was?.stopped ? { stopped: was.stopped } : {}) });
  return true;
});

async function comeIn(db, logins, ref, email, now) {
  const w = email.plan.when;
  if (w.k === 'event') {
    for (const uid of await happened(db, w, email.looked, now)) {
      const p = await personOf(db, logins, uid);
      if (['gone', 'paused'].includes(whyNot(p.profile, p.account, p.login)) || !holds(email.plan.who, await factsOf(db, uid, planNeeds(email.plan), p), now)) continue;
      await enter(db, ref, email, uid, now);
    }
    await ref.update({ looked: now });
  } else if (!email.entered && (w.k === 'now' || w.at <= now)) {
    const { get } = await audience(db, logins, email.plan.who, now, await hadAll(db, ref.id, email.plan));
    for (const t of get) await enter(db, ref, email, t.uid, now);
    await ref.update({ entered: true }); email.entered = true;
  }
}

/** One teacher whose email is due. 'full': today's most has gone. */
async function one(db, logins, send, ref, email, forms, row, now) {
  const { uid } = row.data(), i = row.data().i, step = email.plan.steps[i], after = email.plan.steps[i + 1];
  const onward = after ? { i: i + 1, next: now + wait(after) } : { i: i + 1, next: FieldValue.delete() };
  const note = (how, why) => ({ s: step.id, at: now, how, ...(why ? { why } : {}) });
  // Written only while this row and this email are as they were read.
  const settle = (patch, count) => db.runTransaction(async (tx) => {
    const [e, r] = await Promise.all([tx.get(ref), tx.get(row.ref)]);
    if (e.data()?.state !== 'on' || e.data().run !== email.run || r.data()?.run !== email.run || r.data().i !== i) return;
    tx.update(row.ref, patch); if (count) tx.update(ref, { [`counts.${count}`]: (Number(e.data().counts?.[count]) || 0) + 1 });
  });
  const out = (why) => settle({ next: FieldValue.delete(), end: why, log: [...(row.data().log ?? []), note('skipped', why)] }, 'skipped');
  if (row.data().run !== email.run || !step) return void (await row.ref.update({ next: FieldValue.delete() }));
  if (row.data().sent?.[step.id]) return void (await settle(onward)); // had it an earlier time this was on

  const p = await personOf(db, logins, uid), why = whyNot(p.profile, p.account, p.login);
  if (why) return void (await out(why));
  const facts = await factsOf(db, uid, new Set([...planNeeds(email.plan), 'classes']), p);
  if ((step.still || (!i && !step.n)) && !holds(email.plan.who, facts, now)) return void (await out('who'));
  if (step.only && !holds(step.only, facts, now)) return void (await settle({ ...onward, log: [...(row.data().log ?? []), note('skipped', 'only')] }, 'skipped'));
  const def = ownDef(wordsKey(ref.id, step.id)), org = facts.org ? (await db.doc(`orgs/${facts.org}`).get()).data()?.name : '', links = stopLinks(uid, await keyOf(db, uid), ref.id);
  const ctx = { ...fillOf(p.profile, facts, org), links: linksFor(links.page) }, mail = renderEmail(forms[step.id], ctx);
  if (!mail.subject || leftOut(def.must, ctx, mail).length) return void (await out('words'));

  // Claimed: from here it counts as sent, whatever happens.
  const day = db.doc(`emailNewsDays/${new Date(now).toISOString().slice(0, 10)}`), news = db.doc(`emailNews/${uid}`), user = db.doc(`users/${uid}`), account = db.doc(`accounts/${uid}`);
  const said = await db.runTransaction(async (tx) => {
    const [e, r, d, n, u, a] = await Promise.all([ref, row.ref, day, news, user, account].map((x) => tx.get(x)));
    if (e.data()?.state !== 'on' || e.data().run !== email.run) return 'off';
    if (r.data()?.run !== email.run || r.data().i !== i || r.data().sent?.[step.id]) return 'changed';
    if (whyNot(u.data(), a.data(), p.login)) return 'changed'; // looked at again next time
    const last = Number(n.data()?.last) || 0, today = Number(d.data()?.n) || 0;
    if (now - last < APART) { tx.update(row.ref, { next: last + APART }); return 'later'; }
    if (today >= MOST_A_DAY) return 'full';
    tx.set(day, { n: today + 1, expiresAt: Timestamp.fromMillis(now + 40 * DAY) }); tx.set(news, { ...n.data(), last: now });
    tx.update(row.ref, { ...onward, [`sent.${step.id}`]: now, log: [...(r.data().log ?? []), note('sent')] });
    tx.update(ref, { 'counts.sent': (Number(e.data().counts?.sent) || 0) + 1 });
    return 'go';
  });
  if (said !== 'go') return said;
  try { await send({ to: p.login.email, subject: mail.subject, html: mail.html, text: mail.text, headers: stopHeaders(links.press) }); }
  catch (error) {
    console.error('One of the owner’s emails was not taken:', error?.responseCode ?? error?.code ?? 'unknown');
    await db.runTransaction(async (tx) => {
      const [e, r] = await Promise.all([tx.get(ref), tx.get(row.ref)]);
      if (r.exists) tx.update(row.ref, { log: (r.data().log ?? []).map((x) => (x.s === step.id && x.at === now ? { ...x, how: 'failed' } : x)) });
      if (e.exists) tx.update(ref, { 'counts.sent': Math.max(0, (Number(e.data().counts?.sent) || 0) - 1), 'counts.failed': (Number(e.data().counts?.failed) || 0) + 1 });
    });
  }
  return 'go';
}

/** Everything due now. `send` gets { to, subject, html, text, headers }; `ready` says the mail service answers, before anything is claimed. */
export async function ownEmailsRound(db, { logins, send, ready = async () => {}, now = Date.now(), until = Infinity, clock = Date.now }) {
  const on = (await db.collection('ownEmails').where('state', '==', 'on').get()).docs, result = { emails: on.length, sent: 0 };
  let checked = false;
  for (const doc of on) {
    const ref = doc.ref;
    try {
      const email = { ...doc.data() }; email.plan = cleanPlan(email.plan, refuse);
      const forms = {};
      // A template that can't be used stops the whole series rather than sending something broken.
      for (const s of email.plan.steps) forms[s.id] = cleanTemplate(ownDef(wordsKey(ref.id, s.id)), (await db.doc(`emailTemplates/${wordsKey(ref.id, s.id)}`).get()).data()?.published);
      await comeIn(db, logins, ref, email, now);
      const due = () => ref.collection('people').where('next', '<=', now).orderBy('next').limit(100).get();
      const seen = new Set();
      let full = false;
      for (let rows = (await due()).docs; rows.length && !full; rows = (await due()).docs) {
        // Each teacher once in a run, so a row that can't move on never holds the others up.
        const fresh = rows.filter((r) => !seen.has(r.id));
        if (!fresh.length) break;
        if (!checked) { await ready(); checked = true; }
        for (const row of fresh) {
          if (clock() > until) return result;
          seen.add(row.id);
          const said = await one(db, logins, send, ref, email, forms, row, now);
          if (said === 'go') result.sent++;
          if (said === 'full' || said === 'off') { full = true; break; }
        }
      }
      // Everyone it was for has been through all of it.
      if (email.plan.when.k !== 'event' && email.entered && !(await ref.collection('people').where('next', '>', 0).limit(1).get()).docs.length) await db.runTransaction(async (tx) => { const e = (await tx.get(ref)).data(); if (e?.state === 'on' && e.run === email.run) tx.update(ref, { state: 'done', doneAt: now, rev: (Number(e.rev) || 0) + 1 }); });
    } catch (error) {
      if (error?.message === 'mail') throw error;
      console.error('One of the owner’s emails had to stop:', ref.id, error?.name ?? 'unknown', error?.code ?? '');
      // Something about this email itself: it waits for a super admin. A passing fault of the database is tried again next time.
      if (!error?.code) await ref.update({ state: 'paused', problem: 'Something in this email couldn’t be used, so it was paused. Open its words, publish them again and press Continue.' }).catch(() => {});
    }
  }
  return result;
}
