import { coveringNow } from '../../functions/learning/cover-rules.js';
import { useEffect, useState } from 'react';
import type { DailyCall, DailyParticipant } from '@daily-co/daily-js';
import type { OpenCall } from './calls';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { currentOrg } from './admin';
import { askFor } from './ownCallPlan';
import { backgroundNow, backgroundPicture, BACKGROUNDS, drawnIn, drawnUnasked, nearSkin } from './backgrounds';

async function hostKeyFor(url: string): Promise<string | undefined> {
  const room = url.split('/').filter(Boolean).pop() ?? '';
  if (!room.startsWith('r-')) return undefined;
  const s = await getDoc(doc(db, 'callRooms', room, 'host', 'key')).catch(() => null);
  return (s?.data()?.token as string | undefined) || undefined;
}

// The call itself, on Daily's call object: no Daily screen, only the camera and microphone
// streams, which our own call screen draws. One call at a time; it lives outside React, so it
// keeps going while the person moves around the app.

export type Tile = {
  id: string;
  name: string;
  local: boolean;
  owner: boolean;
  audio: boolean;
  video: boolean;
  screen: boolean;
  videoTrack?: MediaStreamTrack;
  audioTrack?: MediaStreamTrack;
  screenTrack?: MediaStreamTrack;
  screenAudioTrack?: MediaStreamTrack;
  network?: 'good' | 'warning' | 'bad' | 'unknown';
  joinedAt?: number;
  key?: string; // their ELT Suite id, for their picture
  role?: 'teacher' | 'learner' | 'guest';
  avatar?: string;
  photo?: string;
};
export type Me = { name: string; key?: string; role: 'teacher' | 'learner' | 'guest'; avatar?: string; photo?: string };
// What a teacher can do to everyone, or to one person: off at once, or a request to turn on.
export type HostCmd = 'mute' | 'camOff' | 'askMic' | 'askCam';
export type Device = { id: string; label: string; kind: 'audioinput' | 'videoinput' | 'audiooutput' };
export type EngineState = {
  status: 'idle' | 'preview' | 'joining' | 'joined' | 'error';
  error?: string;
  call: OpenCall | null;
  tiles: Tile[];
  speaker?: string;
  mic: boolean;
  cam: boolean;
  sharing: boolean;
  bg: string; // what is behind them now: 'none', 'blur', one of ours (backgrounds.ts), or 'own' for a picture of theirs
  noise: boolean; // background noise taken out
  hands: Record<string, number>; // raised hands: participant id → when
  startedAt?: number;
  devices: Device[];
  mics?: string;
  cams?: string;
  ask?: { what: 'mic' | 'cam'; by: string } | null; // a teacher asked you to turn something on
  larger?: string; // the one face this person made larger, in a class call on our own tool
  micBlocked?: boolean; // the browser doesn't let this page use the microphone
  camBlocked?: boolean; // or the camera (known before joining: startPreview)
  lost?: boolean; // our own connection has gone and is being made again
  note?: string | null; // a short note: "Your teacher turned off your microphone"
};

const blank = (): EngineState => ({ status: 'idle', call: null, tiles: [], mic: true, cam: false, sharing: false, bg: 'none', noise: true, hands: {}, devices: [], error: undefined, speaker: undefined, lost: false, note: null, ask: null, micBlocked: undefined, camBlocked: undefined });
let st: EngineState = blank();
let co: DailyCall | null = null;
let queue: Promise<unknown> = Promise.resolve();
let me: Me = { name: 'Guest', role: 'guest' };
let ended: (() => void) | null = null;
export const onEngineEnded = (f: () => void) => void (ended = f);
// A call on our own tool goes on in a Daily room when a third person comes or our tool can't carry it.
let moved: ((url: string) => void) | null = null;
export const onEngineMoved = (f: (url: string) => void) => void (moved = f);
// This week's video is used, so the lesson goes on without a call.
let noVideo: ((why: string) => void) | null = null;
export const onNoVideo = (f: (why: string) => void) => void (noVideo = f);
/** On our own tool (ownCall.ts), not Daily. The server chooses when a call starts. */
export const isOwn = (url: string) => url.startsWith('own:');
/** A class's call on our own tool. */
export const isOwnClass = (url: string) => url.startsWith('own:class-');
const subs = new Set<(s: EngineState) => void>();
const emit = (p: Partial<EngineState>) => {
  st = { ...st, ...p };
  subs.forEach((f) => f(st));
};
export const engineState = () => st;
export function useEngine() {
  const [s, setS] = useState(st);
  useEffect(() => {
    subs.add(setS);
    setS(st);
    return () => void subs.delete(setS);
  }, []);
  return s;
}
export const setCallMe = (m: Me) => void (me = { ...m, name: m.name.trim() || 'Guest' });
export const callMe = () => me;

const track = (p: DailyParticipant, k: 'audio' | 'video' | 'screenVideo' | 'screenAudio') => {
  const t = p.tracks?.[k];
  return t && (t.state === 'playable' || t.state === 'loading' || t.state === 'interrupted') ? t.persistentTrack : undefined;
};
const tileOf = (p: DailyParticipant): Tile => ({
  ...((p.userData as Partial<Tile> | undefined) ?? {}),
  id: p.session_id,
  name: p.user_name || 'Guest',
  local: p.local,
  owner: p.owner,
  audio: p.tracks?.audio?.state === 'playable' || (p.local && p.tracks?.audio?.state === 'sendable'),
  video: p.tracks?.video?.state === 'playable',
  screen: p.tracks?.screenVideo?.state === 'playable',
  videoTrack: track(p, 'video'),
  audioTrack: p.local ? undefined : track(p, 'audio'),
  screenTrack: track(p, 'screenVideo'),
  screenAudioTrack: p.local ? undefined : track(p, 'screenAudio'),
  network: p.networkQualityState,
  joinedAt: p.joined_at ? new Date(p.joined_at).getTime() : undefined,
});
const refresh = () => {
  if (!co) return;
  const all = Object.values(co.participants());
  // You first, then the others in the order they came.
  const tiles = all.map(tileOf).sort((a, b) => Number(b.local) - Number(a.local));
  const me = tiles.find((t) => t.local);
  sizeSoon();
  emit({ tiles, mic: co.localAudio(), cam: co.localVideo(), sharing: !!me?.screen });
  void logTick();
};

// How big each person's picture is on this screen, so the call sends no more of it than is seen: a small
// one, a middle one or the full one. Someone sending fewer sizes gives the nearest there is.
export const layerFor = (pixels: number) => (pixels <= 200 ? 0 : pixels <= 400 ? 1 : 2);
type Seen = { high: number; doc?: Document; io?: IntersectionObserver; sight: boolean };
const shown = new Map<string, Map<Element, Seen>>();
let asked: Record<string, number> = {};
let sizing = 0;
function sizes() {
  sizing = 0;
  if (!co || st.status !== 'joined') return;
  if (globalThis.document && !looked.has(document)) { looked.add(document); document.addEventListener('visibilitychange', () => sizeSoon()); }
  const want: Record<string, { video: { layer: number } }> = {};
  for (const t of st.tiles) {
    if (t.local) continue;
    const own = isOwnClass(st.call?.url ?? ''), all = [...(shown.get(t.id) ?? [])];
    const high = Math.max(0, ...all.map(([el, x]) => (!own || inSight(el, x) ? x.high : 0)));
    // On our own tool a face that nobody can see here isn't sent at all. Daily goes on as it was.
    if (!high && !own) continue;
    const layer = own ? askFor({ high, teacher: !!t.owner || t.role === 'teacher', larger: st.larger === t.id }) : layerFor(high);
    if (asked[t.id] !== layer) want[t.id] = { video: { layer: (asked[t.id] = layer) } };
  }
  const from = co, main = globalThis.document;
  // Nor is a shared screen, while nobody looks at this page or at the window its pictures moved to.
  if (main && isOwnClass(st.call?.url ?? '')) (from as unknown as { asleep?: (yes: boolean) => void }).asleep?.(main.visibilityState === 'hidden' && ![...shown.values()].some((m) => [...m.keys()].some((el) => el.ownerDocument !== main && el.ownerDocument?.visibilityState === 'visible')));
  if (Object.keys(want).length) void (async () => from.updateReceiveSettings(want))().catch(() => Object.keys(want).forEach((id) => delete asked[id]));
}
// Not in a hidden tab, and not scrolled away. The pictures can move to a window of their own, so this follows them there.
function inSight(el: Element, x: Seen) {
  const doc = el.ownerDocument, view = doc?.defaultView;
  if (!view) return false;
  if (x.doc !== doc) {
    x.io?.disconnect();
    x.doc = doc;
    x.sight = true;
    x.io = 'IntersectionObserver' in view ? new (view as Window & typeof globalThis).IntersectionObserver((l) => { x.sight = !!l[l.length - 1]?.isIntersecting; sizeSoon(); }) : undefined;
    x.io?.observe(el);
    if (!looked.has(doc)) { looked.add(doc); doc.addEventListener('visibilitychange', () => sizeSoon()); }
  }
  return x.sight && doc.visibilityState !== 'hidden';
}
const looked = new WeakSet<Document>();
const sizeSoon = () => { if (!sizing) sizing = window.setTimeout(sizes, 400); };
/** Makes one face larger here, or small again. Only on this screen. */
export const makeLarger = (id: string) => { emit({ larger: st.larger === id ? undefined : id }); sizeSoon(); };
/** A person's picture is drawn here. Returns what to run when it no longer is. */
export function pictureAt(id: string, el: HTMLElement): () => void {
  const all = shown.get(id) ?? new Map<Element, Seen>();
  shown.set(id, all);
  const x: Seen = { high: 0, sight: true };
  const ro = new ResizeObserver(() => { x.high = el.clientHeight * Math.min(window.devicePixelRatio || 1, 2); all.set(el, x); sizeSoon(); });
  ro.observe(el);
  return () => { ro.disconnect(); x.io?.disconnect(); all.delete(el); if (!all.size) shown.delete(id); sizeSoon(); };
}

async function devices() {
  if (!co) return;
  try {
    const { devices } = await co.enumerateDevices();
    emit({ devices: devices.filter((d) => d.deviceId && d.label).map((d) => ({ id: d.deviceId, label: d.label, kind: d.kind as Device['kind'] })) });
  } catch {
    /* none listed */
  }
}

declare const __BUILD__: string;
/** Where the page before a call shows somebody their own camera, before it knows the room. */
export const DOOR = 'door:';
const standIn = (url: string) => __BUILD__ === 'dev' && (url.startsWith('mock:') || url === DOOR);
// A call object: Daily's; our own (ownCall.ts), which has the same surface, for calls called “own:”; or in
// development and tests the stand-in for rooms called “mock:”.
async function makeCall({ url, code }: OpenCall): Promise<DailyCall> {
  const could = canHide;
  canHide = !isOwn(url);
  if (canHide !== could) told = warned = false; // another tool: what they were told may not be so there
  hidden = waiting = false; // nothing is behind them on a new call object, and nothing of the old one is waited for
  hiding = null;
  turn++;
  if (isOwn(url)) {
    const own = url.startsWith('own:class-') ? new (await import('./ownRoom')).OwnRoom(code) : new (await import('./ownCall')).OwnCall(code);
    own.onMoved = (to) => moved?.(to);
    return own as unknown as DailyCall;
  }
  if (standIn(url)) return new (await import('./callStandIn')).StandInCall() as unknown as DailyCall;
  const Daily = (await import('@daily-co/daily-js')).default;
  await Daily.getCallInstance()?.destroy();
  canHide = Daily.supportedBrowser().supportsVideoProcessing; // without it, Daily leaves backgrounds out and says nothing
  return Daily.createCallObject({ subscribeToTracksAutomatically: true });
}

// The microphone, before it is needed: asked for in the main room, so a learner finds out there, not
// alone in a group. Safari and Firefox may only answer by asking, so this asks and lets go at once.
export async function checkMic(): Promise<boolean> {
  if (standIn(st.call?.url ?? trying?.url ?? '')) {
    const blocked = sessionStorage.getItem('mockmic') === 'blocked';
    emit({ micBlocked: blocked });
    return !blocked;
  }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    emit({ micBlocked: false });
    return true;
  } catch {
    emit({ micBlocked: true });
    return false;
  }
}
// After the learner has allowed the microphone: use it.
export async function retryMic(): Promise<boolean> {
  if (!(await checkMic())) return false;
  if (!co) return true;
  await co.setInputDevicesAsync({ audioDeviceId: st.mics ?? 'default' }).catch(() => {});
  co.setLocalAudio(true);
  if (st.status !== 'preview') emit({ error: undefined }); // there it can only be about the background
  refresh();
  return true;
}

// Before joining: this person's own camera and microphone, on the call object the call will use. The same
// controls and choices work on it, and the call starts with them as they are (startEngine). Nobody is in
// a room yet, so nobody else sees or hears anything.
let trying: OpenCall | null = null;
export function startPreview(call: OpenCall) {
  trying = call;
  queue = queue.then(async () => {
    if (st.call || st.status === 'preview') return;
    await stopNow();
    told = warned = false;
    emit({ ...blank(), status: 'preview', mic: !call.micOff, cam: false });
    try {
      const c = (co = await makeCall(call));
      c.on('camera-error', (ev) => {
        const err = ev.error;
        const no = (what: 'audio' | 'video') => (err.type === 'permissions' ? err.blockedMedia.includes(what) : ev.errorMsg[what === 'audio' ? 'audioOk' : 'videoOk'] === false);
        if (no('video')) (c.setLocalVideo(false), emit({ camBlocked: true }));
        if (no('audio')) (c.setLocalAudio(false), emit({ micBlocked: true }));
        refresh();
      });
      for (const e of ['participant-updated', 'track-started', 'track-stopped', 'started-camera'] as const) c.on(e, () => co === c && refresh());
      watchBackground(c);
      if (!canHide && call.kind === 'video') void hide(); // said from the start, however soon they join
      // Not waited for: the browser may be asking, and Join and Close work meanwhile.
      void c.startCamera({ startVideoOff: call.kind === 'audio' || !!call.camOff, startAudioOff: !!call.micOff })
        .then(() => {
          if (co !== c || st.status !== 'preview') return;
          settle(call);
          if (call.micOff) void checkMic(); // it starts off, and still has to work when it is turned on
        })
        .catch(() => co === c && refresh());
    } catch (e) {
      console.warn('No preview: joining still works', e);
    }
  });
}
/** After the browser has been told to allow it. */
export async function retryPreview(what: 'mic' | 'cam', on = true) {
  if (what === 'mic') return void ((await retryMic()) && !on && setMic(false));
  if (!co) return;
  emit({ camBlocked: false });
  await changeCamera(st.cams ?? 'default');
  setCam(true); // they may have joined meanwhile
}
/** Closed without joining: the camera and its light go off. */
export function stopPreview() {
  queue = queue.then(async () => {
    if (st.status !== 'preview') return;
    await stopNow();
    emit({ ...blank() });
  });
}

// Leaving, or going elsewhere, while a room is still opening: that room is given up.
let giveUp: (() => void) | null = null;
const GIVEN_UP = new Error('Gave up');
export function startEngine(call: OpenCall) {
  giveUp?.();
  queue = queue.then(async () => {
    // From one room to another of the same class: the same call object leaves one and joins the next,
    // so only one room is ever open and the page keeps its devices. A host token can't be taken off a
    // call object, so going from a room with one to a room without starts a new object instead.
    const from = st.call;
    const token = call.token ?? (await hostKeyFor(call.url));
    if (co && st.status === 'joined' && from?.classId && from.classId === call.classId && (from.group || call.group) && !isOwn(from.url) && !isOwn(call.url) && (token || !lastToken)) {
      if (await switchTo(call, token)) return;
    }
    // From one tool to the other, or on our own: a call object of its own for each room, just as quick there.
    if (co && st.status === 'joined' && !from?.group && call.group && from?.classId === call.classId) mainCam = co.localVideo() || waiting;
    // Coming back to the class from a group: the camera is as this person had it, never on by itself.
    if (from?.group && !call.group && from.classId === call.classId && !mainCam) call = { ...call, camOff: true };
    // From the preview: the same call object, with the camera, microphone and background as they are there.
    const kept = co && st.status === 'preview' && (trying?.url === call.url || (trying?.url === DOOR && !isOwn(call.url))) ? st : null;
    if (!kept) {
      await stopNow();
      if (!from?.classId || from.classId !== call.classId) told = warned = false;
    }
    emit({ ...blank(), ...(kept && { bg: kept.bg, noise: kept.noise, devices: kept.devices, mics: kept.mics, cams: kept.cams, micBlocked: kept.micBlocked }), status: 'joining', call });
    try {
      co = kept ? co! : await makeCall(call);
      if (!kept) watchBackground(co);
      // Typed as Daily documents it: our own connection dropping and coming back.
      co.on('network-connection', (ev) => emit({ lost: ev.event === 'interrupted' }));
      co.on('camera-error', (ev) => {
        const err = ev.error;
        const audio = err.type === 'permissions' ? err.blockedMedia.includes('audio') : ev.errorMsg.audioOk === false;
        if (audio) emit({ micBlocked: true });
      });
      const on = (e: string, f: (ev: unknown) => void) => co!.on(e as never, f as never);
      ['participant-joined', 'participant-updated', 'participant-left', 'track-started', 'track-stopped', 'joined-meeting', 'network-quality-change'].forEach((e) => on(e, refresh));
      on('participant-left', (ev) => {
        const id = (ev as { participant?: { session_id?: string } }).participant?.session_id;
        if (id && st.hands[id]) {
          const h = { ...st.hands };
          delete h[id];
          emit({ hands: h });
        }
      });
      on('active-speaker-change', (ev) => emit({ speaker: (ev as { activeSpeaker?: { peerId?: string } }).activeSpeaker?.peerId }));
      on('app-message', (ev) => {
        const { data, fromId } = ev as { data?: { hand?: boolean; cmd?: HostCmd; to?: string }; fromId: string };
        const from = st.tiles.find((t) => t.id === fromId);
        const mine = st.tiles.find((t) => t.local);
        // Daily assigns owner from a host meeting token. userData.role is supplied by the
        // joining browser and must never authorise moderation or exemption from it.
        if (data?.cmd && from?.owner === true && (data.to === '*' || data.to === mine?.id) && mine?.owner !== true) {
          const by = from?.name ?? 'Your teacher';
          if (data.cmd === 'mute' && co?.localAudio()) (co.setLocalAudio(false), emit({ note: `${by} turned off your microphone` }));
          if (data.cmd === 'camOff' && (co?.localVideo() || waiting)) (setCam(false), emit({ note: `${by} turned off your camera` }));
          if (data.cmd === 'askMic' && !co?.localAudio()) emit({ ask: { what: 'mic', by } });
          if (data.cmd === 'askCam' && !co?.localVideo() && !waiting) emit({ ask: { what: 'cam', by } });
          refresh();
        }
        if (data && 'hand' in data) {
          const h = { ...st.hands };
          if (data.hand) h[fromId] = Date.now();
          else delete h[fromId];
          emit({ hands: h });
        }
      });
      on('camera-error', (ev) => {
        const m = String((ev as { errorMsg?: { errorMsg?: string } }).errorMsg?.errorMsg ?? '');
        emit({ error: /denied|permission|NotAllowed/i.test(m) ? 'The camera or microphone is blocked. Allow them in the address bar, then turn them on again.' : 'We couldn’t use your camera or microphone. Check that this site is allowed to use them.' });
      });
      // Fatal, as Daily documents it. While changing rooms the change itself deals with it (switchTo).
      on('error', (ev) => !switching && emit({ status: 'error', error: String((ev as { errorMsg?: string }).errorMsg ?? 'The call stopped.') }));
      // Left without asking to (removed by a host, or the room closed): the call ends here too.
      on('left-meeting', () => {
        if (!co || switching) return;
        const c = co;
        co = null;
        gone = within(6000, c.destroy()).catch(() => {});
        emit({ ...blank() });
        ended?.();
      });
      // A call room you took yourself comes with its host key: Daily then turns microphones and
      // cameras off for you, and you can remove someone.
      await Promise.race([co.join(joinAs(call, token)), new Promise((_, no) => (giveUp = () => no(GIVEN_UP)))]).finally(() => (giveUp = null));
      lastToken = token;
      emit({ status: 'joined', startedAt: Date.now() });
      if (kept) follow(call);
      settle(call, !!kept);
    } catch (e) {
      if (e === GIVEN_UP) return; // the next step in the queue follows at once
      if (e instanceof Error && 'url' in e && isOwn(call.url)) return moved?.(String(e.url));
      if (e instanceof Error && 'noVideo' in e) return noVideo?.(e.message);
      console.error(e);
      emit({ status: 'error', error: e instanceof Error && 'say' in e ? e.message : 'We couldn’t join the call. Check your connection and try again.' });
    }
  });
  return queue;
}

// Once in a room: who is here, the devices, and this person's own noise and background choices. Each
// can fail by itself; the call goes on.
function settle(call: OpenCall, chosen = false) {
  asked = {};
  refresh();
  void devices();
  if (chosen) return; // made in the preview, and still on (follow turns the camera on)
  if (recall('ll.callNoise', '1') === '1') void setNoise(true);
  if (call.kind !== 'video') return; // it is put on if the camera is turned on
  if (st.status === 'preview' || call.camOff || covered()) void hide();
  else setCam(true); // it joined with the camera off (joinAs)
}
let mainCam = true; // whether the camera was on in the main room, for coming back to it
let lastToken: string | undefined;
let switching = false;
// Leaving or changing rooms never hangs: after this long, it is taken as failed and the next step runs.
const within = <T>(ms: number, p: Promise<T>) => new Promise<T>((yes, no) => {
  const t = setTimeout(() => no(new Error('Daily took too long')), ms);
  p.then((v) => (clearTimeout(t), yes(v)), (e) => (clearTimeout(t), no(e)));
});
// In a class's video a learner goes by their first name, as visitors can be there too. Teachers see who it is from the class list.
const nameIn = (call: OpenCall) => (call.classId && me.role === 'learner' ? me.name.split(' ')[0] : me.name);
const joinAs = (call: OpenCall, token?: string) => ({ url: call.url, userName: nameIn(call), userData: { key: me.key, role: me.role, avatar: me.avatar, photo: me.photo }, ...(token ? { token } : {}), startVideoOff: call.kind === 'audio' || !!call.camOff || !covered(), startAudioOff: !!call.micOff });
// The microphone and camera follow the room even where the call object kept its last setting.
function follow(call: OpenCall) {
  if (!co) return;
  if (co.localAudio() !== !call.micOff && !st.micBlocked) co.setLocalAudio(!call.micOff);
  if (co.localVideo() !== !(call.kind === 'audio' || call.camOff)) setCam(!(call.kind === 'audio' || call.camOff));
}
async function switchTo(call: OpenCall, token?: string): Promise<boolean> {
  if (!co) return false;
  switching = true;
  const from = st.call;
  if (!from?.group && call.group) mainCam = co.localVideo() || waiting;
  if (from?.group && !call.group) call = { ...call, camOff: !mainCam };
  try {
    await logFinal().catch(() => {});
    await within(6000, co.leave());
    emit({ call, tiles: [], speaker: undefined, hands: {}, sharing: false, status: 'joining', ask: null, note: null, lost: false });
    await within(20_000, co.join(joinAs(call, token)));
    lastToken = token;
    emit({ status: 'joined', startedAt: Date.now() });
    settle(call);
    follow(call);
    return true;
  } catch (e) {
    console.warn('Starting a new call object for this room', e);
    return false;
  } finally {
    switching = false;
  }
}

async function stopNow() {
  await logFinal().catch(() => {});
  const c = co;
  co = null;
  waiting = false;
  if (!c) return;
  try {
    await within(6000, c.leave());
  } catch {
    /* already left */
  }
  try {
    await within(6000, c.destroy());
  } catch {
    /* gone */
  }
}
let gone: Promise<unknown> = Promise.resolve();
/** Once the call that was just left has really been left, with what it used written down. A few seconds at most. */
export const engineLeft = () => Promise.race([Promise.all([queue, gone]).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
// Leaves the call. Returns how many others were still in it.
export function stopEngine() {
  giveUp?.();
  const others = st.tiles.filter((t) => !t.local).length;
  queue = queue.then(async () => {
    await stopNow();
    emit({ ...blank() });
  });
  return others;
}

export const toggleMic = () => co && (co.setLocalAudio(!co.localAudio()), refresh());
export const setMic = (on: boolean) => co && co.localAudio() !== on && (co.setLocalAudio(on), refresh());
export const toggleCam = () => co && (co.localVideo() || waiting ? setCam(false) : turnCamOn());
// Pressed by the person: after the warning, that is their answer.
const turnCamOn = () => { told ||= warned; setCam(true); };
export function toggleShare() {
  if (!co) return;
  if (st.sharing) co.stopScreenShare();
  else co.startScreenShare();
}
const memory = new Map<string, string>(); // where the browser keeps nothing
const remember = (k: string, v: string) => {
  memory.set(k, v);
  try {
    localStorage.setItem(k, v);
  } catch {
    /* fine */
  }
};
const recall = (k: string, d: string) => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return memory.get(k) ?? d;
  }
};
// Backgrounds: none, blurred, one of ours, or a picture of your own. The choice is remembered for next time; a
// picture of your own is only kept while the page is open, and after that the room is blurred.
// Somebody who hides their room stays hidden: in a call the camera is only on while the background is surely behind
// them. It waits while one is put on, changed for another, or made for another camera (hidden is false meanwhile),
// and where that can't be done it stays off until they turn it on, knowing it.
let canHide = true; // this call can have a background
let warned = false; // they have been told that their room will be seen if their camera is on
let told = false; // and it was before joining, or they have turned the camera on since: it is as they want it
let hidden = false; // a background is on, and nothing is changing it
let waiting = false; // the camera comes on when the background is there
let mine: ArrayBuffer | null = null;
let turn = 0, broken = 0;
let hiding: Promise<unknown> | null = null; // the last change on its way; each waits for the one before
const wanted = () => { const k = recall('ll.callBg', 'none'); return k === 'own' && mine ? k : backgroundNow(k); };
const covered = () => told || wanted() === 'none' || (hidden && !hiding);
const noBackground = (seen: boolean) => {
  warned = true;
  told = seen;
  emit({ bg: 'none', error: `${canHide ? 'Your background doesn’t work on this device.' : isOwn((st.call ?? trying)?.url ?? '') ? 'Backgrounds don’t work in this call.' : 'Backgrounds don’t work in this browser.'} ${seen ? 'People will see your room when your camera is on.' : 'Your camera is off. If you turn it on, people will see your room.'}` });
};
export const ownBackgroundFailed = () => emit({ error: 'We couldn’t use that picture. Choose another one.' });

function setCam(on: boolean) {
  const c = co;
  if (!c) return;
  waiting = on && st.status !== 'preview' && !covered();
  if (!waiting) c.setLocalVideo(on);
  else {
    if (c.localVideo()) c.setLocalVideo(false);
    void hide().then((ok) => { if (co === c && waiting) { waiting = false; if (ok) c.setLocalVideo(true); refresh(); } });
  }
  refresh();
}
// The camera goes off here while something behind the person changes, and comes back when it is there.
const pause = () => { if (st.status !== 'preview' && co?.localVideo() && !covered()) setCam(true); };
const inTurn = (p: Promise<unknown>) => { const q = p.catch(() => {}).finally(() => { if (hiding === q) hiding = null; }); hiding = q; };

// The remembered background, put on. False when it can't be, and then they have been told.
async function hide(): Promise<boolean> {
  const c = co;
  for (;;) {
    while (hiding) await hiding;
    if (co !== c) return false;
    if (hidden || wanted() === 'none') return true;
    const theme = (st.call ?? trying)?.theme, k = wanted();
    if (await put(k, nearSkin(theme) && recall('ll.callBgColour', '') === theme ? theme : drawnUnasked(k, theme), true)) continue; // on, or another was chosen
    // While joining it isn't said yet: the camera is off, and turning it on (follow) tries once more.
    if (co === c && !warned && st.status !== 'joining') noBackground(st.status === 'preview');
    return false;
  }
}
/** One chosen in the menu. */
export async function setBackground(bg: string, own?: ArrayBuffer) {
  if (own) mine = own;
  const before = recall('ll.callBg', 'none'), theme = (st.call ?? trying)?.theme, colour = BACKGROUNDS.find((b) => b.k === bg)?.drawn && drawnIn(bg, theme);
  remember('ll.callBg', bg);
  if (colour) remember('ll.callBgColour', colour);
  if (bg !== 'none') told = warned = false; // from now on their room isn't seen, unless they are told again
  const c = co, going = put(bg, colour || undefined);
  if (!hidden) pause(); // else the one before stays until the new one is ready to go on
  const ok = await going;
  if (!c || co !== c) return;
  if (ok) return void ((hidden || bg === 'none') && st.error && emit({ error: undefined }));
  if (ok === null) emit({ error: 'We couldn’t get that background. Check your connection and try again.' }); // the one before is still there
  if (st.status === 'joining' || waiting) return; // the camera is off until hide() has tried it, and said so
  remember('ll.callBg', before);
  if (ok === false && bg !== 'none') noBackground(st.status === 'preview');
}
// True once it is on, or another was chosen meanwhile. Null when its picture can't be had: nothing has changed,
// or (safe) the room is blurred instead.
function put(bg: string, theme?: string, safe = false): Promise<boolean | null> {
  const c = co, n = ++turn, before = hiding;
  const now = (async () => {
    if (!c) return false;
    if (bg !== 'none' && !canHide) return false;
    let source: ArrayBuffer | null = null;
    if (bg !== 'none' && bg !== 'blur') {
      try {
        source = bg === 'own' ? mine : await backgroundPicture(bg, theme ?? '');
        if (!source) throw new Error('No picture');
      } catch (e) {
        console.warn(e);
        if (n !== turn) return true;
        if (!safe) return null;
        bg = 'blur';
      }
    }
    await before;
    if (co !== c) return false;
    if (n !== turn) return true;
    const b = broken;
    hidden = false; // until it is there, nobody knows what the camera shows
    pause();
    let ok = true;
    try {
      await within(20_000, c.updateInputSettings({ video: { processor: bg === 'none' ? { type: 'none' } : source ? { type: 'background-image', config: { source } } : { type: 'background-blur', config: { strength: 0.6 } } } }));
      ok = broken === b;
    } catch (e) {
      console.warn(e);
      ok = false;
    }
    if (co !== c) return false;
    if (ok && n === turn) emit({ bg });
    hidden = ok && bg !== 'none';
    return ok || n !== turn;
  })();
  inTurn(now);
  return now;
}
// Another camera starts with nothing behind the person, so theirs is put on again before it is seen.
async function changeCamera(id: string) {
  const c = co;
  if (!c) return;
  const before = hiding, again = hidden || !!hiding;
  const now = (async () => {
    await before;
    if (co !== c) return;
    hidden = false;
    pause();
    await c.setInputDevicesAsync({ videoDeviceId: id }).catch(() => {});
    if (waiting && c.localVideo()) c.setLocalVideo(false);
  })();
  inTurn(now);
  pause();
  await now;
  if (again && co === c) await hide();
}
// Daily can also say later that a background has stopped working. The camera goes off at once.
function watchBackground(c: DailyCall) {
  c.on('nonfatal-error', (ev) => {
    if (co !== c || !['input-settings-error', 'video-processor-error'].includes(ev.type) || /audio|noise|krisp/i.test(ev.errorMsg)) return;
    broken++;
    if (!hidden) return; // one on its way: put() says it
    hidden = false;
    if (st.status !== 'preview') (c.setLocalVideo(false), refresh());
    if (st.status === 'joining') return void emit({ bg: 'none' }); // follow() tries again, and says it
    noBackground(st.status === 'preview');
  });
}
// Background noise (keyboards, traffic, a fan) taken out of your microphone. On unless turned off.
export async function setNoise(on: boolean) {
  if (!co) return;
  try {
    await co.updateInputSettings({ audio: { processor: { type: on ? 'noise-cancellation' : 'none' } } });
    emit({ noise: on });
    remember('ll.callNoise', on ? '1' : '0');
  } catch {
    emit({ noise: false, error: st.error ?? (on ? 'Noise reduction doesn’t work on this device or browser.' : undefined) });
  }
}
export function raiseHand(up: boolean) {
  if (!co) return;
  co.sendAppMessage({ hand: up }, '*');
  const me = st.tiles.find((t) => t.local);
  if (!me) return;
  const h = { ...st.hands };
  if (up) h[me.id] = Date.now();
  else delete h[me.id];
  emit({ hands: h });
}
/** A phone's other camera, the one that looks the other way. Nothing where there is only one. */
export function otherCamera(): string | undefined {
  const cams = st.devices.filter((d) => d.kind === 'videoinput'), track = st.tiles.find((t) => t.local)?.videoTrack, is = track?.getSettings?.();
  if (cams.length < 2) return undefined;
  const away = /back|rear|environment|world/i, now = Math.max(0, cams.findIndex((d) => d.id === (st.cams ?? is?.deviceId)));
  const back = is?.facingMode ? is.facingMode === 'environment' : away.test(cams[now].label), rest = cams.filter((_, i) => i !== now);
  return (rest.find((d) => away.test(d.label) !== back) ?? rest[0]).id;
}
export async function useDevice(kind: 'audioinput' | 'videoinput', id: string) {
  if (!co) return;
  if (kind === 'videoinput') await changeCamera(id);
  else await co.setInputDevicesAsync({ audioDeviceId: id }).catch(() => {});
  emit(kind === 'audioinput' ? { mics: id } : { cams: id });
}
// Teachers: everyone (or one person) off at once, or asked to turn on. Everyone in a call uses
// our call screen, which does as a teacher asks; in a class room the teacher is also the room's
// host, so Daily itself turns them off too.
export function host(cmd: HostCmd, to: string | '*' = '*') {
  if (!co) return;
  // Sent to everyone, with who it is for inside: each screen picks out its own.
  co.sendAppMessage({ cmd, to }, '*');
  // If it has not worked in a few seconds, say so (an old copy of the page, most likely).
  if (cmd === 'mute' || cmd === 'camOff') {
    const ids = to === '*' ? st.tiles.filter((t) => !t.local).map((t) => t.id) : [to];
    window.setTimeout(() => {
      const still = st.tiles.filter((t) => ids.includes(t.id) && (cmd === 'mute' ? t.audio : t.video));
      if (still.length) emit({ note: `${still.map((t) => t.name).join(', ')} still ${still.length > 1 ? 'have' : 'has'} the ${cmd === 'mute' ? 'microphone' : 'camera'} on. Ask them to reload the call page.` });
    }, 3500);
  }
  const meTile = st.tiles.find((t) => t.local);
  if (meTile?.owner && (cmd === 'mute' || cmd === 'camOff')) {
    const ids = to === '*' ? st.tiles.filter((t) => !t.local).map((t) => t.id) : [to];
    co.updateParticipants(Object.fromEntries(ids.map((id) => [id, cmd === 'mute' ? { setAudio: false } : { setVideo: false }])));
  }
}
/** How loud this person's own microphone is now, from 0 to 1. */
let meter: { track: MediaStreamTrack; ctx: AudioContext; an: AnalyserNode; data: Float32Array } | null = null;
export function micLevel(): number {
  const own = co as unknown as { level?: () => number } | null;
  if (own?.level) return co!.localAudio() ? own.level() : 0;
  const t = co?.localAudio() ? co.participants().local?.tracks.audio.persistentTrack : undefined;
  if (!t) return 0;
  try {
    if (meter?.track !== t) {
      void meter?.ctx.close().catch(() => {});
      const ctx = new AudioContext(), an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(new MediaStream([t])).connect(an);
      meter = { track: t, ctx, an, data: new Float32Array(an.fftSize) };
    }
    if (meter.ctx.state === 'suspended') void meter.ctx.resume();
    meter.an.getFloatTimeDomainData(meter.data);
    return Math.min(1, Math.sqrt(meter.data.reduce((n, x) => n + x * x, 0) / meter.data.length) * 8);
  } catch {
    return 0;
  }
}
export const removeOther = (id: string) => co?.updateParticipant(id, { eject: true });
export const clearError = () => emit({ error: undefined });
/** A short line over the call. */
export const noteInCall = (note: string) => emit({ note });
export const clearAsk = () => emit({ ask: null, note: null });
export const turnOn = (what: 'mic' | 'cam') => {
  if (!co) return;
  if (what === 'mic') co.setLocalAudio(true);
  else turnCamOn();
  emit({ ask: null });
  refresh();
};

// ---- Attendance: who was in a call, when, and (unless the organisation turns it off) when
// their microphone and camera were on. One person records each call, at most once a minute and
// once on leaving: whoever started it (for a class, a meeting or a link, the first teacher in
// it). When they leave, the next one takes over. Nobody records who spoke, or for how long.

export type LogSpan = { in: number; out?: number };
export type LogPerson = { name: string; role: 'teacher' | 'learner' | 'guest'; spans: LogSpan[]; mic?: [number, boolean][]; cam?: [number, boolean][] };
export type CallLog = {
  kind: 'chat' | 'class' | 'meeting' | 'link';
  title: string;
  room: string;
  chatId: string | null;
  classId: string | null;
  sessionId: string | null;
  code: string | null;
  startedBy: string;
  startedByName: string;
  startedAt: number;
  endedAt: number | null;
  savedAt: number;
  recorder: string;
  readers: string[];
  media: boolean;
  people: Record<string, LogPerson>;
};
const MAX_MARKS = 300;
let log: { id: string; data: CallLog; dirty: boolean; timer: number; names?: Record<string, string> } | null = null;
let logOpening = false;
const roomOf = (url: string) => url.split('?')[0].split('/').filter(Boolean).pop() ?? '';
const kindOf = (c: OpenCall): CallLog['kind'] => (c.classId ? 'class' : c.chatId ? 'chat' : c.sessionId ? 'meeting' : 'link');
const keyOf = (t: Tile) => (t.key && t.role !== 'guest' ? t.key : 'guest:' + t.id);
// An organisation can turn off the microphone and camera part: orgs/{id}.policy.recordCallMedia = false.
const mediaOn = () => (currentOrg()?.policy as { recordCallMedia?: boolean } | undefined)?.recordCallMedia !== false;

// The recorder: the first person in the call with an ELT Suite account; for a class, a meeting
// or a link, the first teacher. Everyone works this out the same way, so only one records.
function amRecorder() {
  const c = st.call;
  if (!c || st.status !== 'joined') return false;
  const chat = kindOf(c) === 'chat';
  const who = st.tiles.filter((t) => t.key && t.role !== 'guest' && (chat || t.role === 'teacher')).sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0) || String(a.key).localeCompare(String(b.key)));
  return !!who[0]?.local;
}
// Who may read the record: the class's teachers; the chat's teachers; the meeting's people; the
// link's maker.
async function readersFor(c: OpenCall): Promise<string[]> {
  const uid = auth.currentUser?.uid ?? '';
  try {
    if (c.classId) {
      const d = (await getDoc(doc(db, 'classes', c.classId))).data() ?? {};
      return [...new Set([String(d.teacherId ?? uid), ...Object.keys(d.coTeachers ?? {}), ...coveringNow(d).map(([k]) => k)])];
    }
    if (c.chatId) {
      const d = (await getDoc(doc(db, 'chats', c.chatId))).data() ?? {};
      return (d.members as string[] ?? []).filter((k) => (d.roles ?? {})[k] === 'teacher');
    }
    if (c.sessionId) {
      const d = (await getDoc(doc(db, 'sessions', c.sessionId))).data() ?? {};
      return [...new Set([String(d.owner ?? uid), ...((d.attendees as string[]) ?? [])])];
    }
    if (c.code) {
      const d = (await getDoc(doc(db, 'callLinks', c.code))).data();
      if (d?.by) return [String(d.by)];
    }
  } catch {
    /* fall through */
  }
  return uid && me.role === 'teacher' ? [uid] : [];
}
async function openLog() {
  if (log || logOpening || !co || !st.call) return;
  logOpening = true;
  try {
    const c = st.call;
    const sid = co.meetingSessionSummary?.()?.id;
    if (!sid || !me.key) return;
    const id = `${roomOf(c.url)}_${sid}`;
    const now = Date.now();
    const old = await getDoc(doc(db, 'callLogs', id)).catch(() => null);
    let data: CallLog;
    if (old?.exists()) {
      data = old.data() as CallLog;
      // Taking over: anyone the last recorder had in the call who is gone now left at its last save.
      const here = new Set(st.tiles.map(keyOf));
      for (const [k, p] of Object.entries(data.people ?? {})) {
        const last = p.spans[p.spans.length - 1];
        if (last && last.out === undefined && !here.has(k)) last.out = data.savedAt;
      }
      data.endedAt = null;
    } else {
      data = {
        kind: kindOf(c),
        title: c.title,
        room: roomOf(c.url),
        chatId: c.chatId ?? null,
        classId: c.classId ?? null,
        sessionId: c.sessionId ?? null,
        code: c.code ?? null,
        startedBy: me.key,
        startedByName: me.name,
        startedAt: Math.min(now, ...st.tiles.map((t) => t.joinedAt ?? now)),
        endedAt: null,
        savedAt: now,
        recorder: me.key,
        readers: await readersFor(c),
        media: mediaOn(),
        people: {},
      };
    }
    data.recorder = me.key;
    // Learners show their first name in the call; the record has the name in the class list.
    const names = c.classId ? await getDocs(collection(db, 'classes', c.classId, 'learners')).then((s) => Object.fromEntries(s.docs.map((d) => [d.id, String(d.data().displayName ?? '')])), () => undefined) : undefined;
    log = { id, data, dirty: true, names, timer: window.setInterval(() => void saveLog(), 60_000) };
    markPeople();
    void saveLog();
  } finally {
    logOpening = false;
  }
}
// What the recorder sees now: who came, who went, microphones and cameras.
function markPeople() {
  if (!log) return;
  const now = Date.now();
  const d = log.data;
  const here = new Map(st.tiles.map((t) => [keyOf(t), t]));
  for (const [k, t] of here) {
    const name = log.names?.[k] || t.name;
    const p = (d.people[k] ??= { name, role: t.role ?? 'guest', spans: [], ...(d.media ? { mic: [], cam: [] } : {}) });
    if (p.name !== name) p.name = name;
    const last = p.spans[p.spans.length - 1];
    if (!last || last.out !== undefined) {
      p.spans.push({ in: !last && t.joinedAt && t.joinedAt > d.startedAt - 60_000 ? Math.min(t.joinedAt, now) : now });
      log.dirty = true;
    }
    if (d.media) {
      for (const [list, on] of [
        [(p.mic ??= []), t.audio],
        [(p.cam ??= []), t.video],
      ] as [[number, boolean][], boolean][]) {
        if (!list.length || list[list.length - 1][1] !== on) {
          list.push([now, on]);
          if (list.length > MAX_MARKS) list.splice(0, list.length - MAX_MARKS);
          log.dirty = true;
        }
      }
    }
  }
  for (const [k, p] of Object.entries(d.people)) {
    const last = p.spans[p.spans.length - 1];
    if (last && last.out === undefined && !here.has(k)) {
      last.out = now;
      log.dirty = true;
    }
  }
}
async function saveLog() {
  if (!log || !log.dirty) return;
  log.data.savedAt = Date.now();
  log.dirty = false;
  await setDoc(doc(db, 'callLogs', log.id), JSON.parse(JSON.stringify(log.data))).catch((e) => {
    console.warn('We couldn’t save the attendance record', e);
    if (log) log.dirty = true;
  });
}
async function logTick() {
  if (amRecorder()) {
    if (!log) return void openLog();
    markPeople();
    return;
  }
  // Someone else records now (an earlier teacher came in): hand over with a last save.
  if (log) {
    const l = log;
    window.clearInterval(l.timer);
    await saveLog();
    if (log === l) log = null;
  }
}
// Leaving: my own time ends now; if nobody is left, the call has ended.
async function logFinal() {
  if (!log) return;
  const l = log;
  window.clearInterval(l.timer);
  const now = Date.now();
  const d = l.data;
  const others = st.tiles.filter((t) => !t.local).map(keyOf);
  for (const [k, p] of Object.entries(d.people)) {
    const last = p.spans[p.spans.length - 1];
    if (last && last.out === undefined && (k === me.key || !others.includes(k))) last.out = now;
  }
  if (!others.length) d.endedAt = now;
  l.dirty = true;
  await saveLog();
  log = null;
}
