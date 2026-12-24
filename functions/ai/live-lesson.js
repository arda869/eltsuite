// What a teacher sees while a whole lesson is made: the outline as cards, the plan filling in under them,
// then the activities as learners will see them. Each part comes from the job's own reply.
import { isLive, liveDraft, liveNote, liveStage, liveView, liveChangeTo } from './live.js';
import { readingNotes } from './live-notes.js';
import { paragraphs, tasksView } from './live-views.js';

const text = value => typeof value === 'string' ? value.trim() : '';
const minutesOf = stage => Number.isInteger(stage.minutes) && stage.minutes > 0 ? `${stage.minutes} ${stage.minutes === 1 ? 'minute' : 'minutes'}` : '';
const card = (stage, lines) => {
  const words = lines.map(text).filter(Boolean).join('\n');
  return { title: text(stage.title), meta: [minutesOf(stage), text(stage.interaction)].filter(Boolean).join(' · ').slice(0, 80), ...(words ? { content: paragraphs(words) } : {}) };
};
export const outlineView = value => {
  const stages = (Array.isArray(value?.stages) ? value.stages : []).filter(stage => text(stage?.title));
  return text(value?.title) ? { title: text(value.title), look: 'cards', parts: stages.map(stage => card(stage, [stage.aim, stage.learnerAction])) } : null;
};
/** The plan, under the headings the teacher has approved. */
export const planView = approved => value => {
  const own = value?.stages ?? {}, at = i => (Array.isArray(own) ? own[i] : own[`stage_${i + 1}`]) ?? {};
  return { title: text(value?.title) || text(approved.title), look: 'cards', parts: approved.stages.map((stage, i) => {
    const now = at(i), written = Object.keys(now).length > 0;
    return card({ ...stage, ...(text(now.title) ? now : {}) }, written ? [now.learnerAction, now.procedures, now.instructions && `“${text(now.instructions)}”`] : []);
  }) };
};
/** The activities, as learners will see them. A reply being written is grouped by stage; a finished one is a list. */
export const activitiesView = () => {
  const view = tasksView({ lesson: true });
  return (value, open) => {
    if (Array.isArray(value?.tasks)) return view(value, open);
    const slots = Object.entries(value?.tasks ?? {}), tasks = slots.flatMap(([, list]) => Array.isArray(list) ? list : []);
    let path = open;
    if (open?.[0] === 'tasks') {
      const slot = slots.findIndex(([name]) => name === open[1]);
      const before = slots.slice(0, Math.max(0, slot)).reduce((n, [, list]) => n + (Array.isArray(list) ? list.length : 0), 0);
      path = Number.isInteger(open[2]) ? ['tasks', before + open[2], ...open.slice(3)] : null;
    }
    return view({ ...value, tasks }, path);
  };
};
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
