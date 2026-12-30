// Development, tests and screenshots only: a stand-in for Daily's call object, for rooms whose
// address starts with “mock:”. The engine uses it exactly as it uses the real one, so joining,
// leaving and changing rooms run the same code. Who is in each room is kept in localStorage
// (“mockcalls”), so a teacher’s tab and a learner’s tab in one browser see each other, and a test can
// put people in a room. No sound or picture is sent. It is never loaded in the built site.
type Seat = { name: string; userData?: Record<string, unknown>; audio?: boolean; video?: boolean; screen?: boolean; net?: string; owner?: boolean; at?: number; seed?: boolean; bg?: string };
type Rooms = Record<string, Record<string, Seat>>;
const KEY = 'mockcalls';
const read = (): Rooms => JSON.parse(localStorage.getItem(KEY) || '{}') as Rooms;
const write = (r: Rooms) => localStorage.setItem(KEY, JSON.stringify(r));
export type StandInStats = { made: number; previews: number; joins: string[]; leaves: string[]; destroyed: number; sizes: Record<string, number> };
const stats: StandInStats = { made: 0, previews: 0, joins: [], leaves: [], destroyed: 0, sizes: {} };
(window as unknown as { __callStats: StandInStats }).__callStats = stats;

const NAMES = ['Mia Chan', 'Leo Wong', 'Sara Lopez', 'Ken Ito', 'Ana Silva', 'Tom Reed', 'Ivy Ho', 'Max Lee'];
const painted = new Map<string, MediaStreamTrack>();
const behind = new Map<string, string>(); // by name: '', 'blur' or a small picture, as their call has it
// A person in a room of their own, moving a little and waving now and then, with what their call puts behind them.
function paint(name: string): MediaStreamTrack {
  const old = painted.get(name);
  if (old && old.readyState === 'live') return old;
  const W = 640, H = 360, n = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const sheet = (f: (g: CanvasRenderingContext2D) => void) => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); f(c.getContext('2d')!); return c; };
  const box = (g: CanvasRenderingContext2D, fill: string, ...at: [number, number, number, number]) => ((g.fillStyle = fill), g.fillRect(...at));
  const room = sheet((g) => {
    box(g, `hsl(${n % 360} 14% 72%)`, 0, 0, W, H);
    box(g, '#6d5848', 20, 60, 130, 300);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) box(g, `hsl(${(n + x * 67 + y * 31) % 360} 38% 48%)`, 28 + x * 13, 72 + y * 72 + ((x * 7 + y * 5) % 16), 11, 56 - ((x * 7 + y * 5) % 16));
    box(g, '#e9e4da', 470, 40, 120, 90); box(g, '#8aa7b5', 478, 48, 104, 74);
    box(g, '#a77f63', 440, 250, 200, 110); box(g, '#cfd3d6', 470, 215, 70, 36); box(g, '#b8574d', 560, 225, 46, 26);
  });
  const soft = sheet((g) => { g.filter = 'blur(12px)'; g.drawImage(room, -20, -12, W + 40, H + 24); });
  const skin = ['#e9c3a0', '#8d5a3b', '#f0cfae', '#c68f66'][n % 4], hair = ['#2b211d', '#5a3a27', '#1e1b1b'][n % 3], top = `hsl(${(n >> 3) % 360} 28% 45%)`;
  const at = (g: CanvasRenderingContext2D, path: string, fill: string) => ((g.fillStyle = fill), g.fill(new Path2D(path)));
  // Loose hair at the edge, and fingers: what a background is most likely to get wrong.
  const head = sheet((g) => {
    g.filter = 'blur(.8px)';
    at(g, 'M262 176c-10-88 18-132 60-132s72 44 60 132c0 30-8 50-20 64H282c-12-14-20-34-20-64z', hair);
    g.strokeStyle = hair; g.lineWidth = 1.6;
    for (let i = 0; i < 26; i++) { const a = Math.PI * (1 + i / 25), x = 322 + 60 * Math.cos(a), y = 118 + 74 * Math.sin(a); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14 * Math.cos(a), y + 10 * Math.sin(a), x + 12 * Math.cos(a + 0.5), y + 17 * Math.sin(a + 0.3)); g.stroke(); }
    at(g, 'M298 190h48v70h-48z', skin);
    at(g, 'M276 142a46 58 0 1 0 92 0a46 58 0 1 0 -92 0z', skin);
    at(g, 'M272 132c4-40 24-56 54-56 26 0 44 20 46 54-26-2-48-12-62-28-8 14-20 26-38 30z', hair);
    at(g, 'M302 142a4 4 0 1 0 8 0a4 4 0 1 0 -8 0zM336 142a4 4 0 1 0 8 0a4 4 0 1 0 -8 0z', '#2a2320');
    g.strokeStyle = '#a5524b'; g.lineWidth = 3; g.beginPath(); g.moveTo(308, 170); g.quadraticCurveTo(323, 181, 338, 170); g.stroke();
  });
  const body = sheet((g) => { g.filter = 'blur(.8px)'; at(g, 'M190 360c0-86 52-124 132-124s132 38 132 124z', top); });
  const hand = sheet((g) => {
    g.filter = 'blur(.6px)'; g.lineCap = 'round'; g.strokeStyle = top; g.lineWidth = 44; g.beginPath(); g.moveTo(440, 350); g.lineTo(474, 270); g.stroke();
    g.strokeStyle = skin; g.lineWidth = 24; g.beginPath(); g.moveTo(476, 262); g.lineTo(482, 232); g.stroke();
    g.lineWidth = 9; for (const [x, y] of [[462, 196], [474, 184], [487, 182], [499, 190]]) { g.beginPath(); g.moveTo(476 + (x - 476) * 0.4, 226); g.lineTo(x, y); g.stroke(); }
    g.beginPath(); g.moveTo(474, 236); g.lineTo(454, 220); g.stroke();
  });
  const c = sheet(() => {}), g = c.getContext('2d')!, pictures = new Map<string, HTMLImageElement>();
  let t = n % 40;
  const draw = () => {
    const b = behind.get(name) ?? '', sway = Math.sin(t / 5) * 9;
    let img = pictures.get(b);
    if (b && b !== 'blur' && !img) pictures.set(b, (img = Object.assign(new Image(), { src: b })));
    g.drawImage(img?.complete && img.naturalWidth ? img : b ? soft : room, 0, 0, W, H);
    g.drawImage(body, sway * 0.4, 0);
    g.save(); g.translate(322 + sway, 240); g.rotate(sway / 260); g.drawImage(head, -322, -240); g.restore();
    if (t++ % 40 < 18) { g.save(); g.translate(460, 330); g.rotate(Math.sin(t) * 0.12); g.drawImage(hand, -460, -330); g.restore(); }
  };
  draw();
  const track = c.captureStream(4).getVideoTracks()[0];
  window.setInterval(draw, 250);
  painted.set(name, track);
  return track;
}
// A background, small enough to keep where every tab can see it.
async function smaller(file: ArrayBuffer) {
  const bmp = await createImageBitmap(new Blob([file])), c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
  c.getContext('2d')!.drawImage(bmp, 0, 0, 640, 360);
  return c.toDataURL('image/jpeg', 0.8);
}

export class StandInCall {
  private on_: Record<string, ((ev: unknown) => void)[]> = {};
  private room = '';
  private looking = false; // the camera is on before joining
  private me: Seat = { name: 'Guest' };
  private sid = Math.random().toString(36).slice(2, 10);
  private known = new Set<string>();
  private listen = (e: StorageEvent) => {
    if (e.key === KEY && this.room) this.look();
    // Taken out by a host: Daily leaves the room for us.
    if (e.key === 'mockcallout' && this.room && e.newValue?.split(' ')[0] === this.sid) (this.out(), this.room = '', this.known.clear(), this.emit('left-meeting'));
    if (e.key === 'mockcallsay' && e.newValue && this.room) {
      const m = JSON.parse(e.newValue) as { room: string; from: string; data: unknown };
      if (m.room === this.room && m.from !== this.sid) this.emit('app-message', { data: m.data, fromId: m.from });
    }
  };
  private gone = () => this.room && this.out();
  constructor() {
    stats.made++;
    window.addEventListener('storage', this.listen);
    window.addEventListener('pagehide', this.gone);
  }
  private emit(e: string, ev: unknown = {}) {
    (this.on_[e] ?? []).forEach((f) => f(ev));
  }
  private look() {
    const now = read()[this.room] ?? {};
    for (const id of this.known) if (!now[id]) (this.known.delete(id), this.emit('participant-left', { participant: { session_id: id } }));
    for (const id of Object.keys(now)) this.known.add(id);
    this.emit('participant-updated');
    const talking = Object.entries(now).find(([id, p]) => id !== this.sid && (p as Seat & { talking?: boolean }).talking);
    if (talking) this.emit('active-speaker-change', { activeSpeaker: { peerId: talking[0] } });
  }
  private put(patch: Partial<Seat>) {
    this.me = { ...this.me, ...patch };
    if (!this.room) return this.emit('participant-updated');
    const all = read();
    all[this.room] = { ...(all[this.room] ?? {}), [this.sid]: this.me };
    write(all);
    this.look();
  }
  private out() {
    const all = read();
    if (all[this.room]) delete all[this.room][this.sid];
    write(all);
  }
  on(e: string, f: (ev: unknown) => void) {
    (this.on_[e] ??= []).push(f);
    return this;
  }
  async join(p: { url: string; userName?: string; userData?: Record<string, unknown>; token?: string; startVideoOff?: boolean; startAudioOff?: boolean }) {
    if (this.room) throw Error('already joined meeting, call leave() before joining again');
    this.room = p.url.split('?')[0];
    stats.joins.push(this.room);
    await new Promise((r) => setTimeout(r, 60));
    // localStorage “mockcallbad”: a room that won’t open, as Daily says it: “error”, and join() rejects.
    if ((localStorage.getItem('mockcallbad') || '').split(' ').includes(this.room)) {
      this.room = '';
      this.emit('error', { errorMsg: 'The meeting you’re trying to join does not exist.', error: { type: 'no-room' } });
      throw Error('no-room');
    }
    const n = Number(new URLSearchParams(p.url.split('?')[1] ?? '').get('n') ?? 0);
    if (n) {
      const all = read();
      all[this.room] = Object.fromEntries(NAMES.slice(0, n - 1).map((name, i) => ['p' + i, { name, userData: { role: 'learner' }, audio: i % 3 !== 1, video: i % 2 === 0, seed: true }]));
      write(all);
    }
    this.put({ name: p.userName ?? 'Guest', userData: p.userData, owner: p.userData?.role === 'teacher', audio: !p.startAudioOff && !this.blocked(), video: !p.startVideoOff && !this.blocked('cam'), screen: false, at: Date.now() });
    if (!p.startAudioOff && this.blocked()) this.emit('camera-error', { errorMsg: { errorMsg: 'Permission denied' }, error: { type: 'permissions', blockedMedia: ['audio'] } });
    this.emit('joined-meeting');
  }
  // Before joining: this person's own camera and microphone.
  async startCamera(p: { startVideoOff?: boolean; startAudioOff?: boolean } = {}) {
    stats.previews++;
    await new Promise((r) => setTimeout(r, 60));
    this.looking = true;
    this.me = { ...this.me, name: 'You' };
    if (!p.startVideoOff) this.setLocalVideo(true);
    if (!p.startAudioOff) this.setLocalAudio(true);
    this.emit('started-camera');
  }
  async leave() {
    if (!this.room) return;
    stats.leaves.push(this.room);
    this.out();
    this.room = '';
    this.known.clear();
    this.emit('left-meeting');
  }
  async destroy() {
    stats.destroyed++;
    window.removeEventListener('storage', this.listen);
    window.removeEventListener('pagehide', this.gone);
  }
  // sessionStorage “mockmic” or “mockcam” = “blocked”: this tab’s browser has the microphone or camera blocked.
  private blocked(what: 'mic' | 'cam' = 'mic') {
    return sessionStorage.getItem('mock' + what) === 'blocked';
  }
  participants() {
    const now = this.room || this.looking ? { ...(this.room && read()[this.room]), [this.sid]: this.me } : {};
    return Object.fromEntries(
      Object.entries(now).map(([id, p]) => {
        if (p.video) behind.set(p.name, p.bg ?? '');
        const v = p.video ? paint(p.name) : undefined;
        const s = p.screen ? paint('screen') : undefined;
        return [
          id === this.sid ? 'local' : id,
          {
            session_id: id, user_name: p.name, local: id === this.sid, owner: !!p.owner, userData: p.userData, networkQualityState: p.net ?? 'good', joined_at: new Date(p.at ?? Date.now()),
            tracks: { audio: { state: p.audio ? 'playable' : 'off' }, video: { state: v ? 'playable' : 'off', persistentTrack: v }, screenVideo: { state: s ? 'playable' : 'off', persistentTrack: s }, screenAudio: { state: 'off' } },
          },
        ];
      }),
    );
  }
  localAudio() { return !!this.me.audio; }
  localVideo() { return !!this.me.video; }
  setLocalAudio(on: boolean) {
    if (on && this.blocked()) return void this.emit('camera-error', { errorMsg: { errorMsg: 'Permission denied' }, error: { type: 'permissions', blockedMedia: ['audio'] } });
    this.put({ audio: on });
  }
  setLocalVideo(on: boolean) {
    if (on && this.blocked('cam')) return void this.emit('camera-error', { errorMsg: { errorMsg: 'Permission denied' }, error: { type: 'permissions', blockedMedia: ['video'] } });
    this.put({ video: on });
  }
  startScreenShare() { this.put({ screen: true }); }
  stopScreenShare() { this.put({ screen: false }); }
  sendAppMessage(data: unknown) { localStorage.setItem('mockcallsay', JSON.stringify({ room: this.room, from: this.sid, data, at: Date.now() + Math.random() })); }
  updateParticipants(list: Record<string, { setAudio?: boolean; setVideo?: boolean }>) {
    const all = read();
    for (const [id, p] of Object.entries(list)) if (all[this.room]?.[id]) Object.assign(all[this.room][id], p.setAudio === false ? { audio: false } : {}, p.setVideo === false ? { video: false } : {});
    write(all);
    this.look();
  }
  updateParticipant(id: string, p: { eject?: boolean }) {
    if (!p.eject) return;
    localStorage.setItem('mockcallout', `${id} ${Date.now()}`);
    const all = read();
    if (all[this.room]) delete all[this.room][id];
    write(all);
    this.look();
  }
  // Somebody talking quietly, for the microphone check. sessionStorage “mocklevel” sets it.
  level() { return Number(sessionStorage.getItem('mocklevel') ?? 0.6); }
  // localStorage “mockdevices”: the devices to list, for a test or a picture.
  async enumerateDevices() { return { devices: JSON.parse(localStorage.getItem('mockdevices') || '[]') as { deviceId: string; label: string; kind: string }[] }; }
  async updateReceiveSettings(want: Record<string, { video: { layer: number } }>) { for (const [id, w] of Object.entries(want)) stats.sizes[id] = w.video.layer; return {}; }
  // localStorage “mockbg”: “fails”, a device where backgrounds don’t work; “slow”, one that takes a while.
  async updateInputSettings(s: { video?: { processor: { type: string; config?: { source?: ArrayBuffer } } } }) {
    if (!s.video) return;
    const p = s.video.processor, how = localStorage.getItem('mockbg');
    this.put({ bg: '' }); // the worst that can happen: nothing is behind them until the new one is there
    if (how === 'slow') await new Promise((r) => setTimeout(r, 1500));
    if (how === 'fails' && p.type !== 'none') throw Error('not supported');
    this.put({ bg: p.config?.source ? await smaller(p.config.source) : p.type === 'none' ? '' : 'blur' });
  }
  // One of each. Another camera starts with nothing behind the person.
  async setInputDevicesAsync(d: { videoDeviceId?: string }) { if (d.videoDeviceId) this.put({ bg: '' }); }
  meetingSessionSummary() { return { id: 'standin' }; }
}
