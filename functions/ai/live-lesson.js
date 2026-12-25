// Opens the live page of a whole lesson. What it shows is in live-lesson-views.js.
import { isLive, liveDraft, liveNote, liveStage, liveView, liveChangeTo } from './live.js';
import { readingNotes } from './live-notes.js';
import { activitiesView, outlineView, planView, text } from './live-lesson-views.js';
export { activitiesView, outlineView, planView };

const viewFor = (action, approved) => action === 'outline' ? outlineView : action === 'plan' ? planView(approved) : activitiesView();
const quoted = titles => titles.filter(title => title && title.length <= 50).slice(0, 2).map(title => `“${title}”`).join(' and ');

export function showLessonWork({ action, approved, current = null, level = '', evidence = null }) {
  if (!isLive()) return;
  liveStage('read');
  for (const line of readingNotes({ level })) liveNote(line, 'read');
  const recent = quoted((evidence?.recent ?? []).map(item => text(item.title)));
  if (recent) liveNote(`Your class recently did ${recent}, so I’m building on that.`, 'read');
  if (current) liveDraft(viewFor(action, action === 'plan' ? current : approved)(current, null));
  else if (action === 'plan') liveDraft(planView(approved)({}, null));
  liveView(action, viewFor(action, approved));
}
export function showSources(sources) {
  const titles = quoted((sources ?? []).map(source => text(source.title)));
  if (titles) liveNote(`Using real facts from ${titles}.`, 'read');
}
/** A real change to the draft: a revision the teacher asked for, or a repair after the check. */
export function showLessonChange({ action, approved, value, notes }) {
  if (!isLive()) return;
  try { liveChangeTo(viewFor(action, action === 'plan' && !approved ? value : approved)(value, null), notes); } catch { /* the finished draft shows it */ }
}
