import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Select } from '../components/Select';
import type { HubActivity, HubCollection } from './catalog';
import { collectionFor } from './catalog';
import { ResourceCopy } from './ResourceCopy';
import { ResourcePrint } from './ResourcePrint';
import { ResourceWorksheetHeader } from './ResourceWorksheetHeader';
import { HubSheet } from './HubSheet';
import { ResourceAdapt } from './ResourceAdapt';
import { useAiPilot } from '../ai/pilot';
import { RichContent } from './RichContent';
import { InstrView } from '../editor/InstrEditor';
import { generatedAnswerLinesForSection } from './hubAnswerKey';
import type { JSONContent } from '@tiptap/react';
import './resourceDetail.css';
import { recordResourceMetric } from './usageMetrics';
import { useNavigate } from 'react-router-dom';
import { lessonLiveApi } from './lessonLiveApi';
import { ClassFitPanel } from './ClassFitPanel';
import { canAdaptActivity } from './hubAdapt';
import type { FitClass } from './classFit';

type Zoom = 'fit' | 'width' | '100';
type PreviewEntry = { id: string; title: string; audience: 'learner' | 'teacher'; image?: string; instructions?: string; instrDoc?: JSONContent | null; content?: JSONContent; versionLabel?: string };
// The worksheet at a glance: what learners do, then the same six labelled badges on every resource,
// so a teacher can tell in a moment whether it fits the class.
const GLANCE_ICONS: Record<string, string> = {
  level: 'M5 19v-4M10 19v-8M15 19v-11M20 19V5',
  time: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  focus: 'M4 18 8.5 6h1L14 18M5.6 14h6.8M16 12.5c.6-.9 1.5-1.4 2.6-1.4 1.6 0 2.4 1 2.4 2.6V18M21 15.2c-3.1-.2-5.2.4-5.2 1.6 0 .9.7 1.4 1.7 1.4 1.8 0 3.5-1.2 3.5-3',
  setup: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19a5.5 5.5 0 0 1 11 0M16 11a2.5 2.5 0 1 0 0-5M17.5 14.2A4.8 4.8 0 0 1 21 19',
  materials: 'M7 9V4h10v5M7 17H5.5A1.5 1.5 0 0 1 4 15.5v-5A1.5 1.5 0 0 1 5.5 9h13a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17M7 14h10v6H7z',
  mode: 'M4 5.5h16v10H4zM9 19.5h6M12 15.5v4',
};
const materialsText = (prep: string) => prep === 'No prep' ? 'Nothing to prepare' : prep === 'Print and cut' ? 'Print and cut up' : prep === 'Print' ? 'Print the pages' : prep || '—';
const modeText = (mode: string) => mode === 'Face-to-face only' ? 'In the classroom' : mode === 'Online only' ? 'Online' : mode ? 'In class or online' : '—';
export function ResourceGlance({ activity }: { activity: HubActivity }) {
  const items: [string, string, string][] = [
    ['level', 'Level', activity.level || '—'],
    ['time', 'Time', activity.minutes ? `${activity.minutes} min` : '—'],
    ['focus', 'Language focus', activity.focus || '—'],
    ['setup', 'Set-up', activity.interaction || '—'],
    ['materials', 'Materials', materialsText(activity.prep)],
    ['mode', 'Works', modeText(activity.mode)],
  ];
  return <section className="rh-glance" aria-label="At a glance">
    {activity.summary && <p className="rh-glance-do"><small>What learners do</small>{activity.summary}</p>}
    <ul className="rh-glance-badges">{items.map(([k, label, value]) => <li key={k} className={'g-' + k}>
      <span className="rh-glance-ic" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={GLANCE_ICONS[k]} /></svg></span>
      <span className="rh-glance-t"><small>{label}</small><b title={value}>{value}</b></span>
    </li>)}</ul>
    {activity.description && <p className="rh-glance-do"><small>About the activity</small>{activity.description}</p>}
    {activity.leadIn && <p className="rh-glance-do"><small>Lead in</small>{activity.leadIn}</p>}
  </section>;
}

const hasCommunicativeActivity = (node?: JSONContent | null): boolean => !!node && (node.type === 'communicativeActivity' || !!node.content?.some(hasCommunicativeActivity));
const paperContent = (node: JSONContent): JSONContent => ({ ...node,
  ...(node.type === 'subTask' ? { attrs: { ...node.attrs, instr: node.attrs?.paperInstr?.trim() || node.attrs?.instr || '' } } : {}),
  ...(node.content ? { content: node.content.map(paperContent) } : {}),
});
const textLine = (text: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const heading = (text: string): JSONContent => ({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text }] });
const editorPreviewPages = (activity: HubActivity): PreviewEntry[] => {
  const sections = activity.editorSections ?? [];
  const learners = sections.filter(section => section.audience === 'learner');
  const teacher = sections.filter(section => section.audience === 'teacher');
  const guide: JSONContent[] = [];
  for (const section of teacher.filter(item => item.kind === 'notes')) {
    guide.push(heading(section.title));
    if (section.instructions.trim()) guide.push(textLine(section.instructions.trim()));
    guide.push(...(section.content.content ?? []));
  }
  for (const section of learners) {
    const answers = generatedAnswerLinesForSection(section);
    if (!answers.length) continue;
    guide.push(heading(section.versionLabel ? `${section.title} · ${section.versionLabel}` : section.title));
    const instruction = section.printInstructions?.trim() || section.instructions.trim();
    if (instruction) guide.push(textLine(instruction));
    guide.push(...answers.map(textLine));
  }
  for (const section of teacher.filter(item => item.kind === 'answer-key')) {
    const manual = (section.content.content ?? []).filter(node => node.attrs?.hubGeneratedAnswer !== true);
    if (!manual.length && !section.instructions.trim()) continue;
    guide.push(heading(section.title));
    if (section.instructions.trim()) guide.push(textLine(section.instructions.trim()));
    guide.push(...manual);
  }
  return [
    ...learners.map(section => ({ id: section.id, title: section.title, audience: 'learner' as const, instructions: section.printInstructions?.trim() || section.instructions, instrDoc: section.printInstructions?.trim() || section.printInstrDoc ? section.printInstrDoc : section.instrDoc, content: section.content, versionLabel: section.versionLabel })),
    ...(guide.length ? [{ id: 'teacher-guide', title: 'Teacher notes', audience: 'teacher' as const, content: { type: 'doc', content: guide } }] : []),
  ];
};

export function ResourceDetail({ activity, collection: collectionOverride, onBack, saved = false, onSaveChange, preferredClassId, classes = [], pickedClassId }: { activity: HubActivity; collection?: HubCollection; onBack: () => void; saved?: boolean; onSaveChange?: () => void; preferredClassId?: string; classes?: FitClass[]; pickedClassId?: string }) {
  const navigate = useNavigate();
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');
  const standaloneLessonId = activity.kind === 'lesson' && activity.id.startsWith('lesson-') && !preferredClassId ? activity.id.slice('lesson-'.length) : '';
  const liveHasCommunicativeActivity = activity.editorSections?.some(section => section.audience === 'learner' && (hasCommunicativeActivity(section.content) || hasCommunicativeActivity(section.instrDoc))) ?? false;
  const startLive = async () => {
    if (!standaloneLessonId || liveBusy) return;
    setLiveBusy(true); setLiveError('');
    try { const result = await lessonLiveApi<{ runId: string; code: string }>('start', { resourceId: standaloneLessonId }); recordResourceMetric(activity.id, 'live'); navigate(`/resource-hub/lesson/live/${encodeURIComponent(result.runId)}`); }
    catch (cause) { setLiveError((cause as Error).message); setLiveBusy(false); }
  };
  const visit = useRef({ activityId: '', requestId: '' });
  const previewPages: PreviewEntry[] = useMemo(() => activity.editorSections?.length ? editorPreviewPages(activity) : activity.pages, [activity]);
  const learnerIndices = useMemo(() => previewPages.flatMap((page, index) => page.audience === 'learner' ? [index] : []), [previewPages]);
  const firstLearnerIndex = learnerIndices[0] ?? 0;
  const [pageIndex, setPageIndex] = useState(firstLearnerIndex);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const changeZoom = (next: Zoom) => {
    if (next === zoom) return;
    if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(() => setZoom(next)));
    } else setZoom(next);
  };
  const [dialog, setDialog] = useState<'print' | 'copy' | 'adapt' | null>(null);
  const aiEnabled = useAiPilot();
  // Every activity Adapt for my class can handle, not only the first kit (tracker 3.07).
  const canAdapt = aiEnabled && canAdaptActivity(activity);
  const collection = collectionOverride ?? collectionFor(activity.collectionId);
  const previewCount = previewPages.length;
  const ready = activity.status === 'ready' && previewCount > 0;
  const page = previewPages[Math.min(pageIndex, previewPages.length - 1)];
  const selectedLearnerPosition = learnerIndices.indexOf(pageIndex);
  const teacherPagesBefore = previewPages.map((item, index) => ({ item, index })).filter(({ item, index }) => item.audience === 'teacher' && index < firstLearnerIndex);
  const learnerPages = previewPages.map((item, index) => ({ item, index })).filter(({ item }) => item.audience === 'learner');
  const teacherPagesAfter = previewPages.map((item, index) => ({ item, index })).filter(({ item, index }) => item.audience === 'teacher' && index > firstLearnerIndex);
  useEffect(() => { setPageIndex(firstLearnerIndex); setZoom('fit'); }, [activity.id, firstLearnerIndex]);
  useEffect(() => {
    if (visit.current.activityId !== activity.id) visit.current = { activityId: activity.id, requestId: crypto.randomUUID() };
    recordResourceMetric(activity.id, 'view', visit.current.requestId);
  }, [activity.id]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (dialog || !ready || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'ArrowRight') setPageIndex(current => { const at = learnerIndices.indexOf(current); return at < 0 ? current : learnerIndices[Math.min(learnerIndices.length - 1, at + 1)]; });
      if (event.key === 'ArrowLeft') setPageIndex(current => { const at = learnerIndices.indexOf(current); return at < 0 ? current : learnerIndices[Math.max(0, at - 1)]; });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [learnerIndices, dialog, ready]);

  const pageChoice = ({ item, index }: { item: PreviewEntry; index: number }) => <button type="button" key={item.id} className={`rh-page-choice ${index === pageIndex ? 'selected' : ''} ${item.audience === 'teacher' ? 'teacher' : ''}`} onClick={() => setPageIndex(index)} aria-current={index === pageIndex ? 'page' : undefined}>
    {item.image ? <img src={item.image} alt="" /> : <span className="rh-section-icon" aria-hidden="true">≡</span>}<span><b>{item.title}</b><small>{item.versionLabel ? `${item.versionLabel} · ` : ''}Page {index + 1}</small></span>
  </button>;

  return <div className="rh-detail">
    
    <header className="rh-detail-header rh-detail-compact">
      <button type="button" className="rh-icon-button" onClick={onBack} aria-label={`Back to ${collection.title}`}>←</button>
      <div className="rh-detail-heading"><h1>{activity.title}</h1><p>{collection.title} · {activity.level} · {activity.minutes} min</p></div>
      <div className="rh-detail-tags"><span>{activity.interaction}</span><span>{activity.focus}</span></div>
      <span className="rh-ready-pill">{ready ? 'Ready to use' : 'Activity outline'}</span>
    </header>
    {!ready ? <section className="rh-outline-panel"><div className="rh-outline-icon" aria-hidden="true">✦</div><h2>Pages are being prepared</h2><p>This activity outline is available to explore. Printable pages and editable Class tasks will appear when the complete resource is ready.</p><button type="button" className="rh-secondary" onClick={onBack}>Explore activities</button></section> : <div className="rh-detail-grid">
      <aside className="rh-detail-pages" aria-label="Resource pages"><div className="rh-side-heading"><span>In this {activity.kind === 'lesson' ? 'lesson' : 'activity'}</span><small>{previewCount} pages</small></div>
        {teacherPagesBefore.length > 0 && <div className="rh-page-group"><h2>Guide</h2>{teacherPagesBefore.map(pageChoice)}</div>}
        <div className="rh-page-group"><h2>Learner sheets</h2>{learnerPages.map(pageChoice)}</div>
        {teacherPagesAfter.length > 0 && <div className="rh-page-group"><h2>{activity.editorSections?.length ? 'Teacher notes' : 'Answer key'}</h2>{teacherPagesAfter.map(pageChoice)}</div>}
      </aside>
      <section className="rh-preview" aria-label="Activity preview"><div className="rh-preview-toolbar"><span><strong>{page.audience === 'teacher' ? `Page ${pageIndex + 1} of ${previewCount}` : `Learner page ${selectedLearnerPosition + 1} of ${learnerIndices.length}`}</strong><small>{page?.title}</small></span><div><Select value={zoom} options={[{ v: 'fit', label: 'Fit page' }, { v: 'width', label: 'Fit width' }, { v: '100', label: '100%' }]} onChange={changeZoom} label="Preview zoom" />{page.audience === 'teacher' ? <button type="button" className="rh-return-learners" onClick={() => setPageIndex(firstLearnerIndex)}>Show learner sheet</button> : <><button type="button" className="rh-icon-button" aria-label="Previous learner page" disabled={selectedLearnerPosition <= 0} onClick={() => setPageIndex(learnerIndices[selectedLearnerPosition - 1])}>←</button><button type="button" className="rh-icon-button" aria-label="Next learner page" disabled={selectedLearnerPosition >= learnerIndices.length - 1} onClick={() => setPageIndex(learnerIndices[selectedLearnerPosition + 1])}>→</button></>}</div></div>
        {/* A lesson's learner pages are one worksheet, as it prints, every activity one after another. */}
        {!page.image && page.audience === 'learner' && activity.editorSections?.length ? <HubSheet title={activity.title} level={activity.level} lessonStyle={activity.lessonStyle} sections={activity.editorSections} collection={collection} focus={page.id} zoom={zoom === 'fit' ? 'page' : 'width'} /> : <div className={`rh-preview-stage zoom-${zoom}`}>
          {page.image ? <img src={page.image} alt={`${page.title}, page ${pageIndex + 1} of ${previewCount}`} /> : page.content ? <article className="rh-rich-sheet"><ResourceWorksheetHeader title={activity.title} level={activity.level} collection={collection} /><header><h2>{page.title}{page.versionLabel ? ` · ${page.versionLabel}` : ''}</h2><InstrView doc={page.instrDoc} text={page.instructions ?? ''} /></header><RichContent content={paperContent(page.content)} /></article> : null}
        </div>}
      </section>
      <nav className="rh-page-dots" aria-label="Preview pages">{previewPages.map((item, index) => <button key={item.id} type="button" aria-label={`Show ${item.title}`} aria-current={index === pageIndex ? 'page' : undefined} onClick={() => setPageIndex(index)}><span />{item.audience === 'teacher' ? 'Teacher' : index + 1}</button>)}</nav>
      <aside className="rh-detail-aside"><div className="rh-detail-actions"><h2>Use this {activity.kind === 'lesson' ? 'lesson' : 'activity'}</h2>{standaloneLessonId && <><button type="button" className="rh-primary" disabled={liveBusy || liveHasCommunicativeActivity} onClick={() => void startLive()}>{liveBusy ? 'Starting…' : 'Start live with learners →'}</button>{liveHasCommunicativeActivity && <p className="rll-error">Teach communicative activities live from a Class lesson.</p>}<button type="button" className="rh-secondary" onClick={() => navigate(`/resource-hub/lesson/${encodeURIComponent(standaloneLessonId)}/history`)}>Teaching history</button>{liveError && <p role="alert" className="rll-error">{liveError}</p>}</>}<button type="button" className={standaloneLessonId ? 'rh-secondary' : 'rh-primary'} onClick={() => setDialog('print')}>Print {activity.kind === 'lesson' ? 'lesson' : 'activity'} pages <span aria-hidden="true">↗</span></button><button type="button" className="rh-secondary" onClick={() => setDialog('copy')}>Copy tasks to a Class</button>{canAdapt && <button type="button" className="rh-secondary" onClick={() => setDialog('adapt')}>✦ Adapt for my class</button>}{onSaveChange && <button type="button" className="rh-secondary rh-detail-save" aria-pressed={saved} onClick={() => { if (!saved) recordResourceMetric(activity.id, 'save'); onSaveChange(); }}>{saved ? '✓ Saved' : '♡ Save'}</button>}<p>Class copies include learner tasks and private teacher guidance.</p></div><ClassFitPanel activity={activity} classes={classes} pickedClassId={pickedClassId} canAdapt={canAdapt} /><details className="rh-detail-information"><summary>About this activity</summary><ResourceGlance activity={activity} /></details>
      </aside>
    </div>}
    {dialog === 'print' && <ResourcePrint activity={activity} collection={collection} onClose={() => setDialog(null)} />}
    {dialog === 'copy' && <ResourceCopy activity={activity} preferredClassId={preferredClassId} onClose={() => setDialog(null)} />}
    {dialog === 'adapt' && <ResourceAdapt activity={activity} preferredClassId={preferredClassId} onClose={() => setDialog(null)} />}
  </div>;
}
