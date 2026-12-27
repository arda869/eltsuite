import { saysOf } from '../../functions/minigames/play.js';
import { soundFor, type ToSay } from '../lib/aiVoice';
import { audioUrl } from '../lib/media';
import type { MiniGame, MiniItem, MiniSound } from './model';
import { sentenceOf } from './sentences';

// The one way a minigame says a word or a sentence aloud.
//
// A game keeps its recordings in `game.sounds`: what each says, and the id of its sound. The sound itself is a small
// MP3 beside the game's other media (`classes/{id}/media`, `users/{uid}/media`, `shares/{id}/media` or
// `sharedDocs/{id}/media`), so whoever can open the game can play it, and nothing else of the teacher's opens with it.
// `audioId` is the name every copy looks for (fullcopy.ts), so copying a task, a lesson or a file brings its
// recordings along. A recording is made once, when the teacher asks (voiceMake.ts). Playing never makes one.
// Where a word has no recording, the AI voice says it (src/lib/aiVoice.ts), without anybody asking for one.
//
// In a game:
//   const voice = new MiniVoice(game.sounds, loadFrom(space), true, saysOf(game));   // one for each play
//   voice.warm();                                                // in the press that starts the game: browsers ask for one
//   await voice.play('ship');                                    // 'recording', 'voice' or 'none', once it has been said
//   voice.on = false; voice.stop(); voice.close();
// 'none' means it couldn't be said just now: show it in writing.
//
// What a shared link must allow. A guest needs to read the media documents whose ids are in `game.sounds`, one at a
// time and nothing more: no list, no writing, no other media, and only while the link is on. If the server hands a
// guest the game, it can hand over these sounds the same way: give MiniVoice a `load` that asks it for one id and
// gets the document's `data` (a data URL) back. The server must check the id is in that game's `sounds`.

/** Words are the same when they are written the same. “Polish” and “polish” are not. */
export const sayOf = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ');
export const soundOf = (sounds: MiniSound[] | undefined, text: string) => sounds?.find((s) => s.say === sayOf(text) && s.audioId);
/** The game with this recording in place of any other of the same words. */
export const withSound = (game: MiniGame, s: MiniSound): MiniGame => ({ ...game, sounds: [...(game.sounds ?? []).filter((x) => x.say !== s.say), s] });
export function withoutSound(game: MiniGame, text: string): MiniGame {
  const { sounds, ...rest } = game, left = (sounds ?? []).filter((x) => x.say !== sayOf(text));
  return left.length ? { ...rest, sounds: left } : rest;
}
/** What has no recording yet: each once, in order. */
export const unrecorded = (sounds: MiniSound[] | undefined, texts: string[]) => [...new Set(texts.map(sayOf).filter(Boolean))].filter((t) => !soundOf(sounds, t));

/** What the AI voice says in this game: every word with no recording of its own. */
export const saidByVoice = (game: Pick<MiniGame, 'game' | 'items' | 'sounds'>): ToSay[] => saysOf(game).filter((x) => !soundOf(game.sounds, x.text ?? ''));

/** Which games say their words aloud, and what they say. A game that isn't here says nothing. */
export const SAYS: Record<string, (i: MiniItem) => string> = {
  safari: (i) => i.w,
  drums: (i) => i.w,
  train: (i) => sentenceOf(i.w),
  bugs: (i) => sentenceOf(i.w),
  echo: (i) => sentenceOf(i.w),
};
export const saidIn = (game: Pick<MiniGame, 'game' | 'items'>): string[] => { const says = SAYS[game.game]; return says ? [...new Set(game.items.map((i) => sayOf(says(i))).filter(Boolean))] : []; };

export type Load = (audioId: string) => Promise<string>;
export const loadFrom = (space: string): Load => (id) => audioUrl(space, id);

export type Heard = 'recording' | 'voice' | 'none';
// In a game that is running, a word that takes longer than this to come is shown instead.
const PATIENCE = 12_000;
export class MiniVoice {
  private ctx: AudioContext | null = null;
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private end: (() => void) | null = null;
  private turn = 0;
  constructor(private sounds: MiniSound[] | undefined, private load: Load, public on = true, private says: ToSay[] = []) {}

  // What the game knows about a word (which way it is said, what it is heard beside) goes to the voice with it.
  private toSay(text: string): ToSay { return this.says.find((x) => x.text && sayOf(x.text) === sayOf(text)) ?? { text: sayOf(text) }; }
  /** From a press, so the browser lets sound start later on. */
  warm() {
    try {
      this.ctx ??= typeof AudioContext === 'undefined' ? null : new AudioContext();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
    } catch { this.ctx = null; }
  }
  private clip(key: string, bytes: () => Promise<ArrayBuffer | null>) {
    let c = this.clips.get(key);
    if (!c) {
      c = (async () => {
        const data = await bytes();
        return data && this.ctx ? this.ctx.decodeAudioData(data) : null;
      })().catch(() => null);
      this.clips.set(key, c);
      // One that didn't arrive is asked for again next time.
      void c.then((b) => { if (!b) this.clips.delete(key); });
    }
    return c;
  }
  private recording(id: string) { return this.clip(id, async () => { const url = await this.load(id); return url ? (await fetch(url)).arrayBuffer() : null; }); }
  private voice(text: string, now: boolean) {
    return this.clip('say ' + sayOf(text), async () => { const got = await soundFor(this.toSay(text), { now }); return 'bytes' in got ? got.bytes.slice().buffer : null; });
  }
  /** Fetches what will be said before it is needed. */
  prepare(texts: string[]) { if (this.ctx) for (const t of texts) { const s = soundOf(this.sounds, t); void (s ? this.recording(s.audioId) : sayOf(t) && this.voice(t, false)); } }

  /** Says it, instead of anything still being said. Done when it has been said, or stopped. rate: 0.8 is a little
   *  slower. started: it has arrived and begins now. */
  async play(text: string, rate = 1, started?: () => void): Promise<Heard> {
    this.stop();
    if (!this.on || !sayOf(text)) return 'none';
    this.warm();
    const turn = this.turn, s = soundOf(this.sounds, text);
    // A recording that can't be reached is said by the AI voice.
    const own = s ? await this.recording(s.audioId) : null;
    if (turn !== this.turn) return 'none';
    const clip = own ?? await Promise.race([this.voice(text, true), new Promise<null>((late) => window.setTimeout(() => late(null), PATIENCE))]);
    if (turn !== this.turn || !clip || !this.ctx) return 'none';
    const node = this.ctx.createBufferSource();
    node.buffer = clip; node.playbackRate.value = rate; node.connect(this.ctx.destination);
    started?.();
    await this.until((clip.duration / rate) * 1000 + 400, (done) => { node.onended = done; node.start(); }, () => { try { node.stop(); } catch { /* it had ended */ } });
    return own ? 'recording' : 'voice';
  }
  private until(most: number, start: (done: () => void) => void, halt: () => void) {
    return new Promise<void>((resolve) => {
      let over = false;
      const timer = window.setTimeout(() => finish(), most);
      const finish = (cut = false) => { if (over) return; over = true; window.clearTimeout(timer); if (this.end === stop) this.end = null; if (cut) halt(); resolve(); };
      const stop = () => finish(true);
      this.end = stop;
      start(() => finish());
    });
  }
  /** Whether the browser is still waiting for somebody to press something before it lets this page make a sound. */
  waiting() { return typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === false; }
  stop() { this.turn++; this.end?.(); this.end = null; }
  close() { this.stop(); void this.ctx?.close().catch(() => {}); this.ctx = null; this.clips.clear(); }
}
