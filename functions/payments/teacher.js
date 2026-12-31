// A teacher's own plan: choose one, change it, stop it, and open Paddle's page for invoices and cards. This only asks
// Paddle. The plan changes when Paddle's signed event arrives (webhook.js), so nothing here can give anybody a plan.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { isGenerationAdmin } from '../ai/allowance.js';
import { isRunning, planFrom } from './events.js';
import { EVERY, PAID_PLANS, rankOf } from './plans.js';
import { note, PaddleError, problem, savedPaddle } from './paddle.js';
import { readSettings } from './settings.js';

const DAY = 864e5, TRIES = 30;
const LATER = 'We couldn’t reach Paddle just now. Try again in a few minutes. Nothing has been charged.';
const read = async (db, path) => (await db.doc(path).get()).data();
const without = (a) => (a?.paidPlan && a.paidPlan.set === (a.plan ?? 'free') ? a.paidPlan.was : a?.plan) ?? 'free';

async function customerOf(db, uid, email, env, call) {
  const ref = db.doc(`paymentCustomers/${uid}`), day = Math.floor(Date.now() / DAY);
  const had = await db.runTransaction(async (tx) => {
    const x = (await tx.get(ref)).data() ?? {}, tries = x.day === day ? x.tries ?? 0 : 0;
    if (tries >= TRIES) throw problem('resource-exhausted', 'tries', 'You’ve opened the payment page many times today. Try again tomorrow, or contact us.');
    tx.set(ref, { ...x, day, tries: tries + 1 });
    return x[env];
  });
  if (had) return had;
  let id;
  try { id = (await call('POST', '/customers', { email })).id; }
  catch (error) {
    // They have paid with this address before. It is theirs: their account's address is confirmed.
    if (!(error instanceof PaddleError) || error.code !== 'customer_already_exists') throw error;
    id = (await call('GET', `/customers?status=active,archived&email=${encodeURIComponent(email)}`)).find((c) => c.email?.toLowerCase() === email)?.id;
  }
  if (!/^ctm_[a-z0-9]+$/.test(id ?? '')) throw new PaddleError(0, 'no_customer');
  await ref.set({ [env]: id }, { merge: true });
  return id;
}

export async function teacherPaymentsCall(db, auth, data, deps = {}) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw problem('permission-denied', 'proxy', 'Only the teacher can do this, in their own account.');
  const d = data && typeof data === 'object' ? data : {}, uid = auth.uid;
  const [user, account, settings, found] = await Promise.all([read(db, `users/${uid}`), read(db, `accounts/${uid}`), readSettings(db), db.collection('paymentSubscriptions').where('uid', '==', uid).get()]);
  if (user?.role !== 'teacher' || account?.suspended || account?.deleted || account?.deletionRequested) throw problem('permission-denied', 'teacher', 'Only teachers can choose a plan.');
  const subs = found.docs.map((x) => ({ id: x.id, ...x.data() })).filter(isRunning);
  const pick = (list) => list.sort((a, b) => rankOf(planFrom(b)) - rankOf(planFrom(a)))[0];
  try {
    if (d.action === 'checkout' || d.action === 'change') {
      if (!PAID_PLANS.includes(d.plan) || !EVERY.includes(d.every)) throw problem('invalid-argument', 'invalid', 'Choose a plan.');
      const env = settings.mode, sub = pick(subs.filter((x) => x.env === env)), price = settings[env].prices[d.plan]?.[d.every];
      if (!settings.on || !settings.sale.includes(d.plan) || !price) throw problem('failed-precondition', 'off', 'You can’t choose this plan yet.');
      // Sandbox payments aren't real money, so only a super admin can make one.
      if (env === 'sandbox' && !await isGenerationAdmin(db, auth)) throw problem('failed-precondition', 'off', 'You can’t choose this plan yet.');
      if (account?.org) throw problem('failed-precondition', 'org', 'Your organisation decides your plan.');
      if (rankOf(without(account)) >= rankOf(d.plan)) throw problem('failed-precondition', 'have', 'You already have everything in this plan.');
      if (d.action === 'checkout') {
        if (sub) throw problem('failed-precondition', 'have', 'You already have a plan. Change that one instead.');
        const email = String(auth.token?.email ?? '').toLowerCase();
        if (auth.token?.email_verified !== true || !email) throw problem('failed-precondition', 'email', 'Confirm your email address first. Your receipts go there.');
        const call = await savedPaddle(env, deps), customer = await customerOf(db, uid, email, env, call), mark = crypto.randomUUID();
        await db.doc(`paymentCheckouts/${mark}`).set({ uid, env, at: Date.now() });
        const made = await call('POST', '/transactions', { items: [{ price_id: price, quantity: 1 }], customer_id: customer, collection_mode: 'automatic', custom_data: { checkout: mark } });
        if (!/^txn_[a-z0-9]+$/.test(made?.id ?? '')) throw new PaddleError(0, 'no_transaction');
        return { transaction: made.id };
      }
      if (!sub) throw problem('failed-precondition', 'none', 'You don’t have a plan to change. Choose one first.');
      if (sub.status !== 'active') throw problem('failed-precondition', 'late', 'Your last payment didn’t go through. Update your card first.');
      if (sub.ending) throw problem('failed-precondition', 'ending', 'Your plan is ending. Choose “Keep my plan” first.');
      if (sub.plan === d.plan && sub.every === d.every) throw problem('failed-precondition', 'same', 'You already have this plan.');
      const call = await savedPaddle(env, deps), body = { items: [{ price_id: price, quantity: 1 }], proration_billing_mode: 'prorated_immediately', on_payment_failure: 'prevent_change' };
      if (d.confirm !== true) {
        const r = (await call('PATCH', `/subscriptions/${sub.id}/preview`, body))?.update_summary?.result;
        return { due: r ? { action: r.action === 'credit' ? 'credit' : 'charge', amount: Math.abs(Number(r.amount)) || 0, currency: String(r.currency_code) } : null };
      }
      await call('PATCH', `/subscriptions/${sub.id}`, body);
      return { asked: true };
    }
    // What somebody who pays can always do, with payments on or off and in an organisation too.
    const sub = pick(subs.filter((x) => x.env === 'live')) ?? pick(subs);
    if (d.action === 'portal') {
      const last = sub ?? found.docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => (a.at < b.at ? 1 : -1))[0], ours = last && (await read(db, `paymentCustomers/${uid}`))?.[last.env];
      // Paddle's page shows everything under that customer. Open it only for the customer we made from this teacher's own
      // confirmed address, never for one that was typed in at the payment page.
      if (!last || !ours || last.customer !== ours) throw problem('failed-precondition', 'portal', 'We can’t open your payments from here. Use the link in Paddle’s receipt email.');
      const url = (await (await savedPaddle(last.env, deps))('POST', `/customers/${ours}/portal-sessions`, sub ? { subscription_ids: [sub.id] } : {}))?.urls?.general?.overview;
      const at = new URL(url);
      if (at.protocol !== 'https:' || !at.hostname.endsWith('.paddle.com')) throw new PaddleError(0, 'odd_link');
      return { url };
    }
    if (d.action === 'cancel' || d.action === 'keep') {
      if (!sub) throw problem('failed-precondition', 'none', 'You don’t have a plan to cancel.');
      const call = await savedPaddle(sub.env, deps);
      if (d.action === 'cancel') { if (!sub.ending) await call('POST', `/subscriptions/${sub.id}/cancel`, { effective_from: 'next_billing_period' }); }
      else if (sub.ending) await call('PATCH', `/subscriptions/${sub.id}`, { scheduled_change: null });
      return { asked: true };
    }
    throw problem('invalid-argument', 'invalid', 'Choose what to do with your plan.');
  } catch (error) {
    if (error instanceof HttpsError && error.details?.reason) throw error;
    note('A teacher’s plan request failed', error, { action: String(d.action).slice(0, 10) });
    // Paddle takes the difference at once when a plan goes up. If the card is refused the plan stays as it was.
    if (d.action === 'change' && error instanceof PaddleError && /payment/.test(error.code)) throw problem('failed-precondition', 'card', 'The payment didn’t go through, so your plan hasn’t changed. Check your card and try again.');
    throw problem('unavailable', 'paddle', d.action === 'change' && d.confirm ? 'We couldn’t reach Paddle just now, so we don’t know if your plan has changed. Reload this page in a minute to see.' : LATER);
  }
}

export const teacherPayments = onCall({ region: 'us-central1', secrets: [], maxInstances: 10, timeoutSeconds: 60 }, (req) => teacherPaymentsCall(getFirestore(), req.auth, req.data));
