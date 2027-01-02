// Payments: signatures, the order of events, refunds, the free month, and an account's plan. Paddle is played by
// test/fake-paddle.mjs, and nothing here uses the network. The whole way round, on a database: test/payments-access.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { planOf, spaceAfter as appSpaceAfter } from '../src/lib/plans.ts';
import { accountAfter, MONTH_PENCE, ownPlan, PAID_PLANS, PLAN_GB, pence, spaceAfter } from '../functions/payments/plans.js';
import { isRecent, isSigned, readHeader, TOLERANCE_MS } from '../functions/payments/signature.js';
import { afterEvent, freeDue, HANDLED, pageOf, paidPlanOf, planFrom, when, worthALook } from '../functions/payments/events.js';
import { monthLater } from '../functions/payments/free-month.js';
import { missingFrom, publicOf, settingsOf } from '../functions/payments/settings.js';
import { priceWrong } from '../functions/payments/admin.js';
import { PAYMENT_SECRETS } from '../functions/payments/paddle.js';
import { setupPaymentKeys, USERS } from '../scripts/setup-payment-keys.mjs';
import { EVENTS, fakePaddle, newState, PRICE } from './fake-paddle.mjs';

const KNOWN = Object.fromEntries(Object.entries(PRICE).flatMap(([plan, p]) => Object.entries(p).map(([every, id]) => [id, { plan, every }])));
const all = (events, from) => events.reduce((sub, e) => afterEvent(sub, e, KNOWN), from);
const shuffles = (list, n = 200) => Array.from({ length: n }, (_, k) => { const a = [...list]; let seed = k + 1; for (let i = a.length - 1; i > 0; i--) { seed = (seed * 48271) % 2147483647; const j = seed % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; });
function bought(plan = 'teacher', every = 'month') {
  const state = newState(), p = fakePaddle(state);
  state.transactions.txn_first = { id: 'txn_first', customer_id: 'ctm_1', custom_data: { checkout: 'x' }, items: [{ quantity: 1, price: state.prices[PRICE[plan][every]] }] };
  return { state, p, sub: p.pay('txn_first') };
}

test('the plans, prices and space are the ones the app shows', () => {
  for (const plan of PAID_PLANS) assert.equal(planOf(plan).price, '£' + MONTH_PENCE[plan] / 100);
  for (const [plan, gb] of Object.entries(PLAN_GB)) assert.equal(planOf(plan).gb, gb);
  for (const from of Object.keys(PLAN_GB)) for (const to of Object.keys(PLAN_GB)) for (const limitGb of [undefined, 0.5, 1, 10, 25, 50]) assert.equal(spaceAfter({ plan: from, limitGb }, to), appSpaceAfter({ plan: from, limitGb }, to), `${from} ${limitGb} to ${to}`);
  assert.equal(pence('ai', 'year'), 9600);
  assert.deepEqual([...HANDLED].sort(), [...EVENTS].sort());
});

test('a signature is good only for this body, this key and now', () => {
  const secret = 'pdl_ntfset_secret', raw = Buffer.from('{"a": 1}'), now = 1_800_000_000_000, ts = String(now / 1000);
  const sign = (body, key = secret, t = ts) => createHmac('sha256', key).update(`${t}:${body}`).digest('hex');
  const good = readHeader(`ts=${ts};h1=${sign('{"a": 1}')}`);
  assert.equal(isSigned(raw, good, secret), true);
  assert.equal(isSigned(Buffer.from('{"a":1}'), good, secret), false, 'the same words, laid out differently');
  assert.equal(isSigned(raw, good, 'another'), false); assert.equal(isSigned(raw, good, ''), false);
  assert.equal(isSigned(raw, { ...good, ts: String(now / 1000 + 1) }, secret), false, 'the time is signed too');
  assert.equal(isSigned(raw, readHeader(`ts=${ts};h1=${'0'.repeat(64)};h1=${sign('{"a": 1}')}`), secret), true, 'two signatures while a key is changed');
  for (const bad of [undefined, '', 'h1=' + 'a'.repeat(64), `ts=${ts}`, `ts=${ts};h1=zz`, `ts=now;h1=${'a'.repeat(64)}`, `ts=1;ts=${ts};h1=${'a'.repeat(64)}`, `ts=${ts}` + `;h1=${'a'.repeat(64)}`.repeat(6)]) assert.equal(readHeader(bad), null, String(bad).slice(0, 40));
  assert.equal(isRecent(ts, now + TOLERANCE_MS), true); assert.equal(isRecent(ts, now + TOLERANCE_MS + 1), false); assert.equal(isRecent(ts, now - TOLERANCE_MS - 1), false);
});

test('times sort to the microsecond', () => {
  assert.ok(when('2026-12-31T10:00:00.1Z') > when('2026-12-31T10:00:00.099999Z')); assert.ok(when('2026-12-31T10:00:01Z') > when('2026-12-31T10:00:00.999999Z'));
  assert.equal(when('yesterday'), ''); assert.equal(when(undefined), '');
});

test('events in any order, and twice, end the same way', () => {
  const stories = {
    'a late payment that then goes through': ({ p, sub }) => { p.renew(sub.id); p.renew(sub.id, false); p.renew(sub.id); return 'teacher'; },
    'a change of plan': ({ p, sub }) => { sub.items = [{ quantity: 1, price: { ...sub.items[0].price, id: PRICE.ai.month } }]; p.renew(sub.id); return 'ai'; },
    'cancelled and ended': ({ p, sub }) => { sub.scheduled_change = { action: 'cancel', effective_at: sub.next_billed_at }; p.renew(sub.id, false); p.end(sub.id); return ''; },
    'the last payment given back': ({ p, sub }) => { p.refund(p.renew(sub.id).id); return ''; },
    'an older payment given back': ({ p, sub }) => { p.renew(sub.id); p.refund('txn_first'); return 'teacher'; },
    'a chargeback that was lost by the teacher': ({ p }) => { p.refund('txn_first', { action: 'chargeback' }); p.refund('txn_first', { action: 'chargeback_reverse' }); return 'teacher'; },
  };
  for (const [name, story] of Object.entries(stories)) {
    const x = bought(), want = story(x), events = x.p.take(), straight = all(events);
    assert.equal(planFrom(straight), want, name);
    const tidy = (s) => ({ ...s, paid: Object.fromEntries(Object.entries(s.paid).sort()), back: Object.fromEntries(Object.entries(s.back).sort()) });
    for (const order of shuffles([...events, ...events.slice(0, 3)])) assert.deepEqual(tidy(all(order)), tidy(straight), name);
  }
});

test('what a late payment, a cancellation and a refund do', () => {
  const { p, sub } = bought('ai');
  let s = all(p.take()); assert.equal(planFrom(s), 'ai');
  p.renew(sub.id, false); s = all(p.take(), s); assert.equal(s.status, 'past_due'); assert.equal(planFrom(s), 'ai', 'Paddle is still trying: the plan stays');
  const paid = p.renew(sub.id); s = all(p.take(), s);
  p.refund(paid.id, { type: 'partial' }); s = all(p.take(), s); assert.equal(planFrom(s), 'ai', 'part of a payment back changes nothing');
  p.refund(paid.id, { approve: false }); s = all(p.take(), s); assert.equal(planFrom(s), 'ai', 'a refund Paddle turned down');
  p.refund(paid.id); s = all(p.take(), s); assert.equal(planFrom(s), ''); assert.deepEqual(worthALook(s), ['refunded'], 'it would be charged again: somebody should look');
  p.renew(sub.id); s = all(p.take(), s); assert.equal(planFrom(s), 'ai', 'a new payment starts it again');
  // Cancelled: everything stays until the end of what was paid for.
  sub.scheduled_change = { action: 'cancel', effective_at: sub.next_billed_at }; p.renew(sub.id); s = all(p.take(), s);
  assert.equal(planFrom(s), 'ai'); assert.equal(s.ending, Date.parse(sub.scheduled_change.effective_at));
  p.end(sub.id); s = all(p.take(), s); assert.equal(planFrom(s), ''); assert.equal(pageOf([{ ...s, env: 'live' }]).running, false);
  assert.equal(planFrom(all([{ event_id: 'evt_x', event_type: 'subscription.updated', occurred_at: '2099-01-01T00:00:00Z', data: { status: 'active', items: [] } }], s)), '', 'nothing brings an ended subscription back');
});

test('a price we don’t know never takes a plan away', () => {
  const { p, sub } = bought('ai'); let s = all(p.take());
  sub.items = [{ quantity: 1, price: { ...sub.items[0].price, id: 'pri_unknown' } }]; p.renew(sub.id); s = all(p.take(), s);
  assert.equal(planFrom(s), 'ai'); assert.deepEqual(worthALook(s), ['price']);
});

test('one free month for every twelve paid, monthly or yearly', () => {
  const { p, sub } = bought(); let s = all(p.take());
  for (let n = 2; n <= 11; n++) p.renew(sub.id);
  s = all(p.take(), s); assert.equal(freeDue(s), 0);
  const twelfth = p.renew(sub.id); s = all(p.take(), s); assert.equal(freeDue(s), 1);
  assert.equal(freeDue({ ...s, free: { given: 1 } }), 0);
  p.refund(twelfth.id); assert.equal(freeDue(all(p.take(), s)), 0, 'a month given back isn’t a paid month');
  const year = bought('teacher', 'year'); assert.equal(freeDue(all(year.p.take())), 1);
  // From monthly to yearly part-way: the year counts. From one yearly plan to another: only the first year does.
  const up = async (from, to) => { const x = bought(...from); x.state.customers = {}; await x.p.fetch(`https://sandbox-api.paddle.com/subscriptions/${x.sub.id}`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + 'pdl_sdbx_apikey_' + 'a'.repeat(26) + '_' + 'B'.repeat(22) + '_AbC' }, body: JSON.stringify({ items: [{ price_id: PRICE[to[0]][to[1]], quantity: 1 }], proration_billing_mode: 'prorated_immediately' }) }); return x.p.take(); };
  return Promise.all([up(['teacher', 'month'], ['teacher', 'year']), up(['teacher', 'year'], ['ai', 'year']), up(['teacher', 'month'], ['ai', 'month'])]).then(([a, b, c]) => {
    for (const order of shuffles(a, 30)) assert.equal(freeDue(all(order)), 1);
    for (const order of shuffles(b, 30)) assert.equal(freeDue(all(order)), 1);
    assert.equal(freeDue(all(c)), 0);
  });
});
test('a month later is the same day, or the month’s last', () => {
  assert.equal(monthLater('2027-01-31T09:30:00.000Z'), '2027-02-28T09:30:00.000Z'); assert.equal(monthLater('2027-12-31T23:59:59.000Z'), '2028-01-31T23:59:59.000Z'); assert.equal(monthLater('2028-01-30T00:00:00Z'), '2028-02-29T00:00:00.000Z');
});

const live = (a, change) => { const x = { ...a, ...change }; for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k]; return x; };
test('a payment lifts a teacher and never puts them below the plan chosen by hand', () => {
  // Free, pays for Teacher, stops: Free again, with the Free plan's space.
  let a = live({}, accountAfter({}, 'teacher')); assert.deepEqual(a, { plan: 'teacher', paidPlan: { plan: 'teacher', was: 'free', set: 'teacher' } });
  assert.equal(accountAfter(a, 'teacher'), null);
  a = live(a, accountAfter(a, '')); assert.deepEqual(a, { plan: 'free' });
  assert.equal(accountAfter(a, ''), null);
  // Space a super admin set by hand stays through all of it.
  a = live({ limitGb: 25 }, accountAfter({ limitGb: 25 }, 'teacher')); a = live(a, accountAfter(a, '')); assert.deepEqual(a, { plan: 'free', limitGb: 25 });
  // Given Teacher with video by hand, then pays for something smaller, then stops.
  a = live({ plan: 'video' }, accountAfter({ plan: 'video' }, 'teacher')); assert.equal(a.plan, 'video'); a = live(a, accountAfter(a, '')); assert.deepEqual(a, { plan: 'video' });
  // Pays, then a super admin gives them more, then they stop paying.
  a = live({}, accountAfter({}, 'teacher')); a.plan = 'ai'; a = live(a, accountAfter(a, 'teacher')); assert.equal(a.plan, 'ai'); a = live(a, accountAfter(a, '')); assert.equal(a.plan, 'ai');
  // An older School plan keeps its 50 GB.
  a = { plan: 'school', limitGb: 50 }; a = live(a, accountAfter(a, 'ai')); a = live(a, accountAfter(a, '')); assert.deepEqual(a, { plan: 'school', limitGb: 50 });
  // Whatever happens, never below what was chosen by hand.
  for (const hand of ['free', 'teacher', 'ai', 'video', 'school']) for (const one of ['', ...PAID_PLANS]) for (const two of ['', ...PAID_PLANS]) { let x = { plan: hand }; for (const paid of [one, two, '']) x = live(x, accountAfter(x, paid)); assert.equal(x.plan, hand, `${hand}: ${one}, ${two}`); }
});
test('an organisation’s teacher keeps the organisation’s plan, and what they pay for waits for them', () => {
  let a = live({}, accountAfter({}, 'ai')); a = { ...a, org: 'hill', plan: 'school', limitGb: 50 };
  assert.equal(accountAfter(a, 'ai'), null); assert.deepEqual(accountAfter(a, ''), { paidPlan: undefined });
  const joined = { org: 'hill', plan: 'school', limitGb: 50 }, change = accountAfter(joined, 'teacher'); assert.deepEqual(Object.keys(change), ['paidPlan']);
  const left = { org: null, ...ownPlan(live(joined, change)) }; assert.equal(left.plan, 'teacher'); assert.equal(live(left, accountAfter(left, '')).plan, 'free');
  assert.deepEqual(ownPlan({ org: 'hill', plan: 'school' }), { plan: 'free' }); assert.deepEqual(ownPlan(undefined), { plan: 'free' });
});
test('an account that is being deleted is left alone', () => { for (const a of [{ deleted: true }, { deletionRequested: true, paidPlan: { plan: 'ai' } }]) { assert.equal(accountAfter(a, 'ai'), null); assert.equal(accountAfter(a, ''), null); } });
test('the best of two subscriptions counts, and somebody is told', () => {
  const a = { ...all(bought('teacher').p.take()), env: 'live' }, b = { ...all(bought('ai').p.take()), env: 'live' };
  assert.equal(paidPlanOf([a, b]), 'ai'); assert.deepEqual(worthALook(a, [a, b]), ['two']); assert.equal(paidPlanOf([]), ''); assert.equal(pageOf([]), null);
});

test('payments can’t be on with anything missing, and off says nothing else', () => {
  const s = settingsOf(undefined); assert.equal(s.on, false); assert.equal(s.mode, 'sandbox'); assert.deepEqual(s.sale, ['teacher', 'ai']);
  assert.deepEqual(missingFrom(s), ['api', 'webhook', 'token', 'prices']); assert.deepEqual(publicOf(s), { on: false });
  const key = { set: true, last4: 'aaaa', at: 1 };
  Object.assign(s.sandbox, { api: key, webhook: { ...key, provenAt: null }, token: 't', prices: { teacher: PRICE.teacher, ai: { month: 'x' } } });
  assert.deepEqual(missingFrom(s), ['proof', 'prices']); s.sandbox.prices.ai = PRICE.ai; s.sandbox.webhook.provenAt = 5; assert.deepEqual(missingFrom(s), ['check']);
  s.sandbox.check = { ok: false }; assert.deepEqual(missingFrom(s), ['check']); s.sandbox.check = { ok: true }; assert.deepEqual(missingFrom(s), []);
  s.on = true; const seen = publicOf(s); assert.deepEqual(seen.plans, { teacher: { month: 500, year: 6000 }, ai: { month: 800, year: 9600 } }); assert.doesNotMatch(JSON.stringify(seen), /last4|pri_|api/);
  s.mode = 'live'; assert.ok(missingFrom(s).length, 'live has its own keys');
});
test('a price in Paddle has to be the one on the Pricing page', () => {
  const p = newState().prices[PRICE.ai.year]; assert.equal(priceWrong(p, 'ai', 'year'), '');
  for (const [change, says] of [[{ status: 'archived' }, /archived/], [{ billing_cycle: null }, /every year/], [{ billing_cycle: { interval: 'month', frequency: 1 } }, /every year/], [{ billing_cycle: { interval: 'year', frequency: 2 } }, /every year/], [{ unit_price: { amount: '9500', currency_code: 'GBP' } }, /£96/], [{ unit_price: { amount: '9600', currency_code: 'USD' } }, /pounds/], [{ tax_mode: 'external' }, /include tax/], [{ tax_mode: 'account_setting' }, /include tax/], [{ trial_period: { interval: 'day', frequency: 7 } }, /trial/]]) assert.match(priceWrong({ ...p, ...change }, 'ai', 'year'), says);
});

test('the deploy makes four empty slots, and only the functions that need a key can read it', async () => {
  const secrets = {}, calls = [], request = async (url, method = 'GET', data, allow) => {
    const path = new URL(url).pathname; calls.push(url);
    if (path.includes('/functions/')) return { serviceConfig: { serviceAccountEmail: `${path.split('/').pop().toLowerCase()}@lesson-lit.iam.gserviceaccount.com` } };
    if (path.endsWith('/secrets')) { const id = new URL(url).searchParams.get('secretId'); assert.equal('payload' in data, false); if (secrets[id]) { assert.ok(allow); return null; } secrets[id] = { bindings: [] }; return { name: id }; }
    const id = /secrets\/(\w+):/.exec(path)[1]; if (path.endsWith(':setIamPolicy')) secrets[id] = structuredClone(data.policy); return structuredClone(secrets[id]);
  };
  await setupPaymentKeys({ request, log: () => {} });
  assert.deepEqual(Object.keys(secrets).sort(), Object.values(PAYMENT_SECRETS).flatMap((x) => Object.values(x)).sort());
  const readers = (id) => secrets[id].bindings.find((b) => b.role.endsWith('secretAccessor')).members.map((m) => m.split(/[:@]/)[1]).sort();
  assert.deepEqual(readers(PAYMENT_SECRETS.live.webhook), Object.keys(USERS.webhook).map((x) => x.toLowerCase()).sort()); assert.ok(!readers(PAYMENT_SECRETS.live.webhook).includes('teacherpayments'));
  assert.equal(calls.some((u) => /versions|:access|addVersion/.test(u)), false, 'no key is ever touched');
  const before = JSON.stringify(secrets); await setupPaymentKeys({ request, log: () => {} }); assert.equal(JSON.stringify(secrets), before, 'a second run changes nothing');
});

test('nothing about paying can reach the iPhone app', () => {
  const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), plan = read('src/components/MyPlan.tsx');
  assert.match(plan, /!waiting && !inApp\(\) && <Suspense fallback=\{null\}><PlanPayments /);
  assert.equal(plan.split('<PlanPayments').length, 2); assert.doesNotMatch(plan, /import PlanPayments/);
});
test('no real key is written down, and no key or event is logged', () => {
  for (const f of ['admin', 'teacher', 'webhook', 'apply', 'events', 'free-month', 'paddle', 'settings', 'end']) {
    const code = readFileSync(new URL(`../functions/payments/${f}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(code, /pdl_(live|sdbx)_apikey_[a-z0-9]{26}|pdl_ntfset_[a-z0-9]{26}/); assert.doesNotMatch(code, /console\.(log|error|warn)\((?!what, JSON)/, f);
  }
});
