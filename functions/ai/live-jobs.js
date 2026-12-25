// Opens the live page of each job outside lesson making. What each one shows is in live-job-views.js.
import { isLive, liveChangeTo, liveDraft, liveNote, liveStage, liveView } from './live.js';
import { IMPORT_TYPE_BY_KIND } from './import-types.js';
import { importView, list, text } from './live-job-views.js';
export * from './live-job-views.js';

const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function showImport({ scope, name, images = 0, text: source = '', instructions = '' }) {
  if (!isLive()) return;
  liveStage('read');
  const title = text(name, 60);
  const what = images ? counted(images, 'page', 'pages') : counted(source.split(/\s+/).filter(Boolean).length, 'word', 'words');
  liveNote(title && title !== 'Pasted materials' && !/[/\\]/.test(title) ? `Reading “${title}”: ${what}.` : `Reading your source: ${what}.`, 'read');
  if (text(instructions)) liveNote('Making the changes you asked for as well.', 'read');
  liveView('rebuild', importView({ lesson: scope !== 'task' }));
}
/** The question types the import will use, once they are chosen. */
export function showImportKinds(kinds) {
  const names = [...new Set(list(kinds).map(kind => IMPORT_TYPE_BY_KIND.get(kind)?.label).filter(Boolean))].slice(0, 4);
  if (names.length) liveNote(`It needs ${names.join(', ').toLowerCase()}.`, 'work');
}
export function showImported(value, { lesson = false, notes } = {}) {
  if (!isLive()) return;
  try { const draft = importView({ lesson })(value, null); if (notes) liveChangeTo(draft, notes); else liveDraft(draft); } catch { /* the finished import shows it */ }
}

// ------------------------------------------------------------------ one line at the start of a job

/** Opens the view of a job that is one request: what it reads, then the writing itself. */
export function showJob(name, view, { read = [], writes = true } = {}) {
  if (!isLive()) return;
  liveStage('read');
  for (const note of read) if (note) liveNote(note, 'read');
  if (view) liveView(name, view);
  if (writes) liveStage('write');
}
/** What it changes, on the page before the first change. */
export function showStart(view) { if (isLive()) try { liveDraft(view({}, null)); } catch { /* drawn with the first change */ } }
