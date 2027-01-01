import { useEffect, useRef, useState, type ReactNode } from 'react';
import { UiIcon } from '../components/UiIcon';
import type { Card, FlashConfig } from '../lib/flash';
import { CueLine, IpaLine, Words } from './CardText';
import '../components/say-button.css';
import { Letters, Options, SayButton, Speaker, type Heard } from './Modes';
import { fieldIs, GAP } from './sides';
import { promptOf, sidesOf, targetFirst, type Accent, type Sides, type Verdict } from './study';
import { buzz } from '../lib/buzz';
import { endMark } from '../lib/fullStop';

// One question about a word, drawn once: Practise, Learn, Write and Spell all show this. The words asked about are
// in the middle, the options or the line to write on under them, and one main button at the foot.

export type QuestionKind = 'choose' | 'listen' | 'write' | 'gap';
export type Answered = { verdict: Verdict; typed: string; picked?: string };
/** What to do, in the words for what is wanted: the word is never asked for while it is the word that is shown. */
export const headOf = (cfg: FlashConfig, s: Sides, kind: QuestionKind, gapped = false) =>
  kind === 'listen' ? (gapped ? 'Listen, then finish the sentence' : 'Listen, then write the word') : kind === 'gap' ? 'Finish the sentence' : `${kind === 'choose' ? 'Choose' : 'Write'} the ${fieldIs(cfg, s.backField)}`;

/** The sentence with a gap to write in, when the card has one to show. */
const gapOf = (s: Sides, kind: QuestionKind) => (kind === 'gap' || kind === 'write' ? s.frontCue : kind === 'listen' ? promptOf(s, 'front').frontCue : undefined);
export const askedIn = (s: Sides): QuestionKind => (s.frontCue?.gap && s.frontCue.text.includes(GAP) ? 'gap' : 'write');

// s: for listening, the word is at the front; for the others, the side asked about is.
export function QuestionCard({ cfg, kind, s, answer, options = [], accent, fb, onHear, sound = '', onSkip, onPick, onWrite, onNext, onOverride, children }: {
  cfg: FlashConfig; kind: QuestionKind; s: Sides; answer: string; options?: string[]; accent: Accent; fb: Answered | null;
  onHear?: (rate?: number) => void; /** What is heard, and what going on without it does. */ sound?: Heard; onSkip?: () => void; onPick?: (o: string) => void; onWrite?: (text: string) => void; onNext: () => void; onOverride?: () => void; children?: ReactNode;
}) {
  const [typed, setTyped] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const go = useRef<HTMLButtonElement>(null), asked = useRef<HTMLDivElement>(null);
  const writing = kind !== 'choose';
  // Nobody is marked on a word they couldn't hear.
  const silent = kind === 'listen' && sound === 'failed' && !fb;
  // Each question takes the keyboard: to the line to write on, or to the card, which reads the word. The options come next.
  useEffect(() => { (writing ? input : asked).current?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!fb) return; go.current?.focus({ preventScroll: true }); go.current?.closest('.fl-foot')?.scrollIntoView({ block: 'nearest' }); }, [fb]);
  useEffect(() => { if (fb) buzz(fb.verdict === 'right' ? 'done' : 'no'); }, [fb?.verdict]); // eslint-disable-line react-hooks/exhaustive-deps
  // Heard and finished in a sentence, when the example has a gap: more to go on than the word alone.
  const cue = gapOf(s, kind);
  const gapped = writing && cue?.gap && cue.text.includes(GAP) ? cue.text.split(GAP) : null;
  const hint = kind === 'listen' ? s.back : s.front;
  const pic = kind === 'listen' ? s.backPic ?? s.frontPic : s.frontPic ?? (kind === 'gap' ? s.backPic : undefined);
  const right = gapped && cue?.gap ? cue.gap : answer;
  // As wide as the answer, and wider for a longer one that was typed.
  const size = Math.max(6, Math.min(18, right.length + 2), (fb ? fb.typed : typed).length + 2);
  const head = headOf(cfg, s, kind, !!gapped);
  const field = <input ref={input} className={'fl-in' + (fb ? (fb.verdict === 'right' ? ' ok' : ' no') : '')} value={fb ? fb.typed || right : typed} readOnly={!!fb} style={gapped ? { width: `${size}ch` } : undefined} onChange={(e) => setTyped(e.target.value)} aria-label="Your answer" placeholder={gapped ? '' : kind === 'listen' ? 'Write the word' : head} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />;
  return (
    <form className={'fl-q k-' + kind} onSubmit={(e) => { e.preventDefault(); if (fb) onNext(); else if (writing && !silent) onWrite?.(typed); }}>
      <h2 className="fl-q-k">{head}</h2>
      <div className={'fl-card' + (pic ? ' has-pic' : '')} ref={asked} {...(writing ? {} : { tabIndex: -1, role: 'group', 'aria-label': [head, s.front].filter(Boolean).join(': ') })}>
        {pic && <img className="fl-card-pic" src={pic} alt="" />}
        <div className="fl-card-b">
          {kind === 'listen' && <span className="fl-hear"><button type="button" className="fl-big-say" aria-label="Listen again" aria-busy={sound === 'getting' || undefined} onClick={() => onHear?.()}>{sound === 'getting' ? <span className="say-wait" style={{ width: 26, height: 26 }} aria-hidden="true" /> : <Speaker size={26} />}</button><button type="button" className="btn small-btn" onClick={() => onHear?.(0.6)}>Slower</button></span>}
          {kind === 'choose' && <span className="fl-ask">{s.front ? <Words t={s.front} doc={s.frontDoc} /> : null}<SayButton s={s} side="front" accent={accent} /></span>}
          {kind === 'choose' && s.frontIpa && <IpaLine ipa={s.frontIpa} />}
          {kind === 'choose' && s.frontCue && <CueLine cue={s.frontCue} />}
          {writing && hint && <span className={'fl-hint-m' + (gapped ? '' : ' lead')}><Words t={hint} /></span>}
          {gapped ? <p className="fl-sentence">{gapped[0]}{field}{gapped.slice(1).join(GAP)}</p> : writing ? field : null}
          {fb?.verdict === 'close' && writing && fb.typed && <Letters typed={fb.typed} answer={right} />}
          {fb && writing && (kind === 'listen' ? s.frontIpa : s.backIpa) && <IpaLine ipa={(kind === 'listen' ? s.frontIpa : s.backIpa)!} />}
        </div>
      </div>
      {kind === 'choose' && <Options options={options} answer={answer} picked={fb?.picked ?? null} onPick={(o) => onPick?.(o)} />}
      <div className={'fl-foot' + (fb ? (fb.verdict === 'right' ? ' ok' : ' no') : '')}>
        {fb && <span className="fl-said" role="status">{fb.verdict === 'right' ? 'Right' : fb.verdict === 'close' ? 'Nearly. Look at the difference.' : fb.typed ? 'Not quite.' : ''}{fb.verdict !== 'right' && <span className="fl-said-a"> The answer is <b><Words t={right} /></b>{endMark(right)}</span>}</span>}
        {fb ? <>
          {fb.verdict !== 'right' && fb.typed && onOverride && <button type="button" className="btn" onClick={onOverride}>I was right</button>}
          <button ref={go} type="submit" className="btn primary fl-main">Continue</button>
        </> : silent ? <>
          <span className="fl-said" role="status">We couldn’t get the sound. Try again, or skip the word. A skipped word doesn’t count.</span>
          <button type="button" className="btn" onClick={onSkip}>Skip the word</button>
          <button type="button" className="btn primary fl-main" onClick={() => onHear?.()}>Try again</button>
        </> : writing ? <>
          <button type="button" className="btn" onClick={() => onWrite?.('')}>Show me</button>
          <button type="submit" className="btn primary fl-main" disabled={!typed.trim()}>Check</button>
        </> : null}
      </div>
      {children}
    </form>
  );
}

/** How far through: a piece for each word when there are few, one line when there are many. */
export function Steps({ label, done, of }: { label: string; done: number; of: number }) {
  return (
    <span className="fl-segs" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={done}>
      {of <= 12 ? Array.from({ length: of }, (_, n) => <i key={n} className={n < done ? 'done' : n === done ? 'now' : ''} style={{ ['--of' as string]: '12%' }} />) : <i className="now" style={{ ['--of' as string]: `${Math.max(2, (done / of) * 100)}%` }} />}
    </span>
  );
}

/** The end of a round: what went well, what comes back, and one thing to do next. */
export function RoundEnd({ cfg, accent, title, line, good, hard, names, actions }: { cfg: FlashConfig; accent: Accent; title: string; line?: ReactNode; good: Card[]; hard: Card[]; names: [string, string]; actions: ReactNode }) {
  const list = (l: Card[]) => <ul>{l.map((c) => { const x = targetFirst(cfg, sidesOf(cfg, c)); return <li key={c.id}><span><b><Words t={x.front || 'A picture card'} doc={x.frontDoc} /></b><span><Words t={x.back} doc={x.backDoc} /></span></span><SayButton s={x} side="front" accent={accent} /></li>; })}</ul>;
  return (
    <section className="fl-sum" role="status">
      <span className="fl-sum-ic"><UiIcon name="check" size={26} /></span>
      <h2>{title}</h2>
      {line && <p>{line}</p>}
      {good.length + hard.length > 0 && <div className="fl-sum-g">
        {good.length > 0 && <div className="good"><h3>{names[0]} <span>{good.length}</span></h3>{list(good)}</div>}
        {hard.length > 0 && <div className="hard"><h3>{names[1]} <span>{hard.length}</span></h3>{list(hard)}</div>}
      </div>}
      <div className="fl-sum-a">{actions}</div>
    </section>
  );
}
