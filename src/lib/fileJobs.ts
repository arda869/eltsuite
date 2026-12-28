import { useSyncExternalStore } from 'react';
import { NotCopied } from './atOnce';
import { CantDownload, Stopped } from './uploadPlan';

// Files on their way in (uploads) and out (downloads), and copies being made, for the panel at the bottom right
// (components/FileJobs.tsx). Kept outside every page, so it stays while the teacher works elsewhere.
export type JobState = 'waiting' | 'going' | 'done' | 'failed' | 'stopped';
export type Job = {
  id: number; way: 'up' | 'down' | 'copy'; name: string; state: JobState;
  /** How far, 0 to 1. None: it can't be counted. */ part?: number;
  /** What is happening, when that is more than its state. */ says?: string;
  /** Why it couldn't be done. */ why?: string;
  /** This browser couldn't keep it either, so it would be lost with the window even when it isn't moving. */ unkept?: boolean;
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
  const n = (k: number) => (k === 1 ? '1 file' : `${k} files`), copies = (k: number) => (k === 1 ? '1 copy' : `${k} copies`);
  const count = (way: Job['way'], is: (j: Job) => boolean) => list.filter((j) => j.way === way && is(j)).length;
  const all = (is: (j: Job) => boolean) => ({ up: count('up', is), down: count('down', is), copy: count('copy', is) });
  const line = (parts: (string | false)[]) => parts.filter(Boolean).map((p, i) => (i ? (p as string)[0].toLowerCase() + (p as string).slice(1) : p)).join(', ');
  const now = all(running);
  if (now.up || now.down || now.copy) return line([now.up > 0 && `Uploading ${n(now.up)}`, now.down > 0 && `Downloading ${n(now.down)}`, now.copy > 0 && (now.copy === 1 ? 'Making a copy…' : `Making ${copies(now.copy)}…`)]);
  const bad = all((j) => j.state === 'failed'), failed = bad.up + bad.down + bad.copy;
  if (failed) return `${n(failed)} couldn’t be ${failed === bad.up ? 'added' : failed === bad.down ? 'downloaded' : failed === bad.copy ? 'copied' : 'saved'}`;
  const done = all((j) => j.state === 'done');
  return line([done.up > 0 && `${n(done.up)} added`, done.down > 0 && `${n(done.down)} downloaded`, done.copy > 0 && `${copies(done.copy)} made`]) || 'Cancelled';
}

/** One download with its place in the panel. `run` gets a way to say how far it is, which stops the work when Cancel was pressed. */
export function download(name: string, run: (at: (part?: number, says?: string) => void) => Promise<unknown>, whyNot = 'The file didn’t download. Check your connection and try again.') {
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

/** A lesson or task that couldn't be copied: nothing of it is left where it was going. */
export const NOT_COPIED = 'We couldn’t copy the file, so there is no copy yet. The original hasn’t changed. Check your connection and try again.';
/** One copy with its place in the panel. It says which file was made, or null when it couldn't be (the panel says so, with
 *  Try again, which does what `then` does once it works). */
export function copying(name: string, run: (at: (part: number) => void) => Promise<string>, then: (id: string, job: number) => void, whyNot = 'We couldn’t make the copy. The file itself is as it was. Check your connection and your space, then try again.') {
  const go = async (id: number): Promise<string | null> => {
    setJob(id, { state: 'going', part: undefined, why: undefined, again: undefined });
    try {
      const made = await run((part) => setJob(id, { part }));
      setJob(id, { state: 'done', part: 1 });
      then(made, id);
      return made;
    } catch (e) {
      console.error('A copy was not made', e);
      setJob(id, { state: 'failed', why: e instanceof NotCopied ? e.message : whyNot, again: () => void go(id) });
      return null;
    }
  };
  const [id] = addJobs([{ way: 'copy', name, state: 'going' }]);
  return go(id);
}
