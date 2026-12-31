// Where Paddle tells us what happened (https://…/paddleWebhook?for=live, or ?for=sandbox). It is the only thing that
// changes a teacher's plan because of a payment. A browser can only ask Paddle for something (teacher.js); the plan changes
// when Paddle's signed event arrives here.
//
// 1. The signature is checked on the body as it came, and old or future times are refused, before anything is believed.
// 2. Each event counts once: paymentEvents/{event_id} is written in the same write as what it changes.
// 3. An event that arrives late never undoes a newer one (events.js).
// 4. Whose it is comes from a random number our server put on the payment (paymentCheckouts), never from an email address.
// Anything but a 2xx answer makes Paddle send the event again: up to 60 times over two days in live, 3 times in sandbox.
import { onRequest } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { readSecret } from '../secrets/secret-manager.js';
import { applyEvent } from './apply.js';
import { HANDLED, when } from './events.js';
import { addFreeMonth } from './free-month.js';
import { ENVS, note, PAYMENT_SECRETS } from './paddle.js';
import { readSettings, SETTINGS } from './settings.js';
import { isRecent, isSigned, readHeader } from './signature.js';

const FIVE_MINUTES = 3e5;
const kept = new Map(); // the secrets, so that a burst of events doesn't ask Secret Manager each time
async function secretFor(env, savedAt, deps) {
  const have = deps.readSecret ? null : kept.get(env);
  if (have && have.savedAt === savedAt && Date.now() - have.at < FIVE_MINUTES) return have.value;
  const value = await (deps.readSecret ?? readSecret)(PAYMENT_SECRETS[env].webhook, deps.secretFetchImpl);
  kept.set(env, { value, savedAt, at: Date.now() });
  return value;
}
const isId = (x, start = '') => typeof x === 'string' && /^[a-z]+_[a-z0-9_]{4,80}$/.test(x) && x.startsWith(start);

/** One event. Gives the HTTP status to answer with. */
export async function receive(db, { env, header, raw }, deps = {}) {
  if (!ENVS.includes(env) || !Buffer.isBuffer(raw) || raw.length > 1e6) return 400;
  const signature = readHeader(header);
  if (!signature || !isRecent(signature.ts, deps.now?.())) return 401;
  const settings = await readSettings(db), place = settings[env];
  if (!place.webhook.set) return 401;
  if (!isSigned(raw, signature, await secretFor(env, place.webhook.at, deps))) return 401;
  // From here on it is from Paddle.
  if (!place.webhook.provenAt) await db.doc(SETTINGS).update({ [`${env}.webhook.provenAt`]: Date.now() });
  let event;
  try { event = JSON.parse(raw.toString('utf8')); } catch { return 400; }
  // A test sent from Paddle's simulator proves the link works, and nothing more.
  if (!isId(event?.event_id) || event.event_id.startsWith('ntfsim') || !HANDLED.includes(event.event_type) || !when(event.occurred_at)) return 200;
  const d = event.data ?? {}, id = event.event_type.startsWith('subscription.') ? d.id : d.subscription_id;
  if (!isId(id, 'sub_')) return 200;
  await applyEvent(db, env, event, id, place.known);
  // A free month that is due but can't be added now makes Paddle send this event again. The event itself is already done.
  try { await addFreeMonth(db, id, { timeout: 4000, ...deps }); }
  catch (error) { note('A free month could not be added', error, { subscription: id }); return 503; }
  return 200;
}

export const paddleWebhook = onRequest({ region: 'us-central1', invoker: 'public', cors: false, secrets: [], maxInstances: 10, timeoutSeconds: 30 }, async (req, res) => {
  if (req.method !== 'POST') { res.set('Allow', 'POST').status(405).end(); return; }
  try { res.status(await receive(getFirestore(), { env: String(req.query.for ?? ''), header: req.get('Paddle-Signature'), raw: req.rawBody })).end(); }
  catch (error) { note('A payment event could not be handled', error); res.status(500).end(); }
});
