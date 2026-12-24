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
// Where a word has no recording, the device's own voice says it.
//
// In a game:
//   const voice = new MiniVoice(game.sounds, loadFrom(space));   // one for each play
//   voice.warm();                                                // in the press that starts the game: browsers ask for one
//   await voice.play('ship');                                    // 'recording', 'device' or 'none', once it has been said
//   voice.on = false; voice.stop(); voice.close();
// `how(text)` says beforehand which it will be. 'none' means this device can't say it at all: show it in writing.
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

// The device's own voice ------------------------------------------------------------

const synth = () => (typeof window === 'undefined' ? undefined : window.speechSynthesis);
function deviceVoice(lang: string) {
  const all = synth()?.getVoices() ?? [];
  return all.find((v) => v.lang.replace('_', '-') === lang) ?? all.find((v) => /^en([-_]|$)/i.test(v.lang)) ?? null;
}
/** Whether this device can read English aloud. Its voices arrive a moment after the page opens. */
export const deviceCanSpeak = () => !!deviceVoice('en-GB');
export function onDeviceVoices(heard: () => void) { const s = synth(); s?.addEventListener?.('voiceschanged', heard); return () => s?.removeEventListener?.('voiceschanged', heard); }

export type Heard = 'recording' | 'device' | 'none';
export class MiniVoice {
  private ctx: AudioContext | null = null;
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private end: (() => void) | null = null;
  private turn = 0;
  private spoken = false;
  constructor(private sounds: MiniSound[] | undefined, private load: Load, public on = true, private lang: 'en-GB' | 'en-US' = 'en-GB') {}

  how(text: string): Heard { return soundOf(this.sounds, text) ? 'recording' : deviceCanSpeak() ? 'device' : 'none'; }
  /** From a press, so the browser lets sound start later on. */
  warm() {
    try {
      this.ctx ??= typeof AudioContext === 'undefined' ? null : new AudioContext();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      const s = synth();
      // An empty line said in the press lets the device's voice speak outside one.
      if (s && !this.spoken) { this.spoken = true; const u = new SpeechSynthesisUtterance(''); u.volume = 0; s.speak(u); }
    } catch { this.ctx = null; }
  }
  private clip(id: string) {
    let c = this.clips.get(id);
    if (!c) {
      c = (async () => {
        const url = await this.load(id);
        if (!url || !this.ctx) return null;
        return this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
      })().catch(() => null);
      this.clips.set(id, c);
      // One that didn't arrive is asked for again next time.
      void c.then((b) => { if (!b) this.clips.delete(id); });
    }
    return c;
  }
  /** Fetches recordings before they are needed. */
  prepare(texts: string[]) { if (this.ctx) for (const t of texts) { const s = soundOf(this.sounds, t); if (s) void this.clip(s.audioId); } }

  /** Says it, instead of anything still being said. Done when it has been said, or stopped. rate: 0.8 is a little slower. */
  async play(text: string, rate = 1): Promise<Heard> {
    this.stop();
    if (!this.on || !sayOf(text)) return 'none';
    this.warm();
    const turn = this.turn, s = soundOf(this.sounds, text), clip = s ? await this.clip(s.audioId) : null;
    if (turn !== this.turn) return 'none';
    if (clip && this.ctx) {
      const node = this.ctx.createBufferSource();
      node.buffer = clip; node.playbackRate.value = rate; node.connect(this.ctx.destination);
      await this.until((clip.duration / rate) * 1000 + 400, (done) => { node.onended = done; node.start(); }, () => { try { node.stop(); } catch { /* it had ended */ } });
      return 'recording';
    }
    return (await this.device(sayOf(text), rate)) ? 'device' : 'none';
  }
  private async device(text: string, rate: number) {
    const voice = deviceVoice(this.lang), s = synth();
    if (!s || !voice) return false;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice.lang; u.rate = 0.9 * rate;
    try { u.voice = voice; } catch { /* a voice this browser can't use: its default voice reads instead */ }
    let ok = true;
    // Some browsers never say that they have finished.
    await this.until(1600 + text.length * 130, (done) => { u.onend = done; u.onerror = () => { ok = false; done(); }; s.speak(u); }, () => s.cancel());
    return ok;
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
