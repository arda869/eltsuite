import { LiveMix } from './liveMix';
import type { Mp3Part } from './mp3Marks';
import { mixdown, type Clip, type Project, type Track } from './mix';
import { noiseOf, peakIndex, reduceNoise, type PeakIndex } from './sound';
import { stretch } from './stretch';

// Slow sound work in workers, a few side by side (falls back to the page when workers are not available).
type Wait = { res: (v: unknown) => void; rej: (e: Error) => void; progress?: (p: number) => void };
class Helper {
  waiting = new Map<number, Wait>();
  private seq = 0;
  private dead = false;
  private w: Worker;
  constructor(private lost: () => void) {
    this.w = new Worker(new URL('./soundWorker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (ev) => {
      const { id, progress, result, error } = ev.data as { id: number; progress?: number; result?: unknown; error?: string };
      const w = this.waiting.get(id);
      if (!w) return;
      if (progress !== undefined) return w.progress?.(progress);
      this.waiting.delete(id);
      if (error) w.rej(new Error(error));
      else w.res(result);
    };
    this.w.onerror = () => { this.fail(); this.lost(); };
  }
  // One that never started (no connection) says so to whoever asks later, too: they would wait for ever.
  private fail() { this.dead = true; this.waiting.forEach((w) => w.rej(new Error('worker'))); this.waiting.clear(); }
  run<T>(msg: Record<string, unknown>, transfer: Transferable[] = [], progress?: (p: number) => void): Promise<T> {
    if (this.dead) return Promise.reject(new Error('worker'));
    const id = ++this.seq;
    return new Promise<T>((res, rej) => {
      this.waiting.set(id, { res: res as (v: unknown) => void, rej, progress });
      this.w.postMessage({ ...msg, id }, transfer);
    });
  }
  close() { this.w.terminate(); this.fail(); }
}

// Up to four jobs at once, each with a worker to itself; the rest wait their turn. What a teacher has pressed Play for
// ('now') goes before the pieces of a recording on its way to My Files, and has a worker more than the others may use.
type When = 'now' | 'soon' | 'later';
const MOST = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 4) - 1));
let helpers: { h: Helper; busy: boolean }[] = [];
let broken = false;
const queues: Record<When, (() => void)[]> = { now: [], soon: [], later: [] };
/** The next one: one that waits for nothing but a worker, first. */
const next = () => (queues.now.shift() ?? queues.soon.shift() ?? queues.later.shift())?.();
async function run<T>(msg: () => Promise<[Record<string, unknown>, Transferable[]]>, progress?: (p: number) => void, when: When = 'soon'): Promise<T> {
  if (broken || typeof Worker === 'undefined') throw new Error('no-worker');
  const most = when === 'now' ? MOST + 1 : MOST, free = () => (helpers.filter((x) => x.busy).length < most ? helpers.find((x) => !x.busy) : undefined);
  let mine = free();
  while (!mine && helpers.filter((x) => x.busy).length >= most) { await new Promise<void>((r) => queues[when].push(r)); mine = free(); }
  if (!mine) {
    try { const made = { h: new Helper(() => { broken = navigator.onLine !== false; helpers = []; }), busy: true }; helpers.push(made); mine = made; }
    catch { broken = true; throw new Error('no-worker'); }
  }
  mine.busy = true;
  try { const [m, t] = await msg(); return await mine.h.run<T>(m, t, progress); }
  finally { mine.busy = false; next(); }
}

// A copy made in pieces, so a long sound doesn’t hold the page up.
const PIECE = 4_000_000;
export const breath = () => new Promise<void>((r) => setTimeout(r, 0));
export async function copyOf(x: Float32Array): Promise<Float32Array> {
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i += PIECE) { y.set(x.subarray(i, i + PIECE), i); if (i + PIECE < x.length) await breath(); }
  return y;
}

export async function fillBuffer(x: Float32Array, rate: number): Promise<AudioBuffer> {
  const b = new AudioBuffer({ length: Math.max(1, x.length), numberOfChannels: 1, sampleRate: rate });
  for (let i = 0; i < x.length; i += PIECE) { b.copyToChannel(x.subarray(i, i + PIECE), 0, i); if (i + PIECE < x.length) await breath(); }
  return b;
}

export async function cleanNoise(x: Float32Array, rate: number, level: number, progress?: (p: number) => void): Promise<Float32Array> {
  if (!level) return x;
  try {
    return await run<Float32Array>(async () => { const copy = await copyOf(x); return [{ op: 'noise', x: copy, rate, level }, [copy.buffer]]; }, progress);
  } catch {
    return reduceNoise(x, rate, level, progress);
  }
}

// The steady background of a whole sound, found once and kept with it.
const backgrounds = new WeakMap<Float32Array, Promise<Float64Array>>();
export function backgroundOf(x: Float32Array, rate: number): Promise<Float64Array> {
  let y = backgrounds.get(x);
  if (!y) backgrounds.set(x, (y = run<Float64Array>(async () => { const copy = await copyOf(x); return [{ op: 'background', x: copy, rate }, [copy.buffer]]; }, undefined, 'now').catch(() => noiseOf(x, rate))));
  return y;
}
// A stretch of a sound cleaned with the background of all of it, without cleaning the rest.
export async function cleanPart(x: Float32Array, rate: number, level: number, from: number, to: number): Promise<Float32Array> {
  const part = x.slice(from, to);
  if (!level) return part;
  const noise = await backgroundOf(x, rate);
  try {
    return await run<Float32Array>(async () => { const copy = part.slice(); return [{ op: 'noise', x: copy, rate, level, noise }, [copy.buffer]]; }, undefined, 'now');
  } catch {
    return reduceNoise(part, rate, level, undefined, noise);
  }
}

export async function stretched(x: Float32Array, rate: number, speed: number, progress?: (p: number) => void): Promise<Float32Array> {
  try {
    return await run<Float32Array>(async () => { const copy = await copyOf(x); return [{ op: 'stretch', x: copy, rate, speed }, [copy.buffer]]; }, progress);
  } catch {
    return stretch(x, rate, speed, progress);
  }
}

/** The maker of MP3s, here before it is needed: without a connection it couldn't be fetched any more. */
export const mp3Ready = () => void import('./mp3Parts').catch(() => {});
// One stretch of a sound as MP3. `get` makes it ready when its turn comes, so only a few are in memory at once.
export async function mp3Part(get: () => Promise<Float32Array>, rate: number, kbps: number, part: Mp3Part, later = false): Promise<Uint8Array> {
  try {
    return await run<Uint8Array>(async () => { const x = await get(); return [{ op: 'mp3', x, rate, kbps, part }, [x.buffer]]; }, undefined, later ? 'later' : 'soon');
  } catch {
    const { encodePart } = await import('./mp3Parts');
    return encodePart(await get(), rate, kbps, part, breath);
  }
}

// The mix of an open recording, kept up to date in a worker of its own (liveMix.ts): each edit sends only the
// project, and each raw sound goes over once. Without workers it is mixdown on the page, as it always was.
export type Wave = { y: Float32Array; idx: PeakIndex };
export type Mixer = ReturnType<typeof openMixer>;
export function openMixer(rate: number) {
  let h: Helper | null = null, closed = false;
  try { h = typeof Worker === 'undefined' ? null : new Helper(() => { h = null; }); } catch { h = null; }
  const sent = new Map<string, { data: Float32Array; done: Promise<void> }>();
  let page: LiveMix | null = null;
  const send = (id: string, data: Float32Array) => {
    const had = sent.get(id);
    if (had?.data === data) return had.done;
    const done = (async () => {
      for (let i = 0; i === 0 || i < data.length; i += PIECE) {
        const x = data.slice(i, i + PIECE);
        await h?.run({ op: 'source', source: id, at: i, total: data.length, rate, x }, [x.buffer]);
      }
    })();
    sent.set(id, { data, done });
    return done;
  };
  const used = (tracks: Project['tracks'], sources: Record<string, Float32Array>) =>
    Promise.all([...new Set(tracks.flatMap((t) => t.clips.map((c) => c.src)))].filter((id) => id !== 'silence' && sources[id]).map((id) => send(id, sources[id])));
  const work = async (op: 'mix' | 'once', project: Project, sources: Record<string, Float32Array>) => {
    if (h) try {
      await used(project.tracks, sources);
      if (h) return await (h as Helper).run<Float32Array>({ op, project, rate });
    } catch (e) { if (closed) throw e; console.warn('The mix is worked out on the page', e); h?.close(); h = null; }
    return mixdown(project, sources, rate);
  };
  return {
    mix: (project: Project, sources: Record<string, Float32Array>) => work('mix', project, sources),
    // Another version of the same project (a song’s backing, one track), without touching the kept mix.
    once: (project: Project, sources: Record<string, Float32Array>) => work('once', project, sources),
    // A clip with its voice effect, for drawing it.
    wave: async (clip: Clip, sources: Record<string, Float32Array>): Promise<Wave> => {
      if (h) try {
        await send(clip.src, sources[clip.src]);
        if (h) return await (h as Helper).run<Wave>({ op: 'wave', clip, rate });
      } catch { /* drawn from the page */ }
      page ??= new LiveMix(rate);
      page.setSource(clip.src, sources[clip.src]);
      const y = page.render(clip);
      return { y, idx: peakIndex(y) };
    },
    // How loud a track sounds by itself (loudness.ts). Its clips are the ones heard, already cleaned.
    loudness: async (track: Track, sources: Record<string, Float32Array>): Promise<number | null> => {
      if (h) try {
        await used([track], sources);
        if (h) return await (h as Helper).run<number | null>({ op: 'loud', track, rate });
      } catch (e) { if (closed) throw e; }
      page ??= new LiveMix(rate);
      for (const c of track.clips) if (sources[c.src]) page.setSource(c.src, sources[c.src]);
      return page.loudness(track);
    },
    close: () => { closed = true; h?.close(); h = null; },
  };
}
