import { useSyncExternalStore } from 'react';
import { applyFixes, type Fix } from '../../../functions/ai/task-fixes.js';
import { LiveRun, wasStopped, type LiveStage } from '../live/run';
import { samePage, type TaskPage } from './pages';

// Work AI does in the task itself, in front of the teacher: written live where the task is, then kept, changed again or
// put back. Nothing here knows which job it is, or whether the lesson is a class's or a file's: a caller says how the
// work is made and what keeping it means (src/lessons/taskHelp.ts has the ones in the line under a task).
//
//   const work: InPlaceWork = { doing: 'Finishing your task…', done: 'The rest is written.', keep: 'Keep the changes', …
//     make: (live, again) => …the page it proposes…, put: async (to) => …puts it in; words when it couldn't… };
//   store.start(taskId, page, work);          // one at a time for each task
//   <InPlace proposal={store.of(taskId)} />   // stands where the task is until the teacher has decided
//
// Until `put` has run, nothing is saved anywhere: closing the page leaves the old task.

export type Remark = { note: string; change: string };
export type Proposed = {
  /** The task as our server read it, when it differs from the page it was started with. */ from?: TaskPage;
  to: TaskPage;
  /** Small corrections, each of which can be left out. */ fixes?: Fix[];
  /** What a colleague would say, with what an editor would be asked to do about it. */ remarks?: Remark[];
  /** Anything else to say to the teacher, such as a question it couldn't answer. */ says?: string[];
  /** The job, for the next round to build on. */ ref: string;
};
/** Another round: what the teacher asked for, and the draft it is about, without the corrections they left out. */
export type Again = { direction: string; ref: string; leave: number[] };
export type InPlaceWork = {
  doing: string; /** With what was made in front of them. */ done: string;
  /** Said when there is nothing to keep, honestly. */ nothing: string;
  words?: Partial<Record<LiveStage, string>>;
  /** All of it is new, so nothing is marked as changed. */ whole?: boolean;
  /** Over the page, when it isn't the task itself: “Easier version”. */ tag?: string;
  keep: string; leave: string;
  /** What another round takes from the teacher's week (functions/ai/weekly-estimates.js). */ uses: string;
  make: (live: LiveRun, again: Again | null) => Promise<Proposed>;
  /** Puts it in the lesson. What it says is why it couldn't, and then nothing has changed. */
  put: (to: TaskPage, proposed: Proposed & { from: TaskPage }) => Promise<string | void>;
};
export type InPlaceState = {
  phase: 'work' | 'ready' | 'putting' | 'failed'; round: number;
  from: TaskPage; proposed: (Proposed & { from: TaskPage }) | null; to: TaskPage;
  left: ReadonlySet<number>; error: string;
};
const said = (e: unknown) => (e instanceof Error && e.message && !/^(internal|deadline-exceeded|unavailable|INTERNAL)$/.test(e.message) ? e.message : 'We couldn’t finish this. Your task is as you left it. Try again.');

export class Proposal {
  readonly live = new LiveRun();
  private state: InPlaceState;
  private hear = new Set<() => void>();
  private gone = false;
  private last: { direction: string; remark?: number } = { direction: '' };
  constructor(readonly work: InPlaceWork, from: TaskPage, private over: () => void) {
    this.state = { phase: 'work', round: 0, from, proposed: null, to: from, left: new Set(), error: '' };
    void this.make('');
  }
  subscribe = (f: () => void) => { this.hear.add(f); return () => { this.hear.delete(f); }; };
  get = () => this.state;
  private set(next: Partial<InPlaceState>) { this.state = { ...this.state, ...next }; this.hear.forEach((f) => f()); }

  /** Works on it: the first time, or once more with what the teacher asked for. `remark`: the one this puts right. */
  make = async (direction: string, remark?: number) => {
    if (this.gone || this.state.phase === 'putting' || (this.state.phase === 'work' && this.state.round)) return;
    const { proposed, left } = this.state, round = this.state.round + 1;
    this.last = { direction, remark };
    this.set({ phase: 'work', round, error: '' });
    try {
      const got = await this.work.make(this.live, proposed && direction ? { direction, ref: proposed.ref, leave: [...left] } : null);
      if (this.gone || this.state.round !== round) return;
      const from = proposed?.from ?? got.from ?? this.state.from;
      const remarks = got.remarks ?? proposed?.remarks?.filter((_, i) => i !== remark);
      this.set({ phase: 'ready', from, proposed: { ...got, from, remarks }, to: got.to, left: new Set() });
    } catch (e) {
      if (this.gone || this.state.round !== round) return;
      if (wasStopped(e)) return proposed ? this.set({ phase: 'ready' }) : this.close();
      this.set(proposed ? { phase: 'ready', error: said(e) } : { phase: 'failed', error: said(e) });
    } finally { this.live.settle(); }
  };
  again = () => this.make(this.last.direction, this.last.remark);
  /** One correction in or out: the task in front of the teacher changes with it. */
  toggle = (i: number) => {
    const { proposed, left } = this.state;
    if (!proposed?.fixes || this.state.phase !== 'ready') return;
    const next = new Set(left); if (!next.delete(i)) next.add(i);
    const { from } = proposed;
    this.set({ left: next, to: { ...from, ...applyFixes(from, proposed.fixes.filter((_, n) => !next.has(n))) } as TaskPage });
  };
  keep = async () => {
    const { proposed, to } = this.state;
    if (!proposed || this.state.phase !== 'ready') return;
    this.set({ phase: 'putting', error: '' });
    let why: string | void;
    try { why = await this.work.put(to, proposed); } catch (e) { why = said(e); }
    if (this.gone) return;
    if (why) this.set({ phase: 'ready', error: why }); else this.close();
  };
  /** The old task again, whole: nothing was changed, so there is nothing to undo. */
  close = () => { if (this.gone) return; this.gone = true; this.live.stop(); this.live.settle(); this.over(); };
}
/** Whether there is anything to keep: a draft can be the same as the task, and then we say so. */
export const changed = ({ from, to, proposed }: InPlaceState) => !!proposed && !samePage(from, to);

/** The work going on in a lesson's tasks. It stays while the teacher looks at another task and comes back. */
export class InPlaceStore {
  private all = new Map<string, Proposal>();
  private hear = new Set<() => void>();
  subscribe = (f: () => void) => { this.hear.add(f); return () => { this.hear.delete(f); }; };
  of = (id: string) => this.all.get(id) ?? null;
  start(id: string, from: TaskPage, work: InPlaceWork) {
    this.all.get(id)?.close();
    const one: Proposal = new Proposal(work, from, () => { if (this.all.get(id) === one) this.all.delete(id); this.tell(); });
    this.all.set(id, one); this.tell();
    return one;
  }
  clear = () => { for (const p of [...this.all.values()]) p.close(); };
  get busy() { return [...this.all.values()].some((p) => p.get().phase === 'work'); }
  private tell() { this.hear.forEach((f) => f()); }
}
export const useProposal = (store: InPlaceStore, id: string) => useSyncExternalStore(store.subscribe, () => store.of(id), () => null);
