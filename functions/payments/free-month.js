// “After 12 paid months, your 13th month is free. We add it automatically.” (the Pricing page). A year paid at once is
// twelve paid months. It is added by moving the next payment one month later in Paddle, with nothing charged; Paddle then
// tells the webhook the new date. Doing this twice moves nothing twice: the new date is written down before Paddle is asked.
import { freeDue } from './events.js';
import { PaddleError, savedPaddle } from './paddle.js';

/** The same day a month later, or that month's last day. */
export function monthLater(iso) {
  const d = new Date(iso), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString();
}
const canHave = (sub) => sub && freeDue(sub) > 0 && sub.status === 'active' && !sub.ending;

/** true: added now. false: none is due, or it has to wait. It throws when Paddle can't do it now, so it is tried again. */
export async function addFreeMonth(db, id, deps = {}) {
  const ref = db.doc(`paymentSubscriptions/${id}`), before = (await ref.get()).data();
  if (!canHave(before)) return false;
  const call = await savedPaddle(before.env, deps), now = await call('GET', `/subscriptions/${id}`);
  if (now.status !== 'active' || now.scheduled_change) return false;
  // Just after a payment Paddle may still show the old date. Wait for the new one.
  if (!(Date.parse(now.next_billed_at) > Date.now() + 36e5)) throw new PaddleError(409, 'next_payment_not_moved_yet');
  const to = await db.runTransaction(async (tx) => {
    const sub = (await tx.get(ref)).data();
    if (!canHave(sub)) return null;
    // A date from an earlier try that didn't finish, unless a payment has moved past it since.
    if (sub.free.to && Date.parse(sub.free.to) >= Date.parse(now.next_billed_at)) return sub.free.to;
    const date = monthLater(now.next_billed_at);
    tx.update(ref, { 'free.to': date });
    return date;
  });
  if (!to) return false;
  if (Date.parse(now.next_billed_at) < Date.parse(to)) await call('PATCH', `/subscriptions/${id}`, { next_billed_at: to, proration_billing_mode: 'do_not_bill' });
  return db.runTransaction(async (tx) => {
    const sub = (await tx.get(ref)).data();
    if (sub?.free?.to !== to) return false; // another try has finished it
    const free = { given: (sub.free.given ?? 0) + 1, to: null, last: Date.parse(to) };
    const look = (sub.look ?? []).filter((x) => x !== 'free' || freeDue({ ...sub, free }) > 0);
    tx.update(ref, { free, look, needsLook: look.length > 0 });
    return true;
  });
}
