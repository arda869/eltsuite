// What a watched job sends: see live.js, which opens this around a callable’s work. Kept apart from it because
// this half needs nothing of the server, so the tests’ stand-in for the server plays its drafts through it too.
import { partialJson } from './partial-json.js';
import { changesBetween } from './live-delta.js';
import { cleanDraft } from './live-views.js';
import { teacherNote } from './live-notes.js';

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
    if (!c.length) return false;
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
        waiting = () => { const { value, open: at } = partialJson(text); if (value) { const draft = view(value, at); if (draft?.note) live.note(draft.note, 'work'); if (draft) show(draft, view.edits && shown ? { t: 'change', notes: [] } : {}); } };
        const wait = lastRun + every - now();
        if (wait <= 0) flush();
        else if (!timer) { timer = setTimeout(flush, wait); timer.unref?.(); }
      };
    },
    close() { flush(); open = false; if (timer) clearTimeout(timer); },
  };
  return live;
}
