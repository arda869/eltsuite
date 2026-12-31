// One event from Paddle, once its signature has been checked (webhook.js): the subscription's record, the teacher's plan,
// their own page and the note that this event is done, all in one write. The only place a payment changes a plan.
import { FieldValue } from 'firebase-admin/firestore';
import { afterEvent, pageOf, paidPlanOf, worthALook } from './events.js';
import { accountAfter } from './plans.js';

export const applyEvent = (db, env, event, id, prices) => db.runTransaction(async (tx) => {
  const seen = db.doc(`paymentEvents/${event.event_id}`), ref = db.doc(`paymentSubscriptions/${id}`);
  const [done, found] = await Promise.all([tx.get(seen), tx.get(ref)]);
  if (done.exists || (found.exists && found.get('env') !== env)) return;
  const sub = { ...afterEvent(found.data(), event, prices), env };
  const mark = event.data.custom_data?.checkout;
  if (!sub.uid && typeof mark === 'string' && /^[0-9a-f-]{36}$/.test(mark)) {
    const checkout = (await tx.get(db.doc(`paymentCheckouts/${mark}`))).data();
    if (checkout?.env === env) sub.uid = checkout.uid;
  }
  const put = (r, s, all) => { const look = worthALook(s, all); tx.set(r, { ...s, look, needsLook: look.length > 0 }); };
  const record = { type: event.event_type, at: event.occurred_at, subscription: id, env, got: Date.now() };
  // Not one of ours, or not known yet: kept by its number alone, until an event says whose it is.
  if (!sub.uid) { put(ref, sub, [sub]); tx.set(seen, record); return; }
  const accountRef = db.doc(`accounts/${sub.uid}`);
  const [others, account] = await Promise.all([tx.get(db.collection('paymentSubscriptions').where('uid', '==', sub.uid)), tx.get(accountRef)]);
  const rest = others.docs.filter((x) => x.id !== id), all = [sub, ...rest.map((x) => x.data())];
  put(ref, sub, all);
  for (const x of rest) if (JSON.stringify(worthALook(x.data(), all)) !== JSON.stringify(x.get('look') ?? [])) put(x.ref, x.data(), all);
  const next = accountAfter(account.data(), paidPlanOf(all));
  if (next) tx.set(accountRef, Object.fromEntries(Object.entries(next).map(([k, v]) => [k, v ?? FieldValue.delete()])), { merge: true });
  const page = pageOf(all);
  if (page && !account.get('deleted') && !account.get('deletionRequested')) tx.set(db.doc(`payments/${sub.uid}`), { ...page, updatedAt: Date.now() });
  tx.set(seen, record);
});
