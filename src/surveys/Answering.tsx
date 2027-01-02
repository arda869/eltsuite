import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dirOf, firstOf, ownName, pairOf } from '../../functions/surveys/languages.js';
import { answered, cleanAnswer, otherKey, pathOf, questionsOf, type SurveyAnswer, type SurveyAnswers, type SurveyForm, type SurveyQ, type SurveySection } from '../../functions/surveys/model.js';
import { inWords, mainOf } from '../../functions/surveys/translation.js';
import { Mark as SuiteMark } from '../components/Mark';
import { useBackCloses } from '../lib/touch';
import { Chevron } from '../components/Chevron';
import { UiIcon } from '../components/UiIcon';
import { surveyColour } from './colour';
import { AnswerInput, type Load } from './AnswerInput';
import { canSkip, minutes } from './making';
import { isTall, SayIn, sayIn, useSay, type More } from './pageWords';
import type { About, Sent } from './store';
import { lookOf, sizeOf, titleSize, useLook, useWholeWords } from './look';
import { LINK_DAYS, type Unsent } from './unsentPlaces';
import './survey.css';

// A survey as people answer it: a cover, then the questions (one at a time, a section at a time, or all on one page, as its
// maker chose), then a kind end. The same page is the maker's preview, where nothing is sent.
// Always light, whoever opens it: white and the survey's own colour.

type Part = { section: SurveySection; /** Its heading stands over these questions. */ head: boolean; questions: SurveyQ[] };
type Step = { key: string; parts: Part[]; questions: SurveyQ[] };
/** The pages this person goes through, with the answers so far. */
export function stepsOf(s: SurveyForm, answers: SurveyAnswers): Step[] {
  const path = pathOf(s, answers).steps.filter((x) => x.questions.length), step = (key: string, parts: Part[]): Step => ({ key, parts, questions: parts.flatMap((x) => x.questions) });
  if (s.layout === 'all') return path.length ? [step('all', path.map((x) => ({ ...x, head: true })))] : [];
  if (s.layout === 'section') return path.map((x) => step(x.section.id, [{ ...x, head: true }]));
  return path.flatMap(({ section, questions }) => questions.map((q, i) => step(q.id, [{ section, head: i === 0, questions: [q] }])));
}
/** What is wrong with an answer, as a line of the page's words (page-words.js), or null. */
export function problemOf(q: SurveyQ, answers: SurveyAnswers): [string, More?] | null {
  const v = answers[q.id];
  if (!answered(v)) return q.needed ? [q.type === 'multi' ? 'chooseOne' : 'mustAnswer'] : null;
  if (q.type === 'grid' && q.needed && (q.rows ?? []).some((_, i) => !(((v as number[])[i] ?? -1) >= 0))) return ['everyRow'];
  if (cleanAnswer(q, v) !== undefined) return null;
  if (q.type === 'rank') return ['pressAll'];
  if (q.type === 'number') return typeof v !== 'number' ? ['writeNumber'] : [q.least !== undefined && q.most !== undefined ? 'fromTo' : q.least !== undefined ? 'orMore' : 'orLess', { a: q.least, b: q.most }];
  return [q.type === 'date' ? 'chooseDay' : 'check'];
}

type Props = {
  survey: SurveyForm; about: Omit<About, 'round' | 'young'> & { young?: boolean }; load: Load; /** `lang`: the language it is answered in, or two together (“en+tr”). */ onSend: (answers: SurveyAnswers, name: string, lang: string) => Promise<Sent>; /** The survey in its other languages, a list of lines for each. */ words?: Record<string, Record<string, string>>; /** The language of a link made for one. */ lang?: string; asksName?: boolean; mine?: SurveyAnswers;
  /** The maker is trying it: a bar over it says so, and closes it. */ preview?: { onClose?: () => void };
  /** Somebody signed in goes back to where they were. */ done?: { /** A line of the page’s words. */ label: 'done' | 'toLesson' | 'toClass'; go: () => void };
  /** Under a page anyone can open: who to tell. */ foot?: ReactNode;
  /** Opened over a lesson: back to it without sending. */ leave?: () => void;
  /** Answers they left here before they sent them (unsent.ts), and where the ones they write now are kept. */ unsent?: { had: Unsent | null; /** False: only this page has them. */ keep: (u: Unsent) => boolean; drop: () => void; /** Anyone can use this page, so they stay for a short time. */ short?: boolean };
  /** What they sent can still be changed, until the survey closes. */ changeable?: boolean;
};
const row = (q: SurveyQ, v: SurveyAnswer | undefined) => (q.type === 'grid' ? (q.rows ?? []).findIndex((_, i) => !(((v as number[] | undefined)?.[i] ?? -1) >= 0)) : -1);

/** Where the server's reasons are among the page's words (functions/surveys/core.js). */
const WHY: Record<string, string> = { changed: 'changed', closed: 'shutNow', date: 'shutNow', full: 'shutNow', paused: 'shutNow', busy: 'busy', missing: 'mustAnswer', empty: 'answerOne', name: 'nameFirst' };
/** The languages people can have it in, and the one they start in: a link's, their maker's choice, their browser's, the main one. */
const langsOf = (survey: SurveyForm, about: Props['about']) => (about.langs?.length ? about.langs : [mainOf(survey)]);
const fits = (view: string | undefined, langs: string[]) => (view && pairOf(view).every((c) => c === undefined || langs.includes(c)) ? view : '');
export const startsIn = (langs: string[], ...views: (string | undefined)[]) => views.map((v) => fits(v?.replace('.', '+'), langs)).find(Boolean) || firstOf(langs, navigator.languages) || langs[0];

/** It waits for the words of the first language, so nobody sees them change. */
export function Answering(props: Props) {
  const langs = langsOf(props.survey, props.about), [view, setView] = useState(() => startsIn(langs, props.unsent?.had?.lang, props.lang, props.about.start)), say = useSay(fits(view, langs) || langs[0], props.words), was = useRef(say);
  if (say) was.current = say;
  if (!was.current) return <p className="sr-only" role="status">One moment…</p>;
  // Two languages together is offered to whoever was given it, and the link's or the class's own language is always one of these.
  const views = langs.length > 1 ? [...new Set([props.lang?.replace('.', '+'), props.about.start].filter((v): v is string => !!v?.includes('+') && !!fits(v, langs)).concat(langs))] : [];
  return <SayIn.Provider value={was.current}><Pages {...props} say={was.current} view={view} views={views} onView={setView} /></SayIn.Provider>;
}
const viewName = (v: string) => pairOf(v).filter(Boolean).map((c) => ownName(c!)).join(' + ');

function Pages({ survey: main, about, load, onSend, asksName, mine, preview, done, foot, leave, unsent, changeable, words, say, view, views, onView }: Props & { say: ReturnType<typeof sayIn>; view: string; views: string[]; onView: (v: string) => void }) {
  const [code, code2] = say.codes, { t, two, own } = say, survey = useMemo(() => inWords(main, words?.[code]), [main, words, code]), second = useMemo(() => (code2 ? inWords(main, words?.[code2]) : null), [main, words, code2]), q2 = useMemo(() => new Map(second ? questionsOf(second).map((q) => [q.id, q]) : []), [second]), s2 = (id: string) => second?.sections.find((x) => x.id === id);
  const [answers, setAnswers] = useState<SurveyAnswers>(unsent?.had?.answers ?? mine ?? {}), [at, setAt] = useState<'cover' | 'end' | string>('cover'), [way, setWay] = useState<1 | -1>(1);
  const [name, setName] = useState(unsent?.had?.name ?? ''), [wrong, setWrong] = useState<Record<string, [string, More?]>>({}), [busy, setBusy] = useState(false), [failed, setFailed] = useState<ReactNode>(''), [sent, setSent] = useState<Sent | null>(null);
  const page = useRef<HTMLDivElement>(null);
  // Something is written that hasn't been sent, `last` is the page they were on, and `clearing` asks before it all goes.
  const [some, setSome] = useState(!!unsent?.had), [clearing, setClearing] = useState(false), [saved, setSaved] = useState(true), last = useRef(unsent?.had?.at ?? ''), had = useRef(!!unsent?.had);
  const steps = useMemo(() => stepsOf(survey, answers), [survey, answers]), i = steps.findIndex((s) => s.key === at), step = steps[i], all = questionsOf(survey);
  // Nobody said which language it is in: each line goes the way its own letters do.
  const auto = code === 'en' ? 'auto' as const : undefined, title = words?.[code]?.title ?? (about.title || 'Survey'), title2 = code2 && (words?.[code2]?.title ?? about.title);
  const look = lookOf(survey), worn = useLook(look), { Page, Strip, Cover } = worn?.parts ?? {}, colour = surveyColour(about.colour, survey.look), numbers = useMemo(() => new Map(steps.flatMap((s) => s.questions).map((q, n) => [q.id, n + 1])), [steps]), total = numbers.size;

  useWholeWords(page, at, view, worn, survey);

  const go = (to: string, w: 1 | -1) => { setWay(w); setFailed(''); setWrong({}); setAt(to); };
  // Each page starts at its top, and a screen reader starts with its heading.
  const moved = useRef(false);
  // One question to write an answer to: the cursor is in its box, which a screen reader reads with its question. Not with a
  // finger, where a keyboard would come up over the page.
  useEffect(() => { if (!moved.current) { moved.current = true; return; } page.current?.scrollTo(0, 0); const box = step?.questions.length === 1 && ['short', 'text', 'number'].includes(step.questions[0].type) && matchMedia('(hover: hover) and (pointer: fine)').matches && page.current?.querySelector<HTMLElement>('.svy-q .svq-field'); (box || page.current?.querySelector<HTMLElement>('[data-start]'))?.focus({ preventScroll: true }); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  // Escape closes the preview, and the button that opened it has the keyboard again.
  const shut = useRef(preview?.onClose), before = useRef(document.activeElement as HTMLElement | null), closes = !!preview?.onClose; shut.current = preview?.onClose;
  useEffect(() => {
    if (!closes) return;
    const was = before.current, key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !(e.target instanceof HTMLSelectElement)) { e.preventDefault(); shut.current?.(); } };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); was?.focus({ preventScroll: true }); };
  }, [closes]);
  // A page that is no longer on the way (an answer before it changed) gives its place to the first.
  useEffect(() => { if (at !== 'cover' && at !== 'end' && i < 0) setAt(steps[0]?.key ?? 'cover'); }, [at, i]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => go(i > 0 ? steps[i - 1].key : 'cover', -1);
  useBackCloses(at !== 'cover' && at !== 'end', back);
  // What is written stays on this device until it is sent. Where that can't be, leaving loses it, so the browser asks.
  if (at !== 'cover' && at !== 'end') last.current = at;
  useEffect(() => { if (some && unsent && !preview && at !== 'end') setSaved(unsent.keep({ answers, name, at: last.current, ...(views.length ? { lang: view } : {}) })); }, [answers, name, at, some, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const started = some && !saved && at !== 'end' && !preview;
  useEffect(() => { if (!started) return; const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', stay); return () => window.removeEventListener('beforeunload', stay); }, [started]);

  const put = (id: string, v: SurveyAnswer | undefined) => { setAnswers((a) => { const { [id]: _was, ...rest } = a; return v === undefined ? rest : { ...rest, [id]: v }; }); setSome(true); setWrong((w) => { const { [id]: _w, ...rest } = w; return rest; }); setFailed(''); };
  const start = () => { if (asksName && !name.trim()) { setWrong({ name: ['nameFirst'] }); page.current?.querySelector<HTMLElement>('.svy-name input')?.focus(); return; } const to = steps.find((s) => s.key === last.current) ?? steps[0]; if (to) go(to.key, 1); };
  const over = () => { unsent?.drop(); last.current = ''; had.current = false; setSome(false); setClearing(false); setAnswers(mine ?? {}); setName(''); setWrong({}); page.current?.querySelector<HTMLElement>('[data-start]')?.focus({ preventScroll: true }); };
  const next = async () => {
    const no = Object.fromEntries(step.questions.flatMap((q) => { const p = problemOf(q, answers); return p ? [[q.id, p]] : []; }));
    if (Object.keys(no).length) {
      setWrong(no);
      const el = page.current?.querySelector<HTMLElement>(`[data-q="${Object.keys(no)[0]}"]`);
      const q = step.questions.find((x) => x.id === Object.keys(no)[0])!, empty = answered(answers[q.id]) ? row(q, answers[q.id]) : -1, to = (empty >= 0 && el?.querySelectorAll<HTMLElement>('.svq-row')[empty]) || el;
      to?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      to?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true });
      return;
    }
    if (i < steps.length - 1) return go(steps[i + 1].key, 1);
    if (!total || !steps.some((s) => s.questions.some((q) => answered(answers[q.id])))) return setFailed(two('answerOne'));
    setBusy(true); setFailed('');
    try { setSent(await onSend(answers, name.trim(), view)); unsent?.drop(); last.current = ''; setSome(false); go('end', 1); } catch (e) { const why = WHY[String((e as Error).cause ?? '')]; setFailed(say.codes.join() === 'en' && (e as Error).message ? (e as Error).message : two(why ?? 'failed')); }
    setBusy(false);
  };

  const teacher = about.inClass ? 'Your teacher' : about.by || 'The person who made it', they = about.inClass ? 'your teacher' : about.by || 'the person who made it', maker = { Who: teacher, who: they };
  const who = [about.by, about.org].filter(Boolean).join(' · ');
  const field = (q: SurveyQ) => (
    <section key={q.id} className="svy-q" data-q={q.id} data-kind={q.type}>
      <h2 dir={auto} id={`q-${q.id}`} tabIndex={-1} data-start={step?.questions[0] === q ? '' : undefined}>{survey.layout !== 'one' && <span className="svy-num">{numbers.get(q.id)}</span>}<span>{own(q.prompt, q2.get(q.id)?.prompt)}{q.needed && <span className="svy-needed">{two('needed')}</span>}</span></h2>
      <p dir={auto} id={`q-${q.id}-help`} className="svy-help" hidden={!q.help}>{own(q.help, q2.get(q.id)?.help)}</p>
      <AnswerInput q={q} q2={q2.get(q.id)} value={answers[q.id]} other={String(answers[otherKey(q.id)] ?? '')} onChange={(v) => put(q.id, v)} onOther={(t) => put(otherKey(q.id), t || undefined)} labelled={`q-${q.id}`} problem={wrong[q.id]?.[0]} load={load} anonymous={about.anonymous} />
      <p id={`q-${q.id}-problem`} className="svy-problem" role="alert">{wrong[q.id] && two(...wrong[q.id])}</p>
    </section>
  );
  const lk = { motif: survey.art ?? 'hills', tone: colour, at: at === 'cover' || at === 'end' ? at : 'step', i: Math.max(0, i), n: steps.length } as const;
  const lastOne = i === steps.length - 1, notShown = preview && at === 'end' ? all.filter((q) => !numbers.has(q.id)) : [];

  return (
    <div className="svy-frame" data-sv-look={worn?.k ?? look} data-wait={worn ? undefined : ''}><div className="svy" lang={code} dir={dirOf(code)} data-tall={isTall(code) || undefined} data-two={code2 ? '' : undefined} data-light-ok="" data-at={at === 'cover' || at === 'end' ? at : 'step'} data-layout={survey.layout} data-words={sizeOf(step?.questions.map((q) => ({ ...q, prompt: q.prompt + (q2.get(q.id)?.prompt ?? '') })))} data-title={titleSize([title, title2].filter(Boolean).join(' '))} data-left={step ? Math.min(3, steps.length - 1 - i) : undefined} style={{ ['--svy' as string]: colour }}>
      {Page && <Page {...lk} />}
      {preview && <div className="svy-preview" lang="en" dir="ltr" role="region" aria-label="Preview"><span><b>Preview</b> Try different answers. Nothing is sent.</span>{preview.onClose && <button type="button" className="btn small-btn" onClick={preview.onClose}>Close</button>}</div>}
      <div className="svy-page" ref={page}>
        {at === 'cover' ? (
          <div className="svy-cover">
            <div className="svy-front">
              {Cover && <Cover motif={lk.motif} tone={colour} mins={minutes(survey)} />}
              <span className="svy-logo">{about.logo ? <img src={about.logo} alt={about.org} /> : <><SuiteMark size={24} /><b>ELT Suite</b></>}</span>
              <div><h1 dir={auto} tabIndex={-1} data-start="">{own(title, title2)}</h1>{who && <p><bdi>{who}</bdi></p>}</div>
            </div>
            <form className="svy-open" onSubmit={(e) => { e.preventDefault(); start(); }} noValidate>
              {views.length > 1 && <fieldset className="svy-langs"><legend>{two('language')}</legend><div>{views.map((v) => { const [a, b] = pairOf(v); return <label key={v} data-on={v === view || undefined}><input type="radio" name="svy-lang" checked={v === view} onChange={() => onView(v)} /><span lang={a} dir={dirOf(a)}>{ownName(a)}</span>{b && <> + <span lang={b} dir={dirOf(b)}>{ownName(b)}</span></>}</label>; })}</div></fieldset>}
              {survey.intro.trim() && <p dir={auto} className="svy-intro">{own(survey.intro, second?.intro)}</p>}
              <div className="svy-who" data-anon={about.anonymous || undefined}>
                <UiIcon name={about.anonymous ? 'lock' : 'person'} size={22} />
                {about.anonymous
                  ? <div><p><b>{two('anon')}</b> {two('anonWho', maker)}</p><details className="svy-how"><summary>{two('how')}</summary><ul>{['how1', 'how2', 'how3', 'how4'].map((k) => <li key={k}>{two(k, maker)}</li>)}</ul></details></div>
                  : <p><b>{two('named', maker)}</b></p>}
              </div>
              {(about.ai || about.tr) && <p className="svy-ai">{two(about.ai && about.tr ? 'aiBoth' : about.tr ? 'aiSay' : 'aiSort')}</p>}
              {asksName && <label className="svy-name"><span>{two('yourName')}</span><input className="svq-field" dir={name ? 'auto' : undefined} autoComplete="name" maxLength={60} value={name} aria-invalid={!!wrong.name || undefined} aria-describedby="svy-name-wrong" onChange={(e) => { setName(e.target.value); setSome(true); setWrong({}); }} /><small id="svy-name-wrong" className="svy-problem" role="alert">{wrong.name && two(...wrong.name)}</small></label>}
              {mine && !some && <p>{two('already')}</p>}
              <button type="submit" className="svy-go" disabled={!steps.length}><span>{two(some && (had.current || last.current) ? 'goOn' : mine ? 'changeMine' : 'start')}</span></button>
              {(some || asksName) && !preview && <div className="svy-kept" data-none={!some || undefined}>
                {clearing ? <><p role="alert">{two('againAsk')}</p><span><button type="button" className="svy-back" onClick={over}><span>{two('del')}</span></button><button type="button" className="svy-back" autoFocus onClick={() => setClearing(false)}><span>{two('keep')}</span></button></span></>
                  : <><p>{two(!saved ? 'notKept' : unsent?.short ? 'onDeviceDays' : 'onDevice', { n: LINK_DAYS })}</p><button type="button" className="svy-back" onClick={() => setClearing(true)}><span>{two('again')}</span></button></>}
              </div>}
              {leave && <button type="button" className="svy-back svy-leave" onClick={leave}><span>{two('notNow')}</span></button>}
              <p className="svy-long">{[code, ...(code2 ? [code2] : [])].map((c, k) => { const l = k ? sayIn(c, words) : say, line = `${l.t(canSkip(survey) ? 'upTo' : 'questions', { n: all.length })} · ${l.t('minutes', { n: minutes(survey) })}`; return k ? <span key={c} className="svy-two" lang={c} dir={dirOf(c)}>{line}</span> : line; })}</p>
              {foot && <div className="svy-foot">{foot}</div>}
            </form>
          </div>
        ) : at === 'end' ? (
          <div className="svy-end">
            <span className="svy-done" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48"><path d="M13 25.2 20.6 32.6 35.5 16.6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <h1 dir={auto} tabIndex={-1} data-start="">{survey.end.title.trim() ? own(survey.end.title, second?.end.title) : two('thanks')}</h1>
            {survey.end.text.trim() && <p dir={auto} className="svy-intro">{own(survey.end.text, second?.end.text)}</p>}
            {sent?.result && <div className="svy-result"><small>{two('score', { n: sent.result.score })}</small>{sent.result.name && <b>{sent.result.name}</b>}{sent.result.text && <p>{sent.result.text}</p>}</div>}
            {!preview && <p className="svy-sent">{about.anonymous ? two('sentAnon', maker) : <>{two('sentNamed', maker)}{changeable && <> {two('canChange')}</>}</>}</p>}
            {preview ? <>
              {notShown.length > 0 && <div className="svy-ways" lang="en" dir="ltr"><b>Not shown this time</b><ul>{notShown.map((q) => <li key={q.id}>{q.prompt || 'A question with no words yet'}</li>)}</ul></div>}
              <button type="button" className="svy-go" lang="en" onClick={() => { setSent(null); go(steps[0].key, -1); }}>Try another way</button>
            </> : done ? <button type="button" className="svy-go" onClick={done.go}><span>{two(done.label)}</span></button> : <p className="svy-long">{two('closePage')}</p>}
            {!preview && changeable && !about.anonymous && <button type="button" className="svy-back svy-leave" onClick={() => { setSent(null); if (steps[0]) go(steps[0].key, -1); }}><span>{two('changeMine')}</span></button>}
            {foot && <div className="svy-foot">{foot}</div>}
          </div>
        ) : step && (
          <form className="svy-step" onSubmit={(e) => { e.preventDefault(); void next(); }} noValidate>
            {views.length > 1 && <span className="svy-lang"><select aria-label={t('language')} value={view} onChange={(e) => onView(e.target.value)}>{views.map((v) => <option key={v} value={v} lang={pairOf(v)[0]}>{viewName(v)}</option>)}</select><Chevron /></span>}
            <div className="svy-body" key={at} data-way={way}>
              {step.parts.map((x) => (
                <div key={x.section.id} className="svy-part">
                  {x.head && (x.section.title.trim() || x.section.text.trim()) && <header className="svy-section">{x.section.title.trim() && <h3 dir={auto}>{own(x.section.title, s2(x.section.id)?.title)}</h3>}{x.section.text.trim() && <p dir={auto}>{own(x.section.text, s2(x.section.id)?.text)}</p>}</header>}
                  {x.questions.map(field)}
                </div>
              ))}
            </div>
            <p className="svy-problem svy-failed" role="alert">{failed}</p>
            {survey.layout === 'all' && foot && <div className="svy-foot">{foot}</div>}
          </form>
        )}
        {step && Strip && <Strip {...lk} />}
      </div>
      {step && (
        <div className="svy-nav">
          <button type="button" className="svy-back" onClick={back}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{two('back')}</span></button>
          {steps.length > 1 && <span className="svy-way" role="progressbar" aria-label={t('howFar')} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={i + 1} aria-valuetext={t('of', { a: i + 1, b: steps.length })}><i style={{ width: `${((i + 1) / steps.length) * 100}%` }} /><b>{t('of', { a: i + 1, b: steps.length })}</b></span>}
          <button type="button" className="svy-go" disabled={busy} onClick={() => void next()}><span>{two(busy ? 'sending' : lastOne ? 'send' : 'next')}</span></button>
        </div>
      )}
    </div></div>
  );
}
