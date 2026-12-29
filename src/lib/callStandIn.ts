// Development, tests and screenshots only: a stand-in for Daily's call object, for rooms whose
// address starts with “mock:”. The engine uses it exactly as it uses the real one, so joining,
// leaving and changing rooms run the same code. Who is in each room is kept in localStorage
// (“mockcalls”), so a teacher’s tab and a learner’s tab in one browser see each other, and a test can
// put people in a room. No sound or picture is sent. It is never loaded in the built site.
type Seat = { name: string; userData?: Record<string, unknown>; audio?: boolean; video?: boolean; screen?: boolean; net?: string; owner?: boolean; at?: number; seed?: boolean };
type Rooms = Record<string, Record<string, Seat>>;
const KEY = 'mockcalls';
const read = (): Rooms => JSON.parse(localStorage.getItem(KEY) || '{}') as Rooms;
const write = (r: Rooms) => localStorage.setItem(KEY, JSON.stringify(r));
export type StandInStats = { made: number; previews: number; joins: string[]; leaves: string[]; destroyed: number; sizes: Record<string, number> };
const stats: StandInStats = { made: 0, previews: 0, joins: [], leaves: [], destroyed: 0, sizes: {} };
(window as unknown as { __callStats: StandInStats }).__callStats = stats;

const NAMES = ['Mia Chan', 'Leo Wong', 'Sara Lopez', 'Ken Ito', 'Ana Silva', 'Tom Reed', 'Ivy Ho', 'Max Lee'];
const BACKS = ['study', 'classroom', 'sage', 'paper', 'harbour', 'evening'];
const painted = new Map<string, MediaStreamTrack>();
function paint(name: string): MediaStreamTrack {
  const old = painted.get(name);
  if (old && old.readyState === 'live') return old;
  const n = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = 330;
  const g = c.getContext('2d')!;
  const draw = (img?: HTMLImageElement) => {
    g.filter = 'none';
    g.fillStyle = `hsl(${n % 360} 20% 55%)`;
    g.fillRect(0, 0, 480, 330);
    if (img) g.drawImage(img, 0, 0, 480, 330);
    g.filter = 'blur(5px)';
    const at = (path: string, fill: string) => ((g.fillStyle = fill), g.fill(new Path2D(path)));
    g.save();
    g.scale(3.3, 3.3);
    g.translate(-7, 0);
    const skin = ['#e9c3a0', '#dba982', '#f0cfae', '#dca67e'][n % 4];
    at('M34 112c0-28 18-38 46-38s46 10 46 38z', `hsl(${(n >> 3) % 360} 28% 45%)`);
    at('M70 58h20v24H70z', skin);
    at('M54 48c-3-24 10-36 26-36s29 12 26 36c0 12-4 20-8 24H62c-4-4-8-12-8-24z', ['#2b211d', '#5a3a27', '#1e1b1b'][n % 3]);
    at('M62 47a18 23 0 1 0 36 0a18 23 0 1 0 -36 0z', skin);
    at('M60 44c2-16 10-22 22-22 10 0 17 8 18 21-10-1-19-5-24-11-3 6-8 10-16 12z', ['#2b211d', '#5a3a27', '#1e1b1b'][n % 3]);
    g.restore();
  };
  draw();
  const img = new Image();
  img.onload = () => draw(img);
  img.src = `/backgrounds/${BACKS[n % BACKS.length]}.jpg`;
  const track = c.captureStream(2).getVideoTracks()[0];
  // Something changes now and then, so the stream keeps sending its picture.
  window.setInterval(() => ((g.filter = 'none'), g.fillRect(0, 0, 1, 1)), 500);
  painted.set(name, track);
  return track;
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
  async updateInputSettings() { /* no real picture or sound */ }
  async setInputDevicesAsync() { /* one of each */ }
  meetingSessionSummary() { return { id: 'standin' }; }
}
