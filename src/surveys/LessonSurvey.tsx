import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { questionsOf, resultFor } from '../../functions/surveys/model.js';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { useAuth } from '../lib/auth';
import { audioUrl } from '../lib/media';
import { useBackCloses } from '../lib/touch';
import { Answering } from './Answering';
import type { ClassSurvey, LessonSurvey as Held } from './inLesson';
import { answersCount } from './store';
import { desk, doorPicture, lookIn, openNow, roundNow, sendTo, useSurveyState, whyNot, type Look, type Shut } from './store';
import { keepUnsent, unsentFor } from './unsent';
import { dropUnsent, placeOf } from './unsentPlaces';
import { usePlace } from './usePlace';
import './making.css';

// A survey from the Surveys app in a lesson: its name, whether names go with the answers, and one button. A learner answers it
// over the lesson, on the same page a link opens; its teacher asks the class here and goes to the answers. Nothing about who
// has answered an anonymous survey is said to the teacher, here or anywhere.

type Me = { uid: string; learnerId: string; name: string };
const LEARNER: Record<Shut, string> = {
  gone: 'This survey isn’t open yet. Your teacher opens it.', yours: 'This is your survey.', done: 'Thank you. You’ve answered this survey.',
  closed: 'This survey is closed.', date: 'This survey is closed.', full: 'This survey is closed.',
  paused: 'This survey is closed for now.', proxy: 'This survey is anonymous, so only the learner can see whether they’ve answered it.',
};

/** Who can see who answered: for the teacher, and in the simplest words for a learner. */
const whoWords = (anonymous: boolean, learner: boolean) => (learner ? anonymous ? 'No names' : 'With your name' : anonymous ? 'Anonymous' : 'With names');
export function LessonSurvey({ attrs, classId, itemId, className, me, teacher, still }: { attrs: Held; classId?: string; itemId?: string; className?: string; me?: Me; teacher?: boolean; /** In the lesson editor: nothing to press. */ still?: boolean }) {
  const n = attrs.form ? questionsOf(attrs.form).length : 0, [told, setTold] = useState<boolean>(), anonymous = told ?? attrs.anonymous;
  return (
    <section className="sv-block svl" data-point-own data-survey-id={attrs.id}>
      <span className="sv-head"><span className="eyebrow">Survey</span></span>
      <h3 className="sv-title">{attrs.title || 'Survey'}</h3>
      <p className="svl-who"><UiIcon name={anonymous ? 'lock' : 'person'} size={16} /> {whoWords(anonymous, !teacher && !!me)} · {n === 1 ? '1 question' : `${n} questions`}</p>
      {!attrs.survey ? <p className="hint">Choose a survey in the settings.</p> : still ? null
        : teacher && classId ? <Asking attrs={attrs} classId={classId} itemId={itemId} className={className} />
        : me && classId ? <Learner attrs={attrs} classId={classId} itemId={itemId} uid={me.uid} onTold={setTold} /> : <Preview attrs={attrs} />}
    </section>
  );
}

/** Beside the lessons of a class: a learner who hasn't answered yet has the survey straight away. */
export function ClassSurveyCard({ held, title, itemId, classId, className, teacher, closed }: { held: ClassSurvey; title: string; itemId: string; classId: string; className: string; teacher?: boolean; /** The class is archived. */ closed?: boolean }) {
  const { user } = useAuth(), attrs = useMemo<Held>(() => ({ ...held, title, id: held.survey, form: null, when: {} }), [held, title]), [told, setTold] = useState<boolean>(), anonymous = told ?? held.anonymous;
  return (
    <section className="bs-card svl svl-alone">
      <p className="svl-who"><UiIcon name={anonymous ? 'lock' : 'person'} size={16} /> {whoWords(anonymous, !teacher)} · {held.n === 1 ? '1 question' : `${held.n} questions`}</p>
      {teacher ? <Asking attrs={attrs} classId={classId} itemId={itemId} className={className} beside onTold={setTold} /> : closed ? <p className="hint">This survey is closed.</p> : user && <Learner attrs={attrs} classId={classId} itemId={itemId} uid={user.uid} straight onTold={setTold} />}
    </section>
  );
}

/** The page people answer on, over the lesson. */
function Over({ children, onClose, name }: { children: React.ReactNode; onClose: () => void; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  useBackCloses(true, onClose);
  // What is behind it can't be reached, and the button that opened it has the focus again afterwards.
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, rest = [...document.body.children].filter((x): x is HTMLElement => x instanceof HTMLElement && x !== box.current && !x.inert);
    rest.forEach((x) => { x.inert = true; });
    box.current?.querySelector<HTMLElement>('[data-start]')?.focus({ preventScroll: true });
    return () => { rest.forEach((x) => { x.inert = false; }); was?.focus({ preventScroll: true }); };
  }, []);
  return createPortal(<div ref={box} className="svl-over" role="dialog" aria-modal="true" aria-label={name}>{children}</div>, document.body);
}

function Learner({ attrs, classId, itemId, uid, straight, onTold }: { attrs: Held; classId: string; itemId?: string; uid: string; /** Whether names go with the answers, as the survey itself says: what the class holds is a copy. */ onTold?: (anonymous: boolean) => void; /** It opens by itself the first time: it is what they came for. */ straight?: boolean }) {
  const door = useMemo(() => ({ id: attrs.survey, classId, ...(itemId ? { itemId } : {}) }), [attrs.survey, classId, itemId]);
  const [look, setLook] = useState<Look | null>(null), [lost, setLost] = useState(''), [open, setOpen] = useState(false), [once, setOnce] = useState(() => crypto.randomUUID());
  const read = useCallback(() => { setLost(''); return lookIn(door).then((l) => { setLook(l); if (l.about) onTold?.(l.about.anonymous); }, (e) => setLost(whyNot(e, 'We couldn’t open this survey. Check your connection and try again.'))); }, [door, onTold]);
  useEffect(() => { setLook(null); void read(); }, [read, uid]);
  // What they wrote here before and haven't sent (unsent.ts): looked for each time it is opened and closed.
  const place = placeOf(door, uid), had = useMemo(() => unsentFor(place, look), [place, look, open]);
  const first = useRef(!!straight);
  useEffect(() => { if (!look || !first.current) return; first.current = false; if (look.open && !look.mine) setOpen(true); }, [look]);
  const load = useCallback((m: string) => doorPicture(door)(m), [door]);
  // Whether it is still open is asked again as they start.
  const start = async () => { await read(); setOpen(true); };
  const done = () => { setOpen(false); setOnce(crypto.randomUUID()); void read(); };
  if (lost) return <p className="svl-row"><span role="alert">{lost}</span><button type="button" className="btn small-btn" onClick={() => void read()}>Try again</button></p>;
  if (!look) return <p className="hint" role="status">One moment…</p>;
  if (!look.open) return <p className="svl-row"><span role="status">{LEARNER[look.why]}</span>{(look.why === 'gone' || look.why === 'paused') && <button type="button" className="btn small-btn" onClick={() => void read()}>Look again</button>}</p>;
  return <>
    <p className="svl-row">{look.mine && <span>Thank you. You’ve answered this survey.</span>}<button type="button" className={look.mine ? 'btn small-btn' : 'btn primary'} onClick={() => void start()}>{look.mine ? 'Change my answers' : had ? 'Go on with the survey' : 'Answer the survey'}</button></p>
    {open && <Over name={attrs.title || 'Survey'} onClose={() => setOpen(false)}>
      <Answering survey={look.survey} about={look.about} load={load} mine={look.mine} unsent={{ had, keep: (u) => keepUnsent(place, look, u), drop: () => dropUnsent(place) }} changeable={!look.about.anonymous} onSend={sendTo(door, look, once)} leave={() => setOpen(false)} done={{ label: straight ? 'Back to the class' : 'Back to the lesson', go: done }} />
    </Over>}
  </>;
}

/** Trying it, as somebody who can't answer it here: nothing is sent. */
function Preview({ attrs }: { attrs: Held }) {
  const [open, setOpen] = useState(false), load = useCallback((m: string) => audioUrl('doc:' + attrs.survey, m).catch(() => ''), [attrs.survey]);
  if (!attrs.form) return null;
  const about = { title: attrs.title, by: attrs.by, org: '', logo: '', colour: attrs.form.colour ?? '', anonymous: attrs.anonymous };
  return <>
    <p className="svl-row"><button type="button" className="btn small-btn" onClick={() => setOpen(true)}>Preview the survey</button></p>
    {open && <Over name={attrs.title || 'Survey'} onClose={() => setOpen(false)}><Answering survey={attrs.form} about={about} load={load} preview={{ onClose: () => setOpen(false) }} onSend={async (a) => ({ saved: true, result: resultFor(attrs.form!, a) })} /></Over>}
  </>;
}

const SHUT_HERE = { hidden: 'This is hidden from learners.', locked: 'This is locked.', topic: 'Its topic is hidden or locked.', task: 'Its task is hidden or locked.', few: 'Its task is for fewer than five learners, so nobody can answer an anonymous survey here.' };
/** Its teacher: whether this class can answer it, and the way to the answers. */
export function Asking({ attrs, classId, itemId, className = 'this class', pane, beside, onTold }: { onTold?: (anonymous: boolean) => void; attrs: Held; classId: string; /** What it stands in. */ itemId?: string; className?: string; /** On its own in the class: no copy of the questions to try. */ beside?: boolean; /** In the settings: the lesson shows the rest. */ pane?: boolean }) {
  const { user } = useAuth(), mine = !!user && user.uid === attrs.owner, state = useSurveyState(attrs.survey, mine);
  const [busy, setBusy] = useState(false), [wrong, setWrong] = useState('');
  useEffect(() => { if (state?.rounds.length) onTold?.(state.anonymous); }, [state?.anonymous, state?.rounds.length, onTold]);
  const anonymous = state?.locked ? state.anonymous : attrs.anonymous, place = usePlace(attrs.survey, anonymous, classId, mine ? itemId : undefined);
  if (!mine) return <><p className="hint">{attrs.by || 'A colleague'} made this survey. They choose who can answer it, and they see the answers.</p>{!pane && !beside && <Preview attrs={attrs} />}</>;
  if (state === undefined) return <p className="hint" role="status">One moment…</p>;
  const round = roundNow(state), open = openNow(round), to = state?.to.classes[classId], asked = !!to, here = !!to && (!to.via || !itemId || to.via.includes(itemId)), shut = place === undefined || place === 'open' || place === 'gone' ? '' : SHUT_HERE[place];
  const go = async () => {
    const how = anonymous ? 'Their answers are anonymous.' : 'You see each learner’s name with their answers.';
    if (!(await ask(asked ? `Open “${attrs.title}” again? Everyone it was sent to can answer. ${how}` : `Ask ${className} to answer “${attrs.title}”? ${how}${state?.locked ? '' : ' You can’t change this after the first answer.'}`, { ok: asked ? 'Open the survey again' : 'Ask the class' }))) return;
    setBusy(true); setWrong('');
    try {
      // Until somebody has answered, it goes out as it is now.
      if (!open || !round?.count) await desk(attrs.survey, 'start');
      // Asked through this lesson: hiding, locking or deleting it stops the class's answers.
      if (!here) await desk(attrs.survey, 'to', { classes: [...new Set([...Object.keys(state?.to.classes ?? {}), classId])], ...(itemId ? { via: { classId, itemId } } : {}) });
    } catch (e) { setWrong(whyNot(e, 'We couldn’t ask the class. Check your connection and try again.')); }
    setBusy(false);
  };
  return <>
    <p className="svl-row">
      <span role="status">{!asked ? 'Learners in this class can’t answer it yet.' : round?.hidden ? `${open ? shut && to?.via ? 'Closed here for now.' : 'Open.' : 'Closed.'} ${open ? 'It’s anonymous, so you see the answers when you close the survey.' : round.few ? 'Fewer than five people answered, so nobody sees the answers.' : ''}` : !asked ? 'Learners in this class can’t answer it yet.' : open && shut && to?.via ? `Closed here for now. ${answersCount(round!.count)} so far, from everyone asked.` : open ? `Open. ${answersCount(round!.count)} so far, from everyone asked.` : `Closed. ${answersCount(round?.count ?? 0)}.`}</span>
      {(!asked || !open) && !round?.final && <button type="button" className="btn small-btn" disabled={busy} onClick={() => void go()}>{busy ? 'One moment…' : asked ? 'Open the survey again' : 'Ask this class'}</button>}
      {(!!round?.count || round?.hidden) && <a className="btn small-btn" href={`/doc/${attrs.survey}?tab=${round.hidden ? 'answers' : 'dashboard'}`} target="_blank" rel="noopener">{round.hidden && open ? 'Go to the survey' : 'See the answers'}</a>}
      {beside && <a className="btn small-btn" href={`/doc/${attrs.survey}`} target="_blank" rel="noopener">Open in Surveys</a>}
    </p>
    {asked && open && shut && <p className="hint" role="status">{shut} {!to?.via ? 'You sent the survey to this class too, so learners can still answer it there.' : 'Learners can’t answer from here until you open it. The answers you have stay.'}</p>}
    {wrong && <p className="error" role="alert">{wrong}</p>}
    {!pane && !beside && <Preview attrs={attrs} />}
  </>;
}
