// The call itself (src/lib/callEngine.ts), against a stand-in that keeps to Daily's own published types
// and documented events: one call object for the class's room and its groups' rooms, and what happens
// when a room won't open, hangs, stops, or something extra (background, noise) doesn't work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const source = await readFile('src/lib/callEngine.ts', 'utf8');
const types = await readFile('node_modules/@daily-co/daily-js/index.d.ts', 'utf8');

test('every event and method the engine uses is in the installed daily-js', () => {
  const events = new Set([...types.slice(types.indexOf('export type DailyEvent ='), types.indexOf(';', types.indexOf('export type DailyEvent ='))).matchAll(/'([a-z-]+)'/g)].map((m) => m[1]));
  const used = [...source.matchAll(/\bon\('([a-z-]+)'/g)].map((m) => m[1]).concat([...source.match(/\[('participant-joined'[^\]]*)\]/)[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]));
  assert.ok(used.length > 12);
  for (const e of used) assert.ok(events.has(e), 'Daily has no event called ' + e);
  const from = types.indexOf('export interface DailyCall {');
  const call = types.slice(from, types.indexOf('\n}', from));
  const methods = [...new Set([...source.matchAll(/\bc(?:o|all)?[!?]?\??\.([a-zA-Z]+)\??\.?\(/g)].map((m) => m[1]))].filter((m) => /^(join|leave|destroy|on|participants|local|setLocal|setInput|update|start|stop|send|enumerate|meeting)/.test(m));
  assert.ok(methods.length >= 14, methods.join());
  for (const m of methods) assert.ok(new RegExp(`\\n  ${m}[(<]`).test(call), 'Daily has no method called ' + m);
});

// A stand-in for the package: it joins, leaves, and fails as its documentation says. join() rejects and
// “error” is sent when a room can't be joined; “left-meeting” follows leave(); one object at a time.
globalThis.window = globalThis;
globalThis.localStorage = { m: { 'll.callNoise': '1', 'll.callBg': 'none' }, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
globalThis.location = { origin: 'https://example.test' };
class Fake {
  static live = null; static made = 0; static log = []; static sizes = []; static others = {}; static bad = {};
  static supportedBrowser() { return { supportsVideoProcessing: Fake.can }; } static can = true; static inputs = null; static camera = null; static seen = [];
  static getCallInstance() { return Fake.live ?? undefined; }
  static createCallObject() { if (Fake.live) throw Error('Duplicate DailyIframe instances are not allowed'); Fake.made++; return (Fake.live = new Fake()); }
  h = {}; room = ''; mic = false; cam = false;
  on(e, f) { (this.h[e] ??= []).push(f); return this; }
  emit(e, x = {}) { for (const f of this.h[e] ?? []) f({ action: e, ...x }); }
  async join(o) {
    if (this.room) throw Error('already joined');
    const bad = Fake.bad[o.url]; Fake.log.push('join ' + o.url);
    if (bad === 'hang') return new Promise(() => {});
    if (bad && (bad !== 'once' || delete Fake.bad[o.url])) { this.emit('error', { errorMsg: 'The room was deleted', error: { type: 'no-room' } }); throw Error('no-room'); }
    this.room = o.url; this.mic = !o.startAudioOff; this.setLocalVideo(!o.startVideoOff); this.token = o.token; this.emit('joined-meeting');
  }
  async leave() { if (!this.room) return; Fake.log.push('leave ' + this.room); this.room = ''; this.emit('left-meeting'); }
  async destroy() { Fake.live = null; Fake.log.push('destroy'); }
  participants() { return this.room ? { local: { session_id: 'me', user_name: 'Mia', local: true, owner: false, tracks: { audio: { state: this.mic ? 'playable' : 'off' }, video: { state: this.cam ? 'playable' : 'off' } } }, ...Fake.others } : {}; }
  localAudio() { return this.mic; } localVideo() { return this.cam; }
  setLocalAudio(v) { this.mic = v; } setLocalVideo(v) { this.cam = v; this.sent(); }
  // What the others see, each time anything about the camera changes. The worst case: nothing is behind the person while a background is put on, and on another camera.
  sent() { if (this.cam && this.room) Fake.seen.push(this.behind && this.behind !== 'none' ? this.behind : 'room'); }
  async startCamera(o) { this.mic = !o.startAudioOff; this.cam = !o.startVideoOff; this.emit('started-camera'); } async setInputDevicesAsync(d) { if (d.videoDeviceId) { this.behind = undefined; this.sent(); await Fake.camera?.(); this.sent(); } }
  async updateReceiveSettings(w) { Fake.sizes.push(w); }
  async updateInputSettings(s) { if (!Fake.inputs) throw Error('unsupported'); if (s.video) { this.behind = undefined; this.sent(); await Fake.inputs(s.video.processor); this.behind = s.video.processor.type; this.sent(); } }
  async enumerateDevices() { throw Error('unsupported'); }
}
globalThis.__FakeDaily = Fake;
const out = await mkdtemp(join(tmpdir(), 'call-engine-'));
await build({
  entryPoints: ['src/lib/callEngine.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(out, 'engine.mjs'), define: { __BUILD__: '"test"' },
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /^(@daily-co\/daily-js|react|firebase\/firestore|\.\/firebase|\.\/admin|\.\/ownCall|\.\/ownRoom)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: a.path === './ownCall' ? 'export class OwnCall{}' : a.path === './ownRoom' ? 'export class OwnRoom extends globalThis.__FakeDaily{constructor(){super();globalThis.__own=this}}' : a.path === '@daily-co/daily-js' ? 'export default globalThis.__FakeDaily' : a.path === 'react' ? 'export const useState=()=>[],useEffect=()=>{}' : a.path === './firebase' ? 'export const auth={currentUser:null},db={}' : a.path === './admin' ? 'export const currentOrg=()=>null' : 'export const collection=()=>({}),getDocs=async()=>({docs:[]}),doc=()=>({}),getDoc=async()=>({data(){},exists(){return false}}),setDoc=async()=>{}' }));
  } }],
});
const real = setTimeout;
const quick = async (f) => { globalThis.setTimeout = (g, ms, ...a) => real(g, Math.min(ms, 20), ...a); try { return await f(); } finally { globalThis.setTimeout = real; } };
const warn = console.warn, err = console.error;
let n = 0;
const fresh = async () => { Fake.live = null; Fake.made = 0; Fake.log = []; Fake.bad = {}; Fake.can = true; Fake.inputs = null; Fake.camera = null; Fake.seen = []; localStorage.m = { 'll.callNoise': '1', 'll.callBg': 'none' }; console.warn = console.error = () => {}; return import(pathToFileURL(join(out, 'engine.mjs')) + '?' + n++); };
test.afterEach(() => { console.warn = warn; console.error = err; });
const main = { url: 'https://d/class', title: 'Class', kind: 'video', classId: 'c1' };
const group = (x = 'g1') => ({ url: 'https://d/' + x, title: x, kind: 'video', classId: 'c1', group: x, camOff: true });

test('a background, the noise reduction and the device list can all fail, and the call goes on', async () => {
  const e = await fresh(); localStorage.m['ll.callBg'] = 'sage';
  await e.startEngine(main); await new Promise((r) => real(r, 5));
  assert.equal(e.engineState().status, 'joined');
  assert.match(e.engineState().error, /don.t work|doesn.t work/);
  e.setMic(false); assert.equal(Fake.live.mic, false);
  // The room was hidden before, so the camera waits for them, and then does as they say.
  assert.equal(Fake.live.cam, false); assert.match(e.engineState().error, /Your camera is off/); assert.deepEqual(Fake.seen, []);
  e.toggleCam(); assert.equal(Fake.live.cam, true); e.toggleCam(); assert.equal(Fake.live.cam, false);
});
const soon = (ms = 10) => new Promise((r) => real(r, ms));
const picture = () => { const put = []; Fake.inputs = async (p) => void put.push(p); globalThis.fetch = async (u) => ({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new TextEncoder().encode(u).buffer }); return put; };
const from = (p) => new TextDecoder().decode(p.config.source);
test('a background chosen under an old name is on, as the nearest new one, before the camera is', async () => {
  for (const [old, now] of [['study', 'reading-corner'], ['classroom', 'classroom'], ['evening', 'evening-in'], ['hills-and-sun', 'hills-and-sun'], ['rooms/study-books', 'rooms/study-books']]) {
    const e = await fresh(), put = picture(); localStorage.m['ll.callBg'] = old;
    await e.startEngine(main); assert.equal(Fake.live.cam, false); await soon();
    assert.equal(from(put[0]), `/backgrounds/${now}.jpg`); assert.equal(e.engineState().bg, now); assert.equal(Fake.live.cam, true); assert.deepEqual([...new Set(Fake.seen)], ['background-image']); assert.equal(e.engineState().error, undefined);
  }
  // One that no longer exists, a picture of their own from another day, and one that can't be fetched: blurred.
  for (const k of ['a-name-from-long-ago', 'own', 'study']) {
    const e = await fresh(), put = picture(); localStorage.m['ll.callBg'] = k; if (k === 'study') globalThis.fetch = async () => { throw Error('offline'); };
    await e.startEngine(main); await soon(); assert.equal(put[0].type, 'background-blur', k); assert.equal(Fake.live.cam, true); assert.deepEqual([...new Set(Fake.seen)], ['background-blur']);
  }
});
test('every old background has a new one', async () => {
  const at = join(out, 'backgrounds.mjs'); await build({ entryPoints: ['src/lib/backgrounds.ts'], bundle: true, format: 'esm', outfile: at });
  const { backgroundNow, BACKGROUNDS, drawnIn, drawnUnasked } = await import(pathToFileURL(at)), all = BACKGROUNDS.map((b) => b.k);
  assert.equal(new Set(all).size, 15); assert.equal(new Set(BACKGROUNDS.map((b) => b.label)).size, 15);
  for (const k of ['study', 'classroom', 'sage', 'paper', 'harbour', 'evening']) assert.ok(all.includes(backgroundNow(k)), k);
  assert.equal(backgroundNow('none'), 'none'); assert.equal(backgroundNow('blur'), 'blur'); assert.equal(backgroundNow('toString'), 'blur');
  for (const b of BACKGROUNDS) if (b.drawn) { assert.equal(drawnUnasked(b.k, 'plum'), 'plum'); for (const t of ['flame', 'clay', undefined]) assert.ok(!['flame', 'clay', undefined].includes(drawnUnasked(b.k, t)), 'Never near skin unless somebody chose it'); assert.equal(drawnIn(b.k, 'flame'), 'flame'); }
  else for (const f of ['', 'small/']) assert.ok((await readFile(`public/backgrounds/${f}${b.k}.jpg`)).length > 1000);
});
test('joining before the preview has put the background on: the camera waits for it', async () => {
  const e = await fresh(), put = picture(); let go; Fake.inputs = (p) => new Promise((r) => { put.push(p); go = r; }); localStorage.m['ll.callBg'] = 'blur';
  e.startPreview(main); await soon(); assert.equal(put.length, 1);
  await e.startEngine(main); await soon(); assert.equal(e.engineState().status, 'joined'); assert.equal(Fake.live.cam, false); assert.deepEqual(Fake.seen, []);
  go(); await soon(); assert.equal(Fake.live.cam, true); assert.equal(e.engineState().bg, 'blur'); assert.deepEqual(Fake.seen, ['background-blur']); assert.equal(Fake.made, 1);
  // Turned off while it waits: it stays off.
  const f = await fresh(); Fake.inputs = () => new Promise((r) => (go = r)); localStorage.m['ll.callBg'] = 'blur';
  await f.startEngine(main); f.toggleCam(); go(); await soon(); assert.equal(Fake.live.cam, false);
});
test('a background that can’t be put on is said in the preview, and then the camera is as they left it', async () => {
  const e = await fresh(); localStorage.m['ll.callBg'] = 'blur';
  e.startPreview(main); await soon(); assert.match(e.engineState().error, /doesn’t work on this device\. People will see your room/); assert.equal(e.engineState().bg, 'none');
  await e.startEngine(main); await soon(); assert.equal(Fake.live.cam, true); assert.equal(localStorage.m['ll.callBg'], 'blur', 'The next call tries again');
  // Failing only after Join: never seen before they know.
  const f = await fresh(); let no; Fake.inputs = () => new Promise((_, r) => (no = r)); localStorage.m['ll.callBg'] = 'blur';
  f.startPreview(main); await soon(); const joined = f.startEngine(main); no(Error('x')); await joined; await soon(); no(Error('x')); await soon();
  assert.equal(Fake.live.cam, false); assert.deepEqual(Fake.seen, []); assert.match(f.engineState().error, /Your camera is off/);
  // A browser where the call’s maker leaves backgrounds out without a word.
  const g = await fresh(); picture(); Fake.can = false; localStorage.m['ll.callBg'] = 'blur';
  await g.startEngine(main); await soon(); assert.equal(Fake.live.cam, false); assert.match(g.engineState().error, /in this browser/);
});
test('a background that stops during a call turns the camera off at once', async () => {
  const e = await fresh(); picture(); localStorage.m['ll.callBg'] = 'blur';
  await e.startEngine(main); await soon(); assert.equal(Fake.live.cam, true);
  Fake.live.emit('nonfatal-error', { type: 'audio-processor-error', errorMsg: 'x' }); assert.equal(Fake.live.cam, true);
  Fake.live.emit('nonfatal-error', { type: 'video-processor-error', errorMsg: 'x' }); assert.equal(Fake.live.cam, false); assert.match(e.engineState().error, /Your camera is off/); assert.equal(e.engineState().bg, 'none');
  e.turnOn('cam'); assert.equal(Fake.live.cam, true);
});
test('a background goes with the person to a group and back, and one that can’t be fetched leaves the one before', async () => {
  const e = await fresh(), put = picture(); localStorage.m['ll.callBg'] = 'blur';
  await e.startEngine(main); await soon(); await e.startEngine(group()); await soon(); await e.startEngine(main); await soon();
  assert.equal(put.length, 1, 'One call object keeps it'); assert.equal(Fake.live.cam, true); assert.equal(e.engineState().bg, 'blur');
  globalThis.fetch = async () => { throw Error('offline'); }; await e.setBackground('garden-window');
  assert.equal(e.engineState().bg, 'blur'); assert.equal(localStorage.m['ll.callBg'], 'blur'); assert.equal(Fake.live.cam, true); assert.match(e.engineState().error, /We couldn’t get that background/);
  await e.setBackground('none'); assert.equal(put.at(-1).type, 'none'); assert.equal(e.engineState().error, undefined); assert.equal(localStorage.m['ll.callBg'], 'none');
});
// Backgrounds that are put on when the test says so.
const byHand = () => { const put = picture(), gates = []; Fake.inputs = (p) => new Promise((yes, no) => { put.push(p); gates.push({ yes, no: () => no(Error('x')) }); }); return { put, gates }; };
const unseen = (why) => assert.ok(!Fake.seen.includes('room'), `${why}: ${Fake.seen}`);
test('None and then a background, pressed quickly with Join: the room isn’t seen while the first is still going', async () => {
  const e = await fresh(), { put, gates } = byHand(); localStorage.m['ll.callBg'] = 'blur';
  e.startPreview(main); await soon(); gates[0].yes(); await soon(); assert.equal(e.engineState().bg, 'blur');
  void e.setBackground('none'); await soon(); void e.setBackground('garden-window'); await soon();
  await e.startEngine(main); await soon(); assert.equal(Fake.live.cam, false); unseen('Joined');
  gates[1].yes(); await soon(); assert.equal(Fake.live.cam, false); unseen('None has come through'); assert.equal(put.at(-1).type, 'background-image');
  gates[2].yes(); await soon(); assert.equal(Fake.live.cam, true); assert.equal(e.engineState().bg, 'garden-window'); unseen('At the end'); assert.deepEqual([...new Set(Fake.seen)], ['background-image']);
});
test('in a call, the room isn’t seen while a background loads, is changed for another, or fails', async () => {
  const e = await fresh(), { gates } = byHand();
  await e.startEngine(main); await soon(); assert.equal(Fake.live.cam, true); Fake.seen = []; // no background: they are seen, as they chose
  // The first one: the camera waits from the moment it is chosen, also while its picture is fetched.
  let come; globalThis.fetch = (u) => new Promise((r) => (come = () => r({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new TextEncoder().encode(u).buffer })));
  void e.setBackground('garden-window'); assert.equal(Fake.live.cam, false); await soon(); come(); await soon(); assert.equal(Fake.live.cam, false); gates[0].yes(); await soon(); assert.equal(Fake.live.cam, true); unseen('The first');
  // Another: the one before stays until the new picture is here.
  void e.setBackground('classroom'); await soon(); assert.equal(Fake.live.cam, true); come(); await soon(); assert.equal(Fake.live.cam, false); gates[1].yes(); await soon(); assert.equal(Fake.live.cam, true); assert.equal(e.engineState().bg, 'classroom'); unseen('Another');
  // One that fails, twice: the camera stays off, and they are told.
  void e.setBackground('blur'); await soon(); gates[2].no(); await soon(); gates[3].no(); await soon(); assert.equal(Fake.live.cam, false); assert.match(e.engineState().error, /Your camera is off/); unseen('Failed');
  // Trying again after that, with the camera turned on knowingly in between.
  e.toggleCam(); assert.equal(Fake.live.cam, true); Fake.seen = []; void e.setBackground('blur'); assert.equal(Fake.live.cam, false); await soon(); gates[4].yes(); await soon(); assert.equal(Fake.live.cam, true); unseen('Tried again');
  // Turned off, by them or by the teacher, while it waits: it stays off.
  void e.setBackground('garden-window'); await soon(); come(); await soon(); e.toggleCam(); gates[5].yes(); await soon(); assert.equal(Fake.live.cam, false);
});
test('a background is put on again for another camera before it is seen', async () => {
  const e = await fresh(), { gates } = byHand(); let ready; Fake.camera = () => new Promise((r) => (ready = r)); localStorage.m['ll.callBg'] = 'blur';
  await e.startEngine(main); await soon(); gates[0].yes(); await soon(); assert.equal(Fake.live.cam, true);
  void e.useDevice('videoinput', 'c2'); await soon(); assert.equal(Fake.live.cam, false); ready(); await soon(); assert.equal(Fake.live.cam, false); gates[1].yes(); await soon(); assert.equal(Fake.live.cam, true); assert.equal(e.engineState().bg, 'blur'); assert.equal(e.engineState().cams, 'c2'); unseen('Another camera');
  // Before joining too, with Join pressed at once.
  const f = await fresh(), two = byHand(); Fake.camera = () => new Promise((r) => (ready = r)); localStorage.m['ll.callBg'] = 'blur';
  f.startPreview(main); await soon(); two.gates[0].yes(); await soon(); void f.useDevice('videoinput', 'c2'); await soon(); await f.startEngine(main); await soon(); assert.equal(Fake.live.cam, false); ready(); await soon(); two.gates[1].yes(); await soon(); assert.equal(Fake.live.cam, true); unseen('Another camera in the preview');
  // Without a background nothing waits.
  const g = await fresh(); await g.startEngine(main); await soon(); await g.useDevice('videoinput', 'c2'); assert.equal(Fake.live.cam, true);
});
test('to a group and back, and from one tool to the other, with a background still on its way', async () => {
  const e = await fresh(), { gates } = byHand(); localStorage.m['ll.callBg'] = 'blur';
  await e.startEngine(main); await soon(); await e.startEngine(group()); await soon(); assert.equal(Fake.live.cam, false); await e.startEngine(main); await soon(); assert.equal(Fake.live.cam, false); unseen('Moving');
  for (const g of gates) g.yes(); await soon(); assert.equal(Fake.live.cam, true, 'The camera was on, so it comes back'); unseen('Back');
  // To our own tool, which has none, and to Daily again.
  const own = { url: 'own:class-c1', title: 'Class', kind: 'video', classId: 'c1' }; await e.startEngine(own); await soon(); assert.equal(globalThis.__own.cam, false); assert.match(e.engineState().error, /Backgrounds don’t work in this call\. Your camera is off/); unseen('Our own tool');
  await e.startEngine(main); for (let i = 0; i < 3; i++) { await soon(); gates.at(-1).yes(); } await soon(); unseen('Daily again');
});
test('our own tool has no backgrounds: said before joining, and without a preview the camera waits', async () => {
  const own = { url: 'own:class-1', title: 'Class', kind: 'video', classId: 'c9' }, e = await fresh(); localStorage.m['ll.callBg'] = 'sage';
  e.startPreview(own); await soon(); assert.match(e.engineState().error, /Backgrounds don’t work in this call\. People will see your room/);
  await e.startEngine(own); await soon(); assert.equal(e.engineState().status, 'joined'); assert.equal(e.engineState().error, undefined); assert.equal(globalThis.__own.cam, true);
  const f = await fresh(); localStorage.m['ll.callBg'] = 'sage';
  await f.startEngine(own); await soon(); assert.equal(globalThis.__own.cam, false); assert.match(f.engineState().error, /Your camera is off/); f.toggleCam(); assert.equal(globalThis.__own.cam, true);
});
test('to a group and back is one call object, in one room at a time, with the camera as it was', async () => {
  const e = await fresh();
  await e.startEngine(main); e.toggleCam();
  await e.startEngine(group()); assert.equal(Fake.live.cam, false);
  await e.startEngine(group('g2')); await e.startEngine({ ...main, micOff: true });
  assert.equal(Fake.made, 1);
  assert.deepEqual(Fake.log, ['join https://d/class', 'leave https://d/class', 'join https://d/g1', 'leave https://d/g1', 'join https://d/g2', 'leave https://d/g2', 'join https://d/class']);
  assert.equal(Fake.live.cam, false); assert.equal(Fake.live.mic, false); assert.equal(e.engineState().status, 'joined');
});
test('a group’s room that fails once is tried again with a new call object, without an error on the screen', async () => {
  const e = await fresh();
  await e.startEngine(main); Fake.bad['https://d/g1'] = 'once';
  await e.startEngine(group());
  assert.equal(e.engineState().status, 'joined'); assert.equal(Fake.live.room, 'https://d/g1'); assert.equal(Fake.made, 2);
});
test('a group’s room that never opens says so, and the class’s call is still there to go back to, camera still off', async () => {
  const e = await fresh();
  await e.startEngine(main); e.toggleCam(); Fake.bad['https://d/g1'] = 'always';
  await e.startEngine(group()); assert.equal(e.engineState().status, 'error');
  await e.startEngine({ ...main });
  assert.equal(e.engineState().status, 'joined'); assert.equal(Fake.live.room, 'https://d/class'); assert.equal(Fake.live.cam, false);
});
test('a change of room that hangs is given up, and leaving still works', async () => {
  const e = await fresh();
  await e.startEngine(main); Fake.bad['https://d/g1'] = 'hang';
  void quick(() => e.startEngine(group()).then(() => {}));
  await new Promise((r) => real(r, 60)); // the change gave up; the second try is on a new object
  assert.equal(Fake.made, 2);
  await quick(() => (e.stopEngine(), new Promise((r) => real(r, 80))));
  assert.equal(e.engineState().status, 'idle'); assert.equal(Fake.live, null);
});
test('removed from the room by Daily: the call closes here, once', async () => {
  const e = await fresh(); let ended = 0; e.onEngineEnded(() => ended++);
  await e.startEngine(main); Fake.live.room = ''; Fake.live.emit('left-meeting');
  assert.equal(ended, 1); assert.equal(e.engineState().status, 'idle');
});
test('the server is told that a call is over only once it has been left, and also when leaving hangs', async () => {
  const e = await fresh(); await e.startEngine(main);
  const order = [], leave = Fake.live.leave.bind(Fake.live);
  Fake.live.leave = async () => { await new Promise((r) => real(r, 40)); await leave(); order.push('left, and what it used written down'); };
  e.stopEngine(); await e.engineLeft(); order.push('the server is told');
  assert.deepEqual(order, ['left, and what it used written down', 'the server is told']);
  await e.startEngine(main); Fake.live.leave = () => new Promise(() => {});
  await quick(async () => { e.stopEngine(); await e.engineLeft(); });
});
test('our own connection dropping shows, and clears when it is back', async () => {
  const e = await fresh();
  await e.startEngine(main); Fake.live.emit('network-connection', { type: 'signaling', event: 'interrupted' }); assert.equal(e.engineState().lost, true);
  Fake.live.emit('network-connection', { type: 'signaling', event: 'connected' }); assert.equal(e.engineState().lost, false);
});
test('a blocked microphone is told apart from a camera that isn’t there', async () => {
  const e = await fresh();
  await e.startEngine(main); Fake.live.emit('camera-error', { errorMsg: { errorMsg: 'x' }, error: { type: 'not-found', missingMedia: ['video'], msg: 'x' } }); assert.ok(!e.engineState().micBlocked);
  Fake.live.emit('camera-error', { errorMsg: { errorMsg: 'x' }, error: { type: 'permissions', blockedBy: 'user', blockedMedia: ['audio'], msg: 'x' } }); assert.equal(e.engineState().micBlocked, true);
});
test('the call asks for each picture at the size it is drawn: small in a row, full when it is large, and only when that changes', async () => {
  const e = await fresh(); let sized;
  globalThis.ResizeObserver = class { constructor(f) { sized = f; } observe() { sized(); } disconnect() {} };
  Fake.sizes = []; Fake.others = { a: { session_id: 'a', user_name: 'Leo', local: false, tracks: {} } };
  await e.startEngine(main);
  const el = { clientHeight: 90 }, stop = e.pictureAt('a', el);
  await new Promise((r) => real(r, 450)); assert.deepEqual(Fake.sizes, [{ a: { video: { layer: 0 } } }]);
  el.clientHeight = 700; sized(); await new Promise((r) => real(r, 450)); assert.deepEqual(Fake.sizes[1], { a: { video: { layer: 2 } } });
  sized(); await new Promise((r) => real(r, 450)); assert.equal(Fake.sizes.length, 2);
  stop(); Fake.others = {};
});
test('our own tool before joining: only this browser is asked, and the call goes on with what is open there', async () => {
  const has = { document: Object.getOwnPropertyDescriptor(globalThis, 'document'), navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
  const asked = globalThis.__asked = [], opened = [], bad = {};
  const getUserMedia = async (c) => {
    const kind = c.audio ? 'audio' : 'video';
    if (bad[kind]) throw Object.assign(Error('no'), { name: 'NotAllowedError' });
    const t = { kind, readyState: 'live', enabled: true, addEventListener() {}, getSettings: () => ({}), stop() { this.readyState = 'ended'; }, applyConstraints: async () => {} };
    opened.push(t); return { getTracks: () => [t] };
  };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: Object.assign(new EventTarget(), { getUserMedia }) } });
  globalThis.document = new EventTarget(); globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
  const stub = "const no=()=>()=>{};export const getFunctions=()=>({}),httpsCallable=()=>async(d)=>(globalThis.__asked.push(d.do),{data:{uid:'u',name:'Mia',role:'learner',key:'k',host:false,relay:true,ice:[],seconds:9000}}),ref=()=>({}),onValue=no,onChildAdded=no,onDisconnect=()=>({remove(){},cancel(){}}),push=async()=>{},remove=async()=>{},set=async()=>{},update=async()=>{},serverTimestamp=()=>1,app={},rtdb={}";
  try {
    await build({ entryPoints: ['src/lib/ownCall.ts'], bundle: true, format: 'esm', platform: 'node', outfile: join(out, 'own.mjs'), plugins: [{ name: 'stubs', setup(b) { b.onResolve({ filter: /^(firebase\/.*|\.\/firebase)$/ }, (a) => ({ path: a.path, namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: stub })); } }] });
    const { OwnCall } = await import(pathToFileURL(join(out, 'own.mjs'))), make = () => { const c = new OwnCall(), said = []; for (const e of ['camera-error', 'started-camera', 'joined-meeting', 'left-meeting']) c.on(e, (x) => said.push([e, x.error?.blockedMedia?.[0]].filter(Boolean).join(' '))); return { c, said }; };
    const { c, said } = make();
    assert.deepEqual(c.participants(), {}); await c.startCamera({});
    let me = c.participants().local; assert.equal(me.local, true); assert.equal(me.tracks.video.persistentTrack, opened.find((t) => t.kind === 'video')); assert.deepEqual(asked, [], 'Nobody else knows yet');
    c.setLocalVideo(false); assert.equal(opened.find((t) => t.kind === 'video').readyState, 'ended', 'The camera’s light goes out'); assert.equal(c.participants().local.tracks.video.state, 'off');
    await c.join({ url: 'own:o-1', startVideoOff: true }); await new Promise((r) => real(r, 5));
    assert.deepEqual(asked, ['join']); assert.equal(opened.length, 2, 'The microphone isn’t asked for again'); assert.equal(c.localAudio(), true); assert.equal(c.localVideo(), false); assert.equal(c.participants().local.user_name, 'Mia');
    await c.leave(); assert.ok(opened.every((t) => t.readyState === 'ended')); assert.deepEqual(said, ['started-camera', 'joined-meeting', 'left-meeting']);
    // On in the preview and off when joining: both are let go of.
    const o = make(); await o.c.startCamera({}); await o.c.join({ url: 'own:o-1', startVideoOff: true, startAudioOff: true }); const [mic, cam] = opened.slice(-2); assert.equal(mic.enabled, false); assert.equal(cam.readyState, 'ended'); await o.c.leave(); asked.pop();
    // Blocked: said as it is, and closing without joining lets go of the rest without a word to the server.
    bad.video = true; const b = make(); await b.c.startCamera({}); assert.deepEqual(b.said, ['camera-error video', 'started-camera']); assert.equal(b.c.localVideo(), false); assert.equal(b.c.localAudio(), true);
    await b.c.leave(); await b.c.destroy(); assert.ok(opened.every((t) => t.readyState === 'ended')); assert.deepEqual(asked.filter((x) => x !== 'left'), ['join']); assert.ok(!b.said.includes('left-meeting'));
  } finally { for (const [k, d] of Object.entries(has)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});
