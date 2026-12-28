// Our own calls: what the browser decides (src/lib/ownCallPlan.ts), the server's rules for who gets in and
// what a call used (functions/calls), and that nothing about the relay's key can stop a release or be seen.
import { callKeys, CLASS_CALLS_PROVEN } from '../functions/calls/keys.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { transformSync } = createRequire(require.resolve('vite/package.json'))('esbuild');
const P = await import('data:text/javascript,' + encodeURIComponent(transformSync(readFileSync('src/lib/ownCallPlan.ts', 'utf8'), { loader: 'ts', format: 'esm' }).code));
const { toolFor, usedBy, CALL_MS } = await import('../functions/calls/own-core.js');
const { turnService, RelayError } = await import('../functions/calls/turn.js');

test('a connection that drops: the same one is helped first, then a new one is made, and nothing is tried without the internet', () => {
  const o = { down: 0, tries: 0, since: 0, online: true, failed: false };
  assert.equal(P.nextMove({ ...o, down: 500 }), 'wait');
  assert.equal(P.nextMove({ ...o, down: 1500 }), 'ice');
  assert.equal(P.nextMove({ ...o, failed: true }), 'ice');
  assert.equal(P.nextMove({ ...o, down: 9000, tries: 1, since: 3000 }), 'wait');
  assert.equal(P.nextMove({ ...o, down: 9000, tries: 1, since: 8000 }), 'ice');
  assert.equal(P.nextMove({ ...o, down: 30000, tries: 2, since: 9500 }), 'fresh');
  assert.equal(P.nextMove({ ...o, down: 9e6, tries: 900, since: 15001 }), 'fresh'); // it never gives up, and never waits longer than this
  assert.equal(P.nextMove({ ...o, down: 30000, tries: 5, since: 60000, online: false }), 'wait');
});
test('whose connection it is: theirs only when their page has gone quiet while ours is heard', () => {
  assert.equal(P.whoseFault({ online: false, heardAgo: 40000 }), 'mine');
  assert.equal(P.whoseFault({ online: true, heardAgo: 3000 }), 'mine');
  assert.equal(P.whoseFault({ online: true, heardAgo: 20000 }), 'theirs');
});
test('with a learner in the call, no address but the relay’s leaves the browser', () => {
  const at = (t) => `candidate:1 1 udp 1 192.0.2.7 5000 typ ${t} raddr 0.0.0.0 rport 0`;
  assert.deepEqual(['host', 'srflx', 'prflx', 'relay'].map((t) => P.mayTell(at(t), true)), [false, false, false, true]);
  assert.equal(P.mayTell(at('host'), false), true);
});
test('a picture is sent at the size it is seen, and what the teacher turned off stays off until its owner turns it on', () => {
  assert.ok(P.sendFor(0).bits < P.sendFor(1).bits && P.sendFor(1).bits < P.sendFor(2).bits);
  assert.equal(P.heldOff(undefined, 5), false); assert.equal(P.heldOff(10, 5), true); assert.equal(P.heldOff(10, 11), false);
  assert.notEqual(P.leads('a', 'b'), P.leads('b', 'a'));
});
test('Daily is what every call uses until a super admin chooses otherwise, and also then when a key is missing', () => {
  assert.equal(toolFor(undefined, 'oneToOne', true), 'daily'); assert.equal(toolFor({ together: 'own' }, 'oneToOne', true), 'daily');
  assert.equal(toolFor({ oneToOne: 'own' }, 'oneToOne', false), 'daily'); assert.equal(toolFor({ oneToOne: 'own' }, 'oneToOne', true), 'own');
});
test('what a call used: its length, everyone’s minutes and the data, never more than is possible', () => {
  const s = 1e12, m = 60000;
  assert.deepEqual(usedBy({ a: { x: { from: s, to: s + 10 * m, got: 5e6 } }, b: { y: { from: s + 2 * m, to: s + 10 * m, got: 6e6 } } }, s, s + 11 * m), { from: s, length: 10, minutes: 18, bytes: 11e6 });
  assert.deepEqual(usedBy(null, s, s), { from: 0, length: 0, minutes: 0, bytes: 0 });
  const wild = usedBy({ a: { x: { from: 1, to: s * 9, got: 1e15 } } }, s, s + m);
  assert.equal(wild.length, 1); assert.ok(wild.bytes < 6e7);
  assert.equal(usedBy({ a: { x: { from: 'a', to: NaN, got: -1 } } }, s, s + CALL_MS).minutes, 0);
});
test('the relay’s key is only in the request to the relay: not in what comes back, nor in an error', async () => {
  let sent;
  const good = turnService({ keyId: 'id1', token: 'SECRET', fetcher: async (u, o) => { sent = { u, o }; return new Response(JSON.stringify({ iceServers: [{ urls: ['stun:s'] }, { urls: ['turn:t'], username: 'u', credential: 'c' }] }), { status: 201 }); } });
  const got = await good.servers(60);
  assert.equal(sent.u, 'https://rtc.live.cloudflare.com/v1/turn/keys/id1/credentials/generate-ice-servers'); assert.equal(sent.o.headers.Authorization, 'Bearer SECRET'); assert.deepEqual(JSON.parse(sent.o.body), { ttl: 60 });
  assert.ok(!JSON.stringify(got).includes('SECRET')); assert.equal(got.user, 'u');
  for (const f of [async () => new Response('SECRET', { status: 403 }), async () => { throw Error('SECRET'); }, async () => new Response('{}', { status: 201 })])
    await assert.rejects(turnService({ keyId: 'i', token: 'SECRET', fetcher: f }).servers(60), (e) => e instanceof RelayError && !String(e).includes('SECRET'));
});
for (const [id, token] of [['false', 'false'], ['true', 'false'], ['true', 'true']])
  test(`the function is there with the keys ${id}/${token}, and is bound to them only when both are`, () => {
    const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', "import {ownCall} from './functions/calls/index.js'; console.log(JSON.stringify(ownCall.__endpoint.secretEnvironmentVariables))"], { env: { ...process.env, ELT_CALLS_TURN_ID: id, ELT_CALLS_TURN_TOKEN: token }, encoding: 'utf8' }));
    assert.deepEqual(out.map((x) => x.key), id === 'true' && token === 'true' ? ['CLOUDFLARE_TURN_KEY_ID', 'CLOUDFLARE_TURN_KEY_TOKEN'] : []);
  });
test('class calls stay shut until they are proven, whatever keys there are', () => {
  const all = Object.fromEntries(['TURN_ID', 'TURN_TOKEN', 'SFU_ID', 'SFU_TOKEN'].map((k) => ['ELT_CALLS_' + k, 'true'])), k = callKeys(all);
  assert.equal(k.connected, true); assert.equal(k.classes, CLASS_CALLS_PROVEN); assert.equal(callKeys({}).classes, false);
});
test('nothing in the browser names the keys’ values or Cloudflare’s key address', () => {
  for (const f of ['src/lib/ownCall.ts', 'src/lib/callTools.ts', 'src/lib/studio.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /rtc\.live\.cloudflare|Bearer/);
});
