// Lets a teacher watch an AI job while it works. A callable opened as a stream carries this context; without
// one (an older page, a background job, a test) every function here does nothing and the job runs, asks its
// provider and costs exactly as it did before.
//
// Only what is meant for the teacher is ever sent: the stage the job has really reached, short notes in our
// own words, and the page as it is being written, put together by a view (live-views.js) that names each part
// it shows. Nothing sent here is saved anywhere.
import { AsyncLocalStorage } from 'node:async_hooks';
import { partialJson } from './partial-json.js';
import { changesBetween } from './live-delta.js';
import { cleanDraft } from './live-views.js';
import { teacherNote } from './live-notes.js';

const context = new AsyncLocalStorage();
export const LIVE_STAGES = ['read', 'plan', 'write', 'check', 'change', 'pictures', 'done'];
const EVERY_MS = 200, LARGEST_EVENT = 200_000, LARGEST_DRAFT = 400_000;

export function createLive(send, { every = EVERY_MS, now = Date.now } = {}) {
  const views = new Map();
  let shown = null, open = true, waiting = null, timer = null, lastRun = 0, stage = '', count = 0;
  const seen = new Set();
  const emit = event => {
    if (!open) return;
    try { Promise.resolve(send({ v: 1, ...event })).catch(() => { open = false; }); } catch { open = false; }
  };
  const show = (draft, extra = {}) => {
    const next = cleanDraft(draft);
    if (!next || JSON.stringify(next).length > LARGEST_DRAFT) return false;
    const c = changesBetween(shown, next);
    if (!c.length && !extra.t) return false;
    if (JSON.stringify(c).length > LARGEST_EVENT) return false;
    shown = next;
    emit({ t: 'draft', c, ...extra });
    return true;
  };
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const work = waiting; waiting = null;
    if (!work) return;
    lastRun = now();
    try { work(); } catch { /* a half-written part that can’t be drawn yet is drawn with the next one */ }
  };
  const live = {
    get draft() { return shown; },
    /** The stage the job has reached. `of` counts through several parts: { at: 2, of: 5 }. */
    stage(name, of) {
      if (!LIVE_STAGES.includes(name)) return;
      flush();
      if (stage === name && !of) return;
      stage = name; emit({ t: 'stage', s: name, ...(of ? { at: of.at, of: of.of } : {}) });
    },
    /** One short line about what the job found or is doing. The same line is never said twice. */
    note(text, kind = 'work') {
      const line = teacherNote(text);
      if (!line || seen.has(line) || count >= 40) return;
      seen.add(line); count++; emit({ t: 'note', x: line, k: kind });
    },
    /** How a named job's reply becomes the page. A job with no view is never streamed. */
    view(name, view) { if (view) views.set(name, view); else views.delete(name); },
    viewOf: name => views.get(name),
    show(draft) { waiting = null; flush(); show(draft); },
    /** The page after a real change: the browser crosses out what went and writes what came. */
    change(draft, notes = []) {
      waiting = null; flush();
      const lines = [...new Set(notes.map(teacherNote).filter(Boolean))].slice(0, 8);
      if (!shown) return show(draft);
      return show(draft, { t: 'change', notes: lines });
    },
    writing(name) {
      const view = views.get(name);
      if (!view || !open) return null;
      return text => {
        waiting = () => { const { value, open: at } = partialJson(text); if (value) { const draft = view(value, at); if (draft) show(draft); } };
        const wait = lastRun + every - now();
        if (wait <= 0) flush();
        else if (!timer) { timer = setTimeout(flush, wait); timer.unref?.(); }
      };
    },
    close() { flush(); open = false; if (timer) clearTimeout(timer); },
  };
  return live;
}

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
