import { onValue } from 'firebase/database';
import { ask, line, OwnCall, type Here, type Sig } from './ownCall';
import { whatCame, classSizes, closedByServer, giveUp, heldOff, isDead, isTalking, LOST_AFTER, quality, quietWhenSilent, retryAfter, SCREEN_BITS, signOfLife, VOICE_BITS } from './ownCallPlan';

// A class's call on our own tool: many people, with Cloudflare's SFU in the middle (functions/calls/classCall.js).
// Being in it, the microphone, the camera and every word to the others are as in a call between two people
// (ownCall.ts). Only the way the sound and pictures go is another: this browser sends its own once, in three
// sizes, on one connection, and is sent the others' on a second one, each picture in the size it is drawn here.
// Every step on a connection is asked of our server and waits for the one before it.

type Kind = 'audio' | 'video' | 'screen' | 'screenAudio';
type On = Record<string, Partial<Record<Kind, string>>>; // who sends what, under a name that changes when they start again
type Person = { uid: string; here: Here; beat: number; heard: number };
const HIDDEN = 20_000; // a picture that is hidden for a moment, as when a tab is looked at, is kept this long
type Line = { uid: string; kind: Kind; v: string; mid: string };
type Stat = Record<string, unknown>;

/** One of our two connections, and whether it works. */
class Wire {
  pc: RTCPeerConnection | null = null;
  up = false;
  ever = false;
  came = false; // this very connection has been up: a new one is given longer than one that broke
  downSince = Date.now();
  tries = 0;
  next = 0; // not tried again before this
  bytes = 0;
  answers = 0; // to the browser's own checks, which go on also when nobody speaks
  asked = false; // the server hasn't said yet what to connect to: its step has a limit of its own, so our clock hasn't started
  made = Date.now();
  moved = Date.now(); // when the last sign of life came
  looks = 0; // how often we have looked since, and found none
  count = 0; // lines so far: they are never used twice
  private queue: Promise<void> = Promise.resolve();
  constructor(private room: { linkChanged: () => void }) {}
  /** One step at a time. A step that fails ends the connection, and a new one is made a little later. */
  step(f: () => Promise<void>) {
    return (this.queue = this.queue.then(f).catch((e) => {
      this.drop(`a step failed, ${(e as Error)?.message}`);
    }));
  }
  make(ice: RTCIceServer[]) {
    this.pc?.close();
    const pc = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' });
    this.pc = pc;
    this.bytes = this.count = this.answers = this.looks = 0;
    this.came = false;
    this.asked = true;
    this.moved = this.made = Date.now();
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      const s = pc.connectionState;
      if (s === 'failed') return this.drop();
      this.set(s === 'connected');
    };
    return pc;
  }
  /** Now there is something to connect to. */
  told() { if (!this.asked) return; this.asked = false; this.looks = 0; this.moved = this.made = Date.now(); }
  private set(up: boolean) {
    if (up) { this.ever = this.came = true; this.tries = 0; this.looks = 0; this.moved = Date.now(); }
    if (!up && this.up) this.downSince = Date.now();
    this.up = up;
    this.room.linkChanged();
  }
  drop(why = 'it failed') {
    if (this.pc) console.warn(`A connection of the class call is made again: ${why}.`);
    this.pc?.close();
    this.pc = null;
    this.next = Date.now() + retryAfter(this.tries++);
    this.set(false);
  }
  close() { this.pc?.close(); this.pc = null; this.up = false; }
}
// Cloudflare has a public address, so it needs none of ours to answer: this only waits a moment for them.
const gathered = (pc: RTCPeerConnection) => new Promise<void>((yes) => {
  if (pc.iceGatheringState === 'complete') return yes();
  const t = window.setTimeout(yes, 700);
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); yes(); } });
});
// What is no longer sent leaves its line where it is, silent. Taking a line away can take the whole connection with it: when it
// was the first one (a camera, with the microphone still off), the sound added next had no connection to go on.
const rest = (tr: RTCRtpTransceiver) => { void tr.sender.replaceTrack(null).catch(() => {}); try { tr.direction = 'inactive'; } catch { /* gone with its connection */ } };
const RIDS = ['q', 'h', 'f'];
const shortSide = (t: MediaStreamTrack) => { const s = t.getSettings(); return Math.min(s.width || 1280, s.height || 720); };

export class OwnRoom extends OwnCall {
  private send = new Wire(this);
  private take = new Wire(this);
  private out = new Map<Kind, { tr: RTCRtpTransceiver; v: string }>();
  private lines = new Map<string, Line>();
  private sends: On = {};
  private people = new Map<string, Person>();
  private layers: Record<string, number> = {}; // how large each person is drawn here; -1: not at all
  private hidden: Record<string, number> = {}; // since when
  private levels: Record<string, number> = {};
  private needs: Record<string, number> = {}; // the size each of the others' pages wants of our picture
  private spoke = 0; // when we last did
  private talking = false;
  private nets: Record<string, 'good' | 'warning' | 'bad'> = {};
  private was: Record<string, { lost: number; packets: number }> = {};
  private total = 0;
  private soon = 0;

  protected follow() {
    super.follow();
    this.stops.push(onValue(this.path('on'), (s) => { this.sends = (s.val() ?? {}) as On; for (const v of Object.values(this.sends[this.pass!.uid] ?? {})) if (v) this.had.add(v); this.cutOff(); this.fetch(); this.changed(); }, () => {}));
  }
  private had = new Set<string>(); // every line of ours that has been on the record
  // The server closed one of our lines: it is made again when it is wanted again.
  private cutOff() {
    if (!this.send.up) return;
    const on = this.sends[this.pass!.uid] ?? {};
    for (const [kind, x] of this.out) if (closedByServer(x.v, on[kind], this.had)) { this.out.delete(kind); rest(x.tr); }
  }

  // ---- what we send
  protected dress() { return this.send.step(() => this.sending()); }
  private async sending() {
    if (this.over || !this.pass || !this.online) return;
    const w = this.send, m = this.mine;
    const want: [Kind, MediaStreamTrack | null][] = [['audio', this.localAudio() || this.out.has('audio') ? m.mic : null], ['video', this.localVideo() ? m.cam : null], ['screen', m.screen], ['screenAudio', m.screenSound]];
    if (!w.pc && (Date.now() < w.next || !want.some(([, t]) => t))) return;
    if (w.pc && w.count > 24) w.close(); // tidied by starting again
    const fresh = !w.pc;
    if (fresh) this.out.clear();
    const pc = w.pc ?? w.make(this.pass.ice), stop: Kind[] = [], add: { kind: Kind; tr: RTCRtpTransceiver }[] = [];
    for (const [kind, t] of want) {
      const x = this.out.get(kind);
      if (x && !t && kind !== 'audio') { stop.push(kind); this.out.delete(kind); rest(x.tr); }
      else if (x && t && x.tr.sender.track !== t) { await x.tr.sender.replaceTrack(t); if (kind === 'video') await this.fit(); }
      else if (!x && t) add.push({ kind, tr: pc.addTransceiver(t, { direction: 'sendonly', sendEncodings: kind === 'video' ? classSizes({ talking: this.talking, most: this.most(), short: shortSide(t) }).map((e, i) => ({ rid: RIDS[i], ...e })) : [{ maxBitrate: kind === 'screen' ? SCREEN_BITS : VOICE_BITS, ...(kind === 'audio' ? { priority: 'high', networkPriority: 'high' } : {}) } as RTCRtpEncodingParameters] }) });
    }
    if (stop.length) await ask({ do: 'stop', call: this.id, kinds: stop });
    if (!add.length) return;
    w.count += add.length;
    await pc.setLocalDescription(await pc.createOffer());
    if (fresh) await gathered(pc);
    const got = await ask<{ answer: string; on: Record<Kind, string> }>({ do: 'send', call: this.id, sid: this.sid, fresh, offer: pc.localDescription!.sdp, tracks: add.map((x) => ({ kind: x.kind, mid: x.tr.mid })) });
    if (pc !== w.pc) return;
    const mic = add.find((x) => x.kind === 'audio')?.tr ?? this.out.get('audio')?.tr;
    await pc.setRemoteDescription({ type: 'answer', sdp: mic?.mid ? quietWhenSilent(got.answer, mic.mid) : got.answer });
    w.told();
    for (const x of add) if (got.on[x.kind]) this.out.set(x.kind, { tr: x.tr, v: got.on[x.kind] });
    this.cutOff(); // the record can have come, and gone again, before this answer did
    await this.fit(); // the browser turns every size on again at each answer
  }

  private most() { return Math.max(0, ...[...this.people.values()].map((p) => this.needs[p.here.sid] ?? 0)); }
  private fitSoon() { void this.send.step(() => this.fit()); }
  /** Our camera, no larger than anybody asks for, and calm while we are quiet. The connection stays as it is. */
  private async fit() {
    const s = this.out.get('video')?.tr.sender, p = s?.getParameters();
    if (!s?.track || p?.encodings?.length !== 3) return;
    const want = classSizes({ talking: this.talking, most: this.most(), short: shortSide(s.track) });
    p.encodings.forEach((e, i) => Object.assign(e, want[i]));
    await s.setParameters(p).catch(() => {});
  }

  // ---- what we are sent
  private fetch(ms = 60) { if (!this.soon) this.soon = window.setTimeout(() => { this.soon = 0; void this.take.step(() => this.taking()); }, ms); }
  // Nobody's picture is asked for before the screen has said how large it is, or while it isn't on the screen.
  private slept = 0;
  /** Nobody looks at this page: a shared screen isn't sent to it either. Voices always are. */
  asleep(yes: boolean) { if (yes === !!this.slept) return; this.slept = yes ? Date.now() : 0; this.fetch(yes ? HIDDEN + 500 : 60); }
  private isDrawn(uid: string) { return (this.layers[uid] ?? -1) >= 0 || Date.now() - (this.hidden[uid] ?? 0) < HIDDEN; }
  private wanted() {
    const all = new Map<string, Omit<Line, 'mid'>>();
    for (const p of this.people.values()) for (const [kind, v] of Object.entries(this.sends[p.uid] ?? {}) as [Kind, string][]) if (kind === 'video' ? this.isDrawn(p.uid) : kind !== 'screen' || !this.slept || Date.now() - this.slept < HIDDEN) all.set(`${p.uid}/${kind}`, { uid: p.uid, kind, v });
    return all;
  }
  private async taking() {
    if (this.over || !this.pass || !this.online) return;
    const w = this.take;
    let want = this.wanted();
    if (!w.pc && (Date.now() < w.next || !want.size)) return;
    if (w.pc && w.count > 120) w.close();
    const fresh = !w.pc;
    if (fresh) this.lines.clear();
    const gone = [...this.lines].filter(([k, x]) => want.get(k)?.v !== x.v);
    if (gone.length) { gone.forEach(([k]) => this.lines.delete(k)); this.changed(); await ask({ do: 'sizes', call: this.id, sid: this.sid, gone: gone.map(([, x]) => x.mid) }); }
    want = this.wanted();
    const add = [...want].filter(([k]) => !this.lines.has(k)).map(([, x]) => ({ uid: x.uid, kind: x.kind, layer: Math.max(0, this.layers[x.uid] ?? 0) }));
    if (!add.length) return;
    const pc = w.pc ?? w.make(this.pass.ice);
    if (fresh) pc.ontrack = () => this.changed();
    const got = await ask<{ offer?: string; got: Line[] }>({ do: 'take', call: this.id, sid: this.sid, fresh, want: add });
    if (pc !== w.pc) return;
    if (!got.offer) { if (fresh) w.close(); this.fetch(1500); return; } // not there yet: asked again
    w.count += got.got.length;
    await pc.setRemoteDescription({ type: 'offer', sdp: got.offer });
    await pc.setLocalDescription(await pc.createAnswer());
    if (fresh) await gathered(pc);
    w.told();
    await ask({ do: 'answer', call: this.id, sid: this.sid, answer: pc.localDescription!.sdp });
    if (pc !== w.pc) return;
    for (const g of got.got) this.lines.set(`${g.uid}/${g.kind}`, g);
    this.changed();
    if (got.got.length < add.length) this.fetch(1500);
  }
  private track(uid: string, kind: Kind) {
    const x = this.lines.get(`${uid}/${kind}`);
    return x && this.take.pc?.getTransceivers().find((t) => t.mid === x.mid)?.receiver.track;
  }

  // ---- who is here
  protected meet() {
    const me = this.pass?.uid;
    if (!me || this.over) return;
    const now = Date.now();
    let changed = false;
    for (const [uid, here] of Object.entries(this.here)) {
      if (uid === me || !this.hall[uid] || this.gone.has(here.sid)) continue;
      const p = this.people.get(uid);
      if (p && p.here.sid !== here.sid) this.letGo(uid);
      const x = this.people.get(uid);
      if (!x) { this.people.set(uid, { uid, here, beat: here.beat, heard: now }); changed = true; this.emit('participant-joined'); this.askSize(uid); }
      else { if (x.beat !== here.beat) { x.beat = here.beat; x.heard = now; } if (JSON.stringify(x.here) !== JSON.stringify(here)) changed = true; x.here = here; }
    }
    for (const p of [...this.people.values()]) {
      const here = this.here[p.uid], heard = this.levels[p.uid] !== undefined; // sound of theirs came in the last seconds
      // Their page lost the database but the sound still comes: they are still here.
      if (this.gone.has(p.here.sid) || !this.hall[p.uid] || (!here && !heard) || (now - p.heard > 75_000 && !heard && this.online)) { this.letGo(p.uid); changed = true; }
    }
    if (changed) { this.fetch(); this.changed(); }
  }
  private letGo(uid: string) {
    const p = this.people.get(uid);
    if (!p) return;
    this.people.delete(uid);
    delete this.levels[uid];
    if (this.needs[p.here.sid]) { delete this.needs[p.here.sid]; this.fitSoon(); }
    this.emit('participant-left', { participant: { session_id: p.here.sid } });
  }
  tell(uid: string, m: Omit<Sig, 'from'>) { super.tell(uid, m); }
  // A larger picture is only made while somebody has it on their screen, so its owner is told.
  private told: Record<string, number> = {};
  private askSize(uid: string) {
    const p = this.people.get(uid), size = Math.max(0, this.layers[uid] ?? 0);
    if (!p || (this.told[p.here.sid] ?? 0) === size) return;
    this.told[p.here.sid] = size;
    this.tell(uid, { s: this.sid, to: p.here.sid, n: 0, k: 'size', d: String(size) });
  }
  private toAll(k: Sig['k'], d: unknown) { for (const p of this.people.values()) this.tell(p.uid, { s: this.sid, to: p.here.sid, n: 0, k, d: JSON.stringify(d) }); }
  protected hear(m: Sig) {
    if (this.people.get(m.from)?.here.sid !== m.s) { if (m.k !== 'bye') window.setTimeout(() => { if (this.people.get(m.from)?.here.sid === m.s) this.hear(m); }, 600); return; }
    if (m.k === 'bye') { this.gone.add(m.s); this.meet(); }
    if (m.k === 'size') { this.needs[m.s] = Math.max(0, Math.min(2, Number(m.d) || 0)); this.fitSoon(); }
    if (m.k === 'say') this.emit('app-message', { data: JSON.parse(m.d) as unknown, fromId: m.s });
  }
  protected wave() { this.toAll('bye', 0); }
  protected cut() { window.clearTimeout(this.soon); this.send.close(); if (this.take.pc) this.late(this.rest()); this.take.close(); }
  private async rest() { const seen = this.take.bytes, all = await this.take.pc!.getStats(); return Math.max(0, whatCame([...all.values()] as Stat[]).got - seen); }

  // ---- keeping the connections: a dead one is replaced, for as long as the call is open
  protected look() {
    const now = Date.now();
    if (!this.online) return;
    this.cutOff();
    for (const w of [this.send, this.take]) {
      // Cloudflare answers every few seconds on a connection that works, also when nobody speaks.
      if (w.pc && !w.asked && isDead({ up: w.up, ever: w.came, quietFor: now - w.moved, quietLooks: w.looks, downFor: now - Math.max(w.downSince, w.moved, w.made) })) w.drop(`nothing comes to the one we ${w === this.send ? 'send' : 'are sent'} with (${w.pc.connectionState}, ${w.pc.iceConnectionState})`);
      if (!w.pc && now >= w.next && w.tries > 2 && w.tries % 3 === 0) void this.renew().catch(() => {});
    }
    if (!this.send.pc && now >= this.send.next) void this.dress();
    if (!this.take.pc && now >= this.take.next && this.people.size) this.fetch();
  }
  protected poke() {
    if (this.over) return;
    // Another network, or back from none: what no longer works is not waited for.
    const now = Date.now();
    for (const w of [this.send, this.take]) {
      if (w.pc && !w.asked && giveUp({ up: w.up, ever: w.came, downFor: now - Math.max(w.downSince, w.made) })) w.drop('another network');
      else if (w.up) { w.moved = Math.min(w.moved, now - 4000); w.looks += 2; }
      w.next = 0;
    }
    this.look();
  }
  protected wake() { if ((this.send.pc && !this.send.up) || (this.take.pc && !this.take.up)) this.poke(); }
  protected renewed() { /* the next connection uses the new pass */ }
  protected tellLost() {
    const down = [this.send, this.take].some((w) => w.ever && !w.up && Date.now() - w.downSince > LOST_AFTER && (w === this.send ? this.out.size > 0 || !!this.mine.mic : this.people.size > 0));
    const mine = down || (!this.online && !this.take.up && this.seat !== undefined);
    if (mine === this.lost) return;
    this.lost = mine;
    this.emit('network-connection', { type: 'signaling', event: mine ? 'interrupted' : 'connected' });
    this.changed();
  }
  protected got() { return Math.round(this.total + this.spent); }
  protected async measure() {
    for (const w of [this.send, this.take]) {
      const pc = w.pc;
      if (!pc) continue;
      const all = [...((await pc.getStats().catch(() => null))?.values() ?? [])] as Stat[];
      if (pc !== w.pc) continue;
      const bytes = Number(all.find((r) => r.type === 'transport')?.bytesReceived ?? all.find((r) => r.type === 'candidate-pair' && r.nominated)?.bytesReceived) || 0;
      const answers = all.reduce((n, r) => n + (r.type === 'candidate-pair' ? Number(r.responsesReceived) || 0 : 0), 0);
      if (signOfLife(w, { answers, bytes })) { w.looks = 0; w.moved = Date.now(); } else w.looks++;
      if (w === this.take && bytes > w.bytes) this.total += bytes - w.bytes;
      w.answers = answers;
      w.bytes = bytes;
      if (w === this.send) this.ours(all); else this.theirs(all);
    }
    this.meet();
  }
  private ours(all: Stat[]) {
    const r = all.filter((x) => x.type === 'remote-inbound-rtp'), net = quality(Math.max(0, ...r.map((x) => Number(x.fractionLost) || 0)), Math.max(0, ...r.map((x) => (Number(x.roundTripTime) || 0) * 1000)));
    if (net !== this.net) { this.net = net; this.emit('network-quality-change'); }
    const now = Date.now(), mine = this.localAudio() ? Math.max(0, ...all.filter((x) => x.type === 'media-source' && x.kind === 'audio' && x.trackIdentifier === this.mine.mic?.id).map((x) => Number(x.audioLevel) || 0)) : 0;
    const talks = isTalking({ mine, others: Object.values(this.levels), lastAt: this.spoke, now });
    if (talks && mine > 0.02) this.spoke = now;
    if (talks !== this.talking) { this.talking = talks; this.fitSoon(); }
  }
  private theirs(all: Stat[]) {
    const by = new Map([...this.lines.values()].map((x) => [x.mid, x])), sum: Record<string, { lost: number; packets: number }> = {}, seen: Record<string, number> = {};
    for (const r of all) {
      const x = r.type === 'inbound-rtp' ? by.get(String(r.mid)) : undefined;
      if (!x) continue;
      const s = (sum[x.uid] ??= { lost: 0, packets: 0 });
      s.lost += Number(r.packetsLost) || 0;
      s.packets += Number(r.packetsReceived) || 0;
      if (x.kind === 'audio') seen[x.uid] = Number(r.audioLevel) || 0;
    }
    let changed = false;
    const levels: Record<string, number> = {};
    for (const [uid, s] of Object.entries(sum)) {
      const was = this.was[uid] ?? { lost: 0, packets: 0 }, dp = s.packets - was.packets, dl = s.lost - was.lost;
      if (dp > 0 && uid in seen) levels[uid] = seen[uid];
      if (dp + dl > 20) { const net = quality(dl / (dp + dl), 0); if (net !== (this.nets[uid] ?? 'good')) { this.nets[uid] = net; changed = true; } }
    }
    this.was = sum;
    this.levels = levels;
    if (changed) this.emit('network-quality-change');
    const [top, how] = Object.entries(levels).sort((a, b) => b[1] - a[1])[0] ?? ['', 0], sid = how > 0.02 ? this.people.get(top)?.here.sid ?? '' : '';
    if (sid && sid !== this.speaker) { this.speaker = sid; this.emit('active-speaker-change', { activeSpeaker: { peerId: sid } }); }
  }

  // ---- what the engine asks for
  protected others(all: Record<string, unknown>) {
    const wait = !this.take.up;
    for (const p of this.people.values()) {
      const w = this.hall[p.uid], h = p.here, off = this.off[p.uid];
      if (!w) continue;
      all[h.sid] = {
        session_id: h.sid, user_name: w.name, local: false, owner: w.host, userData: { key: w.key, role: w.role, avatar: h.avatar, photo: h.photo }, networkQualityState: this.nets[p.uid] ?? 'good', joined_at: new Date(h.at),
        tracks: { audio: line(h.mic && !heldOff(off?.audio, h.micAt), this.track(p.uid, 'audio')), video: h.cam && !heldOff(off?.video, h.camAt) && this.layers[p.uid] === -1 ? { state: 'playable' } /* on, and not drawn here */ : line(h.cam && !heldOff(off?.video, h.camAt), this.track(p.uid, 'video'), wait), screenVideo: line(h.screen, this.track(p.uid, 'screen'), wait), screenAudio: line(h.screen, this.track(p.uid, 'screenAudio')) },
      };
    }
  }
  meetingSessionSummary() { return { id: this.id }; } // each lesson and each group has its own record
  private uidOf(id: string) { return [...this.people.values()].find((p) => p.here.sid === id)?.uid; }
  sendAppMessage(data: unknown) { this.toAll('say', data); }
  updateParticipants(list: Record<string, { setAudio?: boolean; setVideo?: boolean }>) {
    for (const what of ['audio', 'video'] as const) {
      const who = Object.entries(list).filter(([, x]) => x[what === 'audio' ? 'setAudio' : 'setVideo'] === false).map(([id]) => this.uidOf(id)).filter((u): u is string => !!u && !this.hall[u]?.host);
      if (!who.length) continue;
      for (const u of who) this.off = { ...this.off, [u]: { ...this.off[u], [what]: Date.now() + 5000 } };
      void ask({ do: 'off', in: 'class', call: this.id, who, what }).catch((e) => console.warn('The server couldn’t turn that off', e));
    }
    this.changed();
  }
  updateParticipant(id: string, o: { eject?: boolean }) {
    const who = this.uidOf(id);
    if (!who || !o.eject) return;
    void ask({ do: 'remove', in: 'class', call: this.id, who }).then(() => { this.gone.add(id); this.meet(); }, (e) => console.warn('The server couldn’t remove them', e));
  }
  async updateReceiveSettings(want: Record<string, { video: { layer: number } }>) {
    const sizes: { mid: string; layer: number }[] = [];
    for (const [id, x] of Object.entries(want)) {
      const uid = this.uidOf(id);
      if (!uid) continue;
      const was = this.layers[uid] ?? -1, now = x.video.layer;
      this.layers[uid] = now;
      this.askSize(uid);
      if (now < 0) { if (was >= 0) { this.hidden[uid] = Date.now(); window.setTimeout(() => this.fetch(), HIDDEN + 500); } continue; }
      delete this.hidden[uid];
      if (was < 0) this.fetch();
      const l = this.lines.get(`${uid}/video`);
      if (l) sizes.push({ mid: l.mid, layer: x.video.layer });
    }
    if (sizes.length) await this.take.step(async () => { if (this.take.pc) await ask({ do: 'sizes', call: this.id, sid: this.sid, sizes }); });
    return {};
  }
}
