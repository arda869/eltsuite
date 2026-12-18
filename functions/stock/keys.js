// Super Admin → Stock: the keys for the stock services (functions/stock/services.js).
//
// Where a key lives: only in the server's key store (Google Secret Manager, through
// functions/secrets/secret-manager.js), one slot for each service. It is checked with one small
// safe-search request before it is saved. It never goes back to a browser, into Firestore or into a
// log.
//
// What the app may know sits in admin/stock, which every signed-in person can read: for each
// service only whether a key is set, its last four characters and when it was checked. Only this
// file writes that record; firestore.rules refuse a browser's write.
// stockKeyState/{service} is the server's own note (which saved version those facts describe, who
// changed it, and a short lease so two changes can't run at once). No browser can read it.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import { isGenerationAdmin } from '../ai/allowance.js';
import { storeSecret, secretMetadata, destroySecret } from '../secrets/secret-manager.js';
import { STOCK_SERVICES } from './services.js';

export const STOCK_FACTS_DOCUMENT = 'admin/stock';
const STATE = 'stockKeyState/';
const AUDIT = 'stockKeyAudit';
const LEASE_MS = 90000;
const KEY_MIN = 16, KEY_MAX = 200, INPUT_MAX = 2000;

// details.reason tells the screen which of its own lines to show.
const problem = (code, reason, message) => new HttpsError(code, message, { reason });
const notWhole = () => problem('invalid-argument', 'invalid', 'That doesn’t look like a whole key. Copy it again and paste all of it.');
// When the key store won't take a change. 'unavailable' is a passing fault (the store or the
// server's identity didn't answer), and the change may or may not have gone through. Anything else
// means set-up hasn't finished: the slot isn't there yet, or the server isn't allowed to use it
// (new permissions can take a few minutes to work).
const STORE_NOT_READY = 'Saving keys isn’t set up on the server yet, so nothing was saved. Run “Deploy to Firebase” on GitHub again to set it up, then try once more. If it has just run, wait a few minutes first.';
const storeProblem = (error) => error?.code === 'unavailable'
  ? problem('unavailable', 'store-unreachable', 'We couldn’t reach the server’s key store just now, so the key may not be saved. Try again in a few minutes.')
  : problem('failed-precondition', 'store', STORE_NOT_READY);
const removeProblem = () => problem('unavailable', 'store', 'We couldn’t remove this key just now. Try again in a few minutes.');

const NO_KEY = Object.freeze({ set: false, last4: '', checkedAt: null });
// The only three facts about a key that ever leave the server.
const factsOf = (state) => state?.set === true
  ? { set: true, last4: typeof state.last4 === 'string' ? state.last4.slice(-4) : '', checkedAt: Number.isFinite(state.checkedAt) ? state.checkedAt : null }
  : { ...NO_KEY };
const row = (service, facts, store = 'ready') => ({ id: service.id, name: service.name, gives: service.gives, keyUrl: service.keyUrl, ...facts, store });
const leased = (state) => state?.operation?.expiresAt > Date.now();
// A line for the server's log: which service and what kind of failure. Never a key or an address.
const note = (what, service, error) => console.error(what, JSON.stringify({
  service: service.id, code: String(error?.code || 'unknown'), status: String(error?.details?.credentialStatus || 'unknown'),
}));

function cleanKey(value) {
  if (typeof value !== 'string' || value.length > INPUT_MAX) throw notWhole();
  const key = value.trim();
  if (!key) throw problem('invalid-argument', 'empty', 'Paste the key first.');
  // Printable characters with no spaces: a key travels in a header or an address.
  if (key.length < KEY_MIN || key.length > KEY_MAX || !/^[\x21-\x7e]+$/.test(key)) throw notWhole();
  return key;
}

// One change to a service's key at a time. A lease that is never released runs out by itself.
async function withLock(db, service, work) {
  const ref = db.doc(STATE + service.id), id = randomUUID();
  await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    if (leased(snap.data())) throw problem('aborted', 'busy', 'This key is already being changed. Wait a moment, then try again.');
    transaction.set(ref, { operation: { id, expiresAt: Date.now() + LEASE_MS } }, { merge: true });
  });
  try { return await work(ref); }
  finally {
    await db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      if (snap.get('operation')?.id === id) transaction.set(ref, { operation: null }, { merge: true });
    }).catch(() => {});
  }
}

// Write admin/stock from the server's notes, and only when a fact has changed.
async function publish(db, services) {
  const ref = db.doc(STOCK_FACTS_DOCUMENT);
  await db.runTransaction(async (transaction) => {
    const [current, ...states] = await Promise.all([transaction.get(ref), ...services.map((service) => transaction.get(db.doc(STATE + service.id)))]);
    const facts = Object.fromEntries(services.map((service, i) => [service.id, factsOf(states[i].data())]));
    if (JSON.stringify(current.get('services') ?? null) === JSON.stringify(facts)) return;
    transaction.set(ref, { services: facts, updatedAt: Date.now() });
  });
}

// The key store is the truth. If a key was added, changed or removed there by hand, or a save
// stopped half-way, say what is really there: no key, or a key this page hasn't checked.
async function look(db, service, deps) {
  const ref = db.doc(STATE + service.id), state = (await ref.get()).data() || {};
  if (leased(state)) return row(service, factsOf(state));
  let meta;
  try { meta = await (deps.secretMetadata || secretMetadata)(service.secret, deps.secretFetchImpl); }
  catch (error) {
    note('Stock key store could not be read', service, error);
    // 'unreachable' passes by itself; 'unavailable' waits for set-up (see storeProblem).
    return row(service, factsOf(state), error?.code === 'unavailable' ? 'unreachable' : 'unavailable');
  }
  // A disabled version can't be read, so for teachers it is no key.
  const usable = meta.stored === true && meta.status !== 'storage_error';
  if (usable && state.set === true && state.secretVersion === meta.version) return row(service, factsOf(state));
  const next = usable ? { set: true, last4: '', checkedAt: null, secretVersion: meta.version } : { ...NO_KEY, secretVersion: null };
  const same = (state.set === true) === next.set && (state.last4 || '') === next.last4 && (state.checkedAt ?? null) === next.checkedAt && (state.secretVersion ?? null) === next.secretVersion;
  if (!same) await db.runTransaction(async (transaction) => {
    const current = (await transaction.get(ref)).data() || {};
    // A change that started or finished since we looked knows better than we do.
    if (leased(current) || (current.updatedAt ?? null) !== (state.updatedAt ?? null)) return;
    transaction.set(ref, { ...next, updatedAt: Date.now() }, { merge: true });
  });
  return row(service, factsOf(next));
}

export async function stockKeys(db, auth, data = {}, deps = {}) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!await isGenerationAdmin(db, auth)) throw new HttpsError('permission-denied', 'Only super admins can look after stock keys.');
  if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new HttpsError('invalid-argument', 'Choose what to do with the stock keys.');
  const services = deps.services || STOCK_SERVICES;
  const action = data.action ?? 'status';

  if (action === 'status') {
    const rows = await Promise.all(services.map((service) => look(db, service, deps)));
    await publish(db, services);
    return { services: rows, safeSearch: true };
  }

  if (action !== 'save' && action !== 'remove') throw new HttpsError('invalid-argument', 'Choose what to do with the stock keys.');
  const service = typeof data.service === 'string' ? services.find((item) => item.id === data.service) : undefined;
  if (!service) throw new HttpsError('invalid-argument', 'Choose one of the stock services.');

  if (action === 'save') {
    const key = cleanKey(data.key);
    return withLock(db, service, async (ref) => {
      const answer = await service.check(key, deps.fetchImpl, deps.checkOptions);
      if (answer === 'refused') throw problem('failed-precondition', 'refused', 'This key couldn’t search the stock library. Check it and try again.');
      if (answer !== 'ok') throw problem('unavailable', 'unreachable', `We couldn’t reach ${service.name} to check this key, so nothing was saved. Try again in a few minutes.`);
      let saved;
      try { saved = await (deps.storeSecret || storeSecret)(service.secret, key, deps.secretFetchImpl); }
      catch (error) { note('Stock key could not be saved', service, error); throw storeProblem(error); }
      // The key is saved from here on, so never say otherwise. If the server's own note can't be
      // written, status repairs it from the key store; admin/stock and the audit line are best
      // effort, and the next status puts admin/stock right.
      const checkedAt = Date.now(), facts = { set: true, last4: key.slice(-4), checkedAt };
      try { await ref.set({ ...facts, secretVersion: saved?.version ?? null, updatedBy: auth.uid, updatedAt: checkedAt }, { merge: true }); }
      catch (error) {
        note('Stock key saved, but its note could not be written', service, error);
        throw problem('unknown', 'unconfirmed', 'The key works and is saved, but we couldn’t finish updating this page. Reload the page to see it.');
      }
      await publish(db, services).catch((error) => note('Stock key facts could not be published', service, error));
      await db.collection(AUDIT).add({ action: 'save', service: service.id, at: checkedAt, by: auth.uid }).catch((error) => note('Stock key change could not be recorded', service, error));
      return { service: row(service, facts) };
    });
  }

  return withLock(db, service, async (ref) => {
    try { await (deps.destroySecret || destroySecret)(service.secret, deps.secretFetchImpl); }
    catch (error) { note('Stock key could not be removed', service, error); throw removeProblem(); }
    // The key is gone from here on. As with a save, the notes after it never undo that.
    const at = Date.now();
    try { await ref.set({ ...NO_KEY, secretVersion: null, updatedBy: auth.uid, updatedAt: at }, { merge: true }); }
    catch (error) {
      note('Stock key removed, but its note could not be written', service, error);
      throw problem('unknown', 'unconfirmed', 'The key is removed, but we couldn’t finish updating this page. Reload the page to see it.');
    }
    await publish(db, services).catch((error) => note('Stock key facts could not be published', service, error));
    await db.collection(AUDIT).add({ action: 'remove', service: service.id, at, by: auth.uid }).catch((error) => note('Stock key change could not be recorded', service, error));
    return { service: row(service, { ...NO_KEY }) };
  });
}

// secrets: [] on purpose. A key is read from the key store when it is needed, never bound to the
// function, so a slot with no key yet can't stop a deploy or a start.
export const adminStockKeys = onCall({ region: 'us-central1', secrets: [], maxInstances: 2, timeoutSeconds: 60 }, (req) =>
  stockKeys(getFirestore(), req.auth, req.data));
