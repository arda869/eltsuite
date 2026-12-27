// Computer players say what they do aloud, each in a voice of its own. For any game (src/communicative/computerPlayer.ts).
//
//   const aloud = new SayAloud(c.settings.sounds, loadFrom(classId));   // one for each game on the screen
//   aloud.warm();                          // in the learner's first press: browsers only allow sound after one
//   await aloud.say('No, sorry.', 1);      // the second player's voice; done when it has been said
//   aloud.on = false; aloud.stop(); aloud.close();
//
// The sentences of a game are a small known list. Our AI voice says them (aiVoice.ts), in a voice of its own for each
// player: they are fetched as the teacher sets the game up and as a learner opens it. A game made before that keeps the
// recordings its teacher had made (spokenLines.ts), and they are played first. The words are always on the screen too,
// so a line that can't be had loses nothing.
import { soundFor, type ToSay } from './aiVoice';
import { audioUrl } from './media';
import { lineOf, sayOf, unrecorded, type SpokenLine } from './spokenLines';

/** What the AI voice says in a game with this many computer players. */
export const linesToSay = (lines: readonly SpokenLine[] | undefined, texts: readonly string[], voices: number): ToSay[] => unrecorded(lines, texts, voices).map(({ say, voice }) => ({ text: say, voice }));

export type Load = (audioId: string) => Promise<string>;
export const loadFrom = (space: string): Load => id => audioUrl(space, id);
export type Said = 'recording' | 'voice' | 'none';
// A game goes on without a line that takes longer than this: its words are on the screen.
const PATIENCE = 8000;

export class SayAloud {
  private ctx: AudioContext | null = null;
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private end: (() => void) | null = null;
  private turn = 0;
  constructor(public lines: readonly SpokenLine[] | undefined, private load: Load, public on = true) {}

  /** From a press, so that the browser lets sound start later on. */
  warm() {
    try {
      this.ctx ??= typeof AudioContext === 'undefined' ? null : new AudioContext();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
    } catch { this.ctx = null; }
  }
  private clip(key: string, bytes: () => Promise<ArrayBuffer | null>) {
    let clip = this.clips.get(key);
    if (!clip) {
      clip = (async () => { const data = await bytes(); return data && this.ctx ? this.ctx.decodeAudioData(data) : null; })().catch(() => null);
      this.clips.set(key, clip);
      void clip.then(b => { if (!b) this.clips.delete(key); });
    }
    return clip;
  }
  private recording(id: string) { return this.clip(id, async () => { const url = await this.load(id); return url ? (await fetch(url)).arrayBuffer() : null; }); }
  private voice(text: string, voice: number, now: boolean) { return this.clip(`say ${voice} ${sayOf(text)}`, async () => { const got = await soundFor({ text: sayOf(text), voice }, { now }); return 'bytes' in got ? got.bytes.slice().buffer : null; }); }
  /** Fetches what may be said next. */
  prepare(texts: readonly string[], voice: number) { if (this.ctx) for (const t of texts) { const l = lineOf(this.lines, t, voice); void (l ? this.recording(l.audioId) : this.voice(t, voice, false)); } }

  async say(text: string, voice = 0): Promise<Said> {
    this.stop();
    if (!this.on || !sayOf(text)) return 'none';
    this.warm();
    // Until somebody has pressed something the browser lets no sound start.
    if (!this.ctx || this.ctx.state === 'suspended') return 'none';
    const turn = this.turn, line = lineOf(this.lines, text, voice), late = new Promise<null>(r => window.setTimeout(() => r(null), PATIENCE));
    const own = line ? await Promise.race([this.recording(line.audioId), late]) : null;
    if (turn !== this.turn) return 'none';
    const clip = own ?? await Promise.race([this.voice(text, voice, true), late]);
    if (turn !== this.turn || !clip || !this.ctx) return 'none';
    const node = this.ctx.createBufferSource();
    node.buffer = clip; node.connect(this.ctx.destination);
    await this.until(clip.duration * 1000 + 400, done => { node.onended = done; node.start(); }, () => { try { node.stop(); } catch { /* it had ended */ } });
    return own ? 'recording' : 'voice';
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
