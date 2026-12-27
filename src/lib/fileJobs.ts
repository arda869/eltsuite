import { useSyncExternalStore } from 'react';
import { CantDownload, Stopped } from './uploadPlan';

// Files on their way in (uploads) and out (downloads), for the panel at the bottom right
// (components/FileJobs.tsx). Kept outside every page, so it stays while the teacher works elsewhere.
export type JobState = 'waiting' | 'going' | 'done' | 'failed' | 'stopped';
export type Job = {
  id: number; way: 'up' | 'down'; name: string; state: JobState;
  /** How far, 0 to 1. None: it can't be counted. */ part?: number;
  /** What is happening, when that is more than its state. */ says?: string;
  /** Why it couldn't be done. */ why?: string;
  again?: () => void; stop?: () => void; open?: () => void;
};
let jobs: Job[] = [];
let next = 1;
const heard = new Set<() => void>();
const say = (list: Job[]) => { jobs = list; heard.forEach((f) => f()); };
export const jobsNow = () => jobs;
const listen = (f: () => void) => { heard.add(f); return () => void heard.delete(f); };
export const useJobs = () => useSyncExternalStore(listen, jobsNow, jobsNow);

export const running = (j: Job) => j.state === 'waiting' || j.state === 'going';
/** A new round of work starts a new list: what was finished before goes, what failed stays until it is seen to. */
export function addJobs(list: Omit<Job, 'id'>[]): number[] {
  const kept = jobs.some(running) ? jobs : jobs.filter((j) => j.state === 'failed');
  const made = list.map((j) => ({ ...j, id: next++ }));
  say([...kept, ...made]);
  return made.map((j) => j.id);
}
export const setJob = (id: number, patch: Partial<Job>) => say(jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)));
export const jobOf = (id: number) => jobs.find((j) => j.id === id);
export const dropJob = (id: number) => say(jobs.filter((j) => j.id !== id));
export const clearJobs = () => say(jobs.filter(running));

/** The words at the top of the panel. */
export function jobsTitle(list: Job[]): string {
  const n = (k: number) => (k === 1 ? '1 file' : `${k} files`);
  const of = (way: 'up' | 'down') => list.filter((j) => j.way === way && j.state !== 'stopped');
  const up = of('up'), down = of('down');
  const upNow = up.filter(running).length, downNow = down.filter(running).length;
  if (upNow && downNow) return `Uploading ${n(upNow)}, downloading ${n(downNow)}`;
  if (upNow) return `Uploading ${n(upNow)}`;
  if (downNow) return `Downloading ${n(downNow)}`;
  const failed = list.filter((j) => j.state === 'failed').length;
  if (failed) return `${n(failed)} couldn’t be ${up.some((j) => j.state === 'failed') ? (down.some((j) => j.state === 'failed') ? 'saved' : 'added') : 'downloaded'}`;
  const upDone = up.filter((j) => j.state === 'done').length, downDone = down.filter((j) => j.state === 'done').length;
  if (upDone && downDone) return `${n(upDone)} added, ${n(downDone)} downloaded`;
  if (upDone) return `${n(upDone)} added`;
  if (downDone) return `${n(downDone)} downloaded`;
  return 'Cancelled';
}

/** One download with its place in the panel. `run` gets a way to say how far it is, which stops the work when Cancel was pressed. */
export function download(name: string, run: (at: (part?: number, says?: string) => void) => Promise<unknown>, whyNot = 'It didn’t download. Check your connection and try again.') {
  const go = async (id: number) => {
    const stopped = () => jobOf(id)?.state === 'stopped';
    setJob(id, { state: 'going', part: undefined, says: undefined, why: undefined, again: undefined, stop: () => setJob(id, { state: 'stopped', stop: undefined }) });
    try {
      await run((part, says) => { if (stopped()) throw new Stopped(); setJob(id, { part, says }); });
      if (!stopped()) setJob(id, { state: 'done', part: 1, says: undefined, stop: undefined });
    } catch (e) {
      if (e instanceof Stopped || stopped()) return;
      console.error('A download did not finish', e);
      setJob(id, { state: 'failed', stop: undefined, says: undefined, why: e instanceof CantDownload ? e.message : whyNot, again: () => void go(id) });
    }
  };
  const [id] = addJobs([{ way: 'down', name, state: 'going' }]);
  return go(id);
}
