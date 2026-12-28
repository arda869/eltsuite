// Slow sound work, off the main thread so the page stays smooth: cleaning up background noise, encoding MP3, and
// keeping an open recording’s mix up to date.
import { LiveMix } from './liveMix';
import type { Mp3Part } from './mp3Marks';
import { encodePart } from './mp3Parts';
import type { Clip, Project, Track } from './mix';
import { noiseOf, peakIndex, reduceNoise } from './sound';
import { stretch } from './stretch';

type Job =
  | { id: number; op: 'noise'; x: Float32Array; rate: number; level: number; noise?: Float64Array }
  | { id: number; op: 'background'; x: Float32Array; rate: number }
  | { id: number; op: 'stretch'; x: Float32Array; rate: number; speed: number }
  | { id: number; op: 'loud'; track: Track; rate: number }
  | { id: number; op: 'mp3'; x: Float32Array; rate: number; kbps: number; part: Mp3Part }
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
    const y = await encodePart(job.x, job.rate, job.kbps, job.part);
    post({ result: y }, [y.buffer]);
  } catch (e) {
    post({ error: String((e as Error)?.message ?? e) });
  }
};
