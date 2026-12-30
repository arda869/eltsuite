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
test('class calls can be chosen only with both of their keys, and the function has those only then', () => {
  const env = (...on) => Object.fromEntries(['TURN_ID', 'TURN_TOKEN', 'SFU_ID', 'SFU_TOKEN'].map((k) => ['ELT_CALLS_' + k, String(on.includes(k))]));
  for (const on of [[], ['SFU_ID'], ['SFU_TOKEN'], ['TURN_ID', 'TURN_TOKEN']]) assert.equal(callKeys(env(...on)).classes, false);
  const bound = (e) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', "import {ownCall} from './functions/calls/index.js'; console.log(JSON.stringify(ownCall.__endpoint.secretEnvironmentVariables.map((x) => x.key)))"], { env: { ...process.env, ...e }, encoding: 'utf8' }));
  assert.deepEqual(bound(env('SFU_ID')), []); assert.deepEqual(bound(env('SFU_ID', 'SFU_TOKEN')), CLASS_CALLS_PROVEN ? ['CLOUDFLARE_SFU_APP_ID', 'CLOUDFLARE_SFU_APP_TOKEN'] : []);
});
test('class calls stay shut until they are proven, whatever keys there are', () => {
  const all = Object.fromEntries(['TURN_ID', 'TURN_TOKEN', 'SFU_ID', 'SFU_TOKEN'].map((k) => ['ELT_CALLS_' + k, 'true'])), k = callKeys(all);
  assert.equal(k.connected, true); assert.equal(k.classes, CLASS_CALLS_PROVEN); assert.equal(callKeys({}).classes, false);
});
test('nothing in the browser names the keys’ values or Cloudflare’s key address', () => {
  for (const f of ['src/lib/ownCall.ts', 'src/lib/callTools.ts', 'src/lib/studio.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /rtc\.live\.cloudflare|Bearer/);
});

test('a class call: faces are small, the teacher at most middle, and only one made larger is large', () => {
  const ask = (high, teacher = false, larger = false) => P.askFor({ high, teacher, larger });
  assert.deepEqual([ask(0), ask(144), ask(600), ask(900)], [-1, 0, 0, 0]);
  assert.deepEqual([ask(144, true), ask(300, true), ask(900, true)], [0, 1, 1]);
  assert.deepEqual([ask(150, false, true), ask(380, false, true), ask(800, false, true), ask(0, false, true)], [0, 1, 2, -1]);
});
test('a quiet face is calm, a speaker’s smooth, and larger sizes are made only when asked for', () => {
  const q = P.classSizes({ talking: false, most: 0, short: 720 }), t = P.classSizes({ talking: true, most: 2, short: 720 });
  assert.deepEqual(q.map((e) => e.active), [true, false, false]); assert.deepEqual(t.map((e) => e.active), [true, true, true]);
  assert.ok(q[0].maxBitrate <= 90_000 && q[0].maxFramerate >= 8 && q[0].maxFramerate <= 10 && q[0].scaleResolutionDownBy === 4);
  assert.ok(t[0].maxBitrate === 180_000 && t[0].maxFramerate === 15);
  assert.equal(P.classSizes({ talking: false, most: 0, short: 120 })[0].scaleResolutionDownBy, 1); // a small camera isn’t made smaller still
  const now = 100_000, talk = (mine, others, lastAt = 0) => P.isTalking({ mine, others, lastAt, now });
  assert.deepEqual([talk(0.3, []), talk(0.3, [0.5]), talk(0.3, [0.5, 0.6]), talk(0, []), talk(0, [], now - 3000), talk(0, [], now - 6000)], [true, true, false, false, true, false]);
});
test('silence is asked for on our microphone’s line only', () => {
  const line = (mid) => `m=audio 9 UDP/TLS/RTP/SAVPF 111 63\r\na=mid:${mid}\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\na=rtpmap:63 red/48000/2\r\na=fmtp:63 111/111\r\n`, sdp = 'v=0\r\n' + line('0') + line('3'), out = P.quietWhenSilent(sdp, '0');
  assert.equal(out, 'v=0\r\n' + line('0').replace('useinbandfec=1', 'useinbandfec=1;usedtx=1') + line('3')); assert.equal(P.quietWhenSilent(out, '0'), out);
  assert.match(P.quietWhenSilent('v=0\r\n' + line('0').replace(/a=fmtp:111.*\r\n/, ''), '0'), /opus\/48000\/2\r\na=fmtp:111 usedtx=1\r\n/);
});
test('a connection of a class call: silence is not a fault, and a dead one is noticed', () => {
  // Every two seconds the call looks at each connection, as ownRoom.ts does. `says(second)`: what the browser counts then.
  const watch = (says, { from = 0, step = 2, seconds = 60 } = {}) => { let was = { answers: 0, bytes: 0 }, looks = 0, moved = from; for (let t = from + step; t <= seconds; t += step) { const now = says(t); if (P.signOfLife(was, now)) { looks = 0; moved = t; } else looks++; was = now; if (P.isDead({ up: true, ever: true, quietFor: (t - moved) * 1000, quietLooks: looks, downFor: 0 })) return t; } return null; };
  assert.equal(watch((t) => ({ answers: Math.floor(t / 4), bytes: 500 })), null); // microphones silent, cameras off: only the checks are answered
  assert.equal(watch((t) => ({ answers: 40 - Math.floor(t / 4), bytes: 500 })), null); // an old way through is forgotten, and the count goes down
  assert.equal(watch((t) => ({ answers: 3, bytes: t * 100 })), null);
  const at = watch((t) => ({ answers: Math.min(5, Math.floor(t / 4)), bytes: 500 })); assert.ok(at > 20 && at <= 32, `cut after 20 s, noticed at ${at}`);
  // A page that couldn't look for a long time hasn't seen that nothing came; it finds out if that goes on.
  const busy = { up: true, ever: true, downFor: 0 }; assert.equal(P.isDead({ ...busy, quietFor: 30000, quietLooks: 1 }), false); assert.equal(P.isDead({ ...busy, quietFor: 30000, quietLooks: 4 }), true);
  // The browser itself says it is down.
  const down = { up: false, quietFor: 0, quietLooks: 2 }; assert.equal(P.isDead({ ...down, quietLooks: 1, ever: true, downFor: 9000 }), false); assert.deepEqual([3000, 5000].map((downFor) => P.isDead({ ...down, ever: true, downFor })), [false, true]); assert.deepEqual([5000, 13000].map((downFor) => P.isDead({ ...down, ever: false, downFor })), [false, true]);
});
test('a line the server closed is noticed, whichever comes first: the record or our own answer', () => {
  const had = new Set(), record = (v) => { if (v) had.add(v); return v; };
  assert.equal(P.closedByServer('a1', record(undefined), had), false); // our line isn't on the record yet
  // The record comes first, and only then do we know the line's name; later the teacher turns the microphone off.
  record('a1'); assert.equal(P.closedByServer('a1', 'a1', had), false); assert.equal(P.closedByServer('a1', record(undefined), had), true);
  // Turned on again: a new line, not taken for the closed one.
  assert.equal(P.closedByServer('a2', record(undefined), had), false); record('a2'); assert.equal(P.closedByServer('a2', 'a2', had), false); assert.equal(P.closedByServer('a2', undefined, had), true);
});
test('the words the call journeys wait for are the words in the app', () => {
  const words = ['test/own-calls-ui.mjs', 'test/own-rooms-ui.mjs'].flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/getByText\('([^']+)'/g)].map((m) => m[1].replace(/^Mia /, ''))); // the app puts the name in
  const app = execFileSync('git', ['grep', '-h', '-e', '[A-Za-z]', '--', 'src/components/rooms', 'src/components/CallScreen.tsx', 'src/components/VideoCall.tsx', 'src/components/CallDock.tsx', 'src/pages/admin', 'src/lib/callEngine.ts', 'src/lib/ownCall.ts', 'src/lib/calls.ts', 'src/lib/callTools.ts', 'functions/calls'], { encoding: 'utf8', maxBuffer: 1e8 });
  assert.ok(words.length > 5); assert.deepEqual(words.filter((w) => !app.includes(w)), []);
});
test('a connection still being made is not thrown away because something about the network changed', () => {
  // A busy computer needs 6 seconds to make one, and the browser says every second that its guess of the speed changed.
  for (let t = 0; t <= 6000; t += 1000) assert.equal(P.giveUp({ up: false, ever: false, downFor: t }), false);
  assert.equal(P.giveUp({ up: false, ever: false, downFor: 9000 }), true); // it won't come
  assert.deepEqual([500, 3000].map((downFor) => P.giveUp({ up: false, ever: true, downFor })), [false, true]); // it was up, and broke
  assert.equal(P.giveUp({ up: true, ever: true, downFor: 60000 }), false);
});
test('what came through the relay is told from what came directly', () => {
  const stats = (type) => [{ id: 'T', type: 'transport', bytesReceived: 5000, selectedCandidatePairId: 'P' }, { id: 'P', type: 'candidate-pair', localCandidateId: 'L', bytesReceived: 4000 }, { id: 'L', type: 'local-candidate', candidateType: type }];
  assert.deepEqual(['relay', 'host', 'srflx'].map((t) => { const { got, relay } = P.whatCame(stats(t)); return [got, relay]; }), [[5000, true], [5000, false], [5000, false]]);
  assert.deepEqual([P.whatCame([]).got, P.whatCame([]).relay], [0, false]);
});
test('a connection’s figures are read before it is closed, and it is closed also when they never come', async () => {
  let open = true; const stats = (n) => new Map([['T', { id: 'T', type: 'transport', bytesReceived: n, selectedCandidatePairId: 'P' }], ['P', { id: 'P', type: 'candidate-pair', localCandidateId: 'L' }], ['L', { id: 'L', candidateType: 'relay' }]]);
  // As a browser does: nothing is left of the figures once it is closed.
  const pc = { getStats: async () => { await new Promise((r) => setTimeout(r, 20)); return open ? stats(9000) : new Map(); }, close: () => { open = false; } };
  assert.equal(await P.closeCounted(pc, 4000), 5000); assert.equal(open, false);
  open = true; assert.equal(await P.closeCounted({ ...pc, getStats: () => new Promise(() => {}) }, 4000), 0); assert.equal(open, false);
});
