// The settings for payments. The server's own copy is paymentSettings/main, which no browser can read; what teachers' pages
// need is copied to admin/payments when payments are on. Neither ever holds a key: keys are in Secret Manager.
import { ENVS } from './paddle.js';
import { EVERY, PAID_PLANS, pence } from './plans.js';

export const SETTINGS = 'paymentSettings/main';
export const PUBLIC = 'admin/payments';
const NONE = Object.freeze({ set: false, last4: '', at: null });
const place = (x = {}) => ({ api: { ...NONE, ...x.api }, webhook: { ...NONE, provenAt: null, ...x.webhook }, token: x.token ?? '', prices: x.prices ?? {}, known: x.known ?? {}, check: x.check ?? null });
/** Teacher with video is still “Coming soon” on the Pricing page, so it isn't on sale until a super admin says so. */
export const settingsOf = (d) => ({ on: d?.on === true, mode: ENVS.includes(d?.mode) ? d.mode : 'sandbox', sale: d?.sale ?? ['teacher', 'ai'], ...Object.fromEntries(ENVS.map((e) => [e, place(d?.[e])])) });
export const readSettings = async (db) => settingsOf((await db.doc(SETTINGS).get()).data());

/** What still has to be done before payments can be turned on, in the order the page shows it. */
export function missingFrom(s) {
  const p = s[s.mode], out = [];
  if (!p.api.set) out.push('api');
  if (!p.webhook.set) out.push('webhook');
  else if (!p.webhook.provenAt) out.push('proof');
  if (!p.token) out.push('token');
  if (!s.sale.length) out.push('sale');
  else if (s.sale.some((plan) => EVERY.some((e) => !p.prices[plan]?.[e]))) out.push('prices');
  if (!out.length && !p.check?.ok) out.push('check');
  return out;
}
/** What everyone signed in may read. With payments off, only that they are off. */
export const publicOf = (s) => (s.on
  ? { on: true, mode: s.mode, token: s[s.mode].token, plans: Object.fromEntries(PAID_PLANS.filter((p) => s.sale.includes(p)).map((p) => [p, Object.fromEntries(EVERY.map((e) => [e, pence(p, e)]))])) }
  : { on: false });

/** Change the settings and what teachers' pages see, together. change(settings) changes it in place, or throws. */
export const changeSettings = (db, change) => db.runTransaction(async (tx) => {
  const ref = db.doc(SETTINGS), s = settingsOf((await tx.get(ref)).data());
  await change(s);
  if (s.on && missingFrom(s).length) s.on = false; // never on with something missing, whatever changed
  tx.set(ref, { ...s, updatedAt: Date.now() });
  tx.set(db.doc(PUBLIC), { ...publicOf(s), updatedAt: Date.now() });
  return s;
});
