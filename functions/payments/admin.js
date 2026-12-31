// Super Admin → Payments. Keys go in and never come out: this answers with whether one is saved, its last four characters
// and when. Everything is off until a super admin turns it on, and it can't be turned on while something is missing.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { isGenerationAdmin } from '../ai/allowance.js';
import { destroySecret, secretMetadata, secretProject, storeSecret } from '../secrets/secret-manager.js';
import { HANDLED } from './events.js';
import { addFreeMonth } from './free-month.js';
import { EVERY, PAID_PLANS, pence } from './plans.js';
import { ENVS, note, paddle, PAYMENT_SECRETS, problem, savedPaddle } from './paddle.js';
import { changeSettings, missingFrom, readSettings } from './settings.js';

const TAG = { sandbox: 'sdbx', live: 'live' }, PLACE = { sandbox: 'sandbox', live: 'live' };
export const webhookLink = (env) => `https://us-central1-${secretProject()}.cloudfunctions.net/paddleWebhook?for=${env}`;
const invalid = (words) => problem('invalid-argument', 'invalid', words);
const whileOn = () => problem('failed-precondition', 'on', 'Turn payments off first. Teachers who already pay keep their plan.');
const other = (env) => (env === 'live' ? 'sandbox' : 'live');

function typed(value, name) {
  const v = typeof value === 'string' && value.length < 2000 ? value.trim() : '';
  if (!v) throw problem('invalid-argument', 'empty', `Paste the ${name} first.`);
  return v;
}
// Each kind of key says which it is and where it is from, so the wrong one is caught before it is saved.
function apiKey(value, env) {
  const key = typed(value, 'API key');
  if (key.startsWith(`pdl_${TAG[other(env)]}_`)) throw invalid(`That key is for Paddle’s ${PLACE[other(env)]} account. Paste one from the ${PLACE[env]} account.`);
  if (!new RegExp(`^pdl_${TAG[env]}_apikey_[A-Za-z0-9]{20,40}_[A-Za-z0-9]{16,40}_[A-Za-z0-9]{3,6}$`).test(key)) throw invalid(`That doesn’t look like a whole API key. It starts with pdl_${TAG[env]}_apikey_. Copy it again and paste all of it.`);
  return key;
}
function webhookSecret(value) {
  const key = typed(value, 'secret key');
  if (!/^pdl_ntfset_[A-Za-z0-9]{20,40}_[A-Za-z0-9+/=]{16,80}$/.test(key)) throw invalid('That doesn’t look like a whole secret key. It starts with pdl_ntfset_. Copy it again and paste all of it.');
  return key;
}
function clientToken(value, env) {
  const token = typed(value, 'client-side token'), start = { sandbox: 'test_', live: 'live_' };
  if (token.startsWith('pdl_')) throw invalid('That is a secret key, and this box is for the client-side token, which everyone can see. We haven’t saved it. The token starts with ' + start[env] + '.');
  if (token.startsWith(start[other(env)])) throw invalid(`That token is for Paddle’s ${PLACE[other(env)]} account. Paste one from the ${PLACE[env]} account.`);
  if (!new RegExp(`^${start[env]}[a-z0-9]{20,40}$`).test(token)) throw invalid(`That doesn’t look like a whole token. It starts with ${start[env]}. Copy it again and paste all of it.`);
  return token;
}
const storeProblem = (error) => (error?.code === 'unavailable'
  ? problem('unavailable', 'store-unreachable', 'We couldn’t reach the server’s key store, so the key may not be saved. Try again in a few minutes.')
  : problem('failed-precondition', 'store', 'Saving keys isn’t set up on the server yet, so nothing was saved. Run “Deploy to Firebase” on GitHub again to set it up, then try once more. If it has just run, wait a few minutes first.'));

const NAME = { teacher: 'Teacher', ai: 'Teacher with AI', video: 'Teacher with video' };
const money = (minor) => '£' + (minor / 100).toFixed(minor % 100 ? 2 : 0);
/** What is wrong with a price in Paddle for this plan, or ''. */
export function priceWrong(price, plan, every) {
  const cycle = price?.billing_cycle, amount = price?.unit_price;
  if (price?.status !== 'active') return 'This price is archived in Paddle.';
  if (!cycle || cycle.interval !== every || Number(cycle.frequency) !== 1) return `This price isn’t charged every ${every}.`;
  if (amount?.currency_code !== 'GBP' || Number(amount.amount) !== pence(plan, every)) return `This price should be ${money(pence(plan, every))}, in pounds.`;
  if (price.tax_mode !== 'internal') return 'Set this price to include tax. The Pricing page says VAT is included.';
  if (price.trial_period) return 'This price has a free trial. Take it off.';
  return '';
}

/** Ask Paddle about everything a payment needs. Reads only. */
async function check(s, deps, newKey) {
  const env = s.mode, p = s[env], lines = [];
  const add = (id, ok, words) => lines.push({ id, ok, words });
  const call = newKey ? paddle(env, newKey, { fetchImpl: deps.fetchImpl }) : await savedPaddle(env, deps);
  const why = (error, permission) => (error.status === 403 ? `The API key can’t look at this. Give it the ${permission} permission in Paddle.` : error.status === 401 ? 'Paddle doesn’t accept the API key.' : error.status === 404 ? 'Paddle doesn’t have this price. Check its ID.' : 'We couldn’t reach Paddle. Try again in a few minutes.');
  await Promise.all(s.sale.flatMap((plan) => EVERY.map(async (every) => {
    const id = p.prices[plan][every], name = `${NAME[plan]}, paid ${every === 'year' ? 'yearly' : 'monthly'}`;
    try { const wrong = priceWrong(await call('GET', `/prices/${id}`), plan, every); add(`${plan}-${every}`, !wrong, `${name}: ${wrong || money(pence(plan, every))}`); }
    catch (error) { add(`${plan}-${every}`, false, `${name}: ${why(error, 'price.read')}`); }
  })));
  lines.sort((a, b) => rank(a.id) - rank(b.id));
  // The answer to this one holds the secret key of each destination, so nothing of it is kept, logged or sent on.
  try {
    const here = ((await call('GET', '/notification-settings?per_page=200')) ?? []).find((x) => x?.destination === webhookLink(env));
    const has = new Set((here?.subscribed_events ?? []).map((e) => e?.name ?? e)), lost = HANDLED.filter((e) => !has.has(e));
    add('webhook', !!here && here.active === true && here.traffic_source !== 'simulation' && !lost.length, !here ? 'Webhook: Paddle doesn’t have our link. Add it as a destination in Paddle, Notifications.' : here.active !== true ? 'Webhook: the destination is turned off in Paddle.' : here.traffic_source === 'simulation' ? 'Webhook: the destination only gets tests. Set it to get real events too.' : lost.length ? `Webhook: these events aren’t chosen in Paddle: ${lost.join(', ')}.` : 'Webhook: Paddle has our link and sends every event we need');
  } catch (error) { add('webhook', false, `Webhook: ${why(error, 'notification_setting.read')}`); }
  try { const url = (await call('GET', '/settings/checkout-url'))?.default_url; add('link', !!url, url ? 'Default payment link: set in Paddle' : 'Default payment link: not set. Add https://eltsuite.com/settings in Paddle, Checkout settings.'); }
  catch (error) { add('link', false, `Default payment link: ${why(error, 'checkout_settings.read')}`); }
  return { at: Date.now(), ok: lines.every((l) => l.ok), lines };
}
const rank = (id) => PAID_PLANS.indexOf(id.split('-')[0]) * 2 + (id.endsWith('year') ? 1 : 0);

const key = (k) => ({ set: k.set, last4: k.last4, at: k.at });
async function answer(db, s) {
  const p = s[s.mode], subs = db.collection('paymentSubscriptions').where('env', '==', s.mode);
  const look = (await subs.where('needsLook', '==', true).limit(50).get()).docs.filter((d) => d.get('uid'));
  return {
    on: s.on, mode: s.mode, sale: s.sale, missing: missingFrom(s), link: webhookLink(s.mode),
    api: key(p.api), webhook: { ...key(p.webhook), provenAt: p.webhook.provenAt }, token: p.token, prices: p.prices, check: p.check,
    plans: PAID_PLANS.map((plan) => ({ plan, month: pence(plan, 'month'), year: pence(plan, 'year') })),
    look: look.map((d) => ({ id: d.id, uid: d.get('uid'), what: d.get('look') })),
  };
}
// A key added or removed by hand in Secret Manager: say what is really there.
async function lookAtStore(db, s, deps) {
  let store = 'ready'; const gone = [];
  await Promise.all(['api', 'webhook'].map(async (kind) => {
    try { const m = await (deps.secretMetadata ?? secretMetadata)(PAYMENT_SECRETS[s.mode][kind], deps.secretFetchImpl); if (s[s.mode][kind].set && !(m.stored && m.status !== 'storage_error')) gone.push(kind); }
    catch (error) { store = error?.code === 'unavailable' ? 'unreachable' : 'unavailable'; note('The payment key store could not be read', error, { kind }); }
  }));
  if (!gone.length) return [s, store];
  return [await changeSettings(db, (x) => { for (const kind of gone) clear(x[s.mode], kind); }), store];
}
const clear = (p, kind) => { p[kind] = { set: false, last4: '', at: null, ...(kind === 'webhook' ? { provenAt: null } : {}) }; p.check = null; };

export async function adminPaymentsCall(db, auth, data, deps = {}) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!await isGenerationAdmin(db, auth)) throw new HttpsError('permission-denied', 'Only super admins can look after payments.');
  const d = data && typeof data === 'object' ? data : {}, action = d.action ?? 'status';
  let s = await readSettings(db);
  const env = s.mode, changed = async (change) => { s = await changeSettings(db, (x) => { if (x.mode !== env) throw problem('aborted', 'busy', 'Somebody has just changed this page. Reload it and try again.'); return change(x); }); };
  const offFirst = (x) => { if (x.on) throw whileOn(); };
  let store;
  if (action === 'status') [s, store] = await lookAtStore(db, s, deps);
  else if (action === 'mode') {
    if (!ENVS.includes(d.mode)) throw invalid('Choose Sandbox or Live.');
    await changed((x) => { offFirst(x); x.mode = d.mode; });
  } else if (action === 'key') {
    if (d.kind === 'token') { const token = clientToken(d.key, env); await changed((x) => { offFirst(x); x[env].token = token; x[env].check = null; }); }
    else if (d.kind === 'api' || d.kind === 'webhook') {
      const secret = d.kind === 'api' ? apiKey(d.key, env) : webhookSecret(d.key);
      // A new API key is tried before it is saved. While payments are on it has to see everything the last one did, so a
      // key from another Paddle account can't take its place. A new secret key for the
      // webhook can only be proved by Paddle's next message, so payments are turned off first.
      if (d.kind === 'webhook') offFirst(s);
      else try { await paddle(env, secret, { fetchImpl: deps.fetchImpl })('GET', '/prices?per_page=1'); }
      catch (error) {
        if (error.status === 401 || error.status === 403) throw problem('failed-precondition', 'refused', 'Paddle didn’t accept this key. Check that it’s turned on and has the permissions listed here, then try again.');
        throw problem('unavailable', 'unreachable', 'We couldn’t reach Paddle to check this key, so it isn’t saved. Try again in a few minutes.');
      }
      const found = d.kind === 'api' && s.on ? await check(s, deps, secret) : null;
      if (found && !found.ok) throw problem('failed-precondition', 'refused', 'This key can’t see everything payments need, so we haven’t saved it. It must be from the same Paddle account, with the permissions listed here.');
      try { await (deps.storeSecret ?? storeSecret)(PAYMENT_SECRETS[env][d.kind], secret, deps.secretFetchImpl); }
      catch (error) { note('A payment key could not be saved', error, { kind: d.kind }); throw storeProblem(error); }
      const facts = { set: true, last4: secret.slice(-4), at: Date.now() };
      await changed((x) => { if (d.kind === 'api') { x[env].api = facts; x[env].check = found; } else { x[env].webhook = { ...facts, provenAt: null }; x[env].check = null; } });
    } else throw invalid('Choose which key to save.');
  } else if (action === 'remove') {
    if (!['api', 'webhook', 'token'].includes(d.kind)) throw invalid('Choose which key to remove.');
    offFirst(s);
    if (d.kind !== 'token') try { await (deps.destroySecret ?? destroySecret)(PAYMENT_SECRETS[env][d.kind], deps.secretFetchImpl); }
    catch (error) { note('A payment key could not be removed', error, { kind: d.kind }); throw problem('unavailable', 'store', 'We couldn’t remove this key. Try again in a few minutes.'); }
    await changed((x) => { if (d.kind === 'token') { x[env].token = ''; x[env].check = null; } else clear(x[env], d.kind); });
  } else if (action === 'price') {
    if (!PAID_PLANS.includes(d.plan) || !EVERY.includes(d.every)) throw invalid('Choose a plan.');
    const id = typeof d.price === 'string' ? d.price.trim() : '';
    if (id && !/^pri_[a-z0-9]{20,40}$/.test(id)) throw invalid(id.startsWith('pro_') ? 'That is a product’s ID. Paste the price’s ID, which starts with pri_.' : 'That doesn’t look like a whole price ID. It starts with pri_.');
    await changed((x) => {
      offFirst(x);
      const p = x[env], was = p.known[id];
      if (id && (was ? was.plan !== d.plan || was.every !== d.every : false)) throw invalid('This price was already used for another plan. Make a new price in Paddle.');
      p.prices = { ...p.prices, [d.plan]: { ...p.prices[d.plan], [d.every]: id } };
      p.check = null;
    });
  } else if (action === 'sale') {
    if (!PAID_PLANS.includes(d.plan)) throw invalid('Choose a plan.');
    await changed((x) => { offFirst(x); x.sale = PAID_PLANS.filter((plan) => (plan === d.plan ? d.on === true : x.sale.includes(plan))); x[env].check = null; });
  } else if (action === 'check') {
    if (missingFrom(s).some((m) => m !== 'check' && m !== 'proof')) throw problem('failed-precondition', 'missing', 'Fill in what’s missing first.');
    const found = await check(s, deps), as = JSON.stringify([s[env].prices, s.sale]);
    await changed((x) => { if (JSON.stringify([x[env].prices, x.sale]) === as) x[env].check = found; });
  } else if (action === 'on') {
    if (d.on !== true) await changed((x) => { x.on = false; });
    else {
      if (missingFrom(s).length) throw problem('failed-precondition', 'missing', 'Something is still missing. Payments stay off.');
      const found = await check(s, deps), as = JSON.stringify([s[env].prices, s.sale]);
      await changed((x) => {
        if (JSON.stringify([x[env].prices, x.sale]) !== as) return;
        x[env].check = found;
        if (!found.ok || missingFrom(x).length) return;
        x.on = true;
        // Every price ever sold stays known, so an older subscription is always understood.
        for (const plan of x.sale) for (const every of EVERY) x[env].known[x[env].prices[plan][every]] = { plan, every };
      });
      if (!s.on) throw problem('failed-precondition', 'check', 'Paddle isn’t ready yet. The check below says what to put right. Payments stay off.');
    }
  } else if (action === 'free') {
    if (typeof d.id !== 'string' || !/^sub_[a-z0-9]{4,60}$/.test(d.id)) throw invalid('Choose a subscription.');
    try { if (!await addFreeMonth(db, d.id, deps)) throw problem('failed-precondition', 'free', 'This free month can’t be added now. The plan may be ending, or a payment may be late.'); }
    catch (error) { if (error instanceof HttpsError) throw error; note('A free month could not be added', error, { subscription: d.id }); throw problem('unavailable', 'free', 'Paddle couldn’t add the free month just now. Try again in a few minutes.'); }
  } else throw invalid('Choose what to do with payments.');
  if (action !== 'status') await db.collection('paymentAudit').add({ action, ...(d.kind ? { kind: String(d.kind).slice(0, 10) } : {}), env, by: auth.uid, at: Date.now() }).catch((error) => note('A change to payments could not be recorded', error));
  return { ...await answer(db, s), store: store ?? 'ready' };
}

export const adminPayments = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, timeoutSeconds: 60 }, (req) => adminPaymentsCall(getFirestore(), req.auth, req.data));
