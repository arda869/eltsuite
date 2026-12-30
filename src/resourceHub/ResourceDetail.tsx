import { sheetAccent } from '../lib/collectionHeader';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Window } from '../components/Window';
import { useNavigate } from 'react-router-dom';
import type { HubActivity, HubCollection } from './catalog';
import { ResourceCopy } from './ResourceCopy';
import { ResourcePrint } from './ResourcePrint';
import { ResourceAdapt } from './ResourceAdapt';
import { useAiPilot } from '../ai/pilot';
import { recordResourceMetric } from './usageMetrics';
import { FitMark } from './ClassFitPanel';
import { lessonLiveApi } from './lessonLiveApi';
import { canAdaptActivity } from './hubAdapt';
import { fitLine, type FitClass } from './classFit';
import { Pages, TeacherPages, type Zoom } from './HubPrintedPages';
import { HubFacts } from './HubFacts';
import { learnersIn } from './resourceTasks';
import { teacherPagesOf } from './ResourceLessonPdf';
import { useTeachLive } from './hubTeachLive';
import { openMore, type MenuItem } from '../components/ContextMenu';
import { PhoneFoot } from '../components/phone';
import { UiIcon } from '../components/UiIcon';
import { usePhone } from '../lib/useMedia';
import { shareRows } from '../components/ShareOut';
import { hubLink, linkRows } from '../lib/shareLink';
import { DensityControl } from '../components/DensityControl';
import { Chevron } from '../components/Chevron';
import { Select } from '../components/Select';
import type { Density } from '../lib/worksheet';
import type { Response, Responses } from '../lib/questions';
import './resourceDetail.css';
import './hubPreview.css';
import { later } from '../components/later';
import './hub.css';
import './resource-live-preview.css';
const LearnerTaskCards = later(() => import('./ResourceLivePreview').then((m) => m.LearnerTaskCards), true);

// The Preview window: a large window over the Hub, so you stay where you were (Esc or the cross closes
// it). On the left the activity's own printed pages (Learner pages side by side, then Teacher's notes
// and Answers; Cozy or Dense; zoom), or the tasks as a learner sees them on screen. On the right, what it
// is, whether it suits your class, and everything you can do with it.

type View = 'learner' | 'notes' | 'answers';
const two = (n: number) => String(n).padStart(2, '0');

export function ResourceDetail({ activity, collection, position, of, previous, next, onOpen, onClose, openAdd = false, onAddOpened, saved = false, onSaveChange, preferredClassId, addClassId, classes = [], pickedClassId }: {
  activity: HubActivity; collection?: HubCollection; position?: number; of?: number; previous?: HubActivity; next?: HubActivity; onOpen: (id: string) => void; onClose: () => void;
  openAdd?: boolean; onAddOpened?: () => void; saved?: boolean; onSaveChange?: () => void; preferredClassId?: string; addClassId?: string; classes?: FitClass[]; pickedClassId?: string;
}) {
  const navigate = useNavigate(), phone = usePhone();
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
  const docs = useMemo(() => teacherPagesOf(activity), [activity]);
  const fit = fitLine(activity, classes, pickedClassId);
  const learnerSections = (activity.editorSections ?? []).filter(section => section.audience === 'learner');
  // Lessons taught live from the Hub before Teach live made a copy in My Files keep their history here.
  const historyId = activity.kind === 'lesson' && activity.id.startsWith('lesson-') ? activity.id.slice('lesson-'.length) : '';
  const [taughtBefore, setTaughtBefore] = useState(false);
  useEffect(() => {
    setTaughtBefore(false);
    if (!historyId) return;
    let on = true;
    void lessonLiveApi<{ runs: unknown[] }>('history', { resourceId: historyId }).then(result => { if (on) setTaughtBefore(result.runs.length > 0); }, () => {});
    return () => { on = false; };
  }, [historyId]);
  const visit = useRef({ activityId: '', requestId: '' });
  useEffect(() => { setView('learner'); setDialog(null); setResponses({}); setPageCount(0); }, [activity.id]);
  useEffect(() => {
    if (visit.current.activityId !== activity.id) visit.current = { activityId: activity.id, requestId: crypto.randomUUID() };
    recordResourceMetric(activity.id, 'view', visit.current.requestId);
  }, [activity.id]);
  // “Add to a class” from elsewhere opens the same window here.
  useEffect(() => { if (openAdd) { setDialog('copy'); onAddOpened?.(); } }, [openAdd]); // eslint-disable-line react-hooks/exhaustive-deps
  const views: [View, string][] = [['learner', 'Learner pages'], ...(docs.notes ? [['notes', 'Teacher’s notes'] as [View, string]] : []), ...(docs.answers ? [['answers', 'Answers'] as [View, string]] : [])];
  const onAnswer = (id: string, value: Response) => setResponses(current => ({ ...current, [id]: value }));
  // As Learner A or Learner B: only what that learner sees, as in a lesson.
  const learners = learnersIn(activity), [as, setAs] = useState('');
  const who = learners.includes(as) ? as : learners[0];
  const versionPosition = (index: number) => { const section = learnerSections[index]; return section.versionGroup ? learnerSections.filter(item => item.versionGroup === section.versionGroup).indexOf(section) : 0; };
  const accent = sheetAccent(collection, activity.level);
  const kicker = [collection?.title, position && of ? `Activity ${two(position)} of ${two(of)}` : ''].filter(Boolean).join(' · ');

  const pages = screen === 'paper' ? <section className="hb-pv-left" aria-label="The printed activity">
    <div className="hb-pv-tools">
      {(!phone || views.length > 1) && <div className="hb-views" role="tablist" aria-label="Pages">{views.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'on' : ''} onClick={() => setView(key)}>{label}</button>)}</div>}
      <span className="hb-grow" />
      {view === 'learner' && <DensityControl value={density} onChange={setDensity} />}
      {/* On a phone a page opens larger (HubPrintedPages). */}
      {!phone && <Select className="hb-zoom" label="Zoom" value={zoom} onChange={setZoom} options={[{ v: 'width', label: 'Fit width' }, { v: 'page', label: 'Whole page' }, { v: '50', label: '50%' }, { v: '75', label: '75%' }, { v: '100', label: '100%' }]} />}
    </div>
    {view === 'learner'
      ? (learnerSections.length ? <Pages activity={activity} collection={collection} density={density} zoom={zoom} onCount={setPageCount} /> : <p className="hb-muted hb-pv-msg">This activity has no learner page yet.</p>)
      : <TeacherPages activity={activity} collection={collection} only={view} zoom={zoom} />}
    <p className="hb-pv-foot">{[pageCount ? (pageCount === 1 ? '1 page' : `${pageCount} pages`) : '', 'A4', docs.answers ? 'With an answer key' : 'No answer key'].filter(Boolean).join(' · ')}</p>
  </section> : <section className="hb-pv-left is-learner" aria-label="As a learner">
    <div className="hb-pv-tools"><p className="hb-muted">{phone ? 'Your answers here aren’t saved.' : 'Try the activity on screen, as your learners will see it. Your answers here aren’t saved.'}</p>
      {learners.length > 0 && <><span className="hb-grow" /><div className="seg small-seg" role="radiogroup" aria-label="Whose tasks">{learners.map(name => <button key={name} type="button" role="radio" aria-checked={name === who} className={name === who ? 'on' : ''} onClick={() => setAs(name)}>{name}</button>)}</div></>}</div>
    <div className="hb-pv-stage is-screen rhe-class-preview" style={{ ['--accent' as string]: accent, ['--accent-text' as string]: `color-mix(in srgb, ${accent} 60%, var(--ink))` }}>{learnerSections.length ? <LearnerTaskCards cards={learnerSections.flatMap((section, index) => who && section.versionLabel && section.versionLabel !== who ? [] : [{ title: activity.title, section: who ? { ...section, versionLabel: undefined } : section, responses, onAnswer, versionPosition: versionPosition(index) }])} /> : <p className="hb-muted hb-pv-msg">This activity has no learner tasks yet.</p>}</div>
  </section>;
  const about = <>
    {(activity.description || activity.summary) && <p className="hb-pv-lead">{activity.description || activity.summary}</p>}
    <HubFacts activity={activity} />
    {activity.focus && <p className="hb-act-lang">Language: {activity.focus}</p>}
    {fit && <p className={`hb-act-fit ${fit.tone}`}><FitMark tone={fit.tone} /><span>{fit.text}</span></p>}
  </>;
  const beside = (previous || next) && <nav className="hb-act-nav" aria-label="In this collection">
    {previous ? <button type="button" onClick={() => onOpen(previous.id)}><small><Chevron side size={11} className="hb-prev-chevron" />Previous</small><b>{position ? `${two(position - 1)} ` : ''}{previous.title}</b></button> : <span />}
    {next ? <button type="button" className="next" onClick={() => onOpen(next.id)}><small>Next<Chevron side size={11} /></small><b>{position ? `${two(position + 1)} ` : ''}{next.title}</b></button> : <span />}
  </nav>;
  const choose = <div className="seg small-seg ma-views" role="radiogroup" aria-label="Show">
    <button type="button" role="radio" aria-checked={screen === 'paper'} className={screen === 'paper' ? 'on' : ''} onClick={() => setScreen('paper')}>Paper</button>
    <button type="button" role="radio" aria-checked={screen === 'learner'} className={screen === 'learner' ? 'on' : ''} onClick={() => setScreen('learner')}>As a learner</button>
  </div>;
  const history = () => navigate(`/resource-hub/lesson/${encodeURIComponent(historyId)}/history`);
  const more = (): MenuItem[] => [
    { label: 'Download PDF', icon: 'download', onClick: () => setDialog('print') },
    ...(onSaveChange ? [{ label: saved ? 'Remove from Saved' : 'Save', icon: 'bookmark', onClick: onSaveChange }] : []),
    ...(canAdapt ? [{ label: 'Adapt for my class', icon: 'ai', onClick: () => setDialog('adapt') }] : []),
    ...(taughtBefore ? [{ label: 'Lessons you’ve taught', icon: 'history', onClick: history }] : []),
    ...linkRows(hubLink(activity.id)), ...shareRows(hubLink(activity.id), activity.title),
  ];

  return <><Window className="hb-pv rh-app-shell" bodyClassName="hb-pv-body" steady title={activity.title} kicker={kicker} onClose={onClose} outsideCloses={!dialog}
    headActions={phone ? <button type="button" className="hb-pv-more" aria-label={`More for ${activity.title}`} aria-haspopup="menu" onClick={(e) => openMore(e.currentTarget, more())}><UiIcon name="more" size={22} /></button> : choose}
    footer={phone ? <PhoneFoot label="Activity"><button type="button" className="btn primary" onClick={() => setDialog('copy')}><UiIcon name="plus" size={18} />Add to a class</button></PhoneFoot> : undefined}>
      {/* On a phone: what it is, then its page. What can be done with it is at the foot and in More. */}
      {phone ? <>
        <div className="hb-pv-side hb-pv-about">{about}{choose}</div>
        {pages}
        <div className="hb-pv-side hb-pv-beside">{beside}</div>
      </> : <>
        {pages}
        <aside className="hb-act-side hb-pv-side">
          {about}
          <div className="hb-act-buttons">
            <button type="button" className="hb-btn primary wide" onClick={() => setDialog('copy')}><UiIcon name="plus" size={16} />Add to a class</button>
            <div className="hb-act-row">
              <button type="button" className="hb-btn" disabled={!!live.busyId || !learnerSections.length} onClick={() => void live.start(activity)}><UiIcon name="sync" size={16} />{live.busyId === activity.id ? 'Copying…' : 'Teach live'}</button>
              <button type="button" className="hb-btn" onClick={() => setDialog('print')}><UiIcon name="download" size={16} />Download PDF</button>
            </div>
            <div className="hb-act-row">
              {canAdapt && <button type="button" className="hb-btn" onClick={() => setDialog('adapt')}><UiIcon name="ai" size={15} />Adapt for my class</button>}
              {onSaveChange && <button type="button" className={'hb-btn hb-save' + (saved ? ' on' : '')} aria-pressed={saved} onClick={onSaveChange}><UiIcon name="bookmark" size={16} />{saved ? 'Saved' : 'Save'}</button>}
            </div>
            <p className="hb-pv-note">Teach live makes a copy in your files, so you can teach it again or change it.{taughtBefore && <> <button type="button" className="hb-link" onClick={history}>Lessons you’ve already taught from here</button></>}</p>
            {live.error?.id === activity.id && <p role="alert" className="rll-error">{live.error.text}</p>}
          </div>
          {beside}
        </aside>
      </>}
    </Window>
    {dialog === 'print' && <ResourcePrint activity={activity} collection={collection} density={density} onClose={() => setDialog(null)} />}
    {dialog === 'copy' && <ResourceCopy activity={activity} preferredClassId={addClassId ?? preferredClassId} onClose={() => setDialog(null)} />}
    {dialog === 'adapt' && <ResourceAdapt activity={activity} preferredClassId={preferredClassId} onClose={() => setDialog(null)} />}
  </>;
}
