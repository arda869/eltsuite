// Lets a teacher watch an AI job while it works. A callable opened as a stream carries this context; without
// one (an older page, a background job, a test) every function here does nothing and the job runs, asks its
// provider and costs exactly as it did before.
//
// Only what is meant for the teacher is ever sent: the stage the job has really reached, short notes in our
// own words, and the page as it is being written, put together by a view (live-views.js) that names each part
// it shows. Nothing sent here is saved anywhere.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createLive } from './live-core.js';

export { createLive };

const context = new AsyncLocalStorage();

/** Opens the context around a callable's work, only when the page asked for a stream. */
export async function withLive(request, response, work) {
  if (request?.acceptsStreaming !== true || typeof response?.sendChunk !== 'function') return work();
  const live = createLive(event => response.sendChunk(event));
  return context.run(live, async () => { try { return await work(); } finally { live.close(); } });
}
export const runLive = (live, work) => context.run(live, work);
/** Work whose reply must not appear on the page as it arrives (a rewrite is shown as a change instead). */
export const withoutWriting = work => { const live = context.getStore(); return live ? context.run({ ...quiet(live) }, work) : work(); };
const quiet = live => ({ stage: live.stage, note: live.note, view: live.view, viewOf: live.viewOf, show: live.show, change: live.change, writing: () => null, close() {} });

/** What an adapter adds to its request, or null when this job isn't being watched. */
export function liveRequest(name, format) {
  const onText = context.getStore()?.writing(name);
  return onText ? { format, onText } : null;
}
export const isLive = () => !!context.getStore();
export const liveStage = (name, of) => context.getStore()?.stage(name, of);
export const liveNote = (text, kind) => context.getStore()?.note(text, kind);
export const liveView = (name, view) => context.getStore()?.view(name, view);
/** The page now, from a finished reply of a named job (a first draft that was not repaired, for example). */
export function liveShow(name, value) {
  const live = context.getStore(), view = live?.viewOf(name);
  if (view) try { const draft = view(value, null); if (draft) live.show(draft); } catch { /* shown when the job is done */ }
}
export function liveDraft(draft) { context.getStore()?.show(draft); }
export function liveChange(name, value, notes) {
  const live = context.getStore(), view = live?.viewOf(name);
  if (view) try { const draft = view(value, null); if (draft) live.change(draft, notes); } catch { /* the finished work shows it */ }
}
export function liveChangeTo(draft, notes) { context.getStore()?.change(draft, notes); }
