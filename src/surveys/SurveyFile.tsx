import '../collab/phone-file.css';
import type { Into } from '../tools/model';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { brokenRules, enough, questionsOf, readySurvey, refused, resultFor, sameShape, unreachable, type SurveyForm } from '../../functions/surveys/model.js';
import { openMenuAt } from '../components/ContextMenu';
import { FileName } from '../components/FileName';
import { PhoneFoot, usePhone } from '../components/phone';
import { SaveState } from '../components/SaveState';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { UiIcon } from '../components/UiIcon';
import { useMyOrg } from '../lib/admin';
import { ask } from '../lib/ask';
import { audioUrl } from '../lib/media';
import type { SharedDoc } from '../lib/sharedDocs';
import { useBackCloses } from '../lib/touch';
import { useKept } from '../tools/useTool';
import { Answering } from './Answering';
import { Answers } from './Answers';
import { askKind, Canvas, type Sel } from './Canvas';
import { Dashboard } from './Dashboard';
import { DashShare } from './DashShare';
import { useHistory } from './history';
import { blankSurvey, mapSection, surveyOf } from './making';
import { ChosenSettings, SurveySettings } from './Settings';
import { ShareSurvey } from './ShareSurvey';
import { answersCount, desk, openNow, roundNow, useSurveyState, whyNot } from './store';

// A survey's page: the survey in the middle, written as people will see it, and its settings on the right. It saves on its
// own. Sharing it asks people to answer; the file itself is shared with colleagues from the same window.

const AddSurvey = lazy(() => import('../beside/Adds').then((m) => ({ default: m.AddSurvey })));
type Tab = 'question' | 'survey';
type Page = 'questions' | 'answers' | 'dashboard';
const PAGES: [Page, string][] = [['questions', 'Questions'], ['answers', 'Answers'], ['dashboard', 'Dashboard']];
const words = (s: SurveyForm) => JSON.stringify({ ...s, anonymous: false });

export function SurveyFile({ d, title, canEdit, mine, slot, menuSlot, sharing, onShared, onShare, onColleague, onAdd, adding, onAdding, into, onTitle, onRename }: { /** Opens Add to a class, where the bar has no button for it: on a phone. */ onAdd?: () => void; /** Add to a class is pressed. */ adding?: boolean; onAdding?: () => void; into?: Into; d: SharedDoc; title: string; canEdit: boolean; mine: boolean; slot: HTMLElement | null; menuSlot: HTMLElement | null; /** The Share window is open. */ sharing: boolean; onShared: () => void; /** Opens the Share window. */ onShare: () => void; onColleague: () => void; onTitle?: (t: string) => void; onRename?: (t: string) => Promise<unknown> | void }) {
  const [qs, setQs] = useSearchParams(), here = qs.get('tab') as Page | null, page: Page = mine && (here === 'answers' || here === 'dashboard') ? here : 'questions';
  const go = (p: Page) => setQs((q) => { if (p === 'questions') q.delete('tab'); else q.set('tab', p); return q; }, { replace: true });
  const kept = useMemo(() => (d.survey ? surveyOf(d.survey) : undefined), [d.survey]);
  const { value: survey, change: keep, status, save } = useKept<SurveyForm>(d.id, 'survey', kept, blankSurvey);
  const state = useSurveyState(d.id, mine), org = useMyOrg(), phone = usePhone(), panels = usePanels('ll.surveyPanels', 1100);
  const [tab, setTab] = useState<Tab>('question'), [sel, setSel] = useState<Sel>(() => { const q = questionsOf(survey)[0]; return q ? { q: q.id } : null; }), [trying, setTrying] = useState(false), [placing, setPlacing] = useState(false), [note, setNote] = useState('');
  const { change, undo, canUndo, latest } = useHistory(survey, keep, surveyOf, canEdit && page === 'questions' && !trying);
  useBackCloses(trying, () => setTrying(false));
  const anonymous = state?.locked ? state.anonymous : survey.anonymous, round = roundNow(state), open = openNow(round), space = 'doc:' + d.id;
  const load = useCallback((m: string) => audioUrl(space, m), [space]);
  const about = { title, by: d.ownerName ?? '', org: mine ? org?.name ?? '' : '', logo: mine ? org?.brand?.wide || org?.brand?.logo || '' : '', colour: survey.colour ?? '', anonymous };
  const ready = useMemo(() => readySurvey(survey), [survey]), all = questionsOf(survey);

  // While it is open, people see the questions as they were when it was last sent out.
  const [out, setOut] = useState<SurveyForm | null>(null), [putting, setPutting] = useState(false);
  useEffect(() => { if (!open || !round) return setOut(null); let on = true; void desk<{ form: SurveyForm }>(d.id, 'form').then((r) => on && setOut(r.form), () => {}); return () => void (on = false); }, [d.id, open, round?.n, round?.form]); // eslint-disable-line react-hooks/exhaustive-deps
  const newer = !!out && (words(out) !== words(ready) || (!!state && !state.locked && state.anonymous !== survey.anonymous)), fits = !!out && (round!.count === 0 || sameShape(out, ready));
  const use = async () => { setPutting(true); setNote(''); try { await save(); await desk(d.id, 'start'); } catch (e) { setNote(whyNot(e, 'We couldn’t change what people see. Check your connection and try again.')); } setPutting(false); };

  // Before it goes to anybody: questions with nothing to answer, or that nobody would see.
  const look = async () => {
    const lost = unreachable(survey), broken = brokenRules(survey), no = refused({ ...survey, anonymous }, title), half = all.filter((q) => !q.prompt.trim() || !enough(q));
    if (no.length) { setSel(no[0].id ? { q: no[0].id } : 'cover'); setNote(!no[0].id ? 'A survey can’t ask for passwords, codes or bank details. Change its name or its introduction first.' : no[0].why === 'secret' ? 'A survey can’t ask for passwords, codes or bank details. Change the marked question first.' : 'This survey is anonymous, so it can’t ask who somebody is. Change the marked question first.'); return false; }
    if (!questionsOf(ready).length) { setNote('Write a question first. Then you can share the survey.'); return false; }
    const say = [half.length && `${half.length === 1 ? 'One question isn’t' : `${half.length} questions aren’t`} finished, so people won’t see ${half.length === 1 ? 'it' : 'them'}.`, (broken.length || lost.ids.length) && 'Some rules mean a question may never show. They are marked on the page.'].filter(Boolean);
    if (say.length && !(await ask(`${say.join(' ')} Share the survey as it is?`, { ok: 'Share it' }))) return false;
    return true;
  };
  // Add to a class asks its learners, so the same things are looked at first, and what is typed is kept.
  useEffect(() => { if (!adding) return; let on = true; void look().then(async (ok) => { if (!on) return; if (!ok) return onAdding?.(); await save(); if (on) setPlacing(true); }); return () => void (on = false); }, [adding]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sharing || page === 'dashboard') return setSure(false); let on = true; void look().then((ok) => { if (!on) return; if (ok) { setNote(''); setSure(true); } else onShared(); }); return () => void (on = false); }, [sharing, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const preview = <button type="button" className="btn" onClick={() => setTrying(true)}><UiIcon name="eye" size={16} /> Preview</button>;
  const tried = (close?: () => void) => <Answering survey={ready} about={about} load={load} preview={{ onClose: close }} asksName={!!state?.link && !anonymous} onSend={async (answers) => ({ saved: true, result: survey.score?.show ? resultFor(ready, answers) : null })} />;
  if (!canEdit) return <div className="sv-read">{tried()}</div>;

  const settings = (t?: Tab) => { if (t) setTab(t); if (!panels.right) panels.toggleRight(); };
  const pick = (s: Sel) => { setSel(s); if (s && typeof s === 'object') setTab('question'); };
  return (
    <div className="sv-file side-pane-shell">
      {slot && !phone && page === 'questions' && createPortal(preview, slot)}
      {phone && menuSlot && page === 'questions' && createPortal(<button type="button" className="btn document-menu-one" aria-label="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [...(canUndo ? [{ label: 'Undo', icon: 'undo', onClick: undo }] : []), { label: 'Survey settings', icon: 'settings', onClick: () => settings('survey') }, { label: 'Preview', icon: 'eye', onClick: () => setTrying(true) }, ...(onAdd ? [{ label: 'Add to a class…', icon: 'classes', onClick: onAdd }] : [])])}><UiIcon name="more" size={24} /></button>, menuSlot)}
      {mine && <div className="sv-tabs" role="tablist" aria-label="This survey" onKeyDown={(e) => { const w = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!w) return; e.preventDefault(); const i = (PAGES.findIndex(([k]) => k === page) + w + PAGES.length) % PAGES.length; go(PAGES[i][0]); (e.currentTarget.children[i] as HTMLElement).focus(); }}>{PAGES.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={page === k} tabIndex={page === k ? 0 : -1} onClick={() => go(k)}>{name}{k === 'answers' && !!round?.count && <small>{round.count}</small>}</button>)}</div>}
      {page === 'answers' && <Answers id={d.id} title={title} state={state} uid={d.owner} colour={survey.colour} before={save} onShare={onShare} />}
      {page === 'dashboard' && <Dashboard d={d} title={title} state={state} survey={ready} colour={survey.colour} onAnswers={() => go('answers')} onShare={() => { go('questions'); onShare(); }} />}
      {page === 'questions' && <SidePaneLayout panels={panels} label="Survey settings" sheet="58dvh" tabs={[['question', sel && typeof sel === 'object' && 's' in sel ? 'Section' : 'Question'], ['survey', 'Survey']]} tab={tab} onTab={setTab}
        pane={<div className="el-panel svs" data-history="">{tab === 'question' ? <ChosenSettings survey={survey} change={change} sel={sel} /> : <SurveySettings survey={survey} change={change} anonymous={anonymous} locked={!!state?.locked} />}</div>}>
        <SaveState className="svc-unsaved" status={status}>We couldn’t save your changes. Your work is still here.<button type="button" className="btn small-btn" onClick={() => void save()}>Try again</button></SaveState>
        {(note || open) && <div className="svc-now" role="status">
          {note ? <span>{note}</span> : newer ? fits
            ? <><span>People still see the survey as you last shared it.</span><button type="button" className="btn small-btn" disabled={putting} onClick={() => void use()}>{putting ? 'One moment…' : 'Show the changes'}</button></>
            : <span>People have started to answer, so new questions and choices can’t join now. Everyone sees the survey as you shared it.</span>
            : <span><b>Open.</b> {answersCount(round!.count)} so far.</span>}
          {note && <button type="button" className="btn small-btn" onClick={() => setNote('')}>Close</button>}
        </div>}
        <Canvas survey={survey} change={change} latest={latest} asksName={!!state?.link} sel={sel} onSel={pick} space={space} title={title} name={onRename && onTitle ? <FileName label="Survey name" className="svc-name" value={title} onType={onTitle} onSave={onRename} /> : undefined} by={about.by} colour={survey.colour} anonymous={anonymous} toSettings={() => settings(sel && typeof sel === 'object' ? 'question' : 'survey')} />
      </SidePaneLayout>}
      {phone && page === 'questions' && <PhoneFoot label="Survey">
        <button type="button" className="btn" aria-haspopup="menu" onClick={(e) => { const s = survey.sections.find((x) => sel && typeof sel === 'object' && ('q' in sel ? x.questions.some((q) => q.id === sel.q) : x.id === sel.s)) ?? survey.sections.at(-1)!, i = sel && typeof sel === 'object' && 'q' in sel ? s.questions.findIndex((q) => q.id === sel.q) + 1 : s.questions.length; askKind(e.currentTarget, (q) => { change(mapSection(survey, s.id, (x) => ({ ...x, questions: [...x.questions.slice(0, i), q, ...x.questions.slice(i)] }))); pick({ q: q.id }); }); }}><UiIcon name="plus" size={20} /> Add a question</button>
        <button type="button" className="btn" onClick={() => setTrying(true)}><UiIcon name="eye" size={20} /> Preview</button>
      </PhoneFoot>}
      {trying && createPortal(tried(() => setTrying(false)), document.body)}
      {sharing && page === 'dashboard' && mine && <DashShare id={d.id} title={title} state={state ?? null} uid={d.owner} onAsk={() => go('questions')} onClose={onShared} />}
      {sharing && page !== 'dashboard' && sure && mine && <ShareSurvey id={d.id} title={title} state={state ?? null} anonymous={anonymous} uid={d.owner} before={save} onColleague={onColleague} onClose={onShared} />}
      {placing && <Suspense fallback={null}><AddSurvey d={{ ...d, title, survey: ready }} into={into} onClose={() => { setPlacing(false); onAdding?.(); }} /></Suspense>}
    </div>
  );
}
