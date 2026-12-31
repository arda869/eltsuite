// Payments on a real database, in the emulator only: who may read and write what, the keys, the switch, buying, Paddle's
// signed events, forged and repeated ones, a change of plan, cancelling, a refund, the free month and deleting an account.
// Paddle is played by test/fake-paddle.mjs. Nothing here reaches Paddle, Secret Manager or a live project.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { adminPaymentsCall } from '../functions/payments/admin.js';
import { teacherPaymentsCall } from '../functions/payments/teacher.js';
import { receive } from '../functions/payments/webhook.js';
import { endPayments } from '../functions/payments/end.js';
import { PAYMENT_SECRETS } from '../functions/payments/paddle.js';
import { fakePaddle, KEYS, newState, PRICE } from './fake-paddle.mjs';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required.');
const projectId = process.env.PAYMENTS_TEST_PROJECT || 'demo-payments';
process.env.GCLOUD_PROJECT = projectId;
const need = createRequire(new URL('../functions/package.json', import.meta.url)), { initializeApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const db = getFirestore(initializeApp({ projectId })), read = async (path) => (await db.doc(path).get()).data();
const logged = [], realError = console.error; console.error = (...a) => logged.push(a.join(' '));

const store = {}, state = newState('live', `https://us-central1-${projectId}.cloudfunctions.net/paddleWebhook?for=live`), p = fakePaddle(state);
const deps = {
  fetchImpl: p.fetch, readSecret: async (n) => { if (!store[n]) throw Object.assign(Error('none'), { code: 'failed-precondition' }); return store[n]; },
  storeSecret: async (n, v) => { store[n] = v; return { version: '1' }; }, destroySecret: async (n) => { delete store[n]; }, secretMetadata: async (n) => ({ stored: !!store[n], status: 'not_checked', version: '1' }),
};
const who = (uid, email = uid + '@example.com', token = {}) => ({ uid, token: { email, email_verified: true, ...token } });
const boss = who('boss'), ana = who('ana'), ben = who('ben');
const admin = (d, as = boss) => adminPaymentsCall(db, as, d, deps), ask = (d, as = ana) => teacherPaymentsCall(db, as, d, deps);
const refuses = async (run, reason) => { await assert.rejects(run, (e) => { assert.equal(e.details?.reason ?? e.code, reason, e.message); assert.doesNotMatch(e.message, /pdl_\w+_\w{26}|example\.com/); return true; }); };
const post = (event, { secret = KEYS.live.webhook, at = Date.now(), as = 'live', body = JSON.stringify(event) } = {}) => { const ts = Math.floor(at / 1000), raw = Buffer.from(body); return receive(db, { env: as, raw, header: `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:`).update(raw).digest('hex')}` }, deps); };
const deliver = async (change = (x) => x) => { for (let more = p.take(); more.length; more = p.take()) for (const e of change(more)) assert.equal(await post(e), 200, e.event_type); };
const buy = async (plan, every = 'month', as = ana) => { const { transaction } = await ask({ action: 'checkout', plan, every }, as); return p.pay(transaction); };

try {
  await env.clearFirestore();
  await db.doc('superAdmins/boss@example.com').set({ name: 'Boss' });
  for (const uid of ['ana', 'ben', 'cara', 'boss']) await db.doc(`users/${uid}`).set({ role: 'teacher', email: uid + '@example.com' });
  await db.doc('users/mia').set({ role: 'learner' });

  // Only super admins, as themselves.
  for (const as of [null, ana, who('boss', 'boss@example.com', { email_verified: false }), who('boss', 'boss@example.com', { proxyBy: 'x' })]) await assert.rejects(admin({ action: 'status' }, as));
  let s = await admin({ action: 'status' }); assert.equal(s.on, false); assert.equal(s.mode, 'sandbox'); assert.deepEqual(s.missing, ['api', 'webhook', 'token', 'prices']);
  await refuses(() => admin({ action: 'on', on: true }), 'missing'); await refuses(() => ask({ action: 'checkout', plan: 'teacher', every: 'month' }), 'off');
  // The wrong kind of key is caught, and nothing is kept.
  await refuses(() => admin({ action: 'key', kind: 'api', key: KEYS.live.api }), 'invalid');
  s = await admin({ action: 'mode', mode: 'live' }); assert.equal(s.link, `https://us-central1-${projectId}.cloudfunctions.net/paddleWebhook?for=live`);
  for (const [kind, key] of [['api', KEYS.sandbox.api], ['api', KEYS.live.webhook], ['api', KEYS.live.api.slice(0, 30)], ['webhook', KEYS.live.api], ['token', KEYS.live.api], ['token', KEYS.sandbox.token]]) await refuses(() => admin({ action: 'key', kind, key }), 'invalid');
  await refuses(() => admin({ action: 'key', kind: 'api', key: '' }), 'empty'); await refuses(() => admin({ action: 'key', kind: 'api', key: KEYS.live.api.replace('GG', 'HH') }), 'refused');
  state.down = true; await refuses(() => admin({ action: 'key', kind: 'api', key: KEYS.live.api }), 'unreachable'); state.down = false; assert.deepEqual(store, {});
  // An event before the webhook's key is saved is turned away.
  assert.equal(await post({ event_id: 'evt_early0' }), 401);
  await admin({ action: 'key', kind: 'api', key: ` ${KEYS.live.api}\n` }); await admin({ action: 'key', kind: 'webhook', key: KEYS.live.webhook }); s = await admin({ action: 'key', kind: 'token', key: KEYS.live.token });
  assert.deepEqual(store, { [PAYMENT_SECRETS.live.api]: KEYS.live.api, [PAYMENT_SECRETS.live.webhook]: KEYS.live.webhook });
  await refuses(() => admin({ action: 'price', plan: 'teacher', every: 'month', price: 'pro_' + 'a'.repeat(26) }), 'invalid');
  for (const plan of ['teacher', 'ai']) for (const every of ['month', 'year']) s = await admin({ action: 'price', plan, every, price: PRICE[plan][every] });
  assert.deepEqual(s.missing, ['proof']);
  // Forged, old, future, changed and misdirected messages prove nothing.
  const test = { event_id: 'ntfsimevt_' + 'a'.repeat(26), event_type: 'subscription.created', occurred_at: new Date().toISOString(), data: { id: 'sub_' + 'z'.repeat(26), status: 'active', items: [] } };
  for (const how of [{ secret: 'pdl_ntfset_wrong' }, { at: Date.now() - 60000 }, { at: Date.now() + 60000 }, { as: 'sandbox' }]) assert.equal(await post(test, how), 401);
  assert.equal(await receive(db, { env: 'live', raw: Buffer.from('{}'), header: undefined }, deps), 401); assert.equal(await post(test, { as: 'other' }), 400);
  assert.equal((await admin({ action: 'status' })).webhook.provenAt, null);
  assert.equal(await post(test), 200); assert.equal(await post(null, { body: 'not json' }), 400);
  s = await admin({ action: 'status' }); assert.ok(s.webhook.provenAt); assert.deepEqual(s.missing, ['check']); assert.equal(await read(`paymentSubscriptions/${test.data.id}`), undefined, 'a simulation changes nothing');

  // The check, and the switch that asks Paddle again itself.
  state.prices[PRICE.ai.year].unit_price.amount = '9500'; state.destinations[0].subscribed_events.pop();
  s = await admin({ action: 'check' }); assert.equal(s.check.ok, false); assert.deepEqual(s.check.lines.filter((l) => !l.ok).map((l) => l.id), ['ai-year', 'webhook']); assert.doesNotMatch(JSON.stringify(s), /pdl_/);
  await refuses(() => admin({ action: 'on', on: true }), 'missing');
  state.prices[PRICE.ai.year].unit_price.amount = '9600'; state.destinations[0].subscribed_events.push({ name: 'adjustment.updated' }); assert.equal((await admin({ action: 'check' })).check.ok, true);
  state.defaultUrl = null; await refuses(() => admin({ action: 'on', on: true }), 'check'); state.defaultUrl = 'https://eltsuite.com/settings'; await admin({ action: 'check' });
  assert.deepEqual(Object.keys(await read('admin/payments')).sort(), ['on', 'updatedAt']);
  s = await admin({ action: 'on', on: true }); assert.equal(s.on, true); assert.deepEqual((await read('admin/payments')).plans.teacher, { month: 500, year: 6000 });
  for (const d of [{ action: 'mode', mode: 'sandbox' }, { action: 'remove', kind: 'api' }, { action: 'price', plan: 'ai', every: 'month', price: '' }, { action: 'sale', plan: 'ai', on: false }, { action: 'key', kind: 'webhook', key: KEYS.live.webhook }, { action: 'key', kind: 'token', key: KEYS.live.token }]) await refuses(() => admin(d), 'on');
  s = await admin({ action: 'key', kind: 'api', key: KEYS.live.api }); assert.equal(s.on, true, 'the API key can be changed while payments are on');
  // No key is anywhere in the database.
  for (const c of await db.listCollections()) for (const d of (await c.get()).docs) assert.doesNotMatch(JSON.stringify(d.data()), /pdl_/, d.ref.path);

  // Who can buy.
  await refuses(() => ask({ action: 'checkout', plan: 'teacher', every: 'month' }, who('mia')), 'teacher'); await refuses(() => ask({ action: 'checkout', plan: 'teacher', every: 'month' }, who('ana', 'ana@example.com', { proxyBy: 'boss' })), 'proxy');
  await refuses(() => ask({ action: 'checkout', plan: 'teacher', every: 'month' }, who('ana', 'ana@example.com', { email_verified: false })), 'email'); await refuses(() => ask({ action: 'checkout', plan: 'video', every: 'month' }), 'off'); await refuses(() => ask({ action: 'checkout', plan: 'free', every: 'month' }), 'invalid');
  await db.doc('accounts/cara').set({ org: 'hill', plan: 'school', limitGb: 50 }); await refuses(() => ask({ action: 'checkout', plan: 'teacher', every: 'month' }, who('cara')), 'org');
  // Asking changes nothing; only Paddle's event does.
  const { transaction } = await ask({ action: 'checkout', plan: 'teacher', every: 'month' }); assert.equal(await read('accounts/ana'), undefined);
  const sub = p.pay(transaction); const first = p.take();
  assert.equal(await post(first[0], { secret: 'pdl_ntfset_wrong' }), 401); assert.equal(await read('accounts/ana'), undefined, 'a forged event gives nobody a plan');
  // Late, twice and backwards.
  for (const e of [...first].reverse()) assert.equal(await post(e), 200); for (const e of first) assert.equal(await post(e), 200);
  assert.deepEqual(await read('accounts/ana'), { plan: 'teacher', paidPlan: { plan: 'teacher', was: 'free', set: 'teacher' } });
  const page = await read('payments/ana'); assert.equal(page.status, 'active'); assert.equal(page.next, Date.parse(sub.next_billed_at)); assert.doesNotMatch(JSON.stringify(page), /ctm_|sub_|txn_|@/);
  assert.equal(Object.keys((await read(`paymentSubscriptions/${sub.id}`)).paid).length, 1);
  await refuses(() => ask({ action: 'checkout', plan: 'ai', every: 'month' }), 'have');
  // The mark on a payment is what says whose it is. One made up in a browser is nobody's.
  const odd = { event_id: 'evt_' + 'q'.repeat(26), event_type: 'subscription.created', occurred_at: new Date().toISOString(), data: { ...sub, id: 'sub_' + 'q'.repeat(26), custom_data: { checkout: crypto.randomUUID(), uid: 'ben' } } };
  assert.equal(await post(odd), 200); assert.equal(await read('accounts/ben'), undefined); assert.equal(await read('payments/ben'), undefined); assert.equal((await admin({ action: 'status' })).look.length, 0);

  // Rules.
  const as = (a) => env.authenticatedContext(a.uid, a.token).firestore(), A = as(ana), B = as(ben), S = as(boss), M = as(who('mia')), out = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(A, 'payments', 'ana'))); await assertSucceeds(getDoc(doc(S, 'payments', 'ana'))); for (const x of [B, M, out]) await assertFails(getDoc(doc(x, 'payments', 'ana'))); await assertFails(getDocs(collection(A, 'payments')));
  await assertSucceeds(getDoc(doc(A, 'admin', 'payments'))); await assertFails(getDoc(doc(out, 'admin', 'payments')));
  for (const x of [A, B, S, M, out]) {
    await assertFails(setDoc(doc(x, 'payments', 'ana'), { plan: 'video', running: true })); await assertFails(updateDoc(doc(x, 'payments', 'ana'), { plan: 'video' })); await assertFails(deleteDoc(doc(x, 'payments', 'ana')));
    await assertFails(setDoc(doc(x, 'admin', 'payments'), { on: true })); await assertFails(updateDoc(doc(x, 'admin', 'payments'), { token: 'live_other' })); await assertFails(deleteDoc(doc(x, 'admin', 'payments')));
    for (const [c, id] of [['paymentSettings', 'main'], ['paymentSubscriptions', sub.id], ['paymentEvents', first[0].event_id], ['paymentCheckouts', 'x'], ['paymentCustomers', 'ana'], ['paymentAudit', 'x']]) { await assertFails(getDoc(doc(x, c, id))); await assertFails(setDoc(doc(x, c, id), { uid: 'ana', on: true })); }
  }
  for (const x of [A, B]) for (const change of [{ plan: 'video' }, { paidPlan: { plan: 'video', was: 'video', set: 'video' } }, { limitGb: 500 }]) { await assertFails(setDoc(doc(x, 'accounts', x === A ? 'ana' : 'ben'), change, { merge: true })); await assertFails(updateDoc(doc(x, 'accounts', 'ana'), change)); }
  await assertSucceeds(setDoc(doc(S, 'admin', 'gif'), { giphyKey: 'public' }, { merge: true }));

  // Change: the price first, then the change, and only the event changes the plan. A card that is refused changes nothing.
  assert.deepEqual((await ask({ action: 'change', plan: 'ai', every: 'month' })).due, { action: 'charge', amount: 300, currency: 'GBP' }); assert.equal(state.subscriptions[sub.id].items[0].price.id, PRICE.teacher.month);
  state.cardRefused = true; await refuses(() => ask({ action: 'change', plan: 'ai', every: 'month', confirm: true }), 'card'); state.cardRefused = false;
  await refuses(() => ask({ action: 'change', plan: 'teacher', every: 'month' }), 'same');
  await ask({ action: 'change', plan: 'ai', every: 'month', confirm: true }); assert.equal((await read('accounts/ana')).plan, 'teacher'); await deliver(); assert.equal((await read('accounts/ana')).plan, 'ai');
  // Paddle's own page opens only for the customer made from this teacher's confirmed address.
  assert.match((await ask({ action: 'portal' })).url, /^https:\/\/customer-portal\.paddle\.com\//); await refuses(() => ask({ action: 'portal' }, ben), 'portal');
  const customer = (await read(`paymentSubscriptions/${sub.id}`)).customer; await db.doc(`paymentSubscriptions/${sub.id}`).update({ customer: 'ctm_somebodyelse' }); await refuses(() => ask({ action: 'portal' }), 'portal'); await db.doc(`paymentSubscriptions/${sub.id}`).update({ customer });
  // Cancel, change your mind, and cancel again. A late payment keeps the plan.
  await ask({ action: 'cancel' }); await deliver(); assert.equal((await read('payments/ana')).ending, Date.parse(sub.next_billed_at)); assert.equal((await read('accounts/ana')).plan, 'ai'); await refuses(() => ask({ action: 'change', plan: 'teacher', every: 'month' }), 'ending');
  await ask({ action: 'keep' }); await deliver(); assert.equal((await read('payments/ana')).ending, null);
  p.renew(sub.id, false); await deliver(); assert.equal((await read('payments/ana')).status, 'past_due'); assert.equal((await read('accounts/ana')).plan, 'ai'); await refuses(() => ask({ action: 'change', plan: 'teacher', every: 'month' }), 'late'); p.renew(sub.id); await deliver();
  // Payments off: nobody new, and those who pay can still see and stop their payments.
  await admin({ action: 'on', on: false }); assert.deepEqual(Object.keys(await read('admin/payments')).sort(), ['on', 'updatedAt']); await refuses(() => ask({ action: 'checkout', plan: 'teacher', every: 'month' }, ben), 'off'); await refuses(() => ask({ action: 'change', plan: 'teacher', every: 'month' }), 'off');
  p.renew(sub.id); await deliver(); assert.equal((await read('accounts/ana')).plan, 'ai', 'events still count'); await ask({ action: 'cancel' }); await deliver(); p.end(sub.id); await deliver((x) => [...x, ...x]);
  assert.deepEqual(await read('accounts/ana'), { plan: 'free', limitGb: 10 }, 'Free again, with the space they had'); assert.equal((await read('payments/ana')).running, false);
  await admin({ action: 'check' }); await admin({ action: 'on', on: true });

  // A plan given by hand is never lowered, and a plan it already covers can't be bought.
  await db.doc('accounts/ben').set({ plan: 'teacher' }); await refuses(() => ask({ action: 'checkout', plan: 'teacher', every: 'month' }, ben), 'have');
  const b = await buy('ai', 'year', ben); await deliver(); assert.equal((await read('accounts/ben')).plan, 'ai');
  // A year paid is twelve months: the thirteenth is free, once, whatever is sent again.
  const next = (await read('payments/ben')).free, start = new Date(Date.parse(b.current_billing_period.starts_at)); start.setUTCMonth(start.getUTCMonth() + 13);
  assert.ok(Math.abs(next - start.getTime()) < 4 * 864e5, new Date(next).toISOString()); assert.equal((await read('payments/ben')).next, next); assert.equal((await read(`paymentSubscriptions/${b.id}`)).free.given, 1); assert.equal(state.calls.filter((c) => c === `PATCH /subscriptions/${b.id}`).length, 1);
  // The whole payment back: the plan by hand is what is left, and Super Admin says to cancel it in Paddle.
  p.refund(Object.keys((await read(`paymentSubscriptions/${b.id}`)).paid)[0]); await deliver(); assert.equal((await read('accounts/ben')).plan, 'teacher'); assert.deepEqual((await admin({ action: 'status' })).look, [{ id: b.id, uid: 'ben', what: ['refunded'] }]);

  // Paddle can't be reached when the free month is due: the event is done, Paddle sends it again, and it is added once.
  await db.doc('accounts/ana').delete(); const y = await buy('teacher', 'year'), events = p.take(); state.down = true;
  assert.equal(await post(events[0]), 200); assert.equal(await post(events[1]), 200); assert.equal(await post(events[2]), 503); assert.equal((await read('accounts/ana')).plan, 'teacher', 'the plan doesn’t wait for the free month'); assert.deepEqual((await admin({ action: 'status' })).look.map((x) => x.what.join()).sort(), ['free', 'refunded']);
  state.down = false; assert.deepEqual(await Promise.all([post(events[2]), post(events[2])]), [200, 200]); await deliver(); assert.equal((await read(`paymentSubscriptions/${y.id}`)).free.given, 1); assert.equal(await post(events[2]), 200); assert.equal((await read(`paymentSubscriptions/${y.id}`)).free.given, 1); assert.equal((await admin({ action: 'status' })).look.length, 1);

  // Deleting an account stops its payments first. If Paddle can't, the job has to try again.
  state.down = true; await assert.rejects(endPayments(db, 'ana', deps)); assert.ok(await read('payments/ana')); state.down = false;
  await db.doc('accounts/ana').set({ suspended: true, deletionRequested: true }, { merge: true }); await endPayments(db, 'ana', deps); await deliver();
  assert.equal(state.subscriptions[y.id].status, 'canceled'); for (const path of ['payments/ana', 'paymentCustomers/ana']) assert.equal(await read(path), undefined, path); assert.equal((await db.collection('paymentSubscriptions').where('uid', '==', 'ana').get()).size, 0); assert.equal((await db.collection('paymentCheckouts').where('uid', '==', 'ana').get()).size, 0);
  assert.equal((await read('accounts/ana')).plan, 'teacher', 'the account being deleted is left alone');

  // The sandbox is pretend money: only a super admin can use it, and its events are signed with its own key.
  await admin({ action: 'on', on: false }); await admin({ action: 'mode', mode: 'sandbox' }); await db.doc('paymentSettings/main').update({ on: true, sandbox: (await read('paymentSettings/main')).live }); await refuses(() => ask({ action: 'checkout', plan: 'ai', every: 'month' }, who('cara2')), 'teacher'); await db.doc('users/dan').set({ role: 'teacher' }); await refuses(() => ask({ action: 'checkout', plan: 'ai', every: 'month' }, who('dan')), 'off');

  for (const line of logged) assert.doesNotMatch(line, /pdl_\w+_\w{26}|example\.com|Words from Paddle/, 'nothing private is logged');
  console.log('Payments: keys, the switch, buying, signed events, forged and repeated ones, changes, cancelling, refunds, the free month, deletion and rules all hold.');
} catch (e) { console.log(logged.join('\n')); throw e; } finally { console.error = realError; await env.cleanup(); }
process.exit(0);
