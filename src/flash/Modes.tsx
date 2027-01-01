import { playUrl, stopSaying, usePrepare } from '../lib/aiVoice';
import { useSay, type Saying } from '../lib/useSay';
import { SayButton as SayPress } from '../components/SayButton';
import { numberPressed, pressed, useShortcutPlace } from '../lib/shortcuts';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NSelect } from '../components/Select';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UiIcon } from '../components/UiIcon';
import { Glyph } from '../components/CommandIcons';
import { ask } from '../lib/ask';
import type { Card, FlashConfig } from '../lib/flash';
import { FlashCard } from './FlashCard';
import { useCardSwipe } from './swipeCard';
import { byTouch } from '../lib/touch';
import { PhoneFoot, PhoneHead, PhoneSheet, SheetRow, usePhone } from '../components/phone';
import { Full } from './Full';
import { askedIn, QuestionCard, RoundEnd, Steps } from './QuestionCard';
import { PractiseSession, sessionReady } from './Session';
import {
  canHearSide, check, choices, known, learning, listening, listenOf, makeTest, normalise, promptOf, readSide, saidOn, saysOn, revealed, rolesOf, saidKnown, showsFront, shuffle, sidesOf, summarise, targetFirst,
  useProgress, withGap, type Accent, type ProgressAt, type ProgressScope, type Ask, type Progress, type Question, type Sides, type Study, type Verdict,
} from './study';
import { CueLine, IpaLine, MarksOf, Words } from './CardText';
import { askable } from './sides';
import { choiceOutcome, matchOutcome, ruleFor, testPercent, trueFalseOutcome, writtenOutcome, type Outcome } from './scoring';
import { sessionId, type Attempt, type CardProgress, type Help, type Played, type PromptKind } from './evidence';
import { BUCKET_LABEL, inBucket, leftToDo, type Bucket, type DoneRule } from './classReport';
import { comesBack, NEW_PER_SESSION, RATINGS, reviewPlan, reviewSays, whenLabel } from './review';
import { Ring } from './Hero';
import { endMark } from '../lib/fullStop';
import './modes.css';
import './phone-cards.css';

// Studying a set: flashcards with know / still learning, Learn (rounds that move from choosing to
// writing), Test, Match, Spell and Review (spaced repetition). Progress is saved for each person.

export type Mode = 'flashcards' | 'learn' | 'write' | 'test' | 'match' | 'spell' | 'review';
export const MODES: { k: Mode; label: string; about: string; /** A few words, for a phone. */ brief: string; icon: string }[] = [
  { k: 'flashcards', label: 'Flashcards', about: 'Turn the cards over and sort them into know and still learning.', brief: 'Turn the cards over', icon: 'storyboard' },
  { k: 'learn', label: 'Learn', about: 'Short rounds. Choose the answer first, then write it.', brief: 'Choose the answer, then write it', icon: 'check' },
  { k: 'write', label: 'Write', about: 'See the meaning and write the word.', brief: 'Write the word', icon: 'edit' },
  { k: 'test', label: 'Test', about: 'A practice test with the question types you choose.', brief: 'See how much you know', icon: 'quiz' },
  { k: 'match', label: 'Match', about: 'Match the pairs against the clock.', brief: 'Find the pairs, with a clock', icon: 'timer' },
  { k: 'spell', label: 'Spell', about: 'Listen and write the word.', brief: 'Listen and write', icon: 'mic' },
  { k: 'review', label: 'Review', about: 'The cards that are due today. They’re spaced out to help you remember them.', brief: 'The cards due today', icon: 'calendar' },
];

export type Opts = { ask: Ask; starred: boolean; accent: Accent; audio: boolean };
const OPTS_KEY = 'll.flashStudy';
const readOpts = (): Opts => { try { return { ask: 'back', starred: false, accent: 'en-GB', audio: false, ...JSON.parse(localStorage.getItem(OPTS_KEY) || '{}') }; } catch { return { ask: 'back', starred: false, accent: 'en-GB', audio: false }; } };
// The study options as last chosen, so the set page counts due cards as Review will open them.
export const studyOptions = readOpts;

export const Speaker = ({ size = 16 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>;
const Chev = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>;

// The ways to study a set. A deck in a lesson or a class passes the ways its teacher chose (modes),
// where progress is saved (at), whose it is (scope: a pair or group, or a teacher's preview, never
// changes a learner's record) and which side learners answer with (ask). In a class it also passes
// what counts as done, so the learner sees what is left.
// The way “Practise these” opens: one that asks for answers first, so cards can become known.
const PRACTISE_WITH: Mode[] = ['learn', 'write', 'flashcards', 'spell', 'test', 'match', 'review'];
// Practice time: the taps and keys while a way of studying is open (saved with a class only).
export function usePracticeTime(study: Study, on: boolean) {
  useEffect(() => {
    if (!on) return;
    const beat = () => study.active();
    const hidden = () => { if (document.visibilityState === 'hidden') study.rest(); };
    const leave = () => study.rest();
    beat();
    window.addEventListener('pointerdown', beat, true);
    window.addEventListener('keydown', beat, true);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pointerdown', beat, true); window.removeEventListener('keydown', beat, true); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('pagehide', leave); study.rest(); };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function StudyHub({ set, cfg, cards, owner, learners, start = null, modes, at, scope = 'own', ask: askAs, title, name, done, onClose }: { set: string; cfg: FlashConfig; cards: Card[]; owner: boolean; learners?: ClassRecord[]; start?: Mode | null; modes?: Mode[]; at?: ProgressAt; scope?: ProgressScope; ask?: Ask; title?: string; /** What learners know the set as. */ name?: string; done?: DoneRule; onClose?: () => void }) {
  useShortcutPlace(['flashcards']);
  const study = useProgress(set, at, scope), phone = usePhone();
  const [mode, setMode] = useState<Mode | null>(start ?? (modes?.length === 1 && !ASKS.includes(modes[0]) ? modes[0] : null));
  // Opened straight into one way: closing that goes back to the set. After “All ways to study”, back to those.
  const [straight, setStraight] = useState(!!start);
  // Opening the set, then each way of studying, is noted for the teacher (in a class only).
  useEffect(() => { study.opened(mode ?? undefined); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  // One session that mixes the ways, on the whole screen (Session.tsx).
  const [session, setSession] = useState(false);
  usePracticeTime(study, !!mode || session);
  // The cards behind a count (“6 still learning”), open as a list, and the ones being practised.
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [subset, setSubset] = useState<{ b: Bucket; ids: string[] } | null>(null);
  const [opts, setOptsState] = useState<Opts>(() => ({ ...readOpts(), ...(askAs ? { ask: askAs } : {}) }));
  // Write asks for the other side from the one answered with: the word, unless that side has the meaning.
  const wordAt = cfg.back.includes(rolesOf(cfg).target ?? '') && !cfg.front.includes(rolesOf(cfg).target ?? '') ? 'back' : 'front', writesMeaning = opts.ask === wordAt;
  const list = (modes ? MODES.filter((m) => modes.includes(m.k)) : MODES).map((m) => (m.k === 'write' && writesMeaning ? { ...m, about: 'See the word and write the meaning.', brief: 'Write the meaning' } : m));
  const setOpts = (o: Partial<Opts>) => setOptsState((cur) => { const n = { ...cur, ...o }; try { localStorage.setItem(OPTS_KEY, JSON.stringify(n)); } catch { /* fine */ } return n; });
  const [optsOpen, setOptsOpen] = useState(false);
  // Spell uses each card's recording, else the AI voice; with no words to write it is off and says why.
  const heard = useMemo(() => listening(cfg, cards), [cfg, cards]);
  // The words that are already made come at once; the rest are made as the learner gets near them.
  usePrepare(useMemo(() => saidOn(cfg, cards, opts.accent), [cfg, cards, opts.accent]), { make: false });
  const pool = useMemo(() => (subset ? cards.filter((c) => subset.ids.includes(c.id)) : opts.starred ? cards.filter((c) => study.progress[c.id]?.star) : cards), [cards, opts.starred, study.progress, subset]);
  const counts = useMemo(() => {
    let k = 0, l = 0, s = 0, said = 0;
    for (const c of cards) { const p = study.progress[c.id]; if (known(p)) k++; else { if (learning(p)) l++; if (saidKnown(p)) said++; } if (p?.star) s++; }
    // The same rule as the cards Review opens: due now, among starred cards when only those are studied.
    const plan = reviewPlan(cards, study.progress, { starred: opts.starred });
    return { known: k, learning: l, fresh: cards.length - k - l, due: plan.due.length, next: plan.next, starred: s, said };
  }, [cards, study.progress, opts.starred]);
  if (!cards.length) return <div className="ma-empty"><strong>No cards yet</strong><span className="hint">Add a few words to the set, then practise them.</span></div>;
  const props = { set, cfg, cards: pool, all: cards, study, opts };
  // Closing it goes back to where it was opened: the ways to study, or the set.
  const leave = () => { setMode(null); setSubset(null); stopSaying(); if (straight) onClose?.(); };
  const Asked = mode === 'learn' ? Learn : mode === 'write' ? Write : mode === 'spell' ? Spell : null;
  const asked = Asked && <MarksOf cfg={cfg} cards={cards}><Asked {...props} cards={pool.length ? pool : cards} onClose={leave} /></MarksOf>;
  if (asked && straight) return asked;
  // On a phone the cards have the whole screen.
  if (mode === 'flashcards' && phone && pool.length) return <MarksOf cfg={cfg} cards={cards}><Flashcards {...props} full={{ name: name ?? title, back: straight && onClose ? name ?? title ?? 'your set' : list.length === 1 ? 'your progress' : 'all ways to study', leave }} /></MarksOf>;
  if (mode && !Asked && phone && pool.length) {
    const full: OnPhone = { name: name ?? title, back: straight && onClose ? name ?? title ?? 'your set' : list.length === 1 ? 'your progress' : 'all ways to study', leave };
    return <MarksOf cfg={cfg} cards={cards}>{mode === 'test' ? <Test {...props} full={full} /> : mode === 'match' ? <Match {...props} full={full} /> : <Review {...props} full={full} />}</MarksOf>;
  }
  if (mode && !Asked) {
    return (
      <MarksOf cfg={cfg} cards={cards}>
      <div className="st">
        <div className="st-top">
          <button type="button" className="btn small-btn" onClick={() => (setMode(null), setSubset(null), setStraight(false), stopSaying())}><UiIcon name="back" size={14} /> {list.length === 1 ? 'Your progress' : 'All ways to study'}</button>
          <strong className="st-mode-name">{MODES.find((m) => m.k === mode)?.label}</strong>
          {subset ? <span className="st-pill">{BUCKET_LABEL[subset.b]}: {subset.ids.length === 1 ? '1 card' : `${subset.ids.length} cards`}</span> : opts.starred && <span className="st-pill"><UiIcon name="star" size={12} /> Starred only</span>}
        </div>
        {!pool.length ? <div className="ma-empty"><strong>No starred cards</strong><span className="hint">Star cards while you study, or turn off Starred only.</span></div>
          : mode === 'flashcards' ? <Flashcards {...props} />
          : mode === 'test' ? <Test {...props} />
          : mode === 'match' ? <Match {...props} />
          : <Review {...props} />}
      </div>
      </MarksOf>
    );
  }
  const pct = (n: number) => `${cards.length ? (n / cards.length) * 100 : 0}%`;
  // “Practise these 6”: the cards behind the count, in a way that asks for answers when there is one.
  const practise = (b: Bucket, ids: string[]) => {
    const can = list.filter((m) => !(m.k === 'spell' && !heard.on)).map((m) => m.k);
    const way = PRACTISE_WITH.find((m) => can.includes(m) && (m !== 'review' || can.length === 1)) ?? can[0];
    if (!way) return;
    setSubset({ b, ids });
    setBucket(null);
    setMode(way);
  };
  const ready = sessionReady(list.map((m) => m.k), cfg, cards);
  const inOpen = bucket ? inBucket(cards, study.progress, bucket) : [];
  return (
    <MarksOf cfg={cfg} cards={cards}>
    <div className="st st-hub">
      <section className="st-progress" aria-label="Your progress">
        <Ring known={counts.known} learning={counts.learning} total={cards.length} size={72} />
        <div className="st-progress-b">
        {title && <span className="st-deck-t">{title}</span>}
        <h3>{counts.known === cards.length ? 'You know every card' : counts.known + counts.learning ? 'Your progress' : cards.length === 1 ? '1 new card' : `${cards.length} new cards`}</h3>
        <div className="st-bar" aria-hidden="true"><i className="k" style={{ width: pct(counts.known) }} /><i className="l" style={{ width: pct(counts.learning) }} /></div>
        {/* Each count opens the cards behind it, to look at or to practise just those. */}
        <ul className="st-legend">
          {([['known', 'k', counts.known, 'known'], ['learning', 'l', counts.learning, 'still learning'], ['new', 'n', counts.fresh, 'not started']] as const).map(([b, cls, n, label]) => (
            <li key={b}>{n > 0
              ? <button type="button" className={'st-count' + (bucket === b ? ' on' : '')} aria-expanded={bucket === b} aria-controls="st-bucket" onClick={() => setBucket(bucket === b ? null : b)}><i className={cls} />{n} {label}</button>
              : <span className="st-count"><i className={cls} />{n} {label}</span>}</li>
          ))}
          {counts.starred > 0 && <li><UiIcon name="star" size={12} />{counts.starred} starred</li>}
        </ul>
        {done && done.k !== 'opened' && <p className="hint st-left">{leftToDo(done, { cards: study.progress, test: study.test }, cards.map((c) => c.id))}</p>}
        {/* The cards due have a button of their own where Review is one of the ways. */}
        {reviewSays(counts) && !(counts.due > 0 && list.some((m) => m.k === 'review')) && <p className="hint st-comes">{reviewSays(counts)}</p>}
        {counts.said > 0 && (() => {
          // Saying “I know it” is the learner's own judgement; answering right on two days makes a card known. Where the
          // line above says how to finish, that is the one thing to do.
          if (done && done.k !== 'opened') return <p className="hint st-said">You said you know {counts.said === 1 ? '1 card' : `${counts.said} cards`}.</p>;
          const ways = list.filter((m) => ['learn', 'write', 'spell', 'test'].includes(m.k)).map((m) => m.label);
          const where = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} or ${ways[ways.length - 1]}` : ways[0];
          return <p className="hint st-said">You said you know {counts.said === 1 ? '1 card' : `${counts.said} cards`}.{where ? ` Answer ${counts.said === 1 ? 'it' : 'each one'} right on two different days in ${where} to make ${counts.said === 1 ? 'it' : 'them'} known.` : ''}</p>;
        })()}
        </div>
        {!ready && list.length === 1 && ASKS.includes(list[0].k) && <button type="button" className="btn primary st-go" disabled={list[0].k === 'spell' && !heard.on} onClick={() => setMode(list[0].k)}>Practise</button>}
        {ready && <button type="button" className="btn primary st-go" onClick={() => setSession(true)}>Practise</button>}
        {counts.due > 0 && list.some((m) => m.k === 'review') && <button type="button" className={'btn' + (ready ? '' : ' primary')} onClick={() => setMode('review')}>Review {counts.due} due {counts.due === 1 ? 'card' : 'cards'}</button>}
      </section>
      {bucket && inOpen.length > 0 && (
        <section id="st-bucket" className="st-bucket" aria-label={`${BUCKET_LABEL[bucket]}: ${inOpen.length === 1 ? '1 card' : `${inOpen.length} cards`}`}>
          <header>
            <h3>{BUCKET_LABEL[bucket]} <span className="hint">{inOpen.length === 1 ? '1 card' : `${inOpen.length} cards`}</span></h3>
            <span className="st-bucket-a">
              <button type="button" className="btn primary" onClick={() => practise(bucket, inOpen.map((c) => c.id))}>{inOpen.length === 1 ? 'Practise this card' : `Practise these ${inOpen.length}`}</button>
              <button type="button" className="btn" onClick={() => setBucket(null)}>Close</button>
            </span>
          </header>
          <ul>{inOpen.map((c) => { const x = sidesOf(cfg, c); return <li key={c.id}><span className="st-bucket-f">{x.front ? <Words t={x.front} doc={x.frontDoc} /> : 'A picture card'}</span><span className="st-bucket-b"><Words t={x.back} /></span></li>; })}</ul>
        </section>
      )}
      {ready && list.length > 1 && <h3 className="st-other">Other ways to study</h3>}
      <div className="st-modes">
        {list.map((m) => (
          <button key={m.k} type="button" className={'st-mode m-' + m.k} onClick={() => setMode(m.k)} disabled={m.k === 'spell' && !heard.on}>
            <span className="st-mode-ic"><UiIcon name={m.icon} size={18} /></span>
            <strong>{m.label}</strong>
            <span className="st-mode-brief">{m.k === 'review' && !counts.due ? 'Nothing due now' : m.k === 'spell' && heard.why ? `Off. ${heard.why}` : m.brief}</span>
            <span className="st-mode-about">{m.k === 'review' ? `${counts.due ? `${counts.due} due now.` : counts.next ? `Nothing due now. Your next review is ${whenLabel(counts.next)}.` : 'Nothing due now.'} You see each card again just before you’d forget it.` : m.k === 'spell' && heard.why ? `Off. ${heard.why}` : m.about}</span>
          </button>
        ))}
      </div>
      {(() => {
        const hard = cards.map((c) => ({ c, p: study.progress[c.id] })).filter(({ p }) => p && (p.star || p.wrong > p.right)).sort((a, b) => (b.p!.wrong - b.p!.right) - (a.p!.wrong - a.p!.right)).slice(0, 5);
        if (!hard.length) return null;
        return (
          <section className="st-hard" aria-labelledby="st-hard-h">
            <h3 id="st-hard-h">Your hard words</h3>
            <ul>{hard.map(({ c, p }) => { const x = sidesOf(cfg, c); return <li key={c.id}><span><Words t={x.front} doc={x.frontDoc} /></span>{p?.star && <UiIcon name="star" size={13} />}</li>; })}</ul>
          </section>
        );
      })()}
      <section className="st-opts">
        <button type="button" className="st-opts-h" aria-expanded={optsOpen} onClick={() => setOptsOpen((v) => !v)}><UiIcon name="settings" size={14} /> Study options <span className={'st-chev' + (optsOpen ? ' on' : '')}><Chev /></span></button>
        {optsOpen && (
          <div className="st-opts-b">
            <label>Answer with
              <span className="seg small-seg" role="radiogroup" aria-label="Answer with">
                <button type="button" role="radio" aria-checked={opts.ask === 'back'} className={opts.ask === 'back' ? 'on' : ''} onClick={() => setOpts({ ask: 'back' })}>The back</button>
                <button type="button" role="radio" aria-checked={opts.ask === 'front'} className={opts.ask === 'front' ? 'on' : ''} onClick={() => setOpts({ ask: 'front' })}>The front</button>
              </span>
            </label>
            <label className="st-check"><input type="checkbox" checked={opts.starred} onChange={(e) => setOpts({ starred: e.target.checked })} disabled={!counts.starred && !opts.starred} /> Starred cards only</label>
            <label className="st-check"><input type="checkbox" checked={opts.audio} onChange={(e) => setOpts({ audio: e.target.checked })} /> Read each card aloud</label>
            <label>Accent
              <NSelect value={opts.accent} onChange={(e) => setOpts({ accent: e.target.value as Accent })}><option value="en-GB">British</option><option value="en-US">American</option><option value="en-AU">Australian</option></NSelect>
            </label>
            <button type="button" className="btn link small" onClick={() => void ask('Start again with this set? You’ll lose your record of known and still learning cards. Starred cards stay starred. You can’t undo this.', { ok: 'Start again', danger: true }).then((ok) => ok && study.reset(cards.map((c) => c.id)))}>Start again</button>
          </div>
        )}
      </section>
      {owner && <WhoStudies set={set} total={cards.length} learners={learners} />}
      {asked}
      {session && <PractiseSession cfg={cfg} cards={pool.length ? pool : cards} all={cards} study={study} opts={opts} ways={list.map((m) => m.k)} title={title} onClose={() => setSession(false)} />}
    </div>
    </MarksOf>
  );
}

// The ways that ask for an answer take the whole window, as Practise does.
const ASKS: Mode[] = ['learn', 'write', 'spell'];
type AskProps = ModeProps & { onClose: () => void };
type ModeProps = { set: string; cfg: FlashConfig; cards: Card[]; all: Card[]; study: Study; opts: Opts };

// Each answer on a screen is one attempt (evidence.ts) with an id made from the session, so “I was
// right” changes the attempt it follows instead of adding another. dir is the side the learner
// answers with.
// src labels an answer given in a game (Match): it is kept apart, and never counts as recall.
export function useAttempts(study: Study, mode: Mode, dir: Ask) {
  const sid = useRef(sessionId());
  const n = useRef(0);
  return (card: string, kind: PromptKind, help: Help, out: Attempt['out'], src?: Played): Attempt => {
    const a: Attempt = { id: `${sid.current}.${++n.current}`, card, mode, kind, dir, help, out, ...(src ? { src } : {}) };
    study.record(a);
    return a;
  };
}
// A written answer's outcome: a near miss is shown and asked again, never credited.
export const writtenOut = (v: Verdict, typed: string): Attempt['out'] => (v === 'right' ? 'right' : v === 'close' && typed ? 'near' : 'wrong');

export function StarButton({ on, onClick }: { on: boolean; onClick: () => void }) {
  return <button type="button" className={'st-star' + (on ? ' on' : '')} aria-pressed={on} aria-label={on ? 'Starred. Remove the star' : 'Star this card'} title={on ? 'Starred' : 'Star'} onClick={(e) => (e.stopPropagation(), onClick())}><UiIcon name="star" size={16} /></button>;
}
/** A question that is heard: its sound now, and why there is none. 'failed' offers it again, or to go on without it. */
export function useHeard(s: Sides | null, accent: Accent) {
  const { now, failed, press } = useSay({ tell: false }), at = useRef(0), [off, setOff] = useState(false);
  const hear = async (rate = 1) => {
    if (!s) return;
    const n = ++at.current;
    setOff(false);
    if (s.frontAudio && (await playUrl(s.frontAudio, rate)) !== 'failed') return;
    if (n === at.current && (await press(saysOn(s, 'front', accent), { rate })) === 'failed' && n === at.current) setOff(true);
  };
  useEffect(() => { at.current++; setOff(false); }, [s?.front, s?.frontAudio]);
  return { hear, now: (off && failed ? 'failed' : now) as Heard };
}
export type Heard = Saying | 'failed';
export function SayButton({ s, side, accent }: { s: Sides; side: 'front' | 'back'; accent: Accent }) {
  if (!canHearSide(s, side)) return null;
  return <SayPress className="st-say" aria-label="Listen" title="Listen" icon={16} own={side === 'front' ? s.frontAudio : s.backAudio} what={saysOn(s, side, accent)} onClick={(e) => e.stopPropagation()} />;
}
// The side learners see: its picture, its words with their marks, IPA when the side shows the
// expression, and the example (with the gap when the expression is the answer).
export function Prompt({ s, accent, label }: { s: Sides; accent: Accent; label?: string }) {
  const words = s.front || (s.frontAudio && !s.frontPic && !s.frontCue && !s.frontIpa ? 'Listen' : '');
  return (
    <div className="st-prompt">
      {label && <span className="st-k">{label}</span>}
      {s.frontPic && <img src={s.frontPic} alt="" className="st-pic" />}
      {(words || s.frontAudio) && <span className="st-prompt-l"><span className="st-prompt-t">{s.front ? <Words t={s.front} doc={s.frontDoc} /> : words}</span><SayButton s={s} side="front" accent={accent} /></span>}
      {s.frontIpa && <IpaLine ipa={s.frontIpa} />}
      {s.frontCue && <CueLine cue={s.frontCue} />}
    </div>
  );
}
function Done({ title, children, actions, art }: { title: string; children?: ReactNode; actions: ReactNode; art?: ReactNode }) {
  return <div className="st-done" role="status">{art ?? <span className="st-done-ic"><UiIcon name="check" size={22} /></span>}<h3>{title}</h3>{children}<div className="st-done-a">{actions}</div></div>;
}

// Test, Match and Review have the whole screen on a phone too, with the same top row as the cards. The way back asks
// first while there are answers it would lose.
type OnPhone = { name?: string; back: string; leave: () => void };
function Whole({ full, title, lose, foot, end, children }: { full?: OnPhone; title: string; /** What is asked before it closes. */ lose?: string; foot?: ReactNode; end?: ReactNode; children: ReactNode }) {
  if (!full) return <>{children}</>;
  const close = () => { if (lose) void ask(lose, { ok: 'Leave', cancel: 'Stay' }).then((yes) => { if (yes) full.leave(); }); else full.leave(); };
  return (
    <Full label={full.name ? `${full.name}. ${title}` : title} className="fcp is-long" onClose={close} foot={foot && <PhoneFoot label={title}>{foot}</PhoneFoot>}
      head={<PhoneHead back={{ label: full.back, onClick: close }} small={full.name} title={title}>{end}</PhoneHead>}>
      {children}
    </Full>
  );
}

// ------------------------------------------------------------------ flashcards

function Flashcards({ cfg, cards, all, study, opts, full }: ModeProps & { /** On a phone: the whole screen, with one top row. */ full?: OnPhone }) {
  const finger = byTouch(), place = useRef<HTMLDivElement>(null);
  // The last card sorted, as it was, so one answer can be taken back.
  const [last, setLast] = useState<{ id: string; i: number; was: CardProgress | undefined; round: { know: string[]; learn: string[] } } | null>(null);
  const [more, setMore] = useState(false);
  const attempt = useAttempts(study, 'flashcards', opts.ask);
  const [order, setOrder] = useState(() => cards.map((c) => c.id));
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [track, setTrack] = useState(true);
  const [auto, setAuto] = useState(false);
  const [round, setRound] = useState<{ know: string[]; learn: string[] }>({ know: [], learn: [] });
  const [fly, setFly] = useState<'l' | 'r' | null>(null);
  const list = order.map((id) => cards.find((c) => c.id === id)).filter(Boolean) as Card[];
  const c = list[i];
  const shown = opts.ask === 'front' ? { ...cfg, front: cfg.back, back: cfg.front } : cfg;
  const s = c ? promptOf(sidesOf(cfg, c), opts.ask) : null;
  const next = (d = 1) => { setFlip(false); setI((x) => Math.max(0, Math.min(list.length, x + d))); };
  const sort = (know: boolean, /** A finger has sent it off already. */ gone = false) => {
    if (!c || fly) return;
    // The learner's own judgement: confidence, kept apart from answers.
    setLast({ id: c.id, i, was: study.progress[c.id], round });
    attempt(c.id, 'self', 'none', know ? 'know' : 'learning');
    setRound((r) => ({ know: [...r.know.filter((x) => x !== c.id), ...(know ? [c.id] : [])], learn: [...r.learn.filter((x) => x !== c.id), ...(know ? [] : [c.id])] }));
    // The card leaves to its side, then the next one comes up from the pile.
    if (gone || matchMedia('(prefers-reduced-motion: reduce)').matches) return next();
    setFly(know ? 'r' : 'l');
    window.setTimeout(() => (setFly(null), next()), 260);
  };
  const undo = () => { if (!last || fly) return; study.putBack(last.id, last.was); setRound(last.round); setI(last.i); setFlip(false); setLast(null); };
  // The same as the two buttons under the card.
  useCardSwipe(place, !!c && !fly, { can: (way) => track || way < 0 || i > 0, done: (way) => (track ? sort(way > 0, true) : next(-way)) }, `${c?.id} ${track}`);
  // Reading aloud: the front as it appears, and the back when it is turned over.
  useEffect(() => { if (opts.audio && s) void readSide(s, flip ? 'back' : 'front', opts.accent); }, [i, flip]); // eslint-disable-line react-hooks/exhaustive-deps
  // Play on its own: the front, then the back, then the next card.
  useEffect(() => {
    if (!auto || !c) return;
    const t = window.setTimeout(() => (flip ? next() : setFlip(true)), flip ? 3500 : 3000);
    return () => window.clearTimeout(t);
  }, [auto, flip, i, c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return;
      // The card itself turns with Space too: with the cursor on it, that is once, not twice.
      const n = numberPressed(e);
      if (pressed(e, 'turn')) { e.preventDefault(); if (!(e.target as HTMLElement).closest('.fc')) setFlip((f) => !f); }
      else if (track && (n === 1 || n === 2)) sort(n === 2);
      else if (!track && pressed(e, 'after')) next();
      else if (!track && pressed(e, 'before')) next(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const restart = (to: string[]) => { setOrder(to); setI(0); setFlip(false); setRound({ know: [], learn: [] }); setLast(null); };
  const framed = (inside: ReactNode) => (!full ? inside : <Full label={full.name ? `${full.name}. Flashcards` : 'Flashcards'} className="fcp" onClose={full.leave} head={
    <PhoneHead back={{ label: full.back, onClick: full.leave }} small={full.name} title="Flashcards">
      {c && <span className="fcp-n">{i + 1} of {list.length}</span>}
      <button type="button" className="pho-tool" aria-label="More for these cards" aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)}><UiIcon name="more" size={22} /></button>
    </PhoneHead>}>
    {inside}
    {more && <PhoneSheet title="Flashcards" style={{ ['--app-deep' as string]: '#8a4f9e' }} onClose={() => setMore(false)}>
      <SheetRow icon="cards" label="Sort the cards" hint="Into I know it and Still learning" checked={track} onClick={() => setTrack((v) => !v)} />
      <SheetRow icon={<Glyph icon="play" size={22} />} label="Play on its own" hint="The cards turn and go on by themselves" checked={auto} onClick={() => setAuto((v) => !v)} />
      <SheetRow icon="sync" label="Shuffle" hint="Start again in another order" onClick={() => { restart(shuffle(list.map((x) => x.id))); setMore(false); }} />
    </PhoneSheet>}
  </Full>);
  if (!c) {
    const learnIds = round.learn;
    return framed(
      <Done title={track ? (round.learn.length ? 'You’ve seen every card' : 'You said you know every card') : 'You’ve reached the end of the set'} actions={<>
        {track && learnIds.length > 0 && <button type="button" className="btn primary" onClick={() => (setOrder(learnIds), setI(0), setRound({ know: [], learn: [] }), setLast(null))}>Practise the {learnIds.length} you’re still learning</button>}
        <button type="button" className="btn" onClick={() => (setOrder(cards.map((x) => x.id)), setI(0), setRound({ know: [], learn: [] }), setLast(null))}>Start again</button>
        {track && last && <button type="button" className="btn" onClick={undo}>Undo the last answer</button>}
      </>}>
        {/* What they said, then what counts: the same number as Your progress shows, and how it goes up. */}
        {track && <p className="st-done-p"><b>{round.know.length}</b> you said you know · <b>{round.learn.length}</b> still learning</p>}
        {track && <p className="st-done-p">Known so far: {(all ?? cards).filter((x) => known(study.progress[x.id])).length} of {(all ?? cards).length}. A card is known when you answer it right on two different days.</p>}
      </Done>
    );
  }
  const p = study.progress[c.id];
  if (full) {
    const nextCard = list[i + 1], was = last && cards.find((x) => x.id === last.id), knew = !!last && round.know.includes(last.id);
    return framed(<>
      <div className="st-table">
        <div className="st-meter" aria-hidden="true"><i style={{ width: `${(i / list.length) * 100}%` }} /></div>
        <div className={'st-fc-card' + (list.length - i > 2 ? ' more2' : list.length - i > 1 ? ' more1' : '') + (fly ? ' fly-' + fly : '')} key={c.id} ref={place}>
          <FlashCard cfg={shown} card={c} flipped={flip} onFlip={() => setFlip((f) => !f)} big sides={s ?? undefined} exId={rolesOf(cfg).example} />
          {nextCard && <span className="st-under" aria-hidden="true" ref={(el) => { if (el) el.inert = true; }}><FlashCard cfg={shown} card={nextCard} flipped={false} big sides={promptOf(sidesOf(cfg, nextCard), opts.ask)} exId={rolesOf(cfg).example} /></span>}
          {track && <><span className="st-way know" aria-hidden="true"><b><UiIcon name="check" size={18} />I know it</b></span><span className="st-way learn" aria-hidden="true"><b>Still learning</b></span></>}
          <span className="st-fc-tools"><StarButton on={!!p?.star} onClick={() => study.star(c.id)} />{s && <SayButton s={s} side={flip ? 'back' : 'front'} accent={opts.accent} />}</span>
        </div>
        <div className="st-say-line">
          {track && was
            ? <span className="st-was" role="status"><span><b>{promptOf(sidesOf(cfg, was), opts.ask).front || 'The last card'}</b>: {knew ? 'I know it' : 'Still learning'}</span><button type="button" onClick={undo}><Glyph icon="undo" size={18} />Undo</button></span>
            : <span className="st-rest">{track ? 'Tap to turn. Swipe right if you know the card, left if you’re still learning.' : 'Tap to turn. Swipe to go from card to card.'}</span>}
          {track && <span className="st-let know" aria-hidden="true">Let go to say you know this card.</span>}
          {track && <span className="st-let learn" aria-hidden="true">Let go to keep learning this card.</span>}
        </div>
        {track ? (
          <div className="st-sort">
            <button type="button" className="st-sort-b learn" onClick={() => sort(false)}><span className="st-sort-n">{round.learn.length}</span> Still learning</button>
            <button type="button" className="st-sort-b know" onClick={() => sort(true)}>I know it <span className="st-sort-n">{round.know.length}</span></button>
          </div>
        ) : (
          <div className="st-sort">
            <button type="button" className="btn" onClick={() => next(-1)} disabled={i === 0} aria-label="Previous card"><UiIcon name="prev" size={20} /></button>
            <button type="button" className="btn" onClick={() => next()} aria-label="Next card"><UiIcon name="next" size={20} /></button>
          </div>
        )}
      </div>
    </>);
  }
  return (
    <div className="st-fc">
      <div className="st-table">
      <div className="st-meter" aria-hidden="true"><i style={{ width: `${(i / list.length) * 100}%` }} /></div>
      <div className={'st-fc-card' + (list.length - i > 2 ? ' more2' : list.length - i > 1 ? ' more1' : '') + (fly ? ' fly-' + fly : '')} key={c.id} ref={place}>
        {track && <><span className="st-way know" aria-hidden="true">I know it</span><span className="st-way learn" aria-hidden="true">Still learning</span></>}
        <FlashCard cfg={shown} card={c} flipped={flip} onFlip={() => setFlip((f) => !f)} big sides={s ?? undefined} exId={rolesOf(cfg).example} />
        <span className="st-fc-tools"><StarButton on={!!p?.star} onClick={() => study.star(c.id)} />{s && <SayButton s={s} side={flip ? 'back' : 'front'} accent={opts.accent} />}</span>
      </div>
      {track ? (
        <div className="st-sort">
          {/* Pressed with the mouse, they leave the cursor where it was: Space goes on turning the card. */}
          <button type="button" className="st-sort-b learn" onMouseDown={(e) => e.preventDefault()} onClick={() => sort(false)}><span className="st-sort-n">{round.learn.length}</span> Still learning</button>
          <span className="fs-pos">{i + 1} / {list.length}</span>
          <button type="button" className="st-sort-b know" onMouseDown={(e) => e.preventDefault()} onClick={() => sort(true)}>I know it <span className="st-sort-n">{round.know.length}</span></button>
        </div>
      ) : (
        <div className="st-sort">
          <button type="button" className="btn" onClick={() => next(-1)} disabled={i === 0} aria-label="Previous card"><UiIcon name="prev" size={16} /></button>
          <span className="fs-pos">{i + 1} / {list.length}</span>
          <button type="button" className="btn" onClick={() => next()} aria-label="Next card"><UiIcon name="next" size={16} /></button>
        </div>
      )}
      </div>
      <div className="st-fc-opts">
        <label className="st-check"><input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} /> Sort into know and still learning</label>
        <button type="button" className={'btn small-btn' + (auto ? ' on' : '')} aria-pressed={auto} onClick={() => setAuto((v) => !v)}>{auto ? 'Stop playing' : 'Play on its own'}</button>
        <button type="button" className="btn small-btn" onClick={() => (setOrder(shuffle(list.map((x) => x.id))), setI(0), setFlip(false), setLast(null))}>Shuffle</button>
        {track && last && <button type="button" className="btn small-btn" onClick={undo}>Undo the last answer</button>}
      </div>
      <span className="hint">{finger ? `Tap to turn. ${track ? 'Swipe right for I know it, left for Still learning.' : 'Swipe to go from card to card.'}` : `Space turns the card over. ${track ? '1 is Still learning, 2 is I know it.' : 'The arrow keys move between cards.'}`}</span>
    </div>
  );
}

// ------------------------------------------------------------------ answering

export function Options({ options, answer, picked, onPick }: { options: string[]; answer: string; picked: string | null; onPick: (o: string) => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (picked !== null) return; const n = numberPressed(e); if (n >= 1 && n <= options.length) onPick(options[n - 1]); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="st-options" role="group" aria-label="Choose the answer">
      {options.map((o, n) => {
        const state = picked === null ? '' : normalise(o) === normalise(answer) ? ' right' : o === picked ? ' wrong' : ' dim';
        return <button key={o + n} type="button" className={'st-opt' + state} disabled={picked !== null} onClick={() => onPick(o)}><span className="st-opt-n">{n + 1}</span><Words t={o} /></button>;
      })}
    </div>
  );
}

// ------------------------------------------------------------------ learn

// Each card is first a choice, then written. A card is done when it is written correctly; a wrong
// answer sends it back a step. Rounds of seven, with the cards still to learn first.
function Learn({ cfg, cards, all, study, opts, onClose }: AskProps) {
  const ROUND = 7;
  const attempt = useAttempts(study, 'learn', opts.ask);
  // Cards whose answer was shown after a miss in this session: writing them later is with help.
  const shownAnswer = useRef(new Set<string>());
  const enoughForChoice = all.length >= 3;
  const [stage, setStage] = useState<Record<string, number>>(() => Object.fromEntries(cards.map((c) => [c.id, known(study.progress[c.id]) ? 1 : 0])));
  const [queue, setQueue] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [roundNo, setRoundNo] = useState(1);
  // The new stage is kept with the feedback and applied on Continue, so the question doesn't change under it.
  const [fb, setFb] = useState<{ verdict: Verdict; typed?: string; picked?: string; next: number; a?: Attempt } | null>(null);
  const [roundLog, setRoundLog] = useState<{ right: string[]; wrong: string[] }>({ right: [], wrong: [] });
  const [between, setBetween] = useState<{ right: string[]; wrong: string[] } | null>(null);
  const left = cards.filter((c) => (stage[c.id] ?? 0) < 2);
  useEffect(() => { if (!queue.length && left.length) setQueue(left.slice(0, ROUND).map((c) => c.id)); }, [queue.length, left.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const card = cards.find((c) => c.id === queue[pos]);
  const st = card ? stage[card.id] ?? 0 : 0;
  const kind: 'choice' | 'written' = st === 0 && enoughForChoice ? 'choice' : 'written';
  const s = card ? promptOf(sidesOf(cfg, card), opts.ask) : null;
  const opt = useMemo(() => (card && kind === 'choice' ? choices(cfg, card, all, opts.ask) : []), [card?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (opts.audio && s && !fb) void readSide(s, 'front', opts.accent); }, [card?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const answerWith = (right: boolean, extra: { typed?: string; picked?: string; verdict?: Verdict }) => {
    if (!card) return;
    // A choice is answered with help (the answer is on screen); writing it is with help only after
    // the answer was shown for a miss.
    const a = kind === 'choice'
      ? attempt(card.id, 'choice', 'choices', right ? 'right' : 'wrong')
      : attempt(card.id, 'written', shownAnswer.current.has(card.id) ? 'answer' : 'none', writtenOut(extra.verdict ?? (right ? 'right' : 'wrong'), extra.typed ?? ''));
    if (!right) shownAnswer.current.add(card.id);
    // A near miss is written again, later: it is neither done nor sent back to the choice.
    setFb({ verdict: extra.verdict ?? (right ? 'right' : 'wrong'), typed: extra.typed, picked: extra.picked, next: right ? (kind === 'choice' ? 1 : 2) : extra.verdict === 'close' ? st : Math.max(0, st - 1), a });
  };
  const advance = () => {
    if (!card || !fb) return;
    const right = fb.verdict === 'right';
    const log = { right: right ? [...roundLog.right, card.id] : roundLog.right, wrong: right ? roundLog.wrong : [...roundLog.wrong, card.id] };
    setStage((x) => ({ ...x, [card.id]: fb.next }));
    setFb(null);
    if (pos + 1 < queue.length) { setRoundLog(log); setPos(pos + 1); return; }
    setQueue([]); setPos(0); setRoundNo((r) => r + 1); setRoundLog({ right: [], wrong: [] });
    // A summary between rounds, unless that was the last card to learn.
    if (left.length > 1 || fb.next < 2) setBetween(log);
  };
  const learnt = cards.length - left.length;
  const override = () => { study.record({ ...fb!.a!, ov: true }); setFb({ ...fb!, verdict: 'right', next: 2 }); };
  const of = (ids: string[]) => [...new Set(ids)].map((id) => cards.find((x) => x.id === id)).filter(Boolean) as Card[];
  const bar = <><Steps label="This round" done={between ? 1 : pos} of={between ? 1 : Math.max(1, queue.length)} />{card && !between ? <StarButton on={!!study.progress[card.id]?.star} onClick={() => study.star(card.id)} /> : <span className="fl-ic" />}</>;
  return (
    <Full label="Learn" onClose={onClose} bar={bar}>
      {!left.length && !fb ? <RoundEnd cfg={cfg} accent={opts.accent} title="You’ve done every card" good={cards} hard={[]} names={['Right today', '']} actions={<>
          <button type="button" className="btn" onClick={() => (setStage(Object.fromEntries(cards.map((c) => [c.id, 0]))), setQueue([]), setPos(0), setRoundNo(1), setBetween(null))}>Learn them again</button>
          <button type="button" className="btn primary" autoFocus onClick={onClose}>Finish</button>
        </>} />
        : between ? <RoundEnd cfg={cfg} accent={opts.accent} title={`Round ${roundNo - 1} done`} line={`You’ve done ${learnt} of ${cards.length} ${cards.length === 1 ? 'word' : 'words'}.`} good={of(between.right).filter((c) => !between.wrong.includes(c.id))} hard={of(between.wrong)} names={['Right', 'To see again']} actions={<>
          <button type="button" className="btn" onClick={onClose}>Finish</button>
          <button type="button" className="btn primary" autoFocus onClick={() => setBetween(null)}>Next round</button>
        </>} />
        : !card || !s ? <div className="dp-msg">One moment…</div>
        : <QuestionCard key={`${roundNo}.${pos}.${kind}`} kind={kind === 'choice' ? 'choose' : askedIn(s)} cfg={cfg} s={s} answer={s.back} options={opt} accent={opts.accent} fb={fb ? { verdict: fb.verdict, typed: fb.typed ?? fb.picked ?? '', picked: fb.picked } : null}
          onPick={(o) => !fb && answerWith(normalise(o) === normalise(s.back), { picked: o })}
          onWrite={(text) => { if (fb) return; const v = check(text, s.back, withGap(ruleFor(cfg, card, s.backField), s)); answerWith(v === 'right', { typed: text, verdict: v }); }}
          onNext={advance} onOverride={kind === 'written' && fb?.a ? override : undefined}>
          <span className="fl-left">{learnt} of {cards.length} {cards.length === 1 ? 'word' : 'words'} done</span>
        </QuestionCard>}
    </Full>
  );
}

// ------------------------------------------------------------------ write

// The meaning is shown and the word is written. Case and accents don't count; a small slip counts as
// right and shows the spelling. Cards written wrong come back at the end until each is right once.
function Write({ cfg, cards, study, opts, onClose }: AskProps) {
  // Write always answers with the other side from the one asked: by default the word for the meaning.
  const ask: Ask = opts.ask === 'back' ? 'front' : 'back';
  const attempt = useAttempts(study, 'write', ask);
  // Cards whose answer was shown after a miss: when they come back, they are answered with help.
  const shownAnswer = useRef(new Set<string>());
  const usable = useMemo(() => shuffle(cards.filter((c) => { const s = promptOf(sidesOf(cfg, c), ask); return showsFront(s) && s.back; })), [cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const [queue, setQueue] = useState<string[]>(() => usable.map((c) => c.id));
  const [firstTry, setFirstTry] = useState<Record<string, boolean>>({});
  const [fb, setFb] = useState<{ verdict: Verdict; typed: string; a?: Attempt } | null>(null);
  const [turn, setTurn] = useState(0);
  const card = usable.find((c) => c.id === queue[0]);
  const s = card ? promptOf(sidesOf(cfg, card), ask) : null;
  useEffect(() => { if (opts.audio && s && !fb) void readSide(s, 'front', opts.accent); }, [card?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = usable.length - new Set(queue).size;
  const firstRight = Object.values(firstTry).filter(Boolean).length;
  const answerWith = (text: string) => {
    if (!card || !s || fb) return;
    const v = check(text, s.back, withGap(ruleFor(cfg, card, s.backField), s)), right = v === 'right';
    const a = attempt(card.id, 'written', shownAnswer.current.has(card.id) ? 'answer' : 'none', writtenOut(v, text));
    if (!right) shownAnswer.current.add(card.id);
    setFirstTry((f) => (card.id in f ? f : { ...f, [card.id]: right }));
    setFb({ verdict: v, typed: text, a });
  };
  const override = () => { if (!fb?.a || !card) return; study.record({ ...fb.a, ov: true }); setFirstTry((f) => ({ ...f, [card.id]: true })); setFb({ ...fb, verdict: 'right' }); };
  const next = () => {
    if (!fb) return;
    const right = fb.verdict === 'right';
    setQueue((q) => (right ? q.slice(1) : [...q.slice(1), q[0]]));
    setFb(null); setTurn((n) => n + 1);
  };
  const again = (l: Card[]) => { setQueue(shuffle(l).map((c) => c.id)); setFirstTry({}); shownAnswer.current.clear(); };
  const good = usable.filter((c) => firstTry[c.id]), hard = usable.filter((c) => firstTry[c.id] === false);
  return (
    <Full label="Write" onClose={onClose} bar={<><Steps label="Words written" done={done} of={Math.max(1, usable.length)} />{card ? <StarButton on={!!study.progress[card.id]?.star} onClick={() => study.star(card.id)} /> : <span className="fl-ic" />}</>}>
      {!usable.length ? <div className="ma-empty"><strong>Write needs words on both sides of the cards</strong></div>
        : !card || !s ? <RoundEnd cfg={cfg} accent={opts.accent} title={hard.length ? 'You’ve written every word' : 'Every word right first time'} line={hard.length ? `${firstRight} of ${firstRight + hard.length} right first time.` : undefined} good={good} hard={hard} names={['Right first time', 'To see again']} actions={<>
          <button type="button" className="btn" onClick={() => again(hard.length ? hard : usable)}>{hard.length ? `Write ${hard.length === 1 ? 'that word' : `those ${hard.length}`} again` : 'Write them again'}</button>
          <button type="button" className="btn primary" autoFocus onClick={onClose}>Finish</button>
        </>} />
        : <QuestionCard key={turn} kind={askedIn(s)} cfg={cfg} s={s} answer={s.back} accent={opts.accent} fb={fb} onWrite={answerWith} onNext={next} onOverride={fb?.a ? override : undefined}>
          <span className="fl-left">{done} of {usable.length} {usable.length === 1 ? 'word' : 'words'} written</span>
        </QuestionCard>}
    </Full>
  );
}

// ------------------------------------------------------------------ test

function Test({ cfg, cards, all, study, opts, full }: ModeProps & { full?: OnPhone }) {
  const attempt = useAttempts(study, 'test', opts.ask);
  const [setup, setSetup] = useState({ count: Math.min(20, cards.length), kinds: { truefalse: true, choice: true, written: true, match: cards.length >= 4 } as Record<Question['kind'], boolean> });
  const [test, setTest] = useState<Question[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [matchPick, setMatchPick] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false), top = useRef<HTMLDivElement>(null);
  // A test needs cards with something to ask and an answer: without them it would have no questions.
  const usable = useMemo(() => askable(cfg, cards, opts.ask).length, [cfg, cards, opts.ask]);
  if (!usable) return <Whole full={full} title="Test"><div className="ma-empty"><strong>Test needs words on both sides of the cards</strong></div></Whole>;
  if (!test) {
    const kinds = (Object.keys(setup.kinds) as Question['kind'][]).filter((k) => setup.kinds[k]);
    const begin = <button type="button" className="btn primary" disabled={!kinds.length || !setup.count} onClick={() => { const made = makeTest(cfg, cards, { count: setup.count, kinds, ask: opts.ask }); if (!made.length) return; setTest(made); setAnswers({}); setMatchPick({}); setDone(false); }}>Start the test</button>;
    return (
      <Whole full={full} title="Test" foot={begin}>
      <div className="st-setup">
        <h3>Set up your test</h3>
        <label className="st-row">Questions <input type="range" min={Math.min(1, cards.length)} max={cards.length} value={setup.count} onChange={(e) => setSetup({ ...setup, count: +e.target.value })} aria-label="Number of questions" /> <b>{setup.count}</b></label>
        <fieldset className="st-row"><legend>Question types</legend>
          {([['truefalse', 'True or false'], ['choice', 'Multiple choice'], ['written', 'Written'], ['match', 'Matching']] as const).map(([k, l]) => (
            <label key={k} className="st-check"><input type="checkbox" className={full ? 'switch' : undefined} checked={setup.kinds[k]} disabled={k === 'match' && cards.length < 4} onChange={(e) => setSetup({ ...setup, kinds: { ...setup.kinds, [k]: e.target.checked } })} /> {l}</label>
          ))}
        </fieldset>
        {!full && begin}
      </div>
      </Whole>
    );
  }
  // One outcome for each question gives the score, the answer review and the progress. A blank is
  // skipped: no point, and the card doesn't move in review.
  const outcomeOf = (q: Question, n: number): Outcome => {
    if (q.kind === 'match') {
      const each = q.left.map((l) => matchOutcome(matchPick[l.id], l.id));
      return each.every((o) => o === 'right') ? 'right' : each.every((o) => o === 'skipped') ? 'skipped' : 'wrong';
    }
    const a = answers[n];
    if (q.kind === 'truefalse') return trueFalseOutcome(a, q.isTrue);
    if (q.kind === 'choice') return choiceOutcome(a, q.answer);
    return writtenOutcome(a, q.answer, withGap(ruleFor(cfg, q.card, q.prompt.backField), q.prompt));
  };
  // What there is to answer: each pair of a matching question is one, so every count of the test agrees.
  const each = test.flatMap((q, n) => (q.kind === 'match'
    ? q.left.map((l) => ({ card: q.cards.find((c) => c.id === l.id)!, given: !!matchPick[l.id], out: matchOutcome(matchPick[l.id], l.id) }))
    : [{ card: q.card, given: !!answers[n]?.trim(), out: outcomeOf(q, n) }]));
  const sizeOf = (q: Question) => (q.kind === 'match' ? q.left.length : 1);
  const numberOf = (n: number) => { const from = test.slice(0, n).reduce((sum, q) => sum + sizeOf(q), 1), to = from + sizeOf(test[n]) - 1; return `${from}${to > from ? ` to ${to}` : ''} of ${each.length}`; };
  const outcomes = done ? test.map(outcomeOf) : [];
  const score = each.filter((x) => x.out === 'right').length;
  const skipped = each.filter((x) => x.out === 'skipped').length;
  const finish = () => {
    setDone(true);
    test.forEach((q, n) => {
      // Choices, true or false and matching are answered with help on screen; written with none. A
      // blank is kept as not answered: no point, and the card doesn't move in Review.
      if (q.kind === 'match') q.left.forEach((l) => attempt(l.id, 'match', 'choices', matchOutcome(matchPick[l.id], l.id)));
      else attempt(q.card.id, q.kind, q.kind === 'written' ? 'none' : 'choices', outcomeOf(q, n));
    });
    // The score is kept too: in a class, a Test score can be what counts as done. It counts when
    // the test asked about enough of the whole set (classReport.ts).
    const pct = testPercent(score, each.length);
    if (pct !== null) study.scored(pct, each.length, all.length);
    if (full) top.current?.scrollIntoView(); else window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const given = each.filter((x) => x.given).length;
  const lastly = done ? <button type="button" className="btn primary" onClick={() => setTest(null)}>Make a new test</button> : <button type="button" className="btn primary" onClick={finish}>Check my answers</button>;
  return (
    <Whole full={full} title="Test" lose={!done && given ? 'Leave this test? Your answers aren’t saved until you check them.' : undefined} foot={lastly} end={!done && <span className="fcp-n">{given} of {each.length}</span>}>
    <div className="st-test" ref={top}>
      {done && (
        <div className="st-score" role="status"><span className="st-score-n">{Math.round(testPercent(score, each.length) ?? 0)}%</span><span><b>{score}</b> of {each.length} right.{skipped ? ` ${skipped} not answered.` : ''} {score === each.length ? 'Every answer is right.' : 'The right answers are under each question.'}</span>
          {!full && <span className="st-done-a">{lastly}</span>}</div>
      )}
      {done && (() => {
        const words = (...of: Outcome[]) => each.filter((x) => of.includes(x.out)).map((x) => <Words t={sidesOf(cfg, x.card).front || 'A picture card'} />);
        const ok = words('right'), no = words('wrong', 'near'), blank = words('skipped');
        return (
          <div className="st-review-g" aria-label="Your answers by word">
            <section><h3>To practise <span className="hint">{no.length}</span></h3>{no.length ? <ul>{no.map((w, i) => <li key={i}>{w}</li>)}</ul> : <p className="hint">{blank.length ? 'No wrong answers.' : 'None. Every word was right.'}</p>}</section>
            <section><h3>Right <span className="hint">{ok.length}</span></h3>{ok.length ? <ul>{ok.map((w, i) => <li key={i}>{w}</li>)}</ul> : <p className="hint">None yet. Try Learn first, then test again.</p>}</section>
            {blank.length > 0 && <section><h3>Not answered <span className="hint">{blank.length}</span></h3><ul>{blank.map((w, i) => <li key={i}>{w}</li>)}</ul></section>}
          </div>
        );
      })()}
      <ol className="st-test-list">
        {test.map((q, n) => (
          <li key={n} className={'st-tq' + (done ? (outcomes[n] === 'right' ? ' ok' : outcomes[n] === 'skipped' ? ' skip' : ' no') : '')}>
            <span className="st-k">{numberOf(n)} · {q.kind === 'truefalse' ? 'True or false' : q.kind === 'choice' ? 'Multiple choice' : q.kind === 'written' ? 'Written' : 'Matching'}</span>
            {q.kind === 'match' ? (
              <div className="st-tmatch">
                {q.left.map((l) => (
                  <label key={l.id} className="st-tmatch-r">
                    <span className="st-tmatch-l">{l.pic && <img src={l.pic} alt="" />}<Words t={l.text} /></span>
                    <NSelect value={matchPick[l.id] ?? ''} disabled={done} onChange={(e) => setMatchPick({ ...matchPick, [l.id]: e.target.value })} aria-label={`Match for ${l.text || 'the picture'}`}>
                      <option value="">Choose…</option>
                      {q.right.map((r) => <option key={r.id} value={r.id}>{r.text}</option>)}
                    </NSelect>
                    {done && matchPick[l.id] !== l.id && <span className="st-right-a">{q.right.find((r) => r.id === l.id)?.text}</span>}
                  </label>
                ))}
              </div>
            ) : (
              <>
                <Prompt s={q.prompt} accent={opts.accent} />
                {q.kind === 'truefalse' && <>
                  <span className="st-tf-shown"><Words t={q.shown} /></span>
                  <span className="seg" role="radiogroup" aria-label="True or false">
                    {(['true', 'false'] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={answers[n] === v} className={answers[n] === v ? 'on' : ''} disabled={done} onClick={() => setAnswers({ ...answers, [n]: v })}>{v === 'true' ? 'True' : 'False'}</button>)}
                  </span>
                </>}
                {q.kind === 'choice' && (
                  <div className="st-options" role="radiogroup" aria-label="Choose the answer">
                    {q.options.map((o) => <button key={o} type="button" role="radio" aria-checked={answers[n] === o} className={'st-opt' + (answers[n] === o ? ' picked' : '') + (done && normalise(o) === normalise(q.answer) ? ' right' : done && answers[n] === o ? ' wrong' : '')} disabled={done} onClick={() => setAnswers({ ...answers, [n]: o })}><Words t={o} /></button>)}
                  </div>
                )}
                {q.kind === 'written' && <input className="fs-in st-write-in" value={answers[n] ?? ''} disabled={done} onChange={(e) => setAnswers({ ...answers, [n]: e.target.value })} aria-label={`Answer ${n + 1}`} placeholder="Write your answer" autoComplete="off" spellCheck={false} />}
                {done && outcomes[n] !== 'right' && <span className="st-right-a">{outcomes[n] === 'skipped' ? 'Not answered. ' : outcomes[n] === 'near' ? 'Nearly, but the spelling is different. ' : ''}{q.kind === 'truefalse' ? (q.isTrue ? <>The answer is <b>true</b>.</> : <>The answer is <b>false</b>. It’s <b><Words t={q.answer} /></b>{endMark(q.answer)}</>) : <>Answer: <b><Words t={q.answer} /></b>{q.prompt.backIpa && <> <IpaLine ipa={q.prompt.backIpa} /></>}</>}</span>}
              </>
            )}
          </li>
        ))}
      </ol>
      {!done && !full && <div className="st-test-end"><span className="hint">{given} of {each.length} answered</span>{lastly}</div>}
    </div>
    </Whole>
  );
}

// ------------------------------------------------------------------ match

// A best time is kept for each person on the device (a teacher's preview keeps it only while open).
// Match is practice against the clock: it never counts as knowing a card. Each pair is kept in the
// learner's record as a game answer, apart from answers given while studying.
function readBest(set: string, who: string | null): number {
  if (!who) return 0;
  try {
    const key = `ll.matchBest.${set}::${who}`, old = 'll.matchBest.' + set;
    const v = localStorage.getItem(key);
    if (v) return Number(v) || 0;
    // A best time saved before times were kept for each person goes to the first person to play here.
    const was = who.startsWith('g:') ? null : localStorage.getItem(old);
    if (was) { localStorage.setItem(key, was); localStorage.removeItem(old); return Number(was) || 0; }
  } catch { /* fine */ }
  return 0;
}
function Match({ set, cfg, cards, study, opts, full }: ModeProps & { full?: OnPhone }) {
  const PAIRS = 6;
  const deal = () => {
    const pick = shuffle(cards.filter((c) => { const s = promptOf(sidesOf(cfg, c), opts.ask); return (s.front || s.frontPic) && s.back; })).slice(0, PAIRS);
    // The tiles show each side's own words (with their marks); an example stays out of a race.
    return shuffle(pick.flatMap((c) => { const s = promptOf(sidesOf(cfg, c), opts.ask); return [{ key: c.id + ':a', id: c.id, text: s.front, pic: s.frontPic }, { key: c.id + ':b', id: c.id, text: s.back }]; }));
  };
  const [tiles, setTiles] = useState(deal);
  const [gone, setGone] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const [start, setStart] = useState<number | null>(null);
  const [penalty, setPenalty] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [best, setBest] = useState(() => readBest(set, study.who));
  const played = useAttempts(study, 'match', opts.ask);
  const finished = finishedAt !== null;
  // The clock starts with every tile in view.
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => { if (start) board.current?.scrollIntoView({ block: 'nearest' }); }, [start]);
  // Freeze the clock on the last pair. Display and compare the same tenths we save.
  const time = start ? Math.round(((finishedAt ?? now) - start + penalty * 1000) / 100) / 10 : 0;
  useEffect(() => { if (!start || finished) return; const t = window.setInterval(() => setNow(Date.now()), 100); return () => window.clearInterval(t); }, [start, finished]);
  useEffect(() => {
    if (finished && (!best || time < best)) {
      setBest(time);
      if (study.who) try { localStorage.setItem(`ll.matchBest.${set}::${study.who}`, String(time)); } catch { /* fine */ }
    }
  }, [finished, best, time, set, study.who]);
  if (tiles.length < 4) return <Whole full={full} title="Match"><div className="ma-empty"><strong>Match needs at least two cards with words on both sides</strong></div></Whole>;
  const begin = <button type="button" className="btn primary" onClick={() => (setStart(Date.now()), setNow(Date.now()))}>Start</button>, again = <button type="button" className="btn primary" onClick={() => (setTiles(deal()), setGone([]), setSel(null), setPenalty(0), setFinishedAt(null), setStart(Date.now()), setNow(Date.now()))}>Play again</button>;
  if (!start) return <Whole full={full} title="Match" foot={begin}><Done title="Match the pairs" actions={!full && begin}><p className="st-done-p">Match each word with its pair as quickly as you can. A wrong match adds a second.{best ? ` Your best time is ${best.toFixed(1)} seconds.` : ''}</p></Done></Whole>;
  if (finished) return <Whole full={full} title="Match" foot={again}><Done title={`${time.toFixed(1)} seconds`} actions={!full && again}><p className="st-done-p">{!best || time <= best ? 'That’s your best time.' : `Your best time is ${best.toFixed(1)} seconds.`}</p></Done></Whole>;
  const tap = (key: string) => {
    if (gone.includes(key) || key === sel) return setSel(null);
    if (!sel) return setSel(key);
    const a = tiles.find((t) => t.key === sel)!, b = tiles.find((t) => t.key === key)!;
    if (a.id === b.id) {
      played(a.id, 'match', 'choices', 'right', 'game');
      if (gone.length + 2 === tiles.length) setFinishedAt(Date.now());
      setGone((g) => [...g, a.key, b.key]);
      setSel(null);
    }
    else { played(a.id, 'match', 'choices', 'wrong', 'game'); setBad([a.key, b.key]); setPenalty((p) => p + 1); setSel(null); window.setTimeout(() => setBad([]), 450); }
  };
  return (
    <Whole full={full} title="Match" lose={gone.length ? 'Leave this game? You’ll start again next time.' : undefined}>
    <div className="st-match" ref={board}>
      <div className="st-match-top"><span className="st-timer" aria-live="off">{time.toFixed(1)}</span><span className="hint">{gone.length / 2} of {tiles.length / 2} pairs</span></div>
      <div className="st-tiles">
        {tiles.map((t) => <button key={t.key} type="button" className={'st-tile' + (gone.includes(t.key) ? ' gone' : '') + (sel === t.key ? ' sel' : '') + (bad.includes(t.key) ? ' bad' : '')} disabled={gone.includes(t.key)} aria-pressed={sel === t.key} onClick={() => tap(t.key)}>{t.pic && <img src={t.pic} alt="" />}<Words t={t.text} /></button>)}
      </div>
    </div>
    </Whole>
  );
}

// ------------------------------------------------------------------ spell

function Spell({ cfg, cards, study, opts, onClose }: AskProps) {
  const attempt = useAttempts(study, 'spell', 'front');
  // Learners hear the expression and write it. The other side is the hint. Each card is heard from its
  // own recording, else the AI voice; a card with no words to write is left out, and the screen says why.
  const usable = useMemo(() => shuffle(cards.filter((c) => listenOf(targetFirst(cfg, sidesOf(cfg, c))).how !== 'off')), [cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = cards.length - usable.length;
  const [i, setI] = useState(0);
  const [fb, setFb] = useState<{ verdict: Verdict; typed: string } | null>(null);
  const [got, setGot] = useState<Record<string, boolean>>({});
  const c = usable[i];
  const s = c ? targetFirst(cfg, sidesOf(cfg, c)) : null;
  const heard = useHeard(s, opts.accent), say = heard.hear;
  usePrepare(saidOn(cfg, usable.slice(i, i + 6), opts.accent));
  useEffect(() => { const t = window.setTimeout(() => say(), 250); return () => window.clearTimeout(t); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const answerWith = (text: string) => {
    if (!c || !s || fb) return;
    const v = check(text, s.front, withGap(ruleFor(cfg, c, s.frontField, true), promptOf(s, 'front'))), ok = v === 'right';
    attempt(c.id, 'spell', 'none', ok ? 'right' : writtenOut(v, text));
    setGot((g) => ({ ...g, [c.id]: ok }));
    setFb({ verdict: v, typed: text });
  };
  const good = usable.filter((x) => got[x.id]), hard = usable.filter((x) => got[x.id] === false);
  return (
    <Full label="Spell" onClose={onClose} bar={<><Steps label="Words written" done={i} of={Math.max(1, usable.length)} />{c ? <StarButton on={!!study.progress[c.id]?.star} onClick={() => study.star(c.id)} /> : <span className="fl-ic" />}</>}>
      {!usable.length ? <div className="ma-empty"><strong>Spell is off for this set</strong><span className="hint">{listening(cfg, cards).why}</span></div>
        : !c || !s ? <RoundEnd cfg={cfg} accent={opts.accent} title={hard.length ? 'You’ve spelt every word' : 'Every word spelt right'} line={hard.length ? `${good.length} of ${usable.length} right first time.` : undefined} good={good} hard={hard} names={['Right first time', 'To see again']} actions={<>
          <button type="button" className="btn" onClick={() => (setI(0), setGot({}), setFb(null))}>Spell them again</button>
          <button type="button" className="btn primary" autoFocus onClick={onClose}>Finish</button>
        </>} />
        : <QuestionCard key={i} cfg={cfg} kind="listen" s={s} answer={s.front} accent={opts.accent} fb={fb} onHear={say} sound={heard.now} onSkip={() => setI(i + 1)} onWrite={answerWith} onNext={() => (setFb(null), setI(i + 1))}>
          <span className="fl-left">{i + 1} of {usable.length} {usable.length === 1 ? 'word' : 'words'}{left > 0 && i === 0 ? `. ${left === 1 ? '1 card has' : `${left} cards have`} no words to write, so ${left === 1 ? 'that card isn’t' : 'those cards aren’t'} asked here.` : ''}</span>
        </QuestionCard>}
    </Full>
  );
}
export function Letters({ typed, answer }: { typed: string; answer: string }) {
  const a = answer.trim(), t = typed.trim();
  return <span className="st-letters" aria-label={`You wrote ${t}. The answer is ${a}.`}>{[...a].map((ch, n) => <span key={n} className={t[n] && t[n].toLowerCase() === ch.toLowerCase() ? 'ok' : 'no'}>{ch}</span>)}</span>;
}

// ------------------------------------------------------------------ review (spaced repetition)

// Review opens the cards that are due, and only those (reviewPlan: the same rule as every count of
// due cards). “Again” brings a card back later in the same review. New cards are a separate choice,
// offered when the due cards are done or when nothing is due. Each button says what it means and
// when the card comes back.
function Review({ cfg, cards, study, opts, full }: ModeProps & { full?: OnPhone }) {
  const attempt = useAttempts(study, 'review', opts.ask);
  // cards is already the starred cards when the learner studies starred cards only.
  const [plan] = useState(() => reviewPlan(cards, study.progress));
  const [queue, setQueue] = useState<string[]>(() => shuffle(plan.due).map((c) => c.id));
  const [phase, setPhase] = useState<'due' | 'new'>('due');
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const c = cards.find((x) => x.id === queue[i]);
  const s = c ? promptOf(sidesOf(cfg, c), opts.ask) : null;
  useEffect(() => { if (opts.audio && s) void readSide(s, shown ? 'back' : 'front', opts.accent); }, [i, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const rate = (r: (typeof RATINGS)[number]['k']) => {
    if (!c) return;
    attempt(c.id, 'self', 'none', r);
    if (r === 'again') setQueue((q) => [...q, c.id]);
    setShown(false);
    setI(i + 1);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select')) return;
      if (!c) return;
      const n = numberPressed(e);
      if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setShown(true); }
      else if (shown && n) rate(RATINGS[n - 1].k);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  if (!c || !s) {
    const now = reviewPlan(cards, study.progress);
    const fresh = now.fresh.slice(0, NEW_PER_SESSION);
    const startNew = fresh.length ? <button type="button" className="btn primary" onClick={() => (setQueue(shuffle(fresh).map((x) => x.id)), setI(0), setShown(false), setPhase('new'))}>Start {fresh.length === 1 ? '1 new card' : `${fresh.length} new cards`}</button> : null;
    const again = now.due.length ? <button type="button" className="btn" onClick={() => (setQueue(shuffle(now.due).map((x) => x.id)), setI(0), setShown(false), setPhase('due'))}>Review {now.due.length === 1 ? '1 card' : `${now.due.length} cards`} due today</button> : null;
    const nextTime = now.next ? ` Your next review is ${whenLabel(now.next)}.` : '';
    const reviewed = new Set(queue).size;
    if (!queue.length) return <Whole full={full} title="Review"><Done title="Nothing to review now" actions={<>{startNew}</>}><p className="st-done-p">Cards are here when it’s time to review them.{nextTime}{fresh.length ? ' You can also start new cards here, one at a time.' : ''}</p></Done></Whole>;
    return (
      <Whole full={full} title="Review"><Done title={phase === 'new' ? 'You’ve finished the new cards' : 'You’ve finished today’s review'} actions={<>{again}{startNew}</>}>
        <p className="st-done-p">You {phase === 'new' ? 'studied' : 'reviewed'} {reviewed === 1 ? '1 card' : `${reviewed} cards`}. You’ll see them again on their next review day.{now.due.length ? '' : nextTime}</p>
      </Done></Whole>
    );
  }
  const p = study.progress[c.id];
  const left = queue.length - i;
  return (
    <Whole full={full} title="Review">
    <div className="st-review">
      <div className="st-learn-top"><div className="st-meter" aria-hidden="true"><i style={{ width: `${(i / queue.length) * 100}%` }} /></div><span className="hint">{phase === 'new' ? `${left} new ${left === 1 ? 'card' : 'cards'} left` : `${left} left today`}</span></div>
      <div className="st-q st-rev-card">
        <span className="st-q-tools"><StarButton on={!!p?.star} onClick={() => study.star(c.id)} /></span>
        <Prompt s={s} accent={opts.accent} />
        {shown ? <div className="st-rev-back">{s.backPic && <img src={s.backPic} alt="" className="st-pic" />}<span className="st-prompt-l"><span className="st-prompt-t"><Words t={s.back} doc={s.backDoc} /></span><SayButton s={s} side="back" accent={opts.accent} /></span>{s.backIpa && <IpaLine ipa={s.backIpa} />}{s.backCue && <CueLine cue={revealed(s.backCue)!} />}</div>
          : <button type="button" className="btn primary st-show" onClick={() => setShown(true)}>Show the answer</button>}
      </div>
      {shown && (
        <div className="st-rate" role="group" aria-label="How well did you know it?">
          {RATINGS.map((r, n) => {
            const when = comesBack(p, r.k);
            return (
              <button key={r.k} type="button" className={'st-rate-b ' + r.k} aria-label={`${r.label}: ${r.means}. Comes back ${when}.`} onClick={() => rate(r.k)}>
                <strong>{r.label}</strong><span className="st-rate-m">{r.means}</span><span className="st-rate-w">Back {when}</span><kbd>{n + 1}</kbd>
              </button>
            );
          })}
        </div>
      )}
    </div>
    </Whole>
  );
}

// ------------------------------------------------------------------ the owner's view of progress

/** A learner's record on a class's copy of the set (its results page has the rest). */
export type ClassRecord = { id: string; itemId: string; className: string; who: string; name: string; at: number; cards: Progress };
type Studying = { id: string; name: string; className?: string; at: number; known: number; learning: number; said: number; helped: number; alone: number };
const studying = (r: Pick<Studying, 'id' | 'name' | 'className' | 'at'>, cards: Progress): Studying => { const m = summarise(cards, Object.keys(cards)); return { ...r, known: m.known, learning: m.learning, said: m.confidence, helped: m.assisted, alone: m.unaided }; };

// Those who study the set itself (its owner and colleagues), and the learners of the classes it was given to.
export function WhoStudies({ set, total, learners }: { set: string; total: number; learners?: ClassRecord[] }) {
  const [own, setOwn] = useState<Studying[]>([]);
  useEffect(() => onSnapshot(collection(db, 'sharedDocs', set, 'study'), (s) => setOwn(s.docs.map((d) => studying({ id: d.id, name: String(d.data().name || 'Someone'), at: Number(d.data().updatedAt || 0) }, (d.data().cards ?? {}) as Progress))), () => setOwn([])), [set]);
  const rows = useMemo(() => [...own, ...(learners ?? []).map((r) => studying({ id: r.id, name: r.name, className: r.className, at: r.at }, r.cards))].sort((a, b) => b.at - a.at), [own, learners]);
  if (!rows.length) return null;
  return (
    <section className="st-who" aria-labelledby="st-who-h">
      <h3 id="st-who-h">Learners studying this set</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.id}>
            <span className="st-who-n">{r.name}</span>
            <span className="st-bar small" aria-hidden="true"><i className="k" style={{ width: `${(r.known / Math.max(1, total)) * 100}%` }} /><i className="l" style={{ width: `${(r.learning / Math.max(1, total)) * 100}%` }} /></span>
            <span className="hint">{r.className && <>{r.className}<br /></>}{r.known} known · {r.learning} still learning<br />Said they know {r.said} · right with help {r.helped} · right on their own {r.alone}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
