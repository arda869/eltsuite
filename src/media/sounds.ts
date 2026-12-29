import { within } from '../lib/recordingPart';
import { learnerMayPlay } from '../lib/liveAudio';
import { loadManifest, soundUrl, type Manifest } from '../lib/archive';
import { claimSound, releaseSound } from '../lib/oneSound';
import { endPlaying, showPaused, showPlaying } from '../lib/nowPlaying';
import { keepPlace, placeOf } from './places';
import { Rules } from './rules';

// Every recording in the app is played by one sound element, which lasts as long as the page. A phone lets a page start
// a sound only from a press, and remembers it for the element that was pressed: with one element, a recording that is
// still being fetched, or one the teacher starts for the class, may follow. A Sound is what is known about one recording
// in one task: where it is, how fast, how often it has been heard. It outlives the player on the page, so it can go on
// while the learner is at the questions.

export type SoundState = {
  playing: boolean; /** Pressed, and on its way. */ starting: boolean; ready: boolean; duration: number;
  /** How many times it has been played to the end. */ ends: number;
  /** Played since it was opened: its row shows the wave, not the name. */ begun: boolean;
  error: string; /** The file itself couldn’t be loaded. */ broken: boolean;
  rate: number; vocalsOn: boolean; /** Its player can be seen. */ seen: boolean;
};
const STILL: SoundState = { playing: false, starting: false, ready: false, duration: 0, ends: 0, begun: false, error: '', broken: false, rate: 1, vocalsOn: true, seen: false };

// A moment of silence, so the press itself starts the element: a sound still being fetched is then allowed to follow.
const SILENT = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
let el: HTMLAudioElement | null = null, current: Sound | null = null, loaded = '', frame = 0;
/** The recording is in the element, not the silence. */ const real = () => !!loaded && !!current && loaded === current.src;

// The volume, remembered on this device for every player.
const readVolume = () => { try { const v = Number(localStorage.getItem('ll.volume')); return v > 0 && v <= 1 ? v : 1; } catch { return 1; } };
let volume = readVolume();
const volumeTold = new Set<() => void>();
export const volumeNow = () => volume;
export const onVolume = (f: () => void) => { volumeTold.add(f); return () => void volumeTold.delete(f); };
export function setVolume(v: number) {
  volume = v;
  try { localStorage.setItem('ll.volume', String(v)); } catch { /* fine */ }
  if (el) el.volume = v;
  volumeTold.forEach((f) => f());
}

/** Slower and faster at the same pitch, so a voice stays a voice. */
export const keepPitch = (a: HTMLMediaElement) => { a.preservesPitch = true; (a as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true; };

function deck() {
  if (el) return el;
  const a = (el = new Audio());
  a.preload = 'auto';
  a.volume = volume;
  keepPitch(a);
  const tick = () => { frame = requestAnimationFrame(tick); current?.heard(a.currentTime); };
  // What an event says may be about the sound before this one, so each looks at how the element is now.
  a.onplay = () => { if (real() && !a.paused) current!.begins(); };
  a.onplaying = () => { if (!real() || a.paused) return; current!.set({ playing: true, starting: false }); cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); };
  a.onwaiting = () => { if (real() && !a.paused) current!.set({ starting: true }); };
  a.onpause = () => { if (real() && a.paused && (current!.st.playing || current!.st.starting)) current!.settle(a.currentTime); }; // stopped by the phone or a headset; a press here has said so already
  a.onended = () => { if (real() && a.ended) current!.over(); };
  a.onloadedmetadata = () => { if (!real()) return; const s = current!; if (Number.isFinite(a.duration)) s.set({ duration: a.duration }); if (Math.abs(a.currentTime - s.at) > 0.05) a.currentTime = s.at; };
  a.onerror = () => { if (real()) current!.failed(); };
  // A page in the background gets no frames, but the sound plays on.
  a.ontimeupdate = () => { if (document.hidden && real() && !a.paused) current!.heard(a.currentTime); };
  return a;
}
const nowTold = new Set<() => void>();
/** The recording that is in the element: on, or stopped where it was. */
export const soundNow = () => current;
export const onSoundNow = (f: () => void) => { nowTold.add(f); return () => void nowTold.delete(f); };
const tellNow = () => nowTold.forEach((f) => f());

export class Sound {
  st = STILL;
  at = 0;
  src = '';
  /** Players on the page that show it. */ owners = 0;
  itemId = '';
  taskId = '';
  /** What the lesson calls it, where the lesson shows that. */ name = '';
  /** All hear the same: no going back or moving. */ fixed = false;
  /** No plays left. */ spent = false;
  /** It has a number of plays: one that is not finished goes on where it was. */ counted = false;
  /** Its place is kept for the next time: not in an exam, with a number of plays, or on the teaching screen. */ private recalled = false;
  private marked = 0;
  /** When it was last paused. */ stoppedAt = 0;
  /** Counts its changes. */ version = 0;
  private views = new Set<object>();
  /** A learner’s: it does what the teacher’s does when the teacher plays for the class. */ follows = false;
  /** The part of the recording that is played: all of it without one. */ part: { a: number; b: number } | undefined;
  /** For the player that comes back to it. */ memo: Record<string, unknown> = {};
  readonly rules: Rules;
  /** A part is heard on its own: where the recording was, and how fast. */ apart: { at: number; rate: number } | null = null;
  private asking: Promise<void> | null = null;
  private wants = false;
  private quiet = false;
  private told = new Set<() => void>();
  private ears = new Set<(t: number) => void>();

  constructor(readonly key: string, readonly classId: string, readonly mediaId: string, public m: Manifest) {
    this.st = { ...STILL, duration: m.duration ?? 0, vocalsOn: !m.stems?.vocalsOff };
    this.rules = new Rules({ now: () => this.at, long: () => this.end, rate: () => this.st.rate, pause: () => this.pause(), seek: (t) => this.seek(t), duck: (q) => this.duck(q) }, () => this.set({}));
  }
  get from() { return this.part?.a ?? 0; }
  get end() { return this.part?.b ?? (this.st.duration || this.m.duration || 0); }
  set(x: Partial<SoundState>) { this.version++; this.st = { ...this.st, ...x }; this.told.forEach((f) => f()); if (current === this) tellNow(); }
  subscribe = (f: () => void) => { this.told.add(f); return () => void this.told.delete(f); };
  state = () => this.st;
  now = () => this.at;
  /** Told the time with every frame while it plays, and when it is moved. */
  on = (f: (t: number) => void) => { this.ears.add(f); f(this.at); return () => void this.ears.delete(f); };
  /** A player that shows it is in sight, or no longer. */
  view(who: object, seen: boolean) { if (seen) this.views.add(who); else this.views.delete(who); if (this.st.seen !== this.views.size > 0) this.set({ seen: this.views.size > 0 }); }
  private tell(t: number) { this.at = t; this.ears.forEach((f) => f(t)); }

  private get placed() { return this.classId && !this.fixed && !this.part && !this.rules.tells ? `${this.classId}/${this.mediaId}/${this.m.v ?? 0}/${this.taskId}` : ''; }
  private mark() { this.marked = this.at; if (this.placed) keepPlace(this.placed, this.at, this.end); }
  /** Where this person left it, before it is played. */
  recall() {
    if (this.recalled || !this.end) return;
    this.recalled = true;
    const t = this.placed && !this.st.begun && this.at === this.from ? placeOf(this.placed, this.end) : 0;
    if (t) { this.tell(t); this.set({}); }
  }

  /** What is saved about it may be newer: a replaced recording begins anew, and what was said about the old one no longer counts. */
  is(m: Manifest) {
    const was = this.m;
    if (was === m) return;
    this.m = m;
    if (was.kind === m.kind && was.url === m.url && was.parts === m.parts && (was.v ?? 0) === (m.v ?? 0) && was.stems?.instrumental === m.stems?.instrumental) { if (m.duration && !this.st.duration) this.set({ duration: m.duration }); return; }
    this.pause(); this.drop(); this.rules.fresh(); this.tell(this.from);
    this.set({ duration: m.duration ?? 0, error: '', broken: false, begun: false, vocalsOn: !m.stems?.vocalsOff });
    if (this.owners) void this.prepare();
  }
  private drop() { if (current === this) loaded = ''; this.src = ''; this.asking = null; this.st = { ...this.st, ready: false }; }

  private async find() {
    const { m, classId, mediaId } = this;
    if (m.kind !== 'audio') return m.url ?? '';
    if (this.st.vocalsOn || !m.stems) return soundUrl(classId, mediaId, m);
    const stem = await loadManifest(classId, m.stems.instrumental);
    if (!stem) throw Error('missing stem');
    return soundUrl(classId, m.stems.instrumental, stem);
  }
  /** Fetch it, so a press plays it at once. */
  prepare = (): Promise<void> => {
    if (this.asking) return this.asking;
    const mine: Promise<void> = (this.asking = this.find().then((url) => {
      if (this.asking !== mine) return;
      this.src = url;
      this.set({ ready: true });
      // An address is looked at too: how long it is, and whether it is there at all.
      if (this.m.kind !== 'audio' || !this.st.duration) this.look(url, mine);
    }, () => { if (this.asking === mine) this.failed(); }));
    return mine;
  };
  private look(url: string, mine: Promise<void>) {
    const a = new Audio(), done = () => { a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => { const d = a.duration; done(); if (this.asking === mine && Number.isFinite(d) && d) this.set({ duration: d }); };
    a.onerror = () => { done(); if (this.asking === mine && !this.st.playing) this.failed(); };
    a.src = url;
  }
  failed() {
    const backing = !this.st.vocalsOn;
    this.wants = false; this.drop(); releaseSound(this);
    this.rules.stopped();
    this.set({ playing: false, starting: false, broken: !backing, vocalsOn: true, error: backing ? 'The backing track isn’t available right now. You still have the original song.' : this.m.kind === 'audio' ? 'We couldn’t open this recording.' : 'We couldn’t play this file. Check the address.' });
    if (backing) void this.prepare();
  }
  retry = () => { this.drop(); this.set({ error: '', broken: false }); void this.prepare(); };

  play = () => {
    if (this.wants && (this.st.playing || this.st.starting)) return;
    const a = deck();
    claimSound(this, this.pause);
    if (current !== this) { current = this; loaded = ''; }
    this.wants = true;
    if (this.end && this.at >= this.end - 0.05) this.at = this.from;
    if (this.at < this.from) this.at = this.from;
    this.set({ starting: true, begun: true, error: '' });
    if (this.src) return this.go(a);
    a.src = SILENT;
    void a.play().catch(() => {});
    void this.prepare().then(() => { if (current === this && this.wants && this.src) this.go(a); });
  };
  private go(a: HTMLAudioElement) {
    if (loaded !== this.src) { a.src = loaded = this.src; }
    a.defaultPlaybackRate = a.playbackRate = this.st.rate;
    a.volume = volume;
    a.muted = this.quiet;
    if (a.readyState > 0 && Math.abs(a.currentTime - this.at) > 0.05) a.currentTime = this.at;
    a.play().then(() => { if (current === this) mayPlay = true; }, (e) => {
      if (current !== this || (e as Error)?.name === 'AbortError') return;
      if ((e as Error)?.name === 'NotAllowedError') mayPlay = false;
      this.wants = false;
      if (this.st.starting || this.st.playing) this.set({ starting: false, playing: false });
    });
  }
  pause = () => {
    this.wants = false;
    if (current === this && el && !el.paused) { const t = real() ? el.currentTime : this.at; el.pause(); this.settle(t); }
    else if (this.st.playing || this.st.starting) this.settle(this.at);
  };
  toggle = () => (this.st.playing || this.st.starting ? this.pause() : this.play());
  seek = (t: number) => {
    const to = Math.max(this.from, this.end ? Math.min(this.end, t) : t);
    if (real() && current === this && el!.readyState > 0) el!.currentTime = to;
    this.tell(to);
    this.rules.moved(to);
  };
  /** From one moment to another: a sentence, a question’s place. Without an end it goes on. */
  playFrom = (a: number, b?: number) => { this.seek(a); this.rules.until = b ?? null; const u = this.rules.until; this.play(); this.rules.until = u; };
  /** A part on its own, slower if asked. It isn’t one of the plays that are counted, and then the recording is back where it was. */
  playApart = (a: number, b: number, rate = 1) => { this.pause(); this.apart = { at: this.at, rate: this.st.rate }; this.setRate(rate); this.playFrom(a, b); };
  setRate = (rate: number) => { this.set({ rate }); if (current === this && el) el.defaultPlaybackRate = el.playbackRate = rate; };
  setVocals = (on: boolean) => { const was = this.st.playing || this.st.starting; this.pause(); this.drop(); this.set({ vocalsOn: on, error: '' }); if (was) this.play(); else void this.prepare(); };
  duck(quiet: boolean) { this.quiet = quiet; if (current === this && el && el.muted !== quiet) el.muted = quiet; }

  // ---- told by the element
  begins() { this.wants = true; this.set({ playing: true, starting: el!.readyState < 3 }); this.rules.started();
    showPlaying(this, { title: this.name || 'Recording', play: () => { if (!this.spent && !(this.follows && !learnerMayPlay())) this.play(); }, pause: () => { if (!(this.follows && !learnerMayPlay())) this.pause(); }, back: this.fixed ? undefined : () => this.seek(this.at - 5) });
  }
  heard(t: number) {
    if (this.part && t >= this.part.b) { this.over(); return; }
    this.tell(t);
    if (!this.apart && Math.abs(t - this.marked) > 5) this.mark();
    this.rules.tick(t);
  }
  settle(t: number) {
    const was = this.st.playing;
    cancelAnimationFrame(frame);
    this.wants = false;
    this.stoppedAt = Date.now();
    this.tell(t);
    if (was || this.st.starting) this.set({ playing: false, starting: false });
    if (was) { this.rules.stopped(); if (!this.apart) this.mark(); showPaused(this); }
    if (this.apart) { const { at, rate } = this.apart; this.rules.until = null; this.setRate(rate); this.seek(at); this.apart = null; this.set({}); }
    if (!soundIsHeld()) releaseSound(this);
  }
  over() {
    if (el && !el.paused) el.pause();
    const { apart } = this;
    this.settle(this.end || this.at);
    endPlaying(this);
    if (!apart) this.set({ ends: this.st.ends + 1 });
  }

  /** The last player that showed it has gone from the page. */
  left() {
    if (this.owners) return;
    if (current === this && keeps?.(this)) return;
    this.pause();
    this.forget();
  }
  /** It begins anew the next time. */
  forget() {
    this.stoppedAt = 0;
    this.recalled = false;
    endPlaying(this);
    this.rules.fresh();
    if (this.counted) return;
    this.tell(this.from);
    if (this.st.begun) this.set({ begun: false });
  }
}
const soundIsHeld = () => !!el && !el.paused;
/** Whether this browser let a sound start: null while it hasn’t been asked. */
let mayPlay: boolean | null = null;
export const browserMayPlay = () => mayPlay;
/** Asks the browser with a moment of silence. In a press it says yes, and from then on the teacher can start the sound here. */
export function tryToPlay() {
  if (mayPlay || (current && (current.st.playing || current.st.starting))) return;
  const a = deck();
  loaded = '';
  a.src = SILENT;
  a.play().then(() => { mayPlay = true; }, (e) => { if ((e as Error)?.name === 'NotAllowedError') mayPlay = false; });
}

/** While a lesson is open: which sounds go on when their player has gone (another task, further down the page). */
let keeps: ((s: Sound) => boolean) | null = null;
export const keepSounds = (f: (s: Sound) => boolean) => { keeps = f; };
/** That lesson has gone. False: another one is open by now. */
export const dropSounds = (f: (s: Sound) => boolean) => { if (keeps !== f) return false; keeps = null; return true; };

const all = new Map<string, Sound>();
const MANY = 200;
export function soundFor(key: string, classId: string, mediaId: string, m: Manifest) {
  let s = all.get(key);
  if (!s) {
    if (all.size > MANY) for (const [k, x] of all) if (!x.owners && x !== current) { all.delete(k); if (all.size <= MANY / 2) break; }
    all.set(key, (s = new Sound(key, classId, mediaId, m)));
  }
  return s;
}
/** A learner’s recordings on the page now. */
export const openSounds = () => [...all.values()].filter((s) => s.owners > 0 && s.follows);
export const soundsOf = (mediaId: string, taskId?: string) => [...all.values()].filter((s) => s.mediaId === mediaId && (taskId === undefined || s.taskId === taskId));
/** Play a recording that is on the page, from outside its player: from one moment, to another or on. */
export function playFrom(mediaId: string, a: number, b?: number, taskId?: string) {
  const s = soundsOf(mediaId, taskId).filter((x) => x.owners || x === current)[0];
  s?.playFrom(a, b);
  return !!s;
}

// The teacher plays for the class: a learner’s sound does the same, also when they are at the questions.
if (typeof window !== 'undefined') window.addEventListener('ll:live-play', (ev) => {
  const v = (ev as CustomEvent).detail as { k: string; media?: string; t?: number; playing?: boolean; at: number };
  if (v.k !== 'media' || !v.media) return;
  // Two parts of one recording can be in a task: the one the teacher is in.
  const t = (v.t ?? 0) + (v.playing ? (Date.now() - v.at) / 1000 : 0), all = soundsOf(v.media).filter((s) => s.follows && (s.owners || s === current)), mine = all.some((s) => within(v.t ?? 0, s.part)) ? all.filter((s) => within(v.t ?? 0, s.part)) : all;
  const s = mine.find((x) => x === current) ?? mine[0];
  if (!s) return;
  if (!v.playing || s.apart) s.pause();
  if (Math.abs(s.now() - t) > 0.6) s.seek(t);
  if (v.playing) s.play(); else s.rules.follow(v.t ?? -9);
});
