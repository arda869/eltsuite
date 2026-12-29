import { getFunctions, httpsCallable, type HttpsCallable } from 'firebase/functions';
import { useMemo, useRef, useSyncExternalStore } from 'react';
import '../../lib/firebase';
import { withAiYes } from '../../lib/aiYes';
import type { JSONContent } from '@tiptap/react';
import type { AnswerKey } from '../../lib/questions';
import { applyChanges, type LiveEdit } from '../../../functions/ai/live-delta.js';

// Watching an AI job while it works: the one way every AI action in ELT Suite calls its job and shows it.
//
//   const live = useLiveAi();
//   const reply = await live.run(call, { … });      // call = liveCallable('lessonAssistant', { timeout: 420000 })
//   {live.showing && <AiLive live={live} title="Making your task…" expected={['read', 'write', 'check']} />}
//
// The job runs once. If the page can’t have its reply as a stream, or the job sends nothing while it works, the
// card shows its steps, as it always did. A reply that stops halfway is a problem for the caller to handle (look
// the job up again), never a reason to ask for a second one.

export type LiveStage = 'read' | 'plan' | 'write' | 'check' | 'change' | 'again' | 'pictures' | 'done';
export type LiveNote = { id: number; text: string; kind: 'read' | 'work' | 'found' | 'good' };
export type LivePart = { title: string; meta?: string; instructions?: string; content?: JSONContent; key?: AnswerKey };
export type LivePage = { title: string; look?: string; parts: LivePart[] };
/** A real change to the page: what it was, what it is now, and why. */
export type LiveChange = { id: number; from: LivePage; to: LivePage; notes: string[] };
export type LiveSnapshot = {
  /** The card is up: from the start until its last movement has finished, or the teacher asked for the result. */
  showing: boolean;
  state: 'idle' | 'working' | 'done' | 'stopping';
  stage: LiveStage | null; at?: number; of?: number;
  seen: LiveStage[];
  notes: LiveNote[];
  page: LivePage | null;
  changes: LiveChange[];
  started: number;
};
type LiveEvent = { v?: number; t: string; s?: string; x?: string; k?: string; c?: LiveEdit[]; notes?: string[]; at?: number; of?: number };

const EMPTY: LiveSnapshot = { showing: false, state: 'idle', stage: null, seen: [], notes: [], page: null, changes: [], started: 0 };
const STAGES: LiveStage[] = ['read', 'plan', 'write', 'check', 'change', 'pictures', 'done'];

/** Thrown to the caller when the teacher pressed Stop. There is nothing to show and nothing went wrong. */
export class LiveStopped extends Error { constructor() { super('You stopped this. Nothing has changed.'); this.name = 'LiveStopped'; } }

export type LiveCallable<D, R> = ((data: D) => Promise<{ data: R }>) & { stream?: HttpsCallable<D, R, LiveEvent>['stream']; job: string; timeout: number };
/** A callable whose job can be watched. Used on its own it is the ordinary call. */
export function liveCallable<D = Record<string, unknown>, R = unknown>(job: string, { timeout = 70000, region = 'us-central1' } = {}): LiveCallable<D, R> {
  // Made at the first use, not when the page's code loads.
  let made: HttpsCallable<D, R, LiveEvent> | undefined;
  const call = () => (made ??= httpsCallable<D, R, LiveEvent>(getFunctions(undefined, region), job, { timeout }));
  // Asks when our server says this person hasn’t agreed to use AI (lib/aiYes.ts). `run` asks before its card opens.
  const plain = Object.assign((data: D) => withAiYes(() => call()(data)), { job, timeout });
  return Object.defineProperty(plain, 'stream', { enumerable: true, get: () => { const c = call(); return c.stream ? c.stream.bind(c) : undefined; } }) as LiveCallable<D, R>;
}

export class LiveRun {
  private snapshot = EMPTY;
  private listeners = new Set<() => void>();
  private abort: AbortController | null = null;
  private stopped = false;
  private count = 0;
  private turn = 0;
  private requestId = '';
  private assistant = false;
  /** Whether the job has said anything itself. When it hasn’t, a caller that can look the job up shows its steps. */
  heard = false;
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  getSnapshot = () => this.snapshot;
  private set(next: Partial<LiveSnapshot>) { this.snapshot = { ...this.snapshot, ...next }; this.listeners.forEach(f => f()); }

  /** What the job says about itself. Anything unknown is passed over. */
  event(e: LiveEvent | null | undefined) {
    if (!e || typeof e !== 'object' || this.snapshot.state === 'idle') return;
    if (e.t === 'stage' && STAGES.includes(e.s as LiveStage)) this.stage(e.s as LiveStage, e.at, e.of);
    else if (e.t === 'note' && e.x) this.note(e.x, (['read', 'found', 'good'].includes(e.k ?? '') ? e.k : 'work') as LiveNote['kind']);
    else if ((e.t === 'draft' || e.t === 'change') && Array.isArray(e.c)) {
      const from = this.snapshot.page, to = applyChanges<LivePage | null>(from, e.c);
      if (!to || !Array.isArray(to.parts)) return;
      if (e.t === 'change' && from) this.set({ page: to, changes: [...this.snapshot.changes, { id: ++this.count, from, to, notes: (e.notes ?? []).filter(x => typeof x === 'string') }] });
      else this.set({ page: to });
    }
  }
  /** Also for steps the page itself knows about: a picture being prepared, a file being read. */
  stage(stage: LiveStage, at?: number, of?: number) {
    const { seen } = this.snapshot;
    // A second reading, after changes, is a step of its own.
    if (stage === 'check' && seen.includes('change')) stage = 'again';
    this.set({ stage, at, of, seen: seen.includes(stage) ? seen : [...seen, stage] });
  }
  note(text: string, kind: LiveNote['kind'] = 'work') {
    if (this.snapshot.notes.some(n => n.text === text)) return;
    this.set({ notes: [...this.snapshot.notes, { id: ++this.count, text, kind }] });
  }
  /** Starts the card for work that isn’t one call (several calls, or a job on our side that is looked up). */
  begin() { this.turn++; this.stopped = false; this.heard = false; this.set({ ...EMPTY, showing: true, state: 'working', started: Date.now() }); return this.turn; }
  /** The work is done. The card finishes its last movement, then calls settle. With nobody watching, there is nothing to finish. */
  finish() { if (this.snapshot.state === 'idle') return; if (this.views && !document.hidden && this.snapshot.page) this.set({ state: 'done' }); else this.settle(); }
  private views = 0;
  /** A card is on the screen. Without one there is nothing to finish, so the result is simply there. */
  watch = () => { this.views++; return () => { this.views--; queueMicrotask(() => { if (!this.views && this.snapshot.state === 'done') this.settle(); }); }; };
  /** Shows the result now: the card is finished, or the teacher asked for it. */
  settle = () => { if (this.snapshot.showing) this.set({ showing: false, state: 'idle', changes: [] }); };

  /** Asks first, before anything is sent, when this person hasn’t agreed to use AI. The card waits for the answer. */
  run<D, R>(call: LiveCallable<D, R>, data: D, how: { keep?: boolean; timeout?: number } = {}): Promise<{ data: R }> {
    return withAiYes(() => this.work(call, data, how), { first: true });
  }
  private async work<D, R>(call: LiveCallable<D, R>, data: D, { keep = false, timeout = call.timeout }: { keep?: boolean; timeout?: number }): Promise<{ data: R }> {
    const turn = keep && this.snapshot.showing ? this.turn : this.begin();
    this.stopped = false;
    const request = (data as { requestId?: unknown } | null)?.requestId;
    this.requestId = typeof request === 'string' ? request : ''; this.assistant = call.job === 'lessonAssistant';
    const abort = this.abort = new AbortController();
    try {
      const reply = await this.ask(call, data, abort, timeout, turn);
      if (this.stopped) throw new LiveStopped();
      // A job that says it failed has no result to lead up to.
      if ((reply as { status?: unknown } | null)?.status === 'failed') this.settle();
      else if (!keep && this.turn === turn) this.finish();
      return { data: reply };
    } catch (error) {
      if (this.stopped) { if (this.turn === turn) this.settle(); throw new LiveStopped(); }
      if (this.turn === turn) this.settle();
      throw error;
    } finally { if (this.abort === abort) this.abort = null; }
  }
  private async ask<D, R>(call: LiveCallable<D, R>, data: D, abort: AbortController, timeout: number, turn: number): Promise<R> {
    const ended = new Promise<never>((_, reject) => abort.signal.addEventListener('abort', () => reject(abort.signal.reason), { once: true }));
    ended.catch(() => {});
    if (!call.stream) return (await Promise.race([call(data), ended])).data;
    // The ordinary call gives up by itself; a stream doesn’t, so the same limit is kept here.
    const limit = window.setTimeout(() => abort.abort(Object.assign(new Error('deadline-exceeded'), { code: 'functions/deadline-exceeded' })), timeout);
    try {
      const reply = await Promise.race([call.stream(data, { signal: abort.signal }), ended]);
      let settled = false;
      const result = reply.data.finally(() => { settled = true; });
      result.catch(() => {});
      const reading = (async () => {
        try { for await (const event of reply.stream) if (this.turn === turn && !abort.signal.aborted) { this.heard = true; this.event(event); } } catch { /* the result says what went wrong */ }
        // Cut off before the result came: the job may still be going, so the caller looks it up.
        await new Promise(done => window.setTimeout(done, 500));
        if (!settled) throw Object.assign(new Error('We lost the connection before this finished.'), { code: 'functions/unavailable' });
        return result;
      })();
      reading.catch(() => {});
      return await Promise.race([result, reading, ended]);
    } finally { window.clearTimeout(limit); }
  }

  /** The teacher pressed Stop. The job is told first where it can be; the card goes at once either way. */
  stop = () => {
    if (this.snapshot.state !== 'working' || !this.abort) return;
    this.stopped = true;
    if (this.assistant && this.requestId) void liveCallable('lessonAssistant', { timeout: 30000 })({ action: 'stopJob', requestId: this.requestId }).catch(() => {});
    this.abort.abort(new LiveStopped());
  };
  get canStop() { return !!this.abort; }
}

/** The hook every AI feature uses. One for each job a screen can have going at a time. */
export function useLiveAi() {
  const ref = useRef<LiveRun | null>(null);
  const live = ref.current ??= new LiveRun();
  const snapshot = useSyncExternalStore(live.subscribe, live.getSnapshot, live.getSnapshot);
  return useMemo(() => ({ ...snapshot, live, run: live.run.bind(live) as LiveRun['run'], stop: live.stop, settle: live.settle, note: live.note.bind(live), begin: live.begin.bind(live), finish: live.finish.bind(live), setStage: live.stage.bind(live) }), [snapshot, live]);
}
export const wasStopped = (error: unknown) => error instanceof LiveStopped;
export type LiveAi = ReturnType<typeof useLiveAi>;
