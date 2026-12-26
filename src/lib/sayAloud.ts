// Computer players say what they do aloud, each in a voice of its own. For any game (src/communicative/computerPlayer.ts).
//
//   const aloud = new SayAloud(c.settings.sounds, loadFrom(classId));   // one for each game on the screen
//   aloud.warm();                          // in the learner's first press: browsers only allow sound after one
//   await aloud.say('No, sorry.', 1);      // the second player's voice; done when it has been said
//   aloud.on = false; aloud.stop(); aloud.close();
//
// The sentences of a game are a small known list, recorded once when the teacher asks for it (makeSpoken.ts,
// spokenLines.ts). Nothing here ever makes a recording: a learner playing costs nothing. Where a line has no
// recording, or it can't be fetched, the device's own voice says it, a different one for each player where it can.
// The words are always on the screen too, so a silent device loses nothing.
import { spoken } from '../../functions/emoji/teaching.js';
import { audioUrl } from './media';
import { lineOf, sayOf, type SpokenLine } from './spokenLines';

export type Load = (audioId: string) => Promise<string>;
export const loadFrom = (space: string): Load => id => audioUrl(space, id);
export type Said = 'recording' | 'device' | 'none';

const synth = () => (typeof window === 'undefined' ? undefined : window.speechSynthesis);
/** One of the device's English voices for each player: a different one while there are enough of them. */
function deviceVoice(voice: number) {
  const all = (synth()?.getVoices() ?? []).filter(v => /^en([-_]|$)/i.test(v.lang)), british = all.filter(v => /^en[-_]GB/i.test(v.lang));
  const from = british.length > voice ? british : [...british, ...all.filter(v => !british.includes(v))];
  return from.length ? { voice: from[voice % from.length], shared: from.length <= voice } : null;
}

export class SayAloud {
  private ctx: AudioContext | null = null;
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private end: (() => void) | null = null;
  private turn = 0;
  private warmed = false;
  constructor(public lines: readonly SpokenLine[] | undefined, private load: Load, public on = true) {}

  /** From a press, so that the browser lets sound start later on. */
  warm() {
    try {
      this.ctx ??= typeof AudioContext === 'undefined' ? null : new AudioContext();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      const s = synth();
      if (s && !this.warmed) { this.warmed = true; const u = new SpeechSynthesisUtterance(''); u.volume = 0; s.speak(u); }
    } catch { this.ctx = null; }
  }
  private clip(id: string) {
    let clip = this.clips.get(id);
    if (!clip) {
      clip = (async () => {
        const url = await this.load(id);
        return url && this.ctx ? this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()) : null;
      })().catch(() => null);
      this.clips.set(id, clip);
      void clip.then(b => { if (!b) this.clips.delete(id); });
    }
    return clip;
  }
  /** Fetches what may be said next. */
  prepare(texts: readonly string[], voice: number) { if (this.ctx) for (const t of texts) { const l = lineOf(this.lines, t, voice); if (l) void this.clip(l.audioId); } }

  async say(text: string, voice = 0): Promise<Said> {
    this.stop();
    if (!this.on || !sayOf(text)) return 'none';
    const turn = this.turn, line = lineOf(this.lines, text, voice);
    if (line) this.warm();
    const clip = line && this.ctx?.state !== 'suspended' ? await Promise.race([this.clip(line.audioId), new Promise<null>(r => window.setTimeout(() => r(null), 4000))]) : null;
    if (turn !== this.turn) return 'none';
    if (clip && this.ctx) {
      const node = this.ctx.createBufferSource();
      node.buffer = clip; node.connect(this.ctx.destination);
      await this.until(clip.duration * 1000 + 400, done => { node.onended = done; node.start(); }, () => { try { node.stop(); } catch { /* it had ended */ } });
      return 'recording';
    }
    return (await this.device(sayOf(text), voice)) ? 'device' : 'none';
  }
  private async device(text: string, n: number) {
    const s = synth(), found = deviceVoice(n);
    if (!s || !found) return false;
    const u = new SpeechSynthesisUtterance(spoken(text));
    u.lang = found.voice.lang; u.rate = 0.92;
    // Only one English voice on this device: the players are told apart by a slightly higher or lower one.
    if (found.shared) u.pitch = [1, 1.18, 0.86][n % 3];
    try { u.voice = found.voice; } catch { /* a voice this browser can't use: its default reads instead */ }
    let ok = true;
    await this.until(1600 + text.length * 120, done => { u.onend = done; u.onerror = () => { ok = false; done(); }; s.speak(u); }, () => s.cancel());
    return ok;
  }
  private until(most: number, start: (done: () => void) => void, halt: () => void) {
    return new Promise<void>(resolve => {
      let over = false;
      const timer = window.setTimeout(() => finish(), most); // some browsers never say that they have finished
      const finish = (cut = false) => { if (over) return; over = true; window.clearTimeout(timer); if (this.end === stop) this.end = null; if (cut) halt(); resolve(); };
      const stop = () => finish(true);
      this.end = stop;
      start(() => finish());
    });
  }
  stop() { this.turn++; this.end?.(); this.end = null; }
  close() { this.stop(); void this.ctx?.close().catch(() => {}); this.ctx = null; this.clips.clear(); }
}
