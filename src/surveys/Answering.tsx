import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { answered, cleanAnswer, otherKey, pathOf, questionsOf, type SurveyAnswer, type SurveyAnswers, type SurveyForm, type SurveyQ, type SurveySection } from '../../functions/surveys/model.js';
import { Mark as SuiteMark } from '../components/Mark';
import { useBackCloses } from '../lib/touch';
import { UiIcon } from '../components/UiIcon';
import { surveyColour } from './colour';
import { AnswerInput, type Load } from './AnswerInput';
import { minutes } from './making';
import type { About, Sent } from './store';
import { lookOf, sizeOf, titleSize, useLook } from './look';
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
/** What is wrong with an answer, in words for the person answering, or ''. */
export function problemOf(q: SurveyQ, answers: SurveyAnswers): string {
  const v = answers[q.id];
  if (!answered(v)) return q.needed ? (q.type === 'multi' ? 'Choose at least one answer.' : 'You must answer this question.') : '';
  if (q.type === 'grid' && q.needed && (q.rows ?? []).some((_, i) => !(((v as number[])[i] ?? -1) >= 0))) return 'Choose an answer in every row.';
  if (cleanAnswer(q, v) !== undefined) return '';
  if (q.type === 'rank') return 'Press all of them.';
  if (q.type === 'number') return typeof v !== 'number' ? 'Write a number, for example 3.' : q.least !== undefined && q.most !== undefined ? `Write a number from ${q.least} to ${q.most}.` : q.least !== undefined ? `Write ${q.least} or more.` : `Write ${q.most} or less.`;
  return q.type === 'date' ? 'Choose a day.' : 'Check this answer.';
}

type Props = {
  survey: SurveyForm; about: Omit<About, 'round' | 'young'> & { young?: boolean }; load: Load; onSend: (answers: SurveyAnswers, name: string) => Promise<Sent>; asksName?: boolean; mine?: SurveyAnswers;
  /** The maker is trying it: a bar over it says so, and closes it. */ preview?: { onClose?: () => void };
  /** Somebody signed in goes back to where they were. */ done?: { label: string; go: () => void };
  /** Under a page anyone can open: who to tell. */ foot?: ReactNode;
  /** Opened over a lesson: back to it without sending. */ leave?: () => void;
  /** Answers they left here before they sent them (unsent.ts), and where the ones they write now are kept. */ unsent?: { had: Unsent | null; /** False: only this page has them. */ keep: (u: Unsent) => boolean; drop: () => void; /** Anyone can use this page, so they stay for a short time. */ short?: boolean };
  /** What they sent can still be changed, until the survey closes. */ changeable?: boolean;
};
const row = (q: SurveyQ, v: SurveyAnswer | undefined) => (q.type === 'grid' ? (q.rows ?? []).findIndex((_, i) => !(((v as number[] | undefined)?.[i] ?? -1) >= 0)) : -1);

export function Answering({ survey, about, load, onSend, asksName, mine, preview, done, foot, leave, unsent, changeable }: Props) {
  const [answers, setAnswers] = useState<SurveyAnswers>(unsent?.had?.answers ?? mine ?? {}), [at, setAt] = useState<'cover' | 'end' | string>('cover'), [way, setWay] = useState<1 | -1>(1);
  const [name, setName] = useState(unsent?.had?.name ?? ''), [wrong, setWrong] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [failed, setFailed] = useState(''), [sent, setSent] = useState<Sent | null>(null);
  const page = useRef<HTMLDivElement>(null);
  // Something is written that hasn't been sent, `last` is the page they were on, and `clearing` asks before it all goes.
  const [some, setSome] = useState(!!unsent?.had), [clearing, setClearing] = useState(false), [saved, setSaved] = useState(true), last = useRef(unsent?.had?.at ?? '');
  const steps = useMemo(() => stepsOf(survey, answers), [survey, answers]), i = steps.findIndex((s) => s.key === at), step = steps[i], all = questionsOf(survey);
  const look = lookOf(survey), worn = useLook(look), { Page, Strip, Cover } = worn?.parts ?? {}, colour = surveyColour(about.colour, survey.look), numbers = useMemo(() => new Map(steps.flatMap((s) => s.questions).map((q, n) => [q.id, n + 1])), [steps]), total = numbers.size;

  const go = (to: string, w: 1 | -1) => { setWay(w); setFailed(''); setWrong({}); setAt(to); };
  // Each page starts at its top, and a screen reader starts with its heading.
  const moved = useRef(false);
  useEffect(() => { if (!moved.current) { moved.current = true; return; } page.current?.scrollTo(0, 0); page.current?.querySelector<HTMLElement>('[data-start]')?.focus({ preventScroll: true }); }, [at]);
  // A page that is no longer on the way (an answer before it changed) gives its place to the first.
  useEffect(() => { if (at !== 'cover' && at !== 'end' && i < 0) setAt(steps[0]?.key ?? 'cover'); }, [at, i]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => go(i > 0 ? steps[i - 1].key : 'cover', -1);
  useBackCloses(at !== 'cover' && at !== 'end', back);
  // What is written stays on this device until it is sent. Where that can't be, leaving loses it, so the browser asks.
  if (at !== 'cover' && at !== 'end') last.current = at;
  useEffect(() => { if (some && unsent && !preview && at !== 'end') setSaved(unsent.keep({ answers, name, at: last.current })); }, [answers, name, at, some]); // eslint-disable-line react-hooks/exhaustive-deps
  const started = some && !saved && at !== 'end' && !preview;
  useEffect(() => { if (!started) return; const stay = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', stay); return () => window.removeEventListener('beforeunload', stay); }, [started]);

  const put = (id: string, v: SurveyAnswer | undefined) => { setAnswers((a) => { const { [id]: _was, ...rest } = a; return v === undefined ? rest : { ...rest, [id]: v }; }); setSome(true); setWrong((w) => { const { [id]: _w, ...rest } = w; return rest; }); setFailed(''); };
  const start = () => { if (asksName && !name.trim()) { setWrong({ name: 'Write your name first.' }); page.current?.querySelector<HTMLElement>('.svy-name input')?.focus(); return; } const to = steps.find((s) => s.key === last.current) ?? steps[0]; if (to) go(to.key, 1); };
  const over = () => { unsent?.drop(); last.current = ''; setSome(false); setClearing(false); setAnswers(mine ?? {}); setName(''); setWrong({}); page.current?.querySelector<HTMLElement>('[data-start]')?.focus({ preventScroll: true }); };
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
    if (!total || !steps.some((s) => s.questions.some((q) => answered(answers[q.id])))) return setFailed('Answer at least one question. Then press Send.');
    setBusy(true); setFailed('');
    try { setSent(await onSend(answers, name.trim())); unsent?.drop(); last.current = ''; setSome(false); go('end', 1); } catch (e) { setFailed((e as Error).message || 'We couldn’t send your answers. Check your connection and try again. Your answers are still here.'); }
    setBusy(false);
  };

  const teacher = about.inClass ? 'Your teacher' : about.by || 'The person who made it', they = about.inClass ? 'your teacher' : about.by || 'the person who made it';
  const who = [about.by, about.org].filter(Boolean).join(' · ');
  const field = (q: SurveyQ) => (
    <section key={q.id} className="svy-q" data-q={q.id} data-kind={q.type}>
      <h2 dir="auto" id={`q-${q.id}`} tabIndex={-1} data-start={step?.questions[0] === q ? '' : undefined}>{survey.layout !== 'one' && <span className="svy-num">{numbers.get(q.id)}</span>}<span>{q.prompt}{q.needed && <span className="svy-needed">You must answer this.</span>}</span></h2>
      <p id={`q-${q.id}-help`} dir="auto" className="svy-help" hidden={!q.help}>{q.help}</p>
      <AnswerInput q={q} value={answers[q.id]} other={String(answers[otherKey(q.id)] ?? '')} onChange={(v) => put(q.id, v)} onOther={(t) => put(otherKey(q.id), t || undefined)} labelled={`q-${q.id}`} problem={wrong[q.id]} load={load} anonymous={about.anonymous} />
      <p id={`q-${q.id}-problem`} className="svy-problem" role="alert">{wrong[q.id]}</p>
    </section>
  );
  const lk = { motif: survey.art ?? 'hills', tone: colour, at: at === 'cover' || at === 'end' ? at : 'step', i: Math.max(0, i), n: steps.length } as const;
  const lastOne = i === steps.length - 1, notShown = preview && at === 'end' ? all.filter((q) => !numbers.has(q.id)) : [];

  return (
    <div className="svy-frame" data-sv-look={worn?.k ?? look} data-wait={worn ? undefined : ''}><div className="svy" data-light-ok="" data-at={at === 'cover' || at === 'end' ? at : 'step'} data-layout={survey.layout} data-words={sizeOf(step?.questions)} data-title={titleSize(about.title)} data-left={step ? Math.min(3, steps.length - 1 - i) : undefined} style={{ ['--svy' as string]: colour }}>
      {Page && <Page {...lk} />}
      {preview && <div className="svy-preview" role="region" aria-label="Preview"><span><b>Preview</b> Try it each way. Nothing is sent.</span>{preview.onClose && <button type="button" className="btn small-btn" onClick={preview.onClose}>Close</button>}</div>}
      <div className="svy-page" ref={page}>
        {at === 'cover' ? (
          <div className="svy-cover">
            <div className="svy-front">
              {Cover && <Cover motif={lk.motif} tone={colour} mins={minutes(survey)} />}
              <span className="svy-logo">{about.logo ? <img src={about.logo} alt={about.org} /> : <><SuiteMark size={24} /><b>ELT Suite</b></>}</span>
              <div><h1 dir="auto" tabIndex={-1} data-start="">{about.title || 'Survey'}</h1>{who && <p>{who}</p>}</div>
            </div>
            <form className="svy-open" onSubmit={(e) => { e.preventDefault(); start(); }} noValidate>
              {survey.intro.trim() && <p dir="auto" className="svy-intro">{survey.intro}</p>}
              <div className="svy-who" data-anon={about.anonymous || undefined}>
                <UiIcon name={about.anonymous ? 'lock' : 'person'} size={22} />
                {about.anonymous
                  ? <div><p><b>Your answers are anonymous.</b> {teacher} can’t see who wrote them.</p><details className="svy-how"><summary>How this works</summary><ul><li>Nobody sees any answers until the survey closes. Then {they} sees all the answers together, without names.</li><li>If fewer than five people answer, nobody sees the answers.</li><li>{teacher} reads what you write word for word. Don’t write your name, or anything that shows who you are.</li><li>If everybody chooses the same answer, {they} knows that you chose it too.</li></ul></details></div>
                  : <p><b>{teacher} can see your name and your answers.</b></p>}
              </div>
              {about.ai && <p className="svy-ai">AI may help to sort what people write. Names are taken out first.</p>}
              {asksName && <label className="svy-name"><span>Your name</span><input className="svq-field" autoComplete="name" maxLength={60} value={name} aria-invalid={!!wrong.name || undefined} aria-describedby="svy-name-wrong" onChange={(e) => { setName(e.target.value); setSome(true); setWrong({}); }} /><small id="svy-name-wrong" className="svy-problem" role="alert">{wrong.name}</small></label>}
              {mine && !some && <p>You’ve answered this survey. You can change your answers until it closes.</p>}
              <button type="submit" className="svy-go" disabled={!steps.length}>{some ? 'Go on with the survey' : mine ? 'Change my answers' : 'Start'}</button>
              {some && !preview && <div className="svy-kept">
                {clearing ? <><p role="alert">Delete the answers you haven’t sent, and start again?</p><span><button type="button" className="svy-back" onClick={over}>Delete them</button><button type="button" className="svy-back" autoFocus onClick={() => setClearing(false)}>Keep them</button></span></>
                  : <><p>{saved ? `The answers you haven’t sent are on this device only${unsent?.short ? `, for ${LINK_DAYS} days. If other people use this device, press Start again when you finish` : ''}.` : 'You haven’t sent your answers yet. They go if you close this page.'}</p><button type="button" className="svy-back" onClick={() => setClearing(true)}>Start again</button></>}
              </div>}
              {leave && <button type="button" className="svy-back svy-leave" onClick={leave}>Not now</button>}
              <p className="svy-long">{all.length === 1 ? '1 question' : `${all.length} questions`} · about {minutes(survey) === 1 ? '1 minute' : `${minutes(survey)} minutes`}</p>
              {foot && <div className="svy-foot">{foot}</div>}
            </form>
          </div>
        ) : at === 'end' ? (
          <div className="svy-end">
            <span className="svy-done" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48"><path d="M13 25.2 20.6 32.6 35.5 16.6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <h1 dir="auto" tabIndex={-1} data-start="">{survey.end.title.trim() || 'Thank you'}</h1>
            {survey.end.text.trim() && <p dir="auto" className="svy-intro">{survey.end.text}</p>}
            {sent?.result && <div className="svy-result"><small>Your score: {sent.result.score}</small>{sent.result.name && <b>{sent.result.name}</b>}{sent.result.text && <p>{sent.result.text}</p>}</div>}
            {!preview && <p className="svy-sent">{about.anonymous ? `Your answers are sent. ${teacher} can’t see who wrote them, so you can’t change them now.` : `${teacher} has your answers.${changeable ? ' You can change them until the survey closes.' : ''}`}</p>}
            {preview ? <>
              {notShown.length > 0 && <div className="svy-ways"><b>Not shown this time</b><ul>{notShown.map((q) => <li key={q.id}>{q.prompt || 'A question with no words yet'}</li>)}</ul></div>}
              <button type="button" className="svy-go" onClick={() => { setSent(null); go(steps[0].key, -1); }}>Try another way</button>
            </> : done ? <button type="button" className="svy-go" onClick={done.go}>{done.label}</button> : <p className="svy-long">You can close this page now.</p>}
            {!preview && changeable && !about.anonymous && <button type="button" className="svy-back svy-leave" onClick={() => { setSent(null); if (steps[0]) go(steps[0].key, -1); }}>Change my answers</button>}
            {foot && <div className="svy-foot">{foot}</div>}
          </div>
        ) : step && (
          <form className="svy-step" onSubmit={(e) => { e.preventDefault(); void next(); }} noValidate>
            <div className="svy-body" key={at} data-way={way}>
              {step.parts.map((x) => (
                <div key={x.section.id} className="svy-part">
                  {x.head && (x.section.title.trim() || x.section.text.trim()) && <header className="svy-section">{x.section.title.trim() && <h3 dir="auto">{x.section.title}</h3>}{x.section.text.trim() && <p dir="auto">{x.section.text}</p>}</header>}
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
          <button type="button" className="svy-back" onClick={back}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Back</button>
          {steps.length > 1 && <span className="svy-way" role="progressbar" aria-label="How far you are" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={i + 1} aria-valuetext={`${i + 1} of ${steps.length}`}><i style={{ width: `${((i + 1) / steps.length) * 100}%` }} /><b>{i + 1} of {steps.length}</b></span>}
          <button type="button" className="svy-go" disabled={busy} onClick={() => void next()}>{busy ? 'Sending…' : lastOne ? 'Send' : 'Next'}</button>
        </div>
      )}
    </div></div>
  );
}
