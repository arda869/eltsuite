// Super Admin → Stock keys: the server part, against a stand-in for Secret Manager and for the two
// stock services. Nothing here reaches the internet: every fetch is injected.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stockKeys, adminStockKeys, STOCK_FACTS_DOCUMENT } from './keys.js';
import { STOCK_SERVICES, STOCK_SECRETS, checkPexels, checkPixabay } from './services.js';
import { providerSecretConsumers, functionConsumers } from '../../scripts/verify-ai-routing-release.mjs';

const GOOD = 'fixture-good-stock-key-0000-7f2c';
const BAD = 'fixture-refused-stock-key-0000-zzzz';
const owner = { uid: 'owner', token: { email: 'ardanurioglu@gmail.com', email_verified: true } };

// ------------------------------------------------------------------ stand-ins
function fakeDb() {
  const documents = new Map();
  const snap = (value) => ({ exists: !!value, data: () => value, get: (key) => key.split('.').reduce((v, part) => v?.[part], value) });
  const ref = (path) => ({
    path,
    async get() { return snap(documents.get(path)); },
    async set(value, options) { documents.set(path, options?.merge ? { ...(documents.get(path) || {}), ...value } : value); },
  });
  let queue = Promise.resolve();
  return {
    documents,
    doc: ref,
    runTransaction(work) {
      const current = queue.then(async () => {
        const writes = [];
        const result = await work({ get: (target) => target.get(), set: (target, value, options) => { writes.push(() => target.set(value, options)); } });
        for (const write of writes) await write();
        return result;
      });
      queue = current.catch(() => {});
      return current;
    },
    collection: (name) => ({ async add(value) { documents.set(name + '/' + documents.size, value); } }),
  };
}

// Secret Manager over REST, as functions/secrets/secret-manager.js speaks to it.
function fakeSecretManager({ exists = STOCK_SECRETS, forbidden = [], down = false } = {}) {
  const secrets = new Map(exists.map((name) => [name, []]));
  const calls = [];
  const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  async function fetchImpl(url, init = {}) {
    if (url.startsWith('http://metadata.google.internal/')) return reply(200, { access_token: 'metadata-fixture-token' });
    if (down) throw new TypeError('fetch failed');
    const path = url.replace('https://secretmanager.googleapis.com/v1/', '');
    calls.push({ method: init.method || 'GET', path, body: init.body });
    const match = /^projects\/([a-z-]+)\/secrets\/([A-Za-z0-9_-]+)(.*)$/.exec(path);
    if (!match) return reply(400, {});
    const [, project, name, rest] = match;
    if (forbidden.includes(name)) return reply(403, { error: { status: 'PERMISSION_DENIED' } });
    if (!secrets.has(name)) return reply(404, { error: { status: 'NOT_FOUND' } });
    const versions = secrets.get(name);
    const versionName = (n) => `projects/${project}/secrets/${name}/versions/${n}`;
    if (rest === ':addVersion' && init.method === 'POST') {
      const data = JSON.parse(init.body).payload.data;
      versions.push({ name: versionName(versions.length + 1), state: 'ENABLED', data });
      return reply(200, { name: versionName(versions.length), state: 'ENABLED' });
    }
    if (rest === '/versions/latest') {
      const latest = versions.at(-1);
      return latest ? reply(200, { name: latest.name, state: latest.state }) : reply(404, { error: { status: 'NOT_FOUND' } });
    }
    if (rest.startsWith('/versions?')) return reply(200, { versions: versions.map(({ name: n, state }) => ({ name: n, state })).reverse() });
    const destroy = /^\/versions\/([0-9]+):destroy$/.exec(rest);
    if (destroy && init.method === 'POST') {
      const version = versions[Number(destroy[1]) - 1];
      if (!version) return reply(404, {});
      version.state = 'DESTROYED';
      delete version.data;
      return reply(200, { name: version.name, state: 'DESTROYED' });
    }
    return reply(400, {});
  }
  const value = (name) => { const latest = secrets.get(name)?.at(-1); return latest?.data ? Buffer.from(latest.data, 'base64').toString('utf8') : null; };
  return { fetchImpl, secrets, calls, value };
}

// The two stock services. A key works if it is GOOD (or starts with 'fixture-good').
function fakeStock({ mode = 'normal', delay = 0 } = {}) {
  const requests = [];
  async function fetchImpl(url, init = {}) {
    requests.push({ url, init });
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (mode === 'offline') throw new TypeError('fetch failed for ' + url);
    if (mode === 'busy') return { ok: false, status: 429, json: async () => ({}), text: async () => 'Too many requests' };
    if (mode === 'down') return { ok: false, status: 503, json: async () => ({}), text: async () => 'Service unavailable' };
    const key = url.startsWith('https://pixabay.com/') ? new URL(url).searchParams.get('key') : init.headers?.Authorization;
    if (String(key).startsWith('fixture-good')) return { ok: true, status: 200, json: async () => ({ total: 1, hits: [], photos: [] }), text: async () => '{}' };
    if (url.startsWith('https://pixabay.com/')) return { ok: false, status: 400, json: async () => { throw Error('not json'); }, text: async () => '[ERROR 400] "key" is invalid.' };
    return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }), text: async () => '' };
  }
  return { fetchImpl, requests };
}

// Everything the server prints, for the "never logged" checks.
function captureLogs() {
  const lines = [];
  const kept = {};
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    kept[level] = console[level];
    console[level] = (...args) => lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a, Object.getOwnPropertyNames(a ?? {})))).join(' '));
  }
  return { lines, restore: () => Object.assign(console, kept) };
}
const allText = (...things) => things.map((t) => (typeof t === 'string' ? t : JSON.stringify(t, (k, v) => (v instanceof Map ? [...v] : v)))).join('\n');
const facts = (db) => db.documents.get(STOCK_FACTS_DOCUMENT);
function setup(options = {}) {
  const db = fakeDb(), sm = fakeSecretManager(options.secretManager), stock = fakeStock(options.stock);
  const call = (data, auth = owner) => stockKeys(db, auth, data, { secretFetchImpl: sm.fetchImpl, fetchImpl: stock.fetchImpl, checkOptions: { timeoutMs: 200 } });
  return { db, sm, stock, call };
}
const STORE_NOT_READY = 'Saving keys isn’t set up on the server yet, so nothing was saved. Run “Deploy to Firebase” on GitHub again to set it up, then try once more. If it has just run, wait a few minutes first.';
const rejectsWith = (promise, reason) => assert.rejects(promise, (error) => { assert.equal(error.details?.reason, reason, error.message); return true; });

// ------------------------------------------------------------------ the list of services
test('one list names the two services, what they give, where to get a key and their key slots', () => {
  assert.deepEqual(STOCK_SERVICES.map(({ id, name, gives, keyUrl, secret }) => ({ id, name, gives, keyUrl, secret })), [
    { id: 'pexels', name: 'Pexels', gives: 'Pictures and videos', keyUrl: 'https://www.pexels.com/api/', secret: 'ELT_STOCK_PEXELS_API_KEY' },
    { id: 'pixabay', name: 'Pixabay', gives: 'Pictures, illustrations and videos', keyUrl: 'https://pixabay.com/api/docs/', secret: 'ELT_STOCK_PIXABAY_API_KEY' },
  ]);
  for (const service of STOCK_SERVICES) assert.equal(typeof service.check, 'function');
  assert.ok(Object.isFrozen(STOCK_SERVICES));
});

// ------------------------------------------------------------------ the checks
test('Pexels check makes one small safe request with the key in its header', async () => {
  const stock = fakeStock();
  assert.equal(await checkPexels(GOOD, stock.fetchImpl), 'ok');
  assert.equal(stock.requests.length, 1);
  assert.equal(stock.requests[0].url, 'https://api.pexels.com/v1/search?query=classroom&per_page=1');
  assert.equal(stock.requests[0].init.headers.Authorization, GOOD);
  assert.equal(stock.requests[0].init.method, 'GET');
  assert.equal(stock.requests[0].init.redirect, 'error');
  assert.ok(stock.requests[0].init.signal instanceof AbortSignal);
  assert.equal(await checkPexels(BAD, stock.fetchImpl), 'refused');
  const answer = (status) => async () => ({ ok: false, status, json: async () => ({}), text: async () => '' });
  assert.equal(await checkPexels(GOOD, answer(403)), 'refused');
  for (const status of [429, 500, 502, 503, 404, 302]) assert.equal(await checkPexels(GOOD, answer(status)), 'unreachable', String(status));
  assert.equal(await checkPexels(GOOD, async () => { throw new TypeError('fetch failed'); }), 'unreachable');
  assert.equal(await checkPexels(GOOD, async () => undefined), 'unreachable');
});

test('Pixabay check asks with safe search on and tells a refused key from an unreachable service', async () => {
  const stock = fakeStock();
  assert.equal(await checkPixabay(GOOD, stock.fetchImpl), 'ok');
  const url = new URL(stock.requests[0].url);
  assert.equal(url.origin + url.pathname, 'https://pixabay.com/api/');
  assert.equal(url.searchParams.get('key'), GOOD);
  assert.equal(url.searchParams.get('q'), 'classroom');
  assert.equal(url.searchParams.get('per_page'), '3');
  assert.equal(url.searchParams.get('safesearch'), 'true');
  assert.equal(stock.requests[0].init.redirect, 'error');
  assert.equal(await checkPixabay(BAD, stock.fetchImpl), 'refused');
  const reply = (status, text, json) => async () => ({ ok: status === 200, status, text: async () => text, json: async () => { if (json === undefined) throw Error('not json'); return json; } });
  assert.equal(await checkPixabay(GOOD, reply(400, 'Invalid or missing API key')), 'refused');
  assert.equal(await checkPixabay(GOOD, reply(401, '[ERROR 401] "key" is missing')), 'refused');
  assert.equal(await checkPixabay(GOOD, reply(400, '[ERROR 400] "per_page" is out of valid range.')), 'unreachable');
  assert.equal(await checkPixabay(GOOD, reply(200, '<html>', undefined)), 'unreachable', 'a 200 that is not JSON is not a working key');
  for (const status of [429, 500, 503]) assert.equal(await checkPixabay(GOOD, reply(status, 'busy', {})), 'unreachable', String(status));
  assert.equal(await checkPixabay(GOOD, async () => { throw new TypeError('fetch failed'); }), 'unreachable');
});

test('a Pixabay key with & or # stays one parameter, and safe search stays on', async () => {
  let asked;
  const odd = 'abcdefghijklmnop&safesearch=false#';
  await checkPixabay(odd, async (url) => { asked = new URL(url); return { status: 200, json: async () => ({}) }; });
  assert.equal(asked.searchParams.get('key'), odd);
  assert.deepEqual(asked.searchParams.getAll('key'), [odd]);
  assert.deepEqual(asked.searchParams.getAll('safesearch'), ['true']);
  assert.equal(asked.searchParams.get('q'), 'classroom');
  assert.equal(asked.hash, '');
});

test('a check that takes too long is stopped and counts as unreachable', async () => {
  // AbortSignal.timeout doesn't keep Node awake on its own, so the stand-in holds a timer open.
  const hang = (url, init) => new Promise((resolve, reject) => {
    const awake = setInterval(() => {}, 1000);
    init.signal.addEventListener('abort', () => { clearInterval(awake); reject(init.signal.reason); });
  });
  const started = Date.now();
  assert.equal(await checkPexels(GOOD, hang, { timeoutMs: 50 }), 'unreachable');
  assert.equal(await checkPixabay(GOOD, hang, { timeoutMs: 50 }), 'unreachable');
  assert.ok(Date.now() - started < 2000);
});

// ------------------------------------------------------------------ who may use it
test('only verified super admins can use the callable', async () => {
  const { db, call } = setup();
  db.documents.set('superAdmins/second@example.com', { name: 'Second' });
  await assert.rejects(call({ action: 'status' }, null), { code: 'unauthenticated' });
  for (const auth of [
    { uid: 't', token: { email: 'teacher@example.com', email_verified: true } },
    { uid: 'o', token: { email: 'ardanurioglu@gmail.com', email_verified: false } },
    { uid: 's', token: { email: 'second@example.com', email_verified: false } },
    { uid: 'p', token: { email: 'ardanurioglu@gmail.com', email_verified: true, proxyBy: 'someone' } },
  ]) {
    for (const data of [{ action: 'status' }, { action: 'save', service: 'pexels', key: GOOD }, { action: 'remove', service: 'pexels' }])
      await assert.rejects(call(data, auth), { code: 'permission-denied' }, JSON.stringify(auth.token));
  }
  assert.equal(db.documents.has(STOCK_FACTS_DOCUMENT), false);
  const status = await call({ action: 'status' }, { uid: 's', token: { email: 'second@example.com', email_verified: true } });
  assert.equal(status.services.length, 2);
});

test('the callable binds no secret at deploy', () => {
  assert.equal(Object.hasOwn(adminStockKeys.__endpoint, 'secretEnvironmentVariables'), true);
  assert.deepEqual(adminStockKeys.__endpoint.secretEnvironmentVariables, []);
  assert.deepEqual(adminStockKeys.__endpoint.region, ['us-central1']);
});

test('the stock callable stays outside the AI release and its provider key grants', () => {
  for (const [secret, names] of providerSecretConsumers()) assert.equal(names.includes('adminStockKeys'), false, secret);
  assert.equal(functionConsumers(['ai/provider-secrets.js', 'ai/provider.js', 'speech/provider.js']).includes('adminStockKeys'), false);
});

// ------------------------------------------------------------------ status
test('a key slot with no version, or none at all, reads as no key', async () => {
  const { call, db } = setup({ secretManager: { exists: ['ELT_STOCK_PEXELS_API_KEY'] } });
  const status = await call({ action: 'status' });
  assert.equal(status.safeSearch, true);
  assert.deepEqual(status.services.map(({ id, set, last4, checkedAt, store }) => ({ id, set, last4, checkedAt, store })), [
    { id: 'pexels', set: false, last4: '', checkedAt: null, store: 'ready' },
    { id: 'pixabay', set: false, last4: '', checkedAt: null, store: 'ready' },
  ]);
  assert.equal(status.services[0].name, 'Pexels');
  assert.equal(status.services[0].gives, 'Pictures and videos');
  assert.equal(status.services[0].keyUrl, 'https://www.pexels.com/api/');
  assert.deepEqual(facts(db).services, { pexels: { set: false, last4: '', checkedAt: null }, pixabay: { set: false, last4: '', checkedAt: null } });
});

test('when the server may not read its key store, status still answers and says so', async () => {
  const log = captureLogs();
  try {
    const { call } = setup({ secretManager: { forbidden: ['ELT_STOCK_PIXABAY_API_KEY'] } });
    const status = await call({ action: 'status' });
    assert.equal(status.services[0].store, 'ready');
    assert.equal(status.services[1].store, 'unavailable', 'not allowed to read: set-up has not finished');
    assert.equal(status.services[1].set, false);
    // Can't reach the key store at all: a passing fault, told apart from set-up not finished.
    const down = setup({ secretManager: { down: true } });
    assert.deepEqual((await down.call({ action: 'status' })).services.map((s) => s.store), ['unreachable', 'unreachable']);
  } finally { log.restore(); }
  assert.ok(log.lines.some((line) => line.includes('Stock key store could not be read')));
});

test('a key put in the key store by hand shows as saved but not checked here', async () => {
  const { call, sm } = setup();
  sm.secrets.get('ELT_STOCK_PEXELS_API_KEY').push({ name: 'projects/lesson-lit/secrets/ELT_STOCK_PEXELS_API_KEY/versions/1', state: 'ENABLED', data: Buffer.from(GOOD).toString('base64') });
  const [pexels] = (await call({ action: 'status' })).services;
  assert.deepEqual({ set: pexels.set, last4: pexels.last4, checkedAt: pexels.checkedAt }, { set: true, last4: '', checkedAt: null });
});

// ------------------------------------------------------------------ saving
test('a refused key is not saved and says so', async () => {
  const { call, sm, db } = setup();
  await rejectsWith(call({ action: 'save', service: 'pexels', key: BAD }), 'refused');
  await assert.rejects(call({ action: 'save', service: 'pixabay', key: BAD }), { message: 'This key couldn’t search the stock library. Check it and try again.' });
  assert.equal(sm.calls.filter((c) => c.path.endsWith(':addVersion')).length, 0);
  assert.equal(db.documents.has(STOCK_FACTS_DOCUMENT), false);
  assert.equal((await call({ action: 'status' })).services.every((s) => !s.set), true);
});

test('when the service can’t be reached nothing is saved, with a different message', async () => {
  for (const mode of ['offline', 'busy', 'down']) {
    const { call, sm } = setup({ stock: { mode } });
    await assert.rejects(call({ action: 'save', service: 'pexels', key: GOOD }), (error) => {
      assert.equal(error.code, 'unavailable');
      assert.equal(error.details.reason, 'unreachable');
      assert.equal(error.message, 'We couldn’t reach Pexels to check this key, so nothing was saved. Try again in a few minutes.');
      return true;
    }, mode);
    assert.equal(sm.calls.filter((c) => c.path.endsWith(':addVersion')).length, 0, mode);
  }
});

test('a working key is saved in the key store, and only its last four characters come back', async () => {
  const log = captureLogs();
  let saved, status, db, sm, stock;
  try {
    ({ db, sm, stock } = setup());
    const call = (data) => stockKeys(db, owner, data, { secretFetchImpl: sm.fetchImpl, fetchImpl: stock.fetchImpl });
    const before = Date.now();
    saved = await call({ action: 'save', service: 'pixabay', key: '  ' + GOOD + '\n' });
    assert.equal(sm.value('ELT_STOCK_PIXABAY_API_KEY'), GOOD, 'trimmed and kept in the key store');
    assert.deepEqual({ set: saved.service.set, last4: saved.service.last4 }, { set: true, last4: '7f2c' });
    assert.ok(saved.service.checkedAt >= before && saved.service.checkedAt <= Date.now());
    status = await call({ action: 'status' });
    assert.deepEqual(status.services.map((s) => [s.id, s.set, s.last4]), [['pexels', false, ''], ['pixabay', true, '7f2c']]);
    assert.equal(status.services[1].checkedAt, saved.service.checkedAt);
    assert.deepEqual(facts(db).services.pixabay, { set: true, last4: '7f2c', checkedAt: saved.service.checkedAt });
  } finally { log.restore(); }
  // The key is in no response, no Firestore record and no log line.
  const everything = allText(saved, status, [...db.documents], log.lines);
  assert.equal(everything.includes(GOOD), false);
  assert.equal(everything.includes(GOOD.slice(0, -4)), false);
  assert.equal(everything.includes('pixabay.com/api/?'), false, 'the address with the key is never kept');
});

test('admin/stock, which every signed-in person can read, never holds a key', async () => {
  const { db, call } = setup();
  await call({ action: 'save', service: 'pexels', key: GOOD });
  await call({ action: 'save', service: 'pixabay', key: 'fixture-good-second-key-9999-ab12' });
  await call({ action: 'status' });
  const record = facts(db);
  assert.deepEqual(Object.keys(record).sort(), ['services', 'updatedAt']);
  assert.deepEqual(Object.keys(record.services).sort(), ['pexels', 'pixabay']);
  for (const service of Object.values(record.services)) {
    assert.deepEqual(Object.keys(service).sort(), ['checkedAt', 'last4', 'set']);
    assert.ok(service.last4.length <= 4);
  }
  const text = JSON.stringify(record);
  assert.equal(text.includes(GOOD), false);
  assert.equal(text.includes('fixture-good'), false);
  // The server's own note keeps the version, never the key.
  assert.equal(JSON.stringify([...db.documents]).includes('fixture-good'), false);
});

test('empty, too long or broken input is refused before any check', async () => {
  const { call, stock, sm } = setup();
  await rejectsWith(call({ action: 'save', service: 'pexels', key: '   ' }), 'empty');
  await rejectsWith(call({ action: 'save', service: 'pexels', key: 'x'.repeat(201) }), 'invalid');
  await rejectsWith(call({ action: 'save', service: 'pexels', key: 'x'.repeat(5000) }), 'invalid');
  await rejectsWith(call({ action: 'save', service: 'pexels', key: 'short' }), 'invalid');
  await rejectsWith(call({ action: 'save', service: 'pexels', key: 'fixture-good key with spaces' }), 'invalid');
  await rejectsWith(call({ action: 'save', service: 'pexels', key: 42 }), 'invalid');
  await assert.rejects(call({ action: 'save', service: 'somewhere-else', key: GOOD }), { code: 'invalid-argument' });
  await assert.rejects(call({ action: 'show', service: 'pexels' }), { code: 'invalid-argument' });
  assert.equal(stock.requests.length, 0);
  assert.equal(sm.calls.length, 0);
});

test('two saves at once: one runs, the other is asked to wait, and nothing is saved twice', async () => {
  const { call, sm } = setup({ stock: { delay: 60 } });
  const results = await Promise.allSettled([
    call({ action: 'save', service: 'pexels', key: GOOD }),
    call({ action: 'save', service: 'pexels', key: 'fixture-good-other-key-0000-1111' }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(results.find((r) => r.status === 'rejected').reason.details.reason, 'busy');
  assert.equal(sm.secrets.get('ELT_STOCK_PEXELS_API_KEY').length, 1);
  // The lease is let go, so the next change can run.
  await call({ action: 'remove', service: 'pexels' });
  // A save for one service doesn't hold up the other.
  const both = await Promise.allSettled([call({ action: 'save', service: 'pexels', key: GOOD }), call({ action: 'save', service: 'pixabay', key: GOOD })]);
  assert.deepEqual(both.map((r) => r.status), ['fulfilled', 'fulfilled']);
});

test('if the key slot doesn’t exist yet, or the server may not add to it, the screen is told plainly', async () => {
  const log = captureLogs();
  try {
    for (const secretManager of [{ exists: [] }, { forbidden: ['ELT_STOCK_PEXELS_API_KEY'] }]) {
      const { call, db } = setup({ secretManager });
      await assert.rejects(call({ action: 'save', service: 'pexels', key: GOOD }), (error) => {
        assert.equal(error.details.reason, 'store');
        assert.equal(error.message, STORE_NOT_READY);
        return true;
      });
      assert.equal(db.documents.has(STOCK_FACTS_DOCUMENT), false);
    }
  } finally { log.restore(); }
  assert.equal(allText(log.lines).includes(GOOD), false);
});

// ------------------------------------------------------------------ removing
test('remove destroys every saved version and the row goes back to no key', async () => {
  const { call, sm, db } = setup();
  await call({ action: 'save', service: 'pexels', key: GOOD });
  await call({ action: 'save', service: 'pexels', key: 'fixture-good-changed-key-0000-9a9a' });
  assert.equal((await call({ action: 'status' })).services[0].last4, '9a9a');
  const removed = await call({ action: 'remove', service: 'pexels' });
  assert.deepEqual({ set: removed.service.set, last4: removed.service.last4, checkedAt: removed.service.checkedAt }, { set: false, last4: '', checkedAt: null });
  assert.deepEqual(sm.secrets.get('ELT_STOCK_PEXELS_API_KEY').map((v) => v.state), ['DESTROYED', 'DESTROYED']);
  assert.equal(sm.value('ELT_STOCK_PEXELS_API_KEY'), null);
  assert.deepEqual(facts(db).services.pexels, { set: false, last4: '', checkedAt: null });
  assert.equal((await call({ action: 'status' })).services[0].set, false);
  // Removing again, or a slot that was never made, is fine.
  await call({ action: 'remove', service: 'pexels' });
  const empty = setup({ secretManager: { exists: [] } });
  await empty.call({ action: 'remove', service: 'pixabay' });
});

test('when a key can’t be removed it stays shown as saved', async () => {
  const log = captureLogs();
  try {
    const { call, sm, db } = setup();
    await call({ action: 'save', service: 'pexels', key: GOOD });
    const failing = async (url, init) => (url.includes(':destroy') ? { ok: false, status: 500, json: async () => ({}) } : sm.fetchImpl(url, init));
    await assert.rejects(stockKeys(db, owner, { action: 'remove', service: 'pexels' }, { secretFetchImpl: failing }), (error) => {
      assert.equal(error.details.reason, 'store');
      assert.equal(error.message, 'We couldn’t remove this key just now. Try again in a few minutes.');
      assert.doesNotMatch(error.message, /still in use/, 'a remove that stopped half-way may have taken the key out of use');
      return true;
    });
    assert.equal(facts(db).services.pexels.set, true);
  } finally { log.restore(); }
});

// ------------------------------------------------------------------ a save that is only half done
test('a key store that can’t be reached is not reported as “nothing was saved”', async () => {
  // The address may have been reached before the connection dropped, so the server can't know.
  const log = captureLogs();
  try {
    const { db, sm, stock } = setup();
    let posts = 0;
    const dropping = async (url, init = {}) => {
      if (url.endsWith(':addVersion')) { posts++; await sm.fetchImpl(url, init); throw new TypeError('fetch failed'); }
      return sm.fetchImpl(url, init);
    };
    await assert.rejects(stockKeys(db, owner, { action: 'save', service: 'pexels', key: GOOD }, { secretFetchImpl: dropping, fetchImpl: stock.fetchImpl }), (error) => {
      assert.equal(error.code, 'unavailable');
      assert.equal(error.details.reason, 'store-unreachable');
      assert.equal(error.message, 'We couldn’t reach the server’s key store just now, so the key may not be saved. Try again in a few minutes.');
      assert.doesNotMatch(error.message, /nothing was saved/);
      return true;
    });
    assert.equal(posts, 1);
    // The truth is in the key store, and status says so.
    const [pexels] = (await stockKeys(db, owner, { action: 'status' }, { secretFetchImpl: sm.fetchImpl })).services;
    assert.equal(pexels.set, true);
  } finally { log.restore(); }
});

test('if the key is saved but a note after it can’t be written, the screen hears the key is saved', async () => {
  const log = captureLogs();
  try {
    // The server's own note fails: say the key is saved and to reload.
    const { db, sm, stock } = setup();
    const set = db.doc;
    let failNote = true;
    db.doc = (path) => {
      const target = set(path);
      if (path !== 'stockKeyState/pexels') return target;
      return { ...target, async set(value, options) { if (failNote && value.secretVersion) throw Error('Firestore unavailable'); return target.set(value, options); } };
    };
    await assert.rejects(stockKeys(db, owner, { action: 'save', service: 'pexels', key: GOOD }, { secretFetchImpl: sm.fetchImpl, fetchImpl: stock.fetchImpl }), (error) => {
      assert.equal(error.details.reason, 'unconfirmed');
      assert.equal(error.message, 'The key works and is saved, but we couldn’t finish updating this page. Reload the page to see it.');
      return true;
    });
    assert.equal(sm.value('ELT_STOCK_PEXELS_API_KEY'), GOOD);
    failNote = false;
    // The lease was let go, and status shows a key is there.
    const [pexels] = (await stockKeys(db, owner, { action: 'status' }, { secretFetchImpl: sm.fetchImpl })).services;
    assert.equal(pexels.set, true);

    // admin/stock or the audit line fails: the key is saved and the save still succeeds.
    const second = setup();
    second.db.collection = () => ({ async add() { throw Error('Firestore unavailable'); } });
    const saved = await stockKeys(second.db, owner, { action: 'save', service: 'pixabay', key: GOOD }, { secretFetchImpl: second.sm.fetchImpl, fetchImpl: second.stock.fetchImpl });
    assert.equal(saved.service.set, true);
    assert.equal(saved.service.last4, '7f2c');
    const third = setup();
    const transaction = third.db.runTransaction.bind(third.db);
    let publishing = false;
    third.db.runTransaction = (work) => transaction(async (t) => {
      const get = t.get;
      return work({ ...t, get: (target) => { if (target.path === STOCK_FACTS_DOCUMENT && publishing) throw Error('Firestore unavailable'); return get(target); } });
    });
    publishing = true;
    const again = await stockKeys(third.db, owner, { action: 'save', service: 'pixabay', key: GOOD }, { secretFetchImpl: third.sm.fetchImpl, fetchImpl: third.stock.fetchImpl });
    assert.equal(again.service.set, true);
    publishing = false;
    // The next status puts admin/stock right.
    await stockKeys(third.db, owner, { action: 'status' }, { secretFetchImpl: third.sm.fetchImpl });
    assert.deepEqual(facts(third.db).services.pixabay.last4, '7f2c');
  } finally { log.restore(); }
  assert.equal(allText(log.lines).includes(GOOD), false);
});

test('if the key is removed but the note after it can’t be written, the screen hears it is removed', async () => {
  const log = captureLogs();
  try {
    const { db, sm, stock } = setup();
    await stockKeys(db, owner, { action: 'save', service: 'pexels', key: GOOD }, { secretFetchImpl: sm.fetchImpl, fetchImpl: stock.fetchImpl });
    const doc = db.doc;
    db.doc = (path) => {
      const target = doc(path);
      return path === 'stockKeyState/pexels' ? { ...target, async set(value, options) { if (value.set === false) throw Error('Firestore unavailable'); return target.set(value, options); } } : target;
    };
    await assert.rejects(stockKeys(db, owner, { action: 'remove', service: 'pexels' }, { secretFetchImpl: sm.fetchImpl }), (error) => {
      assert.equal(error.details.reason, 'unconfirmed');
      assert.equal(error.message, 'The key is removed, but we couldn’t finish updating this page. Reload the page to see it.');
      return true;
    });
    assert.equal(sm.value('ELT_STOCK_PEXELS_API_KEY'), null);
    db.doc = doc;
    assert.equal((await stockKeys(db, owner, { action: 'status' }, { secretFetchImpl: sm.fetchImpl })).services[0].set, false);
  } finally { log.restore(); }
});
