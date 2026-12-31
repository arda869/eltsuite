// What Paddle's events say about one subscription. Nothing here reads or writes anything, so the order of events, repeats
// and refunds are all checked in test/payments.test.mjs.
//
// A subscription's record (paymentSubscriptions/{sub_…}) keeps what each kind of event said last, with the time it
// happened (`occurred_at`), never when it arrived. Paddle can send events late, twice or in another order.
import { rankOf } from './plans.js';

export const HANDLED = Object.freeze([
  'subscription.created', 'subscription.activated', 'subscription.updated', 'subscription.past_due', 'subscription.paused', 'subscription.resumed', 'subscription.canceled',
  'transaction.completed', 'adjustment.created', 'adjustment.updated',
]);

/** Times as text that sorts, to Paddle's microseconds. '' when it isn't a time. */
export function when(iso) {
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(iso ?? '');
  return m ? `${m[1]}.${(m[2] ?? '').padEnd(9, '0')}` : '';
}
const ms = (iso) => { const t = Date.parse(iso ?? ''); return Number.isFinite(t) ? t : null; };
const EMPTY = { status: '', at: '', plan: '', every: '', paid: {}, back: {}, free: { given: 0 } };

/** The record after this event. `prices`: { pri_…: { plan, every } }, every price ever used. The same object: nothing new. */
export function afterEvent(before, event, prices) {
  const sub = { ...EMPTY, ...before }, at = when(event.occurred_at), d = event.data ?? {};
  if (!at) return sub;
  if (event.event_type.startsWith('subscription.')) return subscription(sub, d, at, prices);
  if (event.event_type === 'transaction.completed') return payment(sub, d, at, prices);
  return moneyBack(sub, d, at);
}

function subscription(sub, d, at, prices) {
  // An older event than the last, or anything after the end: a cancelled subscription never comes back.
  if (at < sub.at || (sub.status === 'canceled' && d.status !== 'canceled')) return sub;
  const items = Array.isArray(d.items) ? d.items : [];
  const known = items.map((i) => prices[i?.price?.id]).find(Boolean);
  const change = d.scheduled_change;
  return {
    ...sub, at, status: String(d.status ?? ''), customer: d.customer_id ?? sub.customer ?? null, currency: d.currency_code ?? sub.currency ?? null,
    // A price we don't know leaves the plan as it was, and Super Admin says so.
    ...(known ?? {}), unknownPrice: !known && d.status !== 'canceled',
    until: ms(d.current_billing_period?.ends_at) ?? ms(d.canceled_at) ?? sub.until ?? null,
    next: ms(d.next_billed_at),
    ending: change && change.action !== 'resume' ? ms(change.effective_at) : null,
  };
}

// Only payments for a month or a year of the plan are kept: they count towards the 13th month, and the last one is the
// one a refund can end. A change of plan part-way through is paid for on its own, and isn't another month.
function payment(sub, d, at, prices) {
  if (typeof d.id !== 'string' || sub.paid[d.id]) return sub;
  const price = (Array.isArray(d.items) ? d.items : []).filter((i) => Number(i?.quantity) > 0).map((i) => i.price).find((p) => p?.billing_cycle);
  const every = prices[price?.id]?.every ?? price?.billing_cycle?.interval;
  if (every !== 'month' && every !== 'year') return sub;
  const change = d.origin === 'subscription_update';
  if (change ? every !== 'year' : !['api', 'web', 'subscription_recurring'].includes(d.origin)) return sub;
  return { ...sub, paid: { ...sub.paid, [d.id]: { months: every === 'year' ? 12 : 1, at, ...(change ? { change } : {}) } } };
}
/** The payments for a month or a year, oldest first. A change of plan is one only when it goes from paying monthly to
 *  paying yearly, which starts a new year that day. Worked out here, so it doesn't matter which event came first. */
function months(sub) {
  const out = [];
  for (const p of Object.entries(sub.paid).map(([txn, x]) => ({ txn, ...x })).sort((a, b) => (a.at < b.at ? -1 : 1))) if (!p.change || out.at(-1)?.months === 1) out.push(p);
  return out;
}

const KIND = { refund: 'refund', chargeback: 'chargeback', chargeback_reverse: 'won' };
function moneyBack(sub, d, at) {
  const kind = KIND[d.action], id = d.id;
  if (!kind || typeof id !== 'string' || typeof d.transaction_id !== 'string') return sub;
  // Part of a payment back changes nothing. A chargeback is always the whole payment as far as the plan goes.
  if (kind === 'refund' && d.type !== 'full') return sub;
  if (sub.back[id] && at < sub.back[id].at) return sub;
  return { ...sub, back: { ...sub.back, [id]: { txn: d.transaction_id, kind, on: d.status === 'approved', at } } };
}

/** Has the whole of this payment gone back to the teacher? */
export function isBack(sub, txn) {
  const about = Object.values(sub.back).filter((b) => b.txn === txn && b.on), n = (kind) => about.filter((b) => b.kind === kind).length;
  return n('refund') > 0 || n('chargeback') > n('won');
}
export const isRefunded = (sub) => { const last = months(sub).at(-1); return !!last && isBack(sub, last.txn); };
const RUNNING = ['active', 'trialing', 'past_due'];
export const isRunning = (sub) => RUNNING.includes(sub.status);
/** The plan this subscription gives today, or ''. A late payment keeps the plan while Paddle tries again; a refund of the
 *  last payment ends it, until another payment goes through. */
export const planFrom = (sub) => (isRunning(sub) && !isRefunded(sub) ? sub.plan || '' : '');
/** How many free months are still to be added: one for every twelve paid. */
export function freeDue(sub) {
  const paid = months(sub).reduce((n, p) => n + (isBack(sub, p.txn) ? 0 : p.months), 0);
  return Math.max(0, Math.floor(paid / 12) - (sub.free?.given ?? 0));
}
/** What a person should look at, for Super Admin. [] when all is well. */
export function worthALook(sub, all = [sub]) {
  const out = [];
  if (sub.unknownPrice && isRunning(sub)) out.push('price');
  if (isRunning(sub) && isRefunded(sub)) out.push('refunded');
  if (isRunning(sub) && all.filter((s) => s.env === sub.env && isRunning(s)).length > 1) out.push('two');
  if (freeDue(sub) && isRunning(sub)) out.push('free');
  return out;
}

const best = (subs) => [...subs].sort((a, b) => rankOf(planFrom(b)) - rankOf(planFrom(a)) || Number(isRunning(b)) - Number(isRunning(a)) || (a.at < b.at ? 1 : -1))[0];
/** The best plan any of a teacher's subscriptions gives. */
export const paidPlanOf = (subs) => (subs.length ? planFrom(best(subs)) : '');
/** What the teacher's own page shows (payments/{uid}): no address, card or Paddle number. */
export function pageOf(subs) {
  const s = subs.length ? best(subs) : null;
  if (!s?.status) return null;
  return {
    env: s.env, plan: s.plan || '', every: s.every || '', status: isRunning(s) && isRefunded(s) ? 'refunded' : s.status, running: isRunning(s),
    currency: s.currency ?? null, until: s.until ?? null, next: s.next ?? null, ending: s.ending ?? null, free: s.free?.last ?? null,
  };
}
