// When an account is deleted nobody may be charged again. Each running subscription stops today, and what is left says no
// more than that a payment was made (Paddle keeps the invoices). It throws if Paddle can't stop one, so the deletion job
// tries again (functions/accounts/service.js).
import { FieldValue } from 'firebase-admin/firestore';
import { savedPaddle } from './paddle.js';

export async function endPayments(db, uid, deps = {}) {
  for (const x of (await db.collection('paymentSubscriptions').where('uid', '==', uid).get()).docs) {
    if (x.get('status') && x.get('status') !== 'canceled') {
      const call = await savedPaddle(x.get('env'), deps);
      try { await call('POST', `/subscriptions/${x.id}/cancel`, { effective_from: 'immediately' }); }
      catch (error) { if ((await call('GET', `/subscriptions/${x.id}`)).status !== 'canceled') throw error; }
    }
    await x.ref.update({ uid: FieldValue.delete(), customer: FieldValue.delete(), needsLook: false, look: [], endedWithAccount: true });
  }
  for (const c of (await db.collection('paymentCheckouts').where('uid', '==', uid).get()).docs) await c.ref.delete();
  await db.doc(`paymentCustomers/${uid}`).delete();
  await db.doc(`payments/${uid}`).delete();
}
