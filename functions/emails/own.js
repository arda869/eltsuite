// Super Admin → Emails → Your emails, on our server: making one, who gets it and when, how many that is now, and starting,
// pausing and stopping it. Only super admins, and only through here. What goes out is round.js.
//   ownEmails/{id}                 { name, plan, state, rev, run, counts, startedAt, looked, problem }
//     state: off (never started) · on · paused · stopped · done (everyone it was for has had it)
//     counts: { sent, skipped, failed, stopped }   run: one more each time it is started; looked: up to when round.js has seen events
//   ownEmails/{id}/people/{uid}    where a teacher is in the series, and when each email went to them. While it is there, no email
//                                  of this series goes to them twice, however often it is started
//   emailTemplates/own-{id}-{step} the words, like every other email (studio.js)
import { HttpsError } from 'firebase-functions/v2/https';
import { isSuper } from '../safety/people.js';
import { cantPublish } from './render.js';
import { holds, needsOf } from './filters.js';
import { BLANK, cleanPlan, ownDef, SAMPLES, wordsKey } from './own-def.js';
import { eachOf, everyTeacher, factsOf, whyNot } from './people.js';
import { NEWS_UNLESS_SAID, wantsNews } from './news-default.js';

const no = (code, text) => { throw new HttpsError(code, text); };
const bad = (text) => no('invalid-argument', text);
const ID = /^[a-zA-Z0-9]{1,24}$/, newId = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
export const CLOSED = new Set(['on', 'paused']); // its plan can't change
const none = { sent: 0, skipped: 0, failed: 0, stopped: 0 };
const words = (template, now) => ({ published: null, draft: template, publishedAt: 0, publishedBy: '', rev: 1, at: now });

/** Who the filters bring in now, and of them who can get one of these emails. */
export async function audience(db, logins, who, now, had = new Set()) {
  const needs = needsOf(who), all = await everyTeacher(db, logins), why = { gone: 0, paused: 0, unconfirmed: 0, news: 0, had: 0 }, get = [];
  let match = 0;
  const found = await eachOf(all, async (t) => {
    const facts = await factsOf(db, t.uid, needs, t);
    return holds(who, facts, now) ? { ...t, facts } : null;
  });
  for (const t of found) { if (!t) continue; const x = whyNot(t.profile, t.account, t.login) || (had.has(t.uid) ? 'had' : ''); match++; if (x) why[x]++; else get.push(t); }
  return { teachers: all.length, match, get, why };
}
/** Who has had every email of this series already: nobody gets one twice. */
export const hadAll = async (db, id, plan) => new Set((await db.collection(`ownEmails/${id}/people`).get()).docs.filter((d) => plan.steps.every((s) => d.data().sent?.[s.id])).map((d) => d.id));
/** What is still missing before it can start; '' when nothing is. */
async function notReady(db, id, plan) {
  const all = await db.getAll(...plan.steps.map((s) => db.doc(`emailTemplates/${wordsKey(id, s.id)}`)));
  for (const [i, d] of all.entries()) {
    const which = plan.steps.length > 1 ? `email ${i + 1}` : 'the email';
    if (!d.data()?.published) return `Publish the words of ${which} first.`;
    const why = cantPublish(ownDef(d.id), d.data().published);
    if (why) return `Something is wrong with ${which}: ${why}`;
  }
  return '';
}

export async function ownEmailsCore(db, auth, data, { logins, now = Date.now() } = {}) {
  if (!auth?.uid || !(await isSuper(db, auth.token))) no('permission-denied', 'Only super admins can change our emails.');
  const by = String(auth.token?.name || auth.token?.email || '').slice(0, 200);

  if (data?.do === 'open') {
    // The first time, three examples: switched off, their words a draft. Deleted ones don't come back.
    const mark = db.doc('ownEmailMarks/examples');
    if (!(await mark.get()).exists) await db.runTransaction(async (tx) => {
      if ((await tx.get(mark)).exists) return;
      tx.set(mark, { at: now });
      for (const s of SAMPLES) {
        tx.set(db.doc(`ownEmails/${s.id}`), { name: s.name, plan: s.plan, state: 'off', rev: 1, run: 0, counts: none, madeAt: now, by });
        for (const [k, t] of Object.entries(s.words)) tx.set(db.doc(`emailTemplates/${wordsKey(s.id, k)}`), { key: wordsKey(s.id, k), ...words(t, now) });
      }
    });
    return { ok: true };
  }
  if (data?.do === 'choices') {
    const [orgs, users] = await Promise.all([db.collection('orgs').get(), db.collection('users').where('role', '==', 'teacher').get()]);
    return {
      orgs: orgs.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? 'Organisation') })).sort((a, b) => a.name.localeCompare(b.name)),
      zones: [...new Set(users.docs.map((d) => d.data().tz).filter((z) => typeof z === 'string' && z))].sort(),
      noZone: users.docs.filter((d) => !d.data().tz).length, unlessSaid: NEWS_UNLESS_SAID, news: users.docs.filter((d) => wantsNews(d.data())).length, teachers: users.docs.length,
    };
  }
  if (data?.do === 'count') {
    const plan = cleanPlan(data.plan, bad), a = await audience(db, logins, plan.who, now, ID.test(data.id ?? '') ? await hadAll(db, data.id, plan) : undefined);
    return { teachers: a.teachers, match: a.match, get: a.get.length, why: a.why, some: a.get.slice(0, 8).map((t) => ({ uid: t.uid, name: String(t.profile.displayName || t.login.email), facts: shownFacts(t.facts) })) };
  }
  if (data?.do === 'make') {
    const id = newId(), name = title(data.name) || 'Untitled email';
    const b = db.batch();
    b.set(db.doc(`ownEmails/${id}`), { name, plan: { who: { q: 'all', of: [] }, when: { k: 'now' }, steps: [{ id: 'a', n: 0, u: 'day', still: true }] }, state: 'off', rev: 1, run: 0, counts: none, madeAt: now, by });
    b.set(db.doc(`emailTemplates/${wordsKey(id, 'a')}`), { key: wordsKey(id, 'a'), ...words(BLANK, now) });
    await b.commit();
    return { id };
  }

  const id = typeof data?.id === 'string' && ID.test(data.id) ? data.id : no('invalid-argument', 'Choose an email.'), ref = db.doc(`ownEmails/${id}`);
  const change = (f) => db.runTransaction(async (tx) => {
    const d = await tx.get(ref);
    if (!d.exists) no('not-found', 'This email has been deleted.');
    const was = d.data(), next = await f(was, tx);
    if (!next) return { rev: was.rev };
    tx.update(ref, { ...next, rev: (Number(was.rev) || 0) + 1, at: now });
    return { rev: (Number(was.rev) || 0) + 1 };
  });
  const fresh = (was) => { if (data.rev !== was.rev) no('aborted', 'Someone else has changed this email since you opened it. Open the page again to see the newest version.'); };

  if (data.do === 'save') {
    const plan = cleanPlan(data.plan, bad, { draft: true }), name = title(data.name) || 'Untitled email';
    let gone = [];
    const kept = await change(async (was, tx) => {
      fresh(was);
      if (CLOSED.has(was.state) && JSON.stringify(plan) !== JSON.stringify(was.plan)) no('failed-precondition', 'Stop this email before you change who gets it or when.');
      gone = was.plan.steps.filter((s) => !plan.steps.some((x) => x.id === s.id));
      // Each new email of the series starts with blank words.
      const added = plan.steps.filter((s) => !was.plan.steps.some((x) => x.id === s.id)), there = await Promise.all(added.map((s) => tx.get(db.doc(`emailTemplates/${wordsKey(id, s.id)}`))));
      there.forEach((d) => { if (!d.exists) tx.set(d.ref, { key: d.id, ...words(BLANK, now) }); });
      return { name, plan };
    });
    for (const s of gone) await db.recursiveDelete(db.doc(`emailTemplates/${wordsKey(id, s.id)}`)); // an email taken out of the series: its words go too
    return kept;
  }
  if (data.do === 'start') {
    const d = await ref.get(), was = d.data();
    if (!was) no('not-found', 'This email has been deleted.');
    fresh(was);
    const plan = cleanPlan(was.plan, (w) => no('failed-precondition', w)), why = await notReady(db, id, plan);
    if (why) no('failed-precondition', why);
    if (plan.when.k === 'at' && plan.when.at < now) no('failed-precondition', 'The day and time you chose have passed. Choose a later time.');
    const a = await audience(db, logins, plan.who, now, await hadAll(db, id, plan));
    // The number they said yes to is the number it is. For an email that waits for something to happen, nobody gets it now.
    if (plan.when.k !== 'event' && a.get.length !== data.expect) no('failed-precondition', `The number has changed since you looked: ${a.get.length} ${a.get.length === 1 ? 'teacher gets' : 'teachers get'} this email now. Check it again.`);
    if (plan.when.k === 'now' && !a.get.length) no('failed-precondition', 'Nobody would get this email now.');
    return change((x) => { fresh(x); if (CLOSED.has(x.state)) no('failed-precondition', 'This email is on already.'); return { state: 'on', run: (Number(x.run) || 0) + 1, startedAt: now, startedBy: by, looked: now, entered: false, problem: '' }; });
  }
  if (data.do === 'pause') return change((was) => (was.state === 'on' ? { state: 'paused' } : null));
  if (data.do === 'resume') {
    const was = (await ref.get()).data(), why = was ? await notReady(db, id, was.plan) : '';
    if (why) no('failed-precondition', why);
    return change((x) => (x.state === 'paused' ? { state: 'on', problem: '' } : null));
  }
  if (data.do === 'stop') return change((was) => (CLOSED.has(was.state) ? { state: 'stopped', problem: '' } : null));
  if (data.do === 'delete') {
    await db.runTransaction(async (tx) => { const d = await tx.get(ref); if (d.exists && CLOSED.has(d.data().state)) no('failed-precondition', 'Stop this email before you delete it.'); if (d.exists) tx.update(ref, { state: 'deleting' }); });
    const was = (await ref.get()).data();
    for (const s of was?.plan.steps ?? []) await db.recursiveDelete(db.doc(`emailTemplates/${wordsKey(id, s.id)}`));
    await db.recursiveDelete(ref);
    return { ok: true };
  }
  return no('invalid-argument', 'Choose what to do.');
}
const title = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 80) : '');
/** What the filters looked at, for the few names shown before it starts. */
const shownFacts = ({ className: _, ...f }) => f;
