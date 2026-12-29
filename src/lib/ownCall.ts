import { getFunctions, httpsCallable } from 'firebase/functions';
import { onChildAdded, onDisconnect, onValue, push, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { app, rtdb } from './firebase';
import { heldOff, leads, LOST_AFTER, mayTell, nextMove, quality, SCREEN_BITS, sendFor, VOICE_BITS, whatCame, whoseFault } from './ownCallPlan';

// A call between two people on our own tool, behind the same surface as Daily's call object, so the call
// engine (callEngine.ts) and every call screen use either one the same way. The server decides who may be
// in it and gives each a pass (functions/calls/own-core.js). The browsers then find each other through the
// Realtime Database and send sound and pictures straight to one another or through the relay.
//
// The connection is kept alive here: when it drops, or the network changes, or the device wakes up, a new
// way through is looked for on the same connection, and then a new connection is made, for as long as the
// call is open. One of the two (`leads`) makes the offers, so the two never talk across each other.

export type Pass = { uid: string; name: string; role: 'teacher' | 'learner'; key: string; host: boolean; relay: boolean; ice: RTCIceServer[]; seconds: number; moved?: string; call?: string };
const OWN = 'own:';
/** A track as Daily's call object describes one. */
export const line = (on: boolean, t?: MediaStreamTrack | null, wait = false) => (on && t ? { state: wait ? 'loading' : 'playable', persistentTrack: t } : on ? { state: 'loading' } : { state: 'off' });
export type Who = Record<string, { key: string; name: string; role: 'teacher' | 'learner'; host: boolean }>;
export type Here = { sid: string; at: number; beat: number; mic: boolean; cam: boolean; screen: boolean; micAt?: number; camAt?: number; avatar?: string; photo?: string };
export type Sig = { from: string; s: string; to: string; n: number; k: 'offer' | 'answer' | 'ice' | 'again' | 'size' | 'say' | 'bye'; d: string };
type Kind = 'audio' | 'video';
type Off = Record<string, { audio?: number; video?: number }>;

const BEAT = 8000;
const say = (e: unknown, fallback: string) => (typeof (e as { code?: string })?.code === 'string' && !/internal|unavailable|deadline|unknown/.test((e as { code: string }).code) && (e as Error).message ? (e as Error).message : fallback);
/** An error with words for the person in the call. */
export class CallError extends Error { say = true; }
/** The class's teacher has used this week's video, so this lesson runs without. */
export class NoVideo extends CallError { noVideo = true; }
/** The call is in a Daily room now: a third person came, or our own tool isn't working. */
export class CallMoved extends Error { constructor(public url: string) { super('The call moved.'); } }
export const ask = async <T>(data: Record<string, unknown>): Promise<T> => (await httpsCallable<unknown, T>(getFunctions(app, 'us-central1'), 'ownCall', { timeout: 30000 })(data)).data;

// One connection to the other person.
class Link {
  pc: RTCPeerConnection | null = null;
  n = 0;
  born = 0;
  downSince = Date.now();
  tries = 0;
  triedAt = 0;
  up = false; // connected now
  ever = false; // this call has been connected with this person
  net: 'good' | 'warning' | 'bad' = 'good';
  size = 2; // how large the other draws our camera
  got = 0;
  level = 0;
  private waiting: { n: number; c: RTCIceCandidateInit }[] = [];
  private was = { got: 0, lost: 0, packets: 0 };
  constructor(private call: OwnCall, readonly uid: string, readonly sid: string, readonly lead: boolean) {}

  /** What came after we last looked. Asked just before the connection is closed: a short call can end before we ever looked. */
  private async rest() {
    const seen = this.was.got, all = await this.pc?.getStats().catch(() => null);
    if (!all) return 0;
    const { got, relay } = whatCame([...all.values()] as Record<string, unknown>[]);
    return relay ? Math.max(0, got - seen) : 0;
  }
  private make() {
    if (this.pc) this.call.late(this.rest());
    this.pc?.close();
    const { ice, relay } = this.call.pass!;
    const pc = new RTCPeerConnection({ iceServers: ice, iceTransportPolicy: relay ? 'relay' : 'all', bundlePolicy: 'max-bundle' });
    this.pc = pc;
    this.born = Date.now();
    this.was = { got: 0, lost: 0, packets: 0 };
    const n = this.n;
    pc.onicecandidate = (e) => { if (e.candidate && pc === this.pc && mayTell(e.candidate.candidate, relay)) this.tell('ice', e.candidate.toJSON(), n); };
    pc.onconnectionstatechange = () => pc === this.pc && this.state();
    pc.oniceconnectionstatechange = () => pc === this.pc && this.state();
    pc.ontrack = () => this.call.changed();
    return pc;
  }
  private tell(k: Sig['k'], d: unknown, n = this.n) { this.call.tell(this.uid, { s: this.call.sid, to: this.sid, n, k, d: JSON.stringify(d) }); }
  private state() {
    const s = this.pc?.connectionState, up = s === 'connected';
    if (up && !this.up) { this.ever = true; this.tries = 0; void this.dress(); this.sizeThem(this.call.layer); }
    if (!up && this.up) this.downSince = Date.now();
    this.up = up;
    this.call.linkChanged();
    if (s === 'failed') this.look();
  }
  /** Looks at the connection, every second and whenever something about the network changed. */
  look(changed = false) {
    if (this.up && !changed) return;
    const now = Date.now(), failed = this.pc?.connectionState === 'failed';
    const first = !this.ever && !this.tries;
    if (this.lead && !this.pc) { if (this.call.online) void this.fresh(); return; }
    if (changed && now - this.triedAt > 3000) { this.again('ice'); return; }
    // A connection being made for the first time gets longer before it is helped.
    if (first && !failed && now - (this.born || this.downSince) < 9000) return;
    const move = nextMove({ down: now - this.downSince, tries: this.tries, since: now - this.triedAt, online: this.call.online, failed });
    if (move !== 'wait') this.again(move);
  }
  private again(how: 'ice' | 'fresh') {
    this.tries++;
    this.triedAt = Date.now();
    if (!this.lead) return this.tell('again', how);
    void (how === 'ice' && this.pc && this.pc.signalingState === 'stable' && this.pc.remoteDescription ? this.offer(true) : this.fresh());
  }
  private async fresh() {
    this.triedAt = Date.now();
    // After a few tries the pass itself may be what is wrong.
    if (this.tries > 2) await this.call.renew().catch(() => {});
    if (this.call.over) return;
    this.n = Math.max(this.n + 1, Date.now()); // later than any before, also after a reload
    const pc = this.make();
    for (const kind of ['audio', 'video', 'video', 'audio'] as Kind[]) pc.addTransceiver(kind, { direction: 'sendrecv' });
    await this.dress();
    await this.offer(false);
  }
  private async offer(iceRestart: boolean) {
    const pc = this.pc;
    if (!pc) return;
    try {
      await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
      if (pc === this.pc) this.tell('offer', pc.localDescription!.sdp);
    } catch (e) { console.warn('The call’s offer failed', e); }
  }
  async hear(m: Sig) {
    const d = JSON.parse(m.d) as unknown;
    try {
      if (m.k === 'size') { this.size = Number(d) || 0; return void this.fit(); }
      if (m.k === 'again') {
        // The other end noticed first. Something tried a moment ago is given its time.
        if (this.lead && Date.now() - this.triedAt > 3000) this.again(d === 'fresh' ? 'fresh' : 'ice');
        return;
      }
      if (m.k === 'offer' && !this.lead) {
        if (m.n < this.n) return;
        if (m.n > this.n || !this.pc) { this.n = m.n; this.make(); }
        const pc = this.pc!;
        await pc.setRemoteDescription({ type: 'offer', sdp: d as string });
        pc.getTransceivers().forEach((t) => (t.direction = 'sendrecv'));
        await this.dress();
        await pc.setLocalDescription(await pc.createAnswer());
        if (pc !== this.pc) return;
        this.tell('answer', pc.localDescription!.sdp);
        await this.late();
      }
      if (m.k === 'answer' && this.lead && m.n === this.n && this.pc?.signalingState === 'have-local-offer') {
        await this.pc.setRemoteDescription({ type: 'answer', sdp: d as string });
        await this.late();
        this.fit();
      }
      if (m.k === 'ice') {
        const c = d as RTCIceCandidateInit;
        if (m.n === this.n && this.pc?.remoteDescription) await this.pc.addIceCandidate(c).catch(() => {});
        else if (m.n >= this.n) this.waiting.push({ n: m.n, c });
      }
    } catch (e) { console.warn('A step of the call’s connection failed', m.k, e); }
  }
  private async late() {
    const all = this.waiting.filter((w) => w.n === this.n);
    this.waiting = this.waiting.filter((w) => w.n > this.n);
    for (const w of all) await this.pc?.addIceCandidate(w.c).catch(() => {});
  }
  private lines() { return this.pc?.getTransceivers() ?? []; }
  track(k: 'audio' | 'video' | 'screenVideo' | 'screenAudio') { return this.lines()[['audio', 'video', 'screenVideo', 'screenAudio'].indexOf(k)]?.receiver.track; }
  /** Our own microphone, camera and screen, on their four lines. */
  async dress() {
    const l = this.lines(), m = this.call.mine;
    await Promise.all([this.call.localAudio() ? m.mic : null, m.cam, m.screen, m.screenSound].map((t, i) => (l[i] && l[i].sender.track !== t ? l[i].sender.replaceTrack(t).catch(() => {}) : undefined)));
    this.fit();
  }
  /** Sends no more of a picture than the other's screen shows. */
  fit() {
    const l = this.lines(), cam = this.call.mine.cam, want = sendFor(this.size), high = cam?.getSettings().height ?? 720;
    const put = (i: number, e: Partial<RTCRtpEncodingParameters>) => {
      const s = l[i]?.sender, p = s?.getParameters();
      if (!p?.encodings?.length) return;
      Object.assign(p.encodings[0], e);
      void s!.setParameters(p).catch(() => {});
    };
    put(0, { maxBitrate: VOICE_BITS, priority: 'high', networkPriority: 'high' });
    put(1, { maxBitrate: want.bits, maxFramerate: want.fps, scaleResolutionDownBy: Math.max(1, high / want.height) });
    put(2, { maxBitrate: SCREEN_BITS });
  }
  sizeThem(layer: number) { this.tell('size', layer); }
  async measure() {
    const pc = this.pc;
    if (!pc) return;
    const all = [...(await pc.getStats()).values()] as Record<string, unknown>[];
    if (pc !== this.pc) return;
    let lost = 0, packets = 0;
    for (const r of all) {
      if (r.type === 'inbound-rtp') { lost += Number(r.packetsLost) || 0; packets += Number(r.packetsReceived) || 0; if (r.kind === 'audio' && (r.mid === undefined || r.mid === this.lines()[0]?.mid)) this.level = Number(r.audioLevel) || 0; }
    }
    const { got, relay, pair } = whatCame(all);
    // Only what the relay sends us is counted: a direct connection costs nothing.
    if (relay && got > this.was.got) this.got += got - this.was.got;
    const dl = lost - this.was.lost, dp = packets - this.was.packets;
    this.was = { got, lost, packets };
    if (dp + dl > 20 || !this.up) this.net = this.up ? quality(dl / Math.max(1, dl + dp), (Number(pair?.currentRoundTripTime) || 0) * 1000) : 'bad';
  }
  renewed() {
    try { this.pc?.setConfiguration({ ...this.pc.getConfiguration(), iceServers: this.call.pass!.ice }); } catch { /* the next connection uses it */ }
    if (this.lead && this.up) void this.offer(true);
  }
  bye() { this.tell('bye', 0); }
  close() { if (this.pc) this.call.late(this.rest()); this.pc?.close(); this.pc = null; this.up = false; }
}

type Handler = (ev: unknown) => void;
export class OwnCall {
  readonly sid = Math.random().toString(36).slice(2, 12);
  pass: Pass | null = null;
  mine: { mic: MediaStreamTrack | null; cam: MediaStreamTrack | null; screen: MediaStreamTrack | null; screenSound: MediaStreamTrack | null } = { mic: null, cam: null, screen: null, screenSound: null };
  online = true;
  over = false;
  layer = 2; // how large the other person is drawn here
  /** The engine is told when the call goes on somewhere else. */
  onMoved: ((url: string) => void) | null = null;
  protected id = '';
  private address = ''; // what the pages call it: a class's call has a name of its own for each lesson
  protected on_: Record<string, Handler[]> = {};
  protected want = { audio: false, video: false };
  protected pick: { audio?: string; video?: string } = {};
  protected noise = true;
  protected hall: Who = {};
  protected here: Record<string, Here> = {};
  protected off: Off = {};
  protected link: Link | null = null;
  protected stops: (() => void)[] = [];
  protected at = 0;
  protected userData: Record<string, unknown> = {};
  protected lost = false;
  protected net: 'good' | 'warning' | 'bad' = 'good'; // our own sending, where it is known
  protected heard = Date.now();
  protected lastBeat = -1;
  protected speaker = '';
  protected passAt = 0;
  protected renewing: Promise<void> | null = null;
  protected jobs: Record<Kind, Promise<void>> = { audio: Promise.resolve(), video: Promise.resolve() };
  constructor(private code?: string) {}

  on(e: string, f: Handler) { (this.on_[e] ??= []).push(f); return this; }
  protected emit(e: string, ev: object = {}) { for (const f of this.on_[e] ?? []) f({ action: e, ...ev }); }
  changed() { this.emit('participant-updated'); }
  protected path(p: string) { return ref(rtdb, `ownCalls/${this.id}/${p}`); }
  tell(uid: string, m: Omit<Sig, 'from'>) { if (!this.over) void push(this.path(`sig/${uid}`), { from: this.pass!.uid, ...m }); }

  async join(o: { url: string; userName?: string; userData?: Record<string, unknown>; startVideoOff?: boolean; startAudioOff?: boolean }) {
    this.id = this.address = o.url.replace(/^own:/, '');
    this.userData = o.userData ?? {};
    let pass: Pass;
    try { pass = await ask<Pass>({ do: 'join', call: this.address, ...(this.code ? { code: this.code } : {}) }); }
    catch (e) { throw new ((e as { details?: { weekUntil?: number } }).details?.weekUntil ? NoVideo : CallError)(say(e, 'We couldn’t join the call. Check your connection and try again.')); }
    if (pass.moved) throw new CallMoved(pass.moved);
    if (this.over) return;
    this.pass = pass;
    if (pass.call) this.id = pass.call;
    this.passAt = Date.now();
    this.at = Date.now();
    void this.begin(o);
    this.follow();
    this.emit('joined-meeting');
  }
  private looking = false; // this person's own camera and microphone are on before joining
  /** Before joining: only this browser is asked. Nothing goes to the server or to anyone else, and join() goes on with what is open. */
  async startCamera(o: { startVideoOff?: boolean; startAudioOff?: boolean } = {}) {
    this.looking = true;
    await this.begin(o);
    if (!this.over) this.emit('started-camera');
  }
  private begin(o: { startVideoOff?: boolean; startAudioOff?: boolean }) {
    this.want = { audio: !o.startAudioOff, video: !o.startVideoOff };
    const both = Promise.all((['audio', 'video'] as const).map((k) => (this.want[k] ? this.use(k) : this.mine[k === 'audio' ? 'mic' : 'cam'] && this.shut(k))));
    this.changed();
    return both;
  }
  protected move(url: string) { if (this.moved || this.over) return; this.moved = true; this.onMoved?.(url); }
  protected moved = false;
  protected follow() {
    const me = this.pass!.uid;
    // Turned down by the server: removed from the call, or its time is up.
    const shut = () => { if (!this.over) { this.finish(); this.emit('left-meeting'); } };
    const watch = <T>(p: string, f: (v: T | null) => void) => this.stops.push(onValue(this.path(p), (s) => f(s.val() as T | null), shut));
    this.stops.push(onValue(ref(rtdb, '.info/connected'), (s) => {
      const was = this.online;
      this.online = s.val() === true;
      if (this.online) { this.sit(); if (!was) this.poke(); }
      this.tellLost();
    }));
    watch<true>(`gone/${me}`, (v) => v && shut());
    watch<string>('moved', (v) => v && this.move(v));
    watch<Who>('who', (v) => { this.hall = v ?? {}; this.meet(); });
    watch<Off>('off', (v) => {
      this.off = v ?? {};
      const o = this.off[me], h = this.here[me];
      if (this.want.audio && h?.micAt && heldOff(o?.audio, h.micAt)) this.setLocalAudio(false);
      if (this.want.video && h?.camAt && heldOff(o?.video, h.camAt)) this.setLocalVideo(false);
      this.changed();
    });
    watch<Record<string, Here>>('here', (v) => {
      this.here = v ?? {};
      const mineNow = this.here[me];
      if (mineNow?.sid === this.sid) this.seat = mineNow.at;
      else if (this.seat !== undefined && mineNow && mineNow.at > this.seat) return this.elsewhere();
      // Our place was cleared by a connection of ours that ended late: we are still here.
      else if (this.seat !== undefined && !mineNow && this.online && !this.leaving) this.sit();
      this.meet();
    });
    this.stops.push(onChildAdded(this.path(`sig/${me}`), (s) => {
      const m = s.val() as Sig;
      if (s.key) void remove(this.path(`sig/${me}/${s.key}`)).catch(() => {});
      if (m.to === this.sid) this.hear(m);
    }));
    const listen = (t: EventTarget | undefined | null, e: string, f: () => void) => { t?.addEventListener(e, f); this.stops.push(() => t?.removeEventListener(e, f)); };
    listen(window, 'online', () => this.poke());
    listen((navigator as unknown as { connection?: EventTarget }).connection, 'change', () => this.poke());
    listen(document, 'visibilitychange', () => !document.hidden && this.back());
    listen(window, 'pageshow', () => this.back());
    listen(window, 'pagehide', () => { this.leaving = true; this.wave(); this.stand(); });
    listen(navigator.mediaDevices, 'devicechange', () => void this.again());
    let last = Date.now(), n = 0;
    const t = window.setInterval(() => {
      const now = Date.now(), slept = now - last > 6000;
      last = now;
      n++;
      if (slept) this.back(); // the device was asleep, or the page was paused
      this.look();
      this.tellLost();
      this.meet();
      if (n % 2 === 0) void this.measure();
      if (slept || n % (BEAT / 1000) === 0) this.beat();
      if (now - this.passAt > this.pass!.seconds * 800) void this.renew().then(() => this.renewed(), () => {});
    }, 1000);
    this.stops.push(() => window.clearInterval(t));
  }
  protected seat: number | undefined; // when the database says we sat down
  protected leaving = false;
  // ---- being here
  protected sit() {
    const me = this.path(`here/${this.pass!.uid}`);
    void onDisconnect(me).remove();
    const pic = (k: string, most: number) => (typeof this.userData[k] === 'string' && (this.userData[k] as string).length <= most ? { [k]: this.userData[k] } : {});
    void set(me, { sid: this.sid, at: this.seat ?? serverTimestamp(), beat: serverTimestamp(), ...this.state(), ...this.marks(), ...pic('avatar', 200), ...pic('photo', 2000) }).catch(() => {});
    void set(this.path(`use/${this.pass!.uid}/${this.sid}`), { from: this.start ?? serverTimestamp(), to: serverTimestamp(), got: this.got() }).catch(() => {});
    if (!this.start) this.stops.push(onValue(this.path(`use/${this.pass!.uid}/${this.sid}/from`), (s) => { const v = s.val(); if (typeof v === 'number') this.start = v; }, () => {}));
  }
  protected start: number | undefined;
  protected spent = 0;
  private lates: Promise<unknown> = Promise.resolve();
  /** The last of what a connection brought, known a moment after it closed. */
  late(n: Promise<number>) { this.lates = Promise.all([this.lates, n.then((x) => { this.spent += x; }, () => {})]); }
  protected got() { return Math.round(this.spent + (this.link?.got ?? 0)); }
  protected beat() {
    if (!this.online || this.over) return;
    void update(this.path(`here/${this.pass!.uid}`), { beat: serverTimestamp() }).catch(() => {});
    void update(this.path(`use/${this.pass!.uid}/${this.sid}`), { to: serverTimestamp(), got: this.got() }).catch(() => {});
  }
  protected state() { return { mic: this.want.audio && !!this.mine.mic, cam: this.want.video && !!this.mine.cam, screen: !!this.mine.screen }; }
  // When the microphone and camera were last turned on, by the database's clock.
  protected marks() { const h = this.here[this.pass!.uid], own = h?.sid === this.sid ? h : undefined, s = this.state(); return { ...(s.mic || own?.micAt ? { micAt: own?.micAt ?? serverTimestamp() } : {}), ...(s.cam || own?.camAt ? { camAt: own?.camAt ?? serverTimestamp() } : {}) }; }
  protected show(marks: object = {}) {
    if (this.over) return;
    if (this.pass && this.seat !== undefined) void update(this.path(`here/${this.pass.uid}`), { ...this.state(), ...marks }).catch(() => {});
    this.changed();
  }
  protected stand() {
    const me = this.pass?.uid;
    this.leaving = true;
    if (!me) return;
    void onDisconnect(this.path(`here/${me}`)).cancel();
    void update(this.path(`use/${me}/${this.sid}`), { to: serverTimestamp(), got: this.got() }).catch(() => {});
    if (!this.here[me] || this.here[me].sid === this.sid) void remove(this.path(`here/${me}`)).catch(() => {});
  }
  // The same person opened the call somewhere else: it goes on there.
  protected elsewhere() {
    this.finish(false);
    this.emit('error', { errorMsg: 'You’re in this call on another tab or device.' });
  }
  // ---- the other person. A class's call (ownRoom.ts) has many, and its own ways to do each of these.
  protected look() { this.link?.look(); }
  protected renewed() { this.link?.renewed(); }
  protected wave() { this.link?.bye(); }
  protected cut() { this.link?.close(); }
  protected dress(): Promise<void> | void { return this.link?.dress(); }
  protected meet() {
    const me = this.pass?.uid;
    if (!me || this.over) return;
    const uid = Object.keys(this.here).filter((u) => u !== me && this.hall[u] && !this.gone.has(this.here[u].sid)).sort((a, b) => this.here[b].at - this.here[a].at)[0];
    const h = uid ? this.here[uid] : undefined;
    if (h && h.beat !== this.lastBeat) { this.lastBeat = h.beat; this.heard = Date.now(); }
    if (this.link && (!h || h.sid !== this.link.sid)) {
      // Their page lost the database but the sound still comes: they are still here.
      if (!h && this.link.up && this.last) return;
      this.part();
    }
    if (h && !this.link && Date.now() - this.heard < 75_000) {
      this.link = new Link(this, uid, h.sid, leads(me, uid));
      this.last = h;
      this.link.look();
      this.emit('participant-joined');
    } else if (h && this.link) {
      if (Date.now() - this.heard > 75_000 && !this.link.up) return this.part();
      this.last = h;
      this.changed();
    }
  }
  protected last: Here | null = null;
  protected gone = new Set<string>(); // seats whose people said goodbye
  protected part() {
    const l = this.link;
    if (!l) return;
    this.spent += l.got;
    this.link = null;
    this.last = null;
    l.close();
    if (this.speaker === l.sid) this.speaker = '';
    this.tellLost();
    this.emit('participant-left', { participant: { session_id: l.sid } });
  }
  protected hear(m: Sig) {
    const l = this.link;
    if (!l || m.s !== l.sid || m.from !== l.uid) {
      // Their first words can come before we have seen them sit down.
      if (m.k !== 'bye' && this.pass && !l) window.setTimeout(() => { if (this.link?.sid === m.s) this.hear(m); }, 400);
      return;
    }
    if (m.k === 'bye') { this.gone.add(m.s); return this.part(); }
    if (m.k === 'say') return this.emit('app-message', { data: JSON.parse(m.d) as unknown, fromId: m.s });
    this.queue = this.queue.then(() => l.hear(m));
  }
  protected queue: Promise<void> = Promise.resolve();
  // ---- keeping the connection
  protected poke() { if (!this.over) this.link?.look(true); }
  protected back() { this.leaving = false; if (this.here[this.pass!.uid]) this.beat(); else if (this.online) this.sit(); void this.again(); this.wake(); }
  protected wake() { if (this.link && !this.link.up) this.poke(); }
  linkChanged() { this.tellLost(); this.changed(); }
  protected tellLost() {
    const l = this.link, down = !!l?.ever && !l.up && Date.now() - l.downSince > LOST_AFTER;
    const mine = (down && whoseFault({ online: this.online, heardAgo: Date.now() - this.heard }) === 'mine') || (!this.online && !l?.up && this.seat !== undefined);
    if (mine === this.lost) return;
    this.lost = mine;
    this.emit('network-connection', { type: 'signaling', event: mine ? 'interrupted' : 'connected' });
    this.changed();
  }
  renew() {
    return (this.renewing ??= (async () => {
      try {
        const p = await ask<Pass>({ do: 'join', call: this.address });
        if (p.moved) return this.move(p.moved);
        // The class's call ended while this device was away, and another has begun: into that one, from the start.
        if (p.call && p.call !== this.id) return this.move(OWN + this.address);
        this.pass = p;
        this.passAt = Date.now();
      } catch (e) {
        if (Date.now() - this.passAt > this.pass!.seconds * 800) this.passAt += 60_000; // asked again in a minute
        throw e;
      } finally { this.renewing = null; }
    })());
  }
  protected async measure() {
    const l = this.link;
    if (!l) return;
    const net = l.net;
    await l.measure().catch(() => {});
    if (l !== this.link) return;
    if (net !== l.net) this.emit('network-quality-change');
    const now = l.level > 0.02 ? l.sid : '';
    if (now && now !== this.speaker) this.emit('active-speaker-change', { activeSpeaker: { peerId: now } });
    this.speaker = now || this.speaker;
  }
  // ---- our own microphone, camera and screen
  protected use(kind: Kind) { return (this.jobs[kind] = this.jobs[kind].then(() => this.open(kind))); }
  protected async open(kind: Kind) {
    const k = kind === 'audio' ? 'mic' : 'cam';
    if (this.over) return;
    if (!this.want[kind]) return void this.shut(kind);
    const id = this.pick[kind], was = this.mine[k];
    if (was?.readyState === 'live' && (!id || was.getSettings().deviceId === id)) { was.enabled = true; return this.sent(kind); }
    const device = id && id !== 'default' ? { deviceId: { ideal: id } } : {};
    try {
      const s = await navigator.mediaDevices.getUserMedia(kind === 'audio' ? { audio: { echoCancellation: true, noiseSuppression: this.noise, autoGainControl: true, ...device } } : { video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 }, ...device } });
      const t = s.getTracks()[0];
      if (this.over || !this.want[kind]) { t.stop(); return; }
      was?.stop();
      t.addEventListener('ended', () => { if (this.mine[k] === t && this.want[kind]) { this.mine[k] = null; void this.use(kind); } });
      this.mine[k] = t;
      await this.sent(kind);
    } catch (e) {
      this.want[kind] = false;
      this.shut(kind);
      const name = (e as Error).name, blocked = name === 'NotAllowedError' || name === 'SecurityError';
      this.emit('camera-error', { errorMsg: { errorMsg: blocked ? 'Permission denied' : name, audioOk: kind !== 'audio', videoOk: kind !== 'video' }, error: blocked ? { type: 'permissions', blockedBy: 'user', blockedMedia: [kind], msg: name } : { type: 'not-found', missingMedia: [kind], msg: name } });
      this.show();
    }
  }
  protected shut(kind: Kind) {
    const k = kind === 'audio' ? 'mic' : 'cam', t = this.mine[k];
    // The camera is let go of, so its light goes out. The microphone sends nothing, but is ready at once.
    if (kind === 'audio' && t) t.enabled = false;
    else { t?.stop(); this.mine[k] = null; }
    void this.dress();
  }
  protected async sent(kind: Kind) {
    await this.dress();
    this.show({ [kind === 'audio' ? 'micAt' : 'camAt']: serverTimestamp() });
  }
  // A device was pulled out, or the phone took the camera while the page was away.
  protected async again() {
    for (const [kind, k] of [['audio', 'mic'], ['video', 'cam']] as const) if (this.want[kind] && this.mine[k]?.readyState === 'ended') { this.mine[k] = null; await this.use(kind); }
    await this.dress();
  }
  localAudio() { return this.want.audio; }
  localVideo() { return this.want.video; }
  setLocalAudio(on: boolean) { this.want.audio = on; if (!on) this.shut('audio'); else void this.use('audio'); this.show(); }
  setLocalVideo(on: boolean) { this.want.video = on; if (!on) this.shut('video'); else void this.use('video'); this.show(); }
  async setInputDevicesAsync(d: { audioDeviceId?: string; videoDeviceId?: string }) {
    if (d.audioDeviceId) { this.pick.audio = d.audioDeviceId; if (this.want.audio) await this.use('audio'); }
    if (d.videoDeviceId) { this.pick.video = d.videoDeviceId; if (this.want.video) await this.use('video'); }
  }
  async enumerateDevices() { return { devices: await navigator.mediaDevices.enumerateDevices() }; }
  async updateInputSettings(s: { audio?: { processor: { type: string } }; video?: { processor: { type: string } } }) {
    if (s.video && s.video.processor.type !== 'none') throw Error('No backgrounds yet');
    if (!s.audio) return;
    this.noise = s.audio.processor.type !== 'none';
    await this.mine.mic?.applyConstraints({ echoCancellation: true, noiseSuppression: this.noise, autoGainControl: true });
  }
  startScreenShare() {
    void navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 24 } }, audio: true }).then((s) => {
      const v = s.getVideoTracks()[0];
      if (this.over || !v) return s.getTracks().forEach((t) => t.stop());
      v.contentHint = 'detail';
      v.addEventListener('ended', () => this.mine.screen === v && this.stopScreenShare());
      this.mine.screen = v;
      this.mine.screenSound = s.getAudioTracks()[0] ?? null;
      void this.dress();
      this.show();
    }, () => {}); // closed without choosing
  }
  stopScreenShare() {
    this.mine.screen?.stop();
    this.mine.screenSound?.stop();
    this.mine.screen = this.mine.screenSound = null;
    void this.dress();
    this.show();
  }
  // ---- what the engine asks for
  participants(): Record<string, unknown> {
    const p = this.pass;
    if ((!p && !this.looking) || this.over) return {};
    const m = this.mine;
    const all: Record<string, unknown> = {
      local: {
        session_id: this.sid, user_name: p?.name ?? 'You', local: true, owner: !!p?.host, userData: { ...this.userData, ...(p && { key: p.key, role: p.role }) }, networkQualityState: this.lost ? 'bad' : this.net, joined_at: new Date(this.at || Date.now()),
        tracks: { audio: { state: this.want.audio ? 'playable' : 'off' }, video: line(this.want.video, m.cam), screenVideo: line(!!m.screen, m.screen), screenAudio: { state: 'off' } },
      },
    };
    if (p) this.others(all);
    return all;
  }
  protected others(all: Record<string, unknown>) {
    const l = this.link, h = this.last, w = l && this.hall[l.uid];
    if (l && h && w) {
      const off = this.off[l.uid], wait = !l.up;
      all[l.sid] = {
        session_id: l.sid, user_name: w.name, local: false, owner: w.host, userData: { key: w.key, role: w.role, avatar: h.avatar, photo: h.photo }, networkQualityState: l.up ? l.net : 'bad', joined_at: new Date(h.at),
        // Turned off by the teacher: not played here, whatever the other browser goes on sending.
        tracks: { audio: line(h.mic && !heldOff(off?.audio, h.micAt), l.track('audio')), video: line(h.cam && !heldOff(off?.video, h.camAt), l.track('video'), wait), screenVideo: line(h.screen, l.track('screenVideo'), wait), screenAudio: line(h.screen, l.track('screenAudio')) },
      };
    }
  }
  sendAppMessage(data: unknown): void { const l = this.link; if (l) this.tell(l.uid, { s: this.sid, to: l.sid, n: 0, k: 'say', d: JSON.stringify(data) }); }
  updateParticipants(list: Record<string, { setAudio?: boolean; setVideo?: boolean }>) {
    const l = this.link, x = l && list[l.sid];
    if (!x) return;
    for (const what of ['audio', 'video'] as const) if (x[what === 'audio' ? 'setAudio' : 'setVideo'] === false) {
      // Silent here at once; the server's word makes it hold.
      this.off = { ...this.off, [l.uid]: { ...this.off[l.uid], [what]: Date.now() + 5000 } };
      void ask({ do: 'off', call: this.id, who: l.uid, what }).catch((e) => console.warn('The server couldn’t turn that off', e));
    }
    this.changed();
  }
  updateParticipant(id: string, o: { eject?: boolean }) {
    const l = this.link;
    if (!l || l.sid !== id || !o.eject) return;
    void ask({ do: 'remove', call: this.id, who: l.uid }).then(() => { this.gone.add(l.sid); if (this.link === l) this.part(); }, (e) => console.warn('The server couldn’t remove them', e));
  }
  async updateReceiveSettings(want: Record<string, { video: { layer: number } }>): Promise<object> { const l = this.link; if (l && want[l.sid]) l.sizeThem((this.layer = want[l.sid].video.layer)); return {}; }
  meetingSessionSummary() { return { id: 'own' }; }
  protected quiet() { for (const t of Object.values(this.mine)) t?.stop(); this.mine = { mic: null, cam: null, screen: null, screenSound: null }; }
  protected finish(stand = true) {
    if (this.over) return;
    if (this.pass) { this.wave(); if (stand) this.stand(); }
    this.over = true;
    this.stops.forEach((f) => f());
    this.stops = [];
    this.cut();
    this.quiet();
    // Leaving is done when the last of it is written down, half a second at most: the server counts the call after that (calls.ts).
    const was = this.got(), use = stand && this.pass && this.path(`use/${this.pass.uid}/${this.sid}`);
    this.ending = Promise.race([this.lates.then(() => { if (use && this.got() > was) return update(use, { to: serverTimestamp(), got: this.got() }); }).catch(() => {}), new Promise((r) => setTimeout(r, 500))]);
  }
  private ending: Promise<unknown> = Promise.resolve();
  async leave() { const was = !this.over && !!this.pass; this.finish(); if (was) this.emit('left-meeting'); await this.ending; }
  async destroy() { this.finish(); this.on_ = {}; await this.ending; }
}
