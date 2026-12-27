// The deploy's set-up for stock key slots, against a stand-in for Google Cloud. No real request.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { setupStockKeys, STOCK_ROLES, STOCK_FUNCTION, STOCK_READER, STOCK_READER_ROLES } from '../scripts/setup-stock-keys.mjs';
import { STOCK_SECRETS } from '../functions/stock/services.js';

const RUNTIME = '123456789-compute@developer.gserviceaccount.com';
const MEMBER = 'serviceAccount:' + RUNTIME;

function fakeCloud({ deployed = true, runtime = RUNTIME, reader = runtime, secrets = {}, failSet = false } = {}) {
  const state = new Map(Object.entries(secrets).map(([name, bindings]) => [name, { bindings: structuredClone(bindings), etag: 'e0' }]));
  const calls = [];
  async function request(url, method = 'GET', data, allowExists = false) {
    calls.push({ url, method, data });
    const path = new URL(url).pathname;
    if (path.includes('/functions/')) {
      if (!deployed) throw Error(`Google Cloud GET ${path} failed (404).`);
      return { name: path, state: 'ACTIVE', serviceConfig: { serviceAccountEmail: path.endsWith('/' + STOCK_READER) ? reader : runtime } };
    }
    const create = /\/secrets$/.test(path) && method === 'POST';
    if (create) {
      const id = new URL(url).searchParams.get('secretId');
      if (state.has(id)) { if (allowExists) return null; throw Error('409'); }
      assert.deepEqual(data, { replication: { automatic: {} }, labels: { application: 'eltsuite', purpose: 'stock-keys' } });
      assert.equal(Object.hasOwn(data, 'payload'), false, 'a slot is made empty');
      state.set(id, { bindings: [], etag: 'e0' });
      return { name: `projects/lesson-lit/secrets/${id}` };
    }
    const name = /secrets\/([A-Z_]+):/.exec(path)?.[1];
    if (!state.has(name)) throw Error(`Google Cloud ${method} ${path} failed (404).`);
    if (path.endsWith(':getIamPolicy')) return structuredClone({ version: 1, etag: state.get(name).etag, bindings: state.get(name).bindings });
    if (path.endsWith(':setIamPolicy')) {
      if (failSet) return {};
      assert.equal(data.policy.etag, state.get(name).etag, 'the policy is written back with the etag it was read with');
      state.get(name).bindings = structuredClone(data.policy.bindings);
      state.get(name).etag = 'e' + calls.length;
      return data.policy;
    }
    throw Error('Unexpected request ' + method + ' ' + path);
  }
  return { request, state, calls };
}
const quiet = () => {};
const has = (bindings, role, member) => bindings.some((b) => b.role === role && !b.condition && b.members.includes(member));

test('the first run makes both empty slots and lets the callable manage their versions', async () => {
  const cloud = fakeCloud();
  const lines = [];
  const result = await setupStockKeys({ request: cloud.request, log: (line) => lines.push(line) });
  assert.equal(result.runtime, RUNTIME);
  assert.deepEqual([...cloud.state.keys()].sort(), [...STOCK_SECRETS].sort());
  for (const name of STOCK_SECRETS) for (const role of STOCK_ROLES) assert.ok(has(cloud.state.get(name).bindings, role, MEMBER), name + ' ' + role);
  assert.ok(cloud.calls[0].url.includes(`/functions/${STOCK_FUNCTION}?`), 'reads the deployed callable’s own identity first');
  assert.equal(lines.length, STOCK_SECRETS.length);
  assert.ok(lines.every((line) => /made, empty/.test(line)));
  assert.equal(cloud.calls.some((c) => /addVersion|:access|versions/.test(c.url)), false, 'never touches a key');
});

test('stockSearch may read the two slots and nothing more, and stockCopy is given nothing', async () => {
  const reader = 'stock-search@lesson-lit.iam.gserviceaccount.com';
  const cloud = fakeCloud({ reader });
  const result = await setupStockKeys({ request: cloud.request, log: quiet });
  assert.equal(result.reader, reader);
  assert.deepEqual(STOCK_READER_ROLES, ['roles/secretmanager.secretAccessor']);
  for (const name of STOCK_SECRETS) {
    const roles = cloud.state.get(name).bindings.filter((b) => b.members.includes('serviceAccount:' + reader)).map((b) => b.role);
    assert.deepEqual(roles, [...STOCK_READER_ROLES]);
  }
  assert.equal(cloud.calls.some((c) => c.url.includes('stockCopy')), false);
  assert.ok(cloud.calls.filter((c) => c.method === 'POST').every((c) => /\/secrets[?/]/.test(c.url)), 'permissions are set on the slots only');
});

test('running again changes nothing and keeps any saved key', async () => {
  const cloud = fakeCloud();
  await setupStockKeys({ request: cloud.request, log: quiet });
  const before = cloud.calls.length;
  const lines = [];
  await setupStockKeys({ request: cloud.request, log: (line) => lines.push(line) });
  const again = cloud.calls.slice(before);
  assert.equal(again.some((c) => c.url.endsWith(':setIamPolicy')), false);
  assert.ok(lines.every((line) => /already there, any saved key kept/.test(line)));
});

test('other people’s access on a slot is kept, and a conditional grant is not mistaken for ours', async () => {
  const other = 'serviceAccount:someone-else@lesson-lit.iam.gserviceaccount.com';
  const cloud = fakeCloud({ secrets: { ELT_STOCK_PEXELS_API_KEY: [
    { role: 'roles/secretmanager.secretAccessor', members: [other] },
    { role: 'roles/secretmanager.secretVersionManager', members: [MEMBER], condition: { expression: 'false', title: 'never' } },
  ] } });
  await setupStockKeys({ request: cloud.request, log: quiet });
  const bindings = cloud.state.get('ELT_STOCK_PEXELS_API_KEY').bindings;
  assert.ok(has(bindings, 'roles/secretmanager.secretAccessor', other));
  for (const role of STOCK_ROLES) assert.ok(has(bindings, role, MEMBER));
  assert.ok(bindings.some((b) => b.condition), 'the conditional binding stays as it was');
});

test('if the callable isn’t deployed, nothing is made and the message says what to do', async () => {
  const cloud = fakeCloud({ deployed: false });
  await assert.rejects(setupStockKeys({ request: cloud.request, log: quiet }), /isn’t deployed, so its key slots were not set up/);
  assert.equal(cloud.calls.length, 1);
  assert.equal(cloud.state.size, 0);
});

test('an unexpected runtime identity stops before any change', async () => {
  for (const runtime of [null, '', 'not-an-account', 'evil@example.com']) {
    const cloud = fakeCloud({ runtime });
    await assert.rejects(setupStockKeys({ request: cloud.request, log: quiet }), /runtime identity is unavailable/);
    assert.equal(cloud.calls.length, 1, String(runtime));
  }
});

test('a permission that doesn’t stick fails the step', async () => {
  const cloud = fakeCloud({ failSet: true });
  await assert.rejects(setupStockKeys({ request: cloud.request, log: quiet }), /still lacks roles\/secretmanager/);
});

test('the deploy runs the set-up after the server functions, and nothing binds the stock slots', () => {
  const deploy = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const functionsStep = deploy.indexOf('- name: Deploy server functions');
  const setupStep = deploy.indexOf('node scripts/setup-stock-keys.mjs');
  assert.ok(functionsStep > 0 && setupStep > functionsStep, 'set-up comes after the functions are deployed');
  assert.ok(deploy.indexOf('- name: Deploy site') < setupStep && deploy.indexOf('- name: Deploy Firestore indexes') < setupStep, 'a failure here can’t stop the site, rules or indexes');
  assert.match(deploy.slice(functionsStep, deploy.indexOf('\n      - name:', functionsStep + 10)), /id: server-functions/);
  const source = readFileSync(new URL('../functions/stock/keys.js', import.meta.url), 'utf8');
  assert.match(source, /secrets: \[\]/);
  assert.equal(/defineSecret/.test(source), false);
  for (const name of STOCK_SECRETS) assert.equal(deploy.includes(name), false, 'the workflow never names or sets a stock key');
});
