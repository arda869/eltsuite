import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import type { JSONContent } from '@tiptap/react';
import type { HubActivity, HubCollection } from './catalog';
import { ResourceCopy } from './ResourceCopy';
import { ResourcePrint } from './ResourcePrint';
import { ResourceWorksheetHeader } from './ResourceWorksheetHeader';
import { ResourceAdapt } from './ResourceAdapt';
import { LearnerTaskCard } from './ResourceLivePreview';
import { useAiPilot } from '../ai/pilot';
import { RichContent } from './RichContent';
import { generatedAnswerLinesForSection } from './hubAnswerKey';
import { recordResourceMetric } from './usageMetrics';
import { FitMark } from './ClassFitPanel';
import { canAdaptActivity } from './hubAdapt';
import { fitLine, type FitClass } from './classFit';
import { allPages, type PagePictures } from './hubPages';
import { useTeachLive } from './hubTeachLive';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { Select } from '../components/Select';
import type { Density } from '../lib/worksheet';
import type { Response, Responses } from '../lib/questions';
import { LevelChip } from './LevelChip';
import './resourceDetail.css';
import './hubPreview.css';

// The Preview window: a large window over the Hub, so you stay where you were (Esc or the cross closes
// it). On the left the activity's own printed pages side by side (Learner pages, Teacher's notes,
// Answers; Cozy or Dense; zoom), or the tasks as a learner sees them on screen. On the right, what it
// is, whether it suits your class, and everything you can do with it.

type View = 'learner' | 'notes' | 'answers';
type Zoom = 'width' | 'page' | '50' | '75' | '100';
const paperContent = (node: JSONContent): JSONContent => ({ ...node,
  ...(node.type === 'subTask' ? { attrs: { ...node.attrs, instr: node.attrs?.instr?.trim() || node.attrs?.paperInstr || '' } } : {}),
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
    { label: 'Before class', lines: materialsText(activity.prep) ? [materialsText(activity.prep)] : [] },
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

export const grouping = (interaction: string) => interaction.split(/\s*[,;·]\s*/)[0] || interaction;
/** Screen and Paper, or only one of them, from how the activity is taught. */
export const mediumOf = (activity: Pick<HubActivity, 'mode'>): 'Screen and Paper' | 'Paper' | 'Screen' => activity.mode === 'Face-to-face only' ? 'Paper' : activity.mode === 'Online only' ? 'Screen' : 'Screen and Paper';
const two = (n: number) => String(n).padStart(2, '0');
const PAGE_RATIO = 297 / 210;
const PAGE_PX = 794; // an A4 page at 100%

/** The activity's facts in one row: level, time, grouping, Screen and Paper. */
export function HubFacts({ activity }: { activity: HubActivity }) {
  return <p className="hb-meta">
    <LevelChip level={activity.level} />
    {activity.minutes > 0 && <span><UiIcon name="timer" size={15} />{activity.minutes} min</span>}
    {activity.interaction && <span><UiIcon name="groups" size={15} />{grouping(activity.interaction)}</span>}
    <span><UiIcon name="page" size={15} />{mediumOf(activity)}</span>
  </p>;
}

/** The learner pages, side by side, at the chosen zoom. */
function Pages({ activity, collection, density, zoom, onCount }: { activity: HubActivity; collection?: HubCollection; density: Density; zoom: Zoom; onCount: (count: number) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [pictures, setPictures] = useState<PagePictures | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 900, h: 700 });
  useEffect(() => {
    let live = true;
    setPictures(undefined); setFailed(false);
    allPages(activity, collection, density).then(found => { if (live) { setPictures(found); onCount(found?.count ?? 0); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [activity.id, activity.publishedAt, density]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // Fit width: two pages fill the width. Fit page: a whole page fits the height. Or a share of A4 at 100%.
  const width = zoom === 'width' ? Math.max(160, (size.w - 48 - 24) / 2) : zoom === 'page' ? Math.max(160, (size.h - 48 - 28) / PAGE_RATIO) : PAGE_PX * Number(zoom) / 100;
  return <div ref={stage} className="hb-pv-stage" tabIndex={0} aria-label="The learner pages, as they print">
    {failed ? <p className="hb-muted hb-pv-msg" role="alert">We couldn’t draw the pages just now. Try again, or use Download PDF.</p>
      : pictures === undefined ? <div className="hb-pv-pages" role="status" aria-label="Drawing the pages…">{[0, 1].map(n => <figure key={n} style={{ width }}><span className="hb-pv-page is-loading" style={{ height: width * PAGE_RATIO }} /></figure>)}</div>
      : !pictures ? <p className="hb-muted hb-pv-msg">This activity has no learner pages yet.</p>
      : <div className="hb-pv-pages">{pictures.pages.map((src, index) => <figure key={index} style={{ width }}><img className="hb-pv-page" src={src} alt={`Page ${index + 1} of ${pictures.count}`} /><figcaption>{index + 1}</figcaption></figure>)}</div>}
  </div>;
}

export function ResourceDetail({ activity, collection, position, of, previous, next, onOpen, onClose, openAdd = false, onAddOpened, saved = false, onSaveChange, preferredClassId, addClassId, classes = [], pickedClassId }: {
  activity: HubActivity; collection?: HubCollection; position?: number; of?: number; previous?: HubActivity; next?: HubActivity; onOpen: (id: string) => void; onClose: () => void;
  openAdd?: boolean; onAddOpened?: () => void; saved?: boolean; onSaveChange?: () => void; preferredClassId?: string; addClassId?: string; classes?: FitClass[]; pickedClassId?: string;
}) {
  const navigate = useNavigate();
  const [screen, setScreen] = useState<'paper' | 'learner'>('paper');
  const [view, setView] = useState<View>('learner');
  const [density, setDensity] = useState<Density>('cozy');
  const [zoom, setZoom] = useState<Zoom>('width');
  const [pageCount, setPageCount] = useState(0);
  const [dialog, setDialog] = useState<'print' | 'copy' | 'adapt' | null>(null);
  const [responses, setResponses] = useState<Responses>({});
  const live = useTeachLive();
  const aiEnabled = useAiPilot();
  // Every activity Adapt for my class can handle (tracker 3.07).
  const canAdapt = aiEnabled && canAdaptActivity(activity);
  const docs = useMemo(() => previewDocs(activity), [activity]);
  const notes = useMemo(() => teacherNotes(activity), [activity]);
  const fit = fitLine(activity, classes, pickedClassId);
  const learnerSections = (activity.editorSections ?? []).filter(section => section.audience === 'learner');
  // Lessons taught live from the Hub before Teach live made a copy in My Files keep their history here.
  const historyId = activity.kind === 'lesson' && activity.id.startsWith('lesson-') ? activity.id.slice('lesson-'.length) : '';
  const visit = useRef({ activityId: '', requestId: '' });
  const closeButton = useRef<HTMLButtonElement>(null);
  const windowRef = useRef<HTMLElement>(null);
  useEffect(() => { setView('learner'); setDialog(null); setResponses({}); setPageCount(0); }, [activity.id]);
  useEffect(() => {
    if (visit.current.activityId !== activity.id) visit.current = { activityId: activity.id, requestId: crypto.randomUUID() };
    recordResourceMetric(activity.id, 'view', visit.current.requestId);
  }, [activity.id]);
  // “Add to a class” from elsewhere opens the same window here.
  useEffect(() => { if (openAdd) { setDialog('copy'); onAddOpened?.(); } }, [openAdd]); // eslint-disable-line react-hooks/exhaustive-deps
  // The window keeps the keyboard: Esc closes it (unless one of its own windows or menus is open), Tab stays inside.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => { if (before?.isConnected) before.focus(); };
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (dialog || document.querySelector('.sel-list, [role="menu"]')) return;
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab' || !windowRef.current) return;
      const focusable = [...windowRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])')].filter(item => item.getClientRects().length);
      const first = focusable[0], last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [dialog, onClose]);
  const views: [View, string][] = [['learner', 'Learner pages'], ...(docs.notes ? [['notes', 'Teacher’s notes'] as [View, string]] : []), ...(docs.answers ? [['answers', 'Answers'] as [View, string]] : [])];
  const shown = view === 'notes' ? docs.notes : view === 'answers' ? docs.answers : null;
  const onAnswer = (id: string, value: Response) => setResponses(current => ({ ...current, [id]: value }));
  const versionPosition = (index: number) => { const section = learnerSections[index]; return section.versionGroup ? learnerSections.filter(item => item.versionGroup === section.versionGroup).indexOf(section) : 0; };
  const kicker = [collection?.title, position && of ? `Activity ${two(position)} of ${two(of)}` : ''].filter(Boolean).join(' · ');

  return createPortal(<div className="hb-pv-dim" onMouseDown={event => { if (event.target === event.currentTarget && !dialog) onClose(); }}>
    <section ref={windowRef} className="hb-pv rh-app-shell" role="dialog" aria-modal="true" aria-labelledby="hb-pv-title">
      <header className="hb-pv-head">
        <div className="hb-pv-title">{kicker && <span className="hb-kicker">{kicker}</span>}<h2 id="hb-pv-title">{activity.title}</h2></div>
        <div className="hb-seg" role="radiogroup" aria-label="Show it">
          <button type="button" role="radio" aria-checked={screen === 'paper'} className={screen === 'paper' ? 'on' : ''} onClick={() => setScreen('paper')}>Paper</button>
          <button type="button" role="radio" aria-checked={screen === 'learner'} className={screen === 'learner' ? 'on' : ''} onClick={() => setScreen('learner')}>As a learner</button>
        </div>
        <button ref={closeButton} type="button" className="hb-icon-btn" aria-label="Close" data-tip="Close (Esc)" onClick={onClose}><UiIcon name="close" size={18} /></button>
      </header>
      <div className="hb-pv-body">
        {screen === 'paper' ? <section className="hb-pv-left" aria-label="The activity, as it prints">
          <div className="hb-pv-tools">
            <div className="hb-views" role="tablist" aria-label="Pages">{views.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'on' : ''} onClick={() => setView(key)}>{label}</button>)}</div>
            <span className="hb-grow" />
            {view === 'learner' && <>
              <div className="hb-seg sm" role="radiogroup" aria-label="Density">
                <button type="button" role="radio" aria-checked={density === 'cozy'} className={density === 'cozy' ? 'on' : ''} onClick={() => setDensity('cozy')}>Cozy</button>
                <button type="button" role="radio" aria-checked={density === 'dense'} className={density === 'dense' ? 'on' : ''} onClick={() => setDensity('dense')}>Dense</button>
              </div>
              <Select className="hb-filter sm" label="Zoom" value={zoom} onChange={setZoom} options={[{ v: 'width', label: 'Fit width' }, { v: 'page', label: 'Fit page' }, { v: '50', label: '50%' }, { v: '75', label: '75%' }, { v: '100', label: '100%' }]} />
            </>}
          </div>
          {view === 'learner'
            ? (learnerSections.length ? <Pages activity={activity} collection={collection} density={density} zoom={zoom} onCount={setPageCount} /> : <p className="hb-muted hb-pv-msg">This activity has no learner page yet.</p>)
            : <div className="hb-pv-stage is-sheet">{shown && <article className="rh-rich-sheet hb-teacher-sheet">{collection && <ResourceWorksheetHeader title={activity.title} level={activity.level} collection={collection} />}<header><h2>{view === 'notes' ? 'Teacher’s notes' : 'Answers'}</h2></header><RichContent content={paperContent(shown)} /></article>}</div>}
          <p className="hb-pv-foot">{[pageCount ? (pageCount === 1 ? '1 page' : `${pageCount} pages`) : '', 'A4', docs.answers ? 'With an answer key' : 'No answer key'].filter(Boolean).join(' · ')}</p>
        </section> : <section className="hb-pv-left is-learner" aria-label="As a learner">
          <div className="hb-pv-tools"><p className="hb-muted">Try it as your learners will on screen. Your answers here aren’t saved.</p></div>
          <div className="hb-pv-stage is-screen rhe-class-preview">{learnerSections.length ? learnerSections.map((section, index) => <LearnerTaskCard key={section.id} title={activity.title} section={section} responses={responses} onAnswer={onAnswer} versionPosition={versionPosition(index)} />) : <p className="hb-muted hb-pv-msg">This activity has no learner tasks yet.</p>}</div>
        </section>}
        <aside className="hb-act-side hb-pv-side">
          {(activity.description || activity.summary) && <p className="hb-pv-lead">{activity.description || activity.summary}</p>}
          <HubFacts activity={activity} />
          {activity.focus && <p className="hb-act-lang">Language: {activity.focus}</p>}
          {fit && <p className={`hb-act-fit ${fit.tone}`}><FitMark tone={fit.tone} /><span>{fit.text}{fit.unchecked && <small> · Suitability not checked yet</small>}</span></p>}
          <div className="hb-act-buttons">
            <button type="button" className="hb-btn primary wide" onClick={() => setDialog('copy')}><UiIcon name="plus" size={16} />Add to a class</button>
            <div className="hb-act-row">
              <button type="button" className="hb-btn" disabled={!!live.busyId || !learnerSections.length} onClick={() => void live.start(activity)}><UiIcon name="sync" size={16} />{live.busyId === activity.id ? 'Copying…' : 'Teach live'}</button>
              <button type="button" className="hb-btn" onClick={() => setDialog('print')}><UiIcon name="download" size={16} />Download PDF</button>
            </div>
            <div className="hb-act-row">
              {canAdapt && <button type="button" className="hb-btn" onClick={() => setDialog('adapt')}><UiIcon name="ai" size={15} />Adapt for my class</button>}
              {onSaveChange && <button type="button" className={'hb-btn hb-save' + (saved ? ' on' : '')} aria-pressed={saved} onClick={() => { if (!saved) recordResourceMetric(activity.id, 'save'); onSaveChange(); }}><UiIcon name="bookmark" size={16} />{saved ? 'Saved' : 'Save'}</button>}
            </div>
            <p className="hb-pv-note">Teach live copies it to your files, so you can teach it again or change it.{historyId && <> <button type="button" className="hb-link" onClick={() => navigate(`/resource-hub/lesson/${encodeURIComponent(historyId)}/history`)}>Teaching history</button></>}</p>
            {live.error?.id === activity.id && <p role="alert" className="rll-error">{live.error.text}</p>}
          </div>
          {notes.length > 0 && <section className="hb-notes" aria-labelledby="hb-notes-title"><h2 id="hb-notes-title">Teacher’s notes</h2><dl>{notes.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.label === 'Steps' && row.lines.length > 1 ? <ol>{row.lines.map((line, index) => <li key={index}>{line}</li>)}</ol> : row.lines.map((line, index) => <p key={index}>{line}</p>)}</dd></div>)}</dl></section>}
          {(previous || next) && <nav className="hb-act-nav" aria-label="In this collection">
            {previous ? <button type="button" onClick={() => onOpen(previous.id)}><small><Chevron side size={11} className="hb-prev-chevron" />Previous</small><b>{position ? `${two(position - 1)} ` : ''}{previous.title}</b></button> : <span />}
            {next ? <button type="button" className="next" onClick={() => onOpen(next.id)}><small>Next<Chevron side size={11} /></small><b>{position ? `${two(position + 1)} ` : ''}{next.title}</b></button> : <span />}
          </nav>}
        </aside>
      </div>
    </section>
    {dialog === 'print' && <ResourcePrint activity={activity} collection={collection} onClose={() => setDialog(null)} />}
    {dialog === 'copy' && <ResourceCopy activity={activity} preferredClassId={addClassId ?? preferredClassId} onClose={() => setDialog(null)} />}
    {dialog === 'adapt' && <ResourceAdapt activity={activity} preferredClassId={preferredClassId} onClose={() => setDialog(null)} />}
  </div>, document.body);
}
