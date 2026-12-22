// Slow sound work, off the main thread so the page stays smooth: cleaning up background noise, encoding MP3, and
// keeping an open recording’s mix up to date.
import { Mp3Encoder } from '@breezystack/lamejs';
import { LiveMix } from './liveMix';
import type { Clip, Project, Track } from './mix';
import { noiseOf, peakIndex, reduceNoise } from './sound';
import { stretch } from './stretch';

type Job =
  | { id: number; op: 'noise'; x: Float32Array; rate: number; level: number; noise?: Float64Array }
  | { id: number; op: 'background'; x: Float32Array; rate: number }
  | { id: number; op: 'stretch'; x: Float32Array; rate: number; speed: number }
  | { id: number; op: 'loud'; track: Track; rate: number }
  | { id: number; op: 'mp3'; x: Float32Array; rate: number; kbps: number }
  | { id: number; op: 'source'; source: string; at: number; total: number; rate: number; x: Float32Array }
  | { id: number; op: 'mix'; project: Project; rate: number }
  | { id: number; op: 'once'; project: Project; rate: number }
  | { id: number; op: 'wave'; clip: Clip; rate: number };

let live: LiveMix | null = null;
const coming = new Map<string, Float32Array>();

self.onmessage = async (ev: MessageEvent<Job>) => {
  const job = ev.data;
  const post = (m: object, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage({ id: job.id, ...m }, transfer);
  const progress = (p: number) => post({ progress: p });
  try {
    if (job.op === 'source') {
      live ??= new LiveMix(job.rate);
      const all = job.at ? coming.get(job.source)! : new Float32Array(job.total);
      coming.set(job.source, all);
      all.set(job.x, job.at);
      if (job.at + job.x.length >= job.total) coming.delete(job.source), live.setSource(job.source, all);
      return post({ result: true });
    }
    if (job.op === 'mix' || job.op === 'once') {
      live ??= new LiveMix(job.rate);
      const y = (job.op === 'mix' ? live : new LiveMix(job.rate, live)).mix(job.project);
      return post({ result: y }, [y.buffer]);
    }
    if (job.op === 'wave') {
      live ??= new LiveMix(job.rate);
      const y = live.render(job.clip).slice(), idx = peakIndex(y);
      return post({ result: { y, idx } }, [y.buffer, idx.max.buffer, idx.min.buffer]);
    }
    if (job.op === 'loud') {
      live ??= new LiveMix(job.rate);
      return post({ result: live.loudness(job.track) });
    }
    if (job.op === 'stretch') {
      const y = await stretch(job.x, job.rate, job.speed, progress);
      return post({ result: y }, [y.buffer]);
    }
    if (job.op === 'background') {
      const y = noiseOf(job.x, job.rate);
      return post({ result: y }, [y.buffer as ArrayBuffer]);
    }
    if (job.op === 'noise') {
      const y = await reduceNoise(job.x, job.rate, job.level, progress, job.noise);
      return post({ result: y }, [y.buffer]);
    }
    const enc = new Mp3Encoder(1, job.rate, job.kbps);
    const out: Uint8Array[] = [];
    const block = 1152 * 40;
    const pcm = new Int16Array(block);
    const x = job.x;
    for (let i = 0, k = 0; i < x.length; i += block, k++) {
      const n = Math.min(block, x.length - i);
      for (let j = 0; j < n; j++) {
        const v = Math.max(-1, Math.min(1, x[i + j]));
        pcm[j] = v < 0 ? v * 0x8000 : v * 0x7fff;
      }
      const buf = enc.encodeBuffer(n === block ? pcm : pcm.subarray(0, n));
      if (buf.length) out.push(new Uint8Array(buf));
      if (k % 20 === 0) progress(i / x.length);
    }
    const end = enc.flush();
    if (end.length) out.push(new Uint8Array(end));
    const blob = new Blob(out as BlobPart[], { type: 'audio/mpeg' });
    post({ result: blob });
  } catch (e) {
    post({ error: String((e as Error)?.message ?? e) });
  }
};
