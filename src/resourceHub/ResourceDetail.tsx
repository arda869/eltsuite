import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { JSONContent } from '@tiptap/react';
import type { HubActivity, HubCollection } from './catalog';
import { ResourceCopy } from './ResourceCopy';
import { ResourcePrint } from './ResourcePrint';
import { ResourceWorksheetHeader } from './ResourceWorksheetHeader';
import { HubSheet } from './HubSheet';
import { ResourceAdapt } from './ResourceAdapt';
import { useAiPilot } from '../ai/pilot';
import { RichContent } from './RichContent';
import { generatedAnswerLinesForSection } from './hubAnswerKey';
import { recordResourceMetric } from './usageMetrics';
import { lessonLiveApi } from './lessonLiveApi';
import { FitMark } from './ClassFitPanel';
import { canAdaptActivity } from './hubAdapt';
import { fitLine, type FitClass } from './classFit';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { LevelChip } from './LevelChip';
import './resourceDetail.css';

type View = 'learner' | 'notes' | 'answers';
const hasCommunicativeActivity = (node?: JSONContent | null): boolean => !!node && (node.type === 'communicativeActivity' || !!node.content?.some(hasCommunicativeActivity));
const paperContent = (node: JSONContent): JSONContent => ({ ...node,
  ...(node.type === 'subTask' ? { attrs: { ...node.attrs, instr: node.attrs?.paperInstr?.trim() || node.attrs?.instr || '' } } : {}),
  ...(node.content ? { content: node.content.map(paperContent) } : {}),
});
const textLine = (text: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const heading = (text: string): JSONContent => ({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text }] });
const inline = (node: JSONContent): string => [node.text ?? '', ...(node.content ?? []).map(inline)].join('');
/** Each paragraph of a piece of rich text, as plain lines. */
const linesOf = (node: JSONContent | undefined): string[] => {
  const out: string[] = [];
  const visit = (item: JSONContent) => {
    if (['paragraph', 'heading', 'listItem'].includes(item.type ?? '')) { const text = inline(item).trim(); if (text) out.push(text); return; }
    for (const child of item.content ?? []) visit(child);
  };
  if (node) visit(node);
  return out;
};
const materialsText = (prep: string) => prep === 'No prep' ? 'Nothing to prepare.' : prep === 'Print and cut' ? 'Print the pages and cut them up.' : prep === 'Print' ? 'Print the pages.' : '';
const WATCH = /^watch (?:out )?for\b[:\s–-]*/i;

/** The teacher's notes of a published activity, in one fixed order, from what its editor wrote. Nothing is added. */
export function teacherNotes(activity: HubActivity): { label: string; lines: string[] }[] {
  const sections = activity.editorSections ?? [];
  const lines = sections.filter(section => section.audience === 'teacher' && section.kind !== 'answer-key').flatMap(section => [
    ...(section.instructions.trim() ? [section.instructions.trim()] : []),
    ...linesOf({ ...section.content, content: (section.content.content ?? []).filter(node => node.attrs?.hubGeneratedAnswer !== true) }),
  ]);
  const watch = lines.filter(line => WATCH.test(line)).map(line => line.replace(WATCH, '')).filter(Boolean);
  const steps = [...(activity.leadIn ? [`Lead in: ${activity.leadIn}`] : []), ...lines.filter(line => !WATCH.test(line))];
  return [
    { label: 'Aim', lines: activity.aim ? [activity.aim] : [] },
    { label: 'Prepare', lines: materialsText(activity.prep) ? [materialsText(activity.prep)] : [] },
    { label: 'Steps', lines: steps },
    { label: 'Watch for', lines: watch },
  ].filter(row => row.lines.length);
}

/** The Teacher's notes and Answers pages of the preview, as they print with the activity. */
function previewDocs(activity: HubActivity): { notes: JSONContent | null; answers: JSONContent | null } {
  const sections = activity.editorSections ?? [];
  const notes: JSONContent[] = [];
  if (activity.description) notes.push(textLine(activity.description));
  if (activity.leadIn) notes.push(heading('Lead in'), textLine(activity.leadIn));
  for (const section of sections.filter(item => item.audience === 'teacher' && item.kind !== 'answer-key')) {
    notes.push(heading(section.title));
    if (section.instructions.trim()) notes.push(textLine(section.instructions.trim()));
    notes.push(...(section.content.content ?? []).filter(node => node.attrs?.hubGeneratedAnswer !== true));
  }
  const answers: JSONContent[] = [];
  for (const section of sections.filter(item => item.audience === 'learner')) {
    const lines = generatedAnswerLinesForSection(section);
    if (!lines.length) continue;
    answers.push(heading(section.versionLabel ? `${section.title} · ${section.versionLabel}` : section.title), ...lines.map(textLine));
  }
  for (const section of sections.filter(item => item.kind === 'answer-key')) {
    const manual = (section.content.content ?? []).filter(node => node.attrs?.hubGeneratedAnswer !== true);
    if (!manual.length && !section.instructions.trim()) continue;
    answers.push(heading(section.title), ...(section.instructions.trim() ? [textLine(section.instructions.trim())] : []), ...manual);
  }
  return { notes: notes.length ? { type: 'doc', content: notes } : null, answers: answers.length ? { type: 'doc', content: answers } : null };
}

const grouping = (interaction: string) => interaction.split(/\s*[,;·]\s*/)[0] || interaction;
const two = (n: number) => String(n).padStart(2, '0');

export function ResourceDetail({ activity, collection, position, of, previous, next, onOpen, openAdd = false, onAddOpened, saved = false, onSaveChange, preferredClassId, classes = [], pickedClassId }: {
  activity: HubActivity; collection?: HubCollection; position?: number; of?: number; previous?: HubActivity; next?: HubActivity; onOpen: (id: string) => void;
  openAdd?: boolean; onAddOpened?: () => void; saved?: boolean; onSaveChange?: () => void; preferredClassId?: string; classes?: FitClass[]; pickedClassId?: string;
}) {
  const navigate = useNavigate();
  const [view, setView] = useState<View>('learner');
  const [dialog, setDialog] = useState<'print' | 'copy' | 'adapt' | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');
  const aiEnabled = useAiPilot();
  // Every activity Adapt for my class can handle (tracker 3.07).
  const canAdapt = aiEnabled && canAdaptActivity(activity);
  const docs = useMemo(() => previewDocs(activity), [activity]);
  const notes = useMemo(() => teacherNotes(activity), [activity]);
  const fit = fitLine(activity, classes, pickedClassId);
  const learnerSections = (activity.editorSections ?? []).filter(section => section.audience === 'learner');
  // A standalone lesson can be taught live from here, unless it holds a communicative activity.
  const standaloneLessonId = activity.kind === 'lesson' && activity.id.startsWith('lesson-') && !preferredClassId ? activity.id.slice('lesson-'.length) : '';
  const liveHasCommunicativeActivity = learnerSections.some(section => hasCommunicativeActivity(section.content) || hasCommunicativeActivity(section.instrDoc));
  const visit = useRef({ activityId: '', requestId: '' });
  useEffect(() => { setView('learner'); setDialog(null); }, [activity.id]);
  useEffect(() => {
    if (visit.current.activityId !== activity.id) visit.current = { activityId: activity.id, requestId: crypto.randomUUID() };
    recordResourceMetric(activity.id, 'view', visit.current.requestId);
  }, [activity.id]);
  // “Add to a class” from Pick of the week opens the same window here.
  useEffect(() => { if (openAdd) { setDialog('copy'); onAddOpened?.(); } }, [openAdd]); // eslint-disable-line react-hooks/exhaustive-deps
  const startLive = async () => {
    if (!standaloneLessonId || liveBusy) return;
    setLiveBusy(true); setLiveError('');
    try { const result = await lessonLiveApi<{ runId: string; code: string }>('start', { resourceId: standaloneLessonId }); recordResourceMetric(activity.id, 'live'); navigate(`/resource-hub/lesson/live/${encodeURIComponent(result.runId)}`); }
    catch (cause) { setLiveError((cause as Error).message); setLiveBusy(false); }
  };
  const views: [View, string][] = [['learner', 'Learner page'], ...(docs.notes ? [['notes', 'Teacher’s notes'] as [View, string]] : []), ...(docs.answers ? [['answers', 'Answers'] as [View, string]] : [])];
  const shown = view === 'notes' ? docs.notes : view === 'answers' ? docs.answers : null;

  return <div className="hb-act">
    <section className="hb-act-preview" aria-label="The activity, as it prints">
      {views.length > 1 && <div className="hb-views" role="tablist" aria-label="Show">{views.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'on' : ''} onClick={() => setView(key)}>{label}</button>)}</div>}
      <div className="hb-act-paper">
        {view === 'learner' ? (learnerSections.length ? <HubSheet title={activity.title} level={activity.level} lessonStyle={activity.lessonStyle} sections={activity.editorSections ?? []} collection={collection} zoom="width" /> : <p className="hb-muted">This activity has no learner page yet.</p>)
          : shown && <article className="rh-rich-sheet hb-teacher-sheet">{collection && <ResourceWorksheetHeader title={activity.title} level={activity.level} collection={collection} />}<header><h2>{view === 'notes' ? 'Teacher’s notes' : 'Answers'}</h2></header><RichContent content={paperContent(shown)} /></article>}
      </div>
    </section>
    <aside className="hb-act-side">
      {position && of ? <p className="hb-act-count">Activity {two(position)} of {of}{collection ? ` · ${collection.title}` : ''}</p> : null}
      <h1>{activity.title}</h1>
      {activity.summary && <p className="hb-act-do">{activity.summary}</p>}
      <p className="hb-meta hb-act-meta"><LevelChip level={activity.level} />{activity.minutes > 0 && <span><UiIcon name="timer" size={15} />{activity.minutes} min</span>}{activity.interaction && <span><UiIcon name="groups" size={15} />{grouping(activity.interaction)}</span>}</p>
      {activity.focus && <p className="hb-act-lang">Language: {activity.focus}</p>}
      {fit && <p className={`hb-act-fit ${fit.tone}`}><FitMark tone={fit.tone} /><span>{fit.text}{fit.unchecked && <small> · Suitability not checked yet</small>}</span></p>}
      <div className="hb-act-buttons">
        <button type="button" className="hb-btn primary wide" onClick={() => setDialog('copy')}><UiIcon name="plus" size={16} />Add to a class</button>
        <div className="hb-act-row">
          <button type="button" className="hb-btn" onClick={() => setDialog('print')}><UiIcon name="download" size={16} />Download PDF</button>
          {canAdapt && <button type="button" className="hb-btn" onClick={() => setDialog('adapt')}><UiIcon name="ai" size={15} />Adapt for my class</button>}
          {onSaveChange && <button type="button" className={'hb-btn hb-save' + (saved ? ' on' : '')} aria-pressed={saved} onClick={() => { if (!saved) recordResourceMetric(activity.id, 'save'); onSaveChange(); }}><UiIcon name="bookmark" size={16} />{saved ? 'Saved' : 'Save'}</button>}
        </div>
        {standaloneLessonId && <div className="hb-act-live">
          <button type="button" className="hb-link" disabled={liveBusy || liveHasCommunicativeActivity} onClick={() => void startLive()}>{liveBusy ? 'Starting…' : 'Teach it live'}</button>
          <button type="button" className="hb-link" onClick={() => navigate(`/resource-hub/lesson/${encodeURIComponent(standaloneLessonId)}/history`)}>Teaching history</button>
          {liveHasCommunicativeActivity && <p className="hb-muted">Teach communicative activities live from a Class lesson.</p>}
          {liveError && <p role="alert" className="rll-error">{liveError}</p>}
        </div>}
      </div>
      {notes.length > 0 && <section className="hb-notes" aria-labelledby="hb-notes-title"><h2 id="hb-notes-title">Teacher’s notes</h2><dl>{notes.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.label === 'Steps' && row.lines.length > 1 ? <ol>{row.lines.map((line, index) => <li key={index}>{line}</li>)}</ol> : row.lines.map((line, index) => <p key={index}>{line}</p>)}</dd></div>)}</dl></section>}
      {(previous || next) && <nav className="hb-act-nav" aria-label="In this collection">
        {previous ? <button type="button" onClick={() => onOpen(previous.id)}><small><Chevron side size={11} className="hb-prev-chevron" />Previous</small><b>{position ? `${two(position - 1)} ` : ''}{previous.title}</b></button> : <span />}
        {next ? <button type="button" className="next" onClick={() => onOpen(next.id)}><small>Next<Chevron side size={11} /></small><b>{position ? `${two(position + 1)} ` : ''}{next.title}</b></button> : <span />}
      </nav>}
    </aside>
    {dialog === 'print' && <ResourcePrint activity={activity} collection={collection} onClose={() => setDialog(null)} />}
    {dialog === 'copy' && <ResourceCopy activity={activity} preferredClassId={preferredClassId} onClose={() => setDialog(null)} />}
    {dialog === 'adapt' && <ResourceAdapt activity={activity} preferredClassId={preferredClassId} onClose={() => setDialog(null)} />}
  </div>;
}
