import '../collab/phone-file.css';
import type { Into } from '../tools/model';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { brokenRules, enough, MOST, questionsOf, readySurvey, refused, resultFor, sameShape, unreachable, type SurveyForm } from '../../functions/surveys/model.js';
import { openMenuAt } from '../components/ContextMenu';
import { FileName } from '../components/FileName';
import { PhoneFoot, usePhone } from '../components/phone';
import { SaveState } from '../components/SaveState';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { UiIcon } from '../components/UiIcon';
import { useMyOrg } from '../lib/admin';
import { showUndo } from '../components/UndoToast';
import { ask } from '../lib/ask';
import { audioUrl } from '../lib/media';
import type { SharedDoc } from '../lib/sharedDocs';
import { useBackCloses } from '../lib/touch';
import { useKept } from '../tools/useTool';
import { readyCodes, readyWords, withLines, wordsForPage, inWords, type Words } from '../../functions/surveys/translation.js';
import { pairOf } from '../../functions/surveys/languages.js';
import { Answering } from './Answering';
import { Answers } from './Answers';
import { Canvas, type Adding, type Sel } from './Canvas';
import { Outline } from './Outline';
import { surveyColour } from './colour';
import { Dashboard } from './Dashboard';
import { DashShare } from './DashShare';
import { useHistory } from './history';
import { blankSurvey, isBlank, surveyOf } from './making';
import { READY_SURVEYS } from './readyMade';
import { TemplateBrowser } from '../startPages/TemplateBrowser';
import { listed, notReady } from './Languages';
import { ChosenSettings, SurveySettings } from './Settings';
import { SendSurvey } from './SendSurvey';
import { againWords, answersCount, desk, openNow, roundNow, useSurveyState, whyNot } from './store';

// A survey's page: the survey in the middle, written as people will see it, and its settings on the right. It saves on its
// own. Send asks people to answer; the file itself is shared with colleagues from the same window, the dashboard from its tab.

const TEMPLATES = READY_SURVEYS.map((s) => ({ ...s, app: 'surveys' as const }));
type Tab = 'question' | 'survey';
type Page = 'questions' | 'answers' | 'dashboard';
const PAGES: [Page, string][] = [['questions', 'Questions'], ['answers', 'Answers'], ['dashboard', 'Dashboard']];
/** What people read, in every language that is ready. */
const words = (s: SurveyForm, say: Record<string, Words>) => { const { langs: _langs, translate: _into, ...rest } = s; return JSON.stringify([{ ...rest, anonymous: false, colour: 0, look: 0, art: 0 }, Object.entries(say).sort(([a], [b]) => (a < b ? -1 : 1)).map(([c, w]) => [c, Object.entries(w).sort(([a], [b]) => (a < b ? -1 : 1))])]); }; // how it looks is never waiting to be shown

export function SurveyFile({ d, title, canEdit, mine, slot, menuSlot, sharing, onShared, onShare, onColleague, into, onTitle, onRename }: { /** The class it was opened from. */ into?: Into; d: SharedDoc; title: string; canEdit: boolean; mine: boolean; slot: HTMLElement | null; menuSlot: HTMLElement | null; /** The Send window is open. */ sharing: boolean; onShared: () => void; /** Opens the Send window. */ onShare: () => void; onColleague: () => void; onTitle?: (t: string) => void; onRename?: (t: string) => Promise<unknown> | void }) {
  const [qs, setQs] = useSearchParams(), here = qs.get('tab') as Page | null, page: Page = mine && (here === 'answers' || here === 'dashboard') ? here : 'questions';
  const go = (p: Page) => setQs((q) => { if (p === 'questions') q.delete('tab'); else q.set('tab', p); return q; }, { replace: true });
  const kept = useMemo(() => (d.survey ? surveyOf(d.survey) : undefined), [d.survey]);
  const { value: survey, change: keep, status, save } = useKept<SurveyForm>(d.id, 'survey', kept, blankSurvey);
  const state = useSurveyState(d.id, mine), org = useMyOrg(), phone = usePhone(), panels = usePanels('ll.surveyPanels', 1100);
  const [tab, setTab] = useState<Tab>('question'), [sel, setSel] = useState<Sel>(() => { const q = questionsOf(survey)[0]; return q ? { q: q.id } : null; }), [trying, setTrying] = useState(false), [showing, setShowing] = useState(qs.has('show')), [note, setNote] = useState('');
  const [adding, setAdding] = useState<Adding | null>(null), [to, setTo] = useState<{ sel: Sel; n: number }>({ sel: null, n: 0 });
  const { change, undo, canUndo, latest } = useHistory(survey, keep, surveyOf, canEdit && page === 'questions' && !trying);
  // Each tab is left and found again where it was.
  const root = useRef<HTMLDivElement>(null), places = useRef<Partial<Record<Page, number>>>({}), scroller = () => root.current?.querySelector<HTMLElement>('.svc, .sva, .dsh');
  useLayoutEffect(() => {
    const el = scroller(), at = places.current[page];
    if (!el || !at) return;
    // Its pages find their height as they are drawn: until it is long enough, or somebody moves it themselves.
    const o = new ResizeObserver(() => { el.scrollTop = at; if (Math.abs(el.scrollTop - at) < 1) stop(); }), stop = () => { o.disconnect(); window.clearTimeout(t); for (const k of ['wheel', 'pointerdown', 'keydown']) window.removeEventListener(k, stop, true); }, t = window.setTimeout(stop, 1500);
    for (const k of ['wheel', 'pointerdown', 'keydown']) window.addEventListener(k, stop, true);
    if (el.firstElementChild) o.observe(el.firstElementChild);
    return stop;
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  // Whether it is open is a moment behind the survey itself. The page waits for it, or its line would push the page down.
  const [late, setLate] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setLate(true), 800); return () => window.clearTimeout(t); }, []);
  // From another place, straight to showing the dashboard to somebody.
  useEffect(() => { if (qs.has('show')) setQs((q) => { q.delete('show'); return q; }, { replace: true }); }, [qs, setQs]);
  useBackCloses(trying, () => setTrying(false));
  const anonymous = state?.locked ? state.anonymous : survey.anonymous, round = roundNow(state), open = openNow(round), space = 'doc:' + d.id;
  const load = useCallback((m: string) => audioUrl(space, m), [space]);
  const about = { title, by: d.ownerName ?? '', org: mine ? org?.name ?? '' : '', logo: mine ? org?.brand?.wide || org?.brand?.logo || '' : '', colour: survey.colour ?? '', anonymous };
  const marked = useMemo(() => new Set([...unreachable(survey).ids, ...brokenRules(survey).flatMap((x) => (x.question ? [x.question] : [])), ...refused({ ...survey, anonymous }, title).flatMap((x) => (x.id ? [x.id] : []))]), [survey, anonymous, title]);
  const ready = useMemo(() => readySurvey(survey), [survey]), all = questionsOf(survey), say = useMemo(() => readyWords(ready, title), [ready, title]), codes = useMemo(() => readyCodes(ready, title), [ready, title]), pageWords = useMemo(() => wordsForPage(say), [say]);

  // While it is open, people see the questions as they were when it was last sent out.
  const [out, setOut] = useState<{ form: SurveyForm; say: Record<string, Words> } | null>(null), [putting, setPutting] = useState(false);
  useEffect(() => { if (!open || !round) return setOut(null); let on = true; void desk<{ form: SurveyForm; say?: Record<string, Words> }>(d.id, 'form').then((r) => on && setOut({ form: r.form, say: r.say ?? {} }), () => {}); return () => void (on = false); }, [d.id, open, round?.n, round?.form]); // eslint-disable-line react-hooks/exhaustive-deps
  const newer = !!out && (words(out.form, out.say) !== words(ready, say) || (!!state && !state.locked && state.anonymous !== survey.anonymous)), alike = !!out && sameShape(out.form, ready), [noRoom, setNoRoom] = useState(0), stuck = noRoom === round?.n, fits = !!out && (alike || (round!.count === 0 && !stuck));
  const use = async () => { setPutting(true); setNote(''); try { await save(); const was = round?.form, next = roundNow(await desk(d.id, 'start')); if (state?.anonymous && next?.form === was) setNoRoom(round!.n); } catch (e) { setNote(whyNot(e, 'We couldn’t change what people see. Check your connection and try again.')); } setPutting(false); };

  // A bigger change to a survey people have answered: their answers belong to the questions they were asked, so it starts a
  // round of its own, or it goes.
  const [starting, setStarting] = useState(false);
  const again = async () => { if (!(await look()) || !(await ask(againWords(title, state!), { ok: 'Ask again' }))) return; setStarting(true); go('answers'); };
  const back = () => {
    const was = latest.current, { look: worn, art, colour, langs, translate } = was, sent = { ...out!.form, look: worn, art, colour, langs, translate };
    change(surveyOf(Object.entries(out!.say).reduce((s, [code, w]) => (langs?.some((l) => l.code === code) ? withLines(s, title, code, w) : s), sent as SurveyForm)));
    showUndo('The questions are as you sent them.', () => change(was));
  };

  // Nothing written yet: a template can still take its place. Its line keeps its room once it has gone, so the first letter
  // never moves the page.
  const noName = /^Untitled survey( \(\d+\))?$/.test(title.trim()) || !title.trim(), empty = mine && state === null && noName && isBlank(survey), [wasEmpty, setWasEmpty] = useState(false), [browsing, setBrowsing] = useState(false);
  useEffect(() => { if (empty) setWasEmpty(true); }, [empty]);
  const fromTemplate = (t: (typeof TEMPLATES)[number]) => { change({ ...t.form(), colour: t.colour, look: survey.look, art: t.art }); onTitle?.(t.name); void onRename?.(t.name); setBrowsing(false); setSel('cover'); setTo((x) => ({ sel: 'cover', n: x.n + 1 })); };

  // Before it goes to anybody: questions with nothing to answer, or that nobody would see.
  const look = async () => {
    const lost = unreachable(survey), broken = brokenRules(survey), no = refused({ ...survey, anonymous }, title), later = notReady(ready, title), half = all.filter((q) => !q.prompt.trim() || !enough(q));
    if (no.length) { setSel(no[0].id ? { q: no[0].id } : 'cover'); setNote(!no[0].id ? 'A survey can’t ask for passwords, codes or bank details. Change its name or its introduction first.' : no[0].why === 'secret' ? 'A survey can’t ask for passwords, codes or bank details. Change the marked question first.' : 'This survey is anonymous, so it can’t ask who somebody is. Change the marked question first.'); return false; }
    if (!questionsOf(ready).length) { setNote('Write a question first. Then you can send the survey.'); return false; }
    const say = [half.length && `${half.length === 1 ? 'One question isn’t' : `${half.length} questions aren’t`} finished, so people won’t see ${half.length === 1 ? 'it' : 'them'}.`, (broken.length || lost.ids.length) && 'Some rules mean a question may never show. They are marked on the page.', later.length && `${listed(later)} ${later.length === 1 ? 'isn’t' : 'aren’t'} checked yet, so people won’t see ${later.length === 1 ? 'it' : 'them'}. Check ${later.length === 1 ? 'it' : 'them'} under Languages in the survey’s settings.`].filter(Boolean);
    if (say.length && !(await ask(`${say.join(' ')} Send the survey as it is?`, { ok: 'Go on' }))) return false;
    return true;
  };
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sharing) return setSure(false); let on = true; void look().then((ok) => { if (!on) return; if (ok) { setNote(''); setSure(true); } else { go('questions'); onShared(); } }); return () => void (on = false); }, [sharing]); // eslint-disable-line react-hooks/exhaustive-deps

  const preview = <button type="button" className="btn" onClick={() => setTrying(true)}><UiIcon name="eye" size={16} /> Preview</button>;
  const tried = (close?: () => void) => <Answering survey={ready} about={{ ...about, langs: codes }} words={pageWords} load={load} preview={{ onClose: close }} asksName={!!state?.link && !anonymous} onSend={async (answers, _name, lang) => ({ saved: true, result: survey.score?.show ? resultFor(inWords(ready, say[pairOf(lang)[0]]), answers) : null })} />;
  if (!canEdit) return <div className="sv-read">{tried()}</div>;

  const settings = (t?: Tab) => { if (t) setTab(t); if (!panels.right) panels.toggleRight(); };
  const pick = (s: Sel) => { setSel(s); if (s && typeof s === 'object') setTab('question'); };
  // After the question that is chosen, or at the end.
  const addHere = () => { const s = survey.sections.find((x) => sel && typeof sel === 'object' && ('q' in sel ? x.questions.some((q) => q.id === sel.q) : x.id === sel.s)) ?? survey.sections.at(-1)!; setAdding({ s: s.id, at: sel && typeof sel === 'object' && 'q' in sel ? s.questions.findIndex((q) => q.id === sel.q) + 1 : s.questions.length }); };
  const outline = <Outline tone={surveyColour(survey.colour, survey.look)} survey={survey} sel={sel} change={change} full={all.length >= MOST.questions} marked={marked} onAdd={() => { const s = survey.sections.at(-1)!; setAdding({ s: s.id, at: s.questions.length }); }} onGo={(s) => { pick(s); setTo((t) => ({ sel: s, n: t.n + 1 })); }} />;
  return (
    <div className="sv-file side-pane-shell" ref={root} onScrollCapture={(e) => { if (e.target === scroller()) places.current[page] = (e.target as HTMLElement).scrollTop; }}>
      {slot && !phone && page === 'questions' && createPortal(preview, slot)}
      {phone && menuSlot && page === 'questions' && createPortal(<button type="button" className="btn document-menu-one" aria-label="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [...(canUndo ? [{ label: 'Undo', icon: 'undo', onClick: undo }] : []), { label: 'Survey settings', icon: 'settings', onClick: () => settings('survey') }, { label: 'Preview', icon: 'eye', onClick: () => setTrying(true) }])}><UiIcon name="more" size={24} /></button>, menuSlot)}
      {mine && <div className="sv-tabs" role="tablist" aria-label="This survey" onKeyDown={(e) => { const w = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!w) return; e.preventDefault(); const i = (PAGES.findIndex(([k]) => k === page) + w + PAGES.length) % PAGES.length; go(PAGES[i][0]); (e.currentTarget.children[i] as HTMLElement).focus(); }}>{PAGES.map(([k, name]) => <button key={k} type="button" role="tab" aria-selected={page === k} tabIndex={page === k ? 0 : -1} onClick={() => go(k)}>{name}{k === 'answers' && !!round?.count && !round.hidden && <small>{round.count}</small>}</button>)}</div>}
      {page === 'answers' && <Answers id={d.id} title={title} state={state} uid={d.owner} colour={survey.colour} look={survey.look} art={survey.art} before={save} onShare={onShare} starting={starting} onStarted={() => setStarting(false)} />}
      {page === 'dashboard' && <Dashboard d={d} title={title} state={state} survey={ready} colour={survey.colour} onAnswers={() => go('answers')} onShare={() => setShowing(true)} onSend={onShare} />}
      {page === 'questions' && <SidePaneLayout panels={panels} label="Survey settings" sheet="58dvh" outline={{ label: 'Questions', list: outline }} tabs={[['question', sel && typeof sel === 'object' && 's' in sel ? 'Section' : 'Question'], ['survey', 'Survey']]} tab={tab} onTab={setTab}
        pane={<div className="el-panel svs" data-history="">{tab === 'question' ? <ChosenSettings survey={survey} change={change} sel={sel} /> : <SurveySettings look={{ survey: ready, about }} survey={survey} change={change} anonymous={anonymous} locked={!!state?.locked} langs={{ id: d.id, title, latest: () => latest.current, save, onInto: (to) => { if (mine && state?.rounds.length && !state.anonymous) void desk(d.id, 'into', { to }).catch(() => setNote('We couldn’t change the language of the answers. Check your connection and choose it again.')); } }} />}</div>}>
        <SaveState className="svc-unsaved" status={status}>We couldn’t save your changes. Your work is still here.<button type="button" className="btn small-btn" onClick={() => void save()}>Try again</button></SaveState>
        {(note || open) && <div className="svc-now" role="status" data-quiet={(!note && !newer) || undefined}>
          {note ? <span className="svc-says">{note}</span> : newer ? fits
            ? <><span className="svc-says">People still see the survey as you last sent it.</span><button type="button" className="btn small-btn" disabled={putting} onClick={() => void use()}>{putting ? 'One moment…' : 'Send the changes'}</button></>
            : <><span className="svc-says">{stuck ? 'Somebody may have answered already' : 'People have started to answer'}, so everyone still sees the survey as you sent it. To use these changes, ask again in a new round.</span><span className="svc-two"><button type="button" className="btn small-btn" onClick={back}>Go back to the questions you sent</button><button type="button" className="btn small-btn" onClick={() => void again()}>Ask again</button></span></>
            : <span className="svc-says"><b>Open.</b> {round!.hidden ? 'It’s anonymous, so you see the answers when you close the survey.' : `${answersCount(round!.count)} so far.`}</span>}
          {note && <button type="button" className="btn small-btn" onClick={() => setNote('')}>Close</button>}
        </div>}
        {wasEmpty && !note && !open && <div className="svc-now" data-quiet>{empty && <button type="button" className="btn small-btn" aria-haspopup="dialog" onClick={() => setBrowsing(true)}>Start from a template</button>}</div>}
        <Canvas hold={mine && state === undefined && !late} survey={survey} change={change} latest={latest} asksName={!!state?.link} sel={sel} onSel={pick} space={space} title={title} name={onRename && onTitle ? <FileName wraps label="Survey name" className="svc-name" value={title} onType={onTitle} onSave={onRename} /> : undefined} about={about} adding={adding} onAdding={setAdding} to={to} colour={survey.colour} anonymous={anonymous} toSettings={() => settings(sel && typeof sel === 'object' ? 'question' : 'survey')} />
      </SidePaneLayout>}
      {phone && page === 'questions' && <PhoneFoot label="Survey">
        <button type="button" className="btn" aria-haspopup="dialog" onClick={addHere}><UiIcon name="plus" size={20} /> Add a question</button>
        <button type="button" className="btn" onClick={() => setTrying(true)}><UiIcon name="eye" size={20} /> Preview</button>
      </PhoneFoot>}
      {browsing && <TemplateBrowser title="Start from a template" list={TEMPLATES} makeLabel={() => 'Use this template'} onMake={(t) => { if (t.app === 'surveys') fromTemplate(t); }} onClose={() => setBrowsing(false)} />}
      {trying && createPortal(tried(() => setTrying(false)), document.body)}
      {showing && page === 'dashboard' && mine && state !== undefined && <DashShare id={d.id} title={title} state={state} uid={d.owner} onAsk={onShare} onClose={() => setShowing(false)} />}
      {sharing && sure && mine && <SendSurvey d={{ ...d, survey: ready }} into={into} onDashboard={() => { onShared(); go('dashboard'); setShowing(true); }} title={title} state={state ?? null} anonymous={anonymous} uid={d.owner} before={save} onColleague={onColleague} onClose={onShared} />}
    </div>
  );
}
