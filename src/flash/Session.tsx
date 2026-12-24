import { useEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import type { Card, FlashConfig } from '../lib/flash';
import { CueLine, IpaLine, MarksOf, Words } from './CardText';
import type { Attempt } from './evidence';
import { FlashCard } from './FlashCard';
import { Full } from './Full';
import { Letters, Options, SayButton, Speaker, StarButton, useAttempts, usePracticeTime, writtenOut, type Mode, type Opts } from './Modes';
import { NEW_PER_SESSION, reviewPlan, whenLabel } from './review';
import { askable, GAP } from './sides';
import { check, choices, known, learning, listenOf, normalise, play, promptOf, rolesOf, ruleFor, shuffle, sidesOf, targetFirst, useVoice, withGap, type Sides, type Study, type Verdict } from './study';

// Practise: one button, one screen and a few minutes. Each word is met, chosen, heard and written in
// turn, mixed with the others; a word answered wrong comes back before the end. Every answer is saved
// as an answer of the way of studying it belongs to, so records, class results and “Done means” work
// as they do in those ways.

type Kind = 'flip' | 'choose' | 'listen' | 'write' | 'gap';
type Step = { card: string; kind: Kind };
export const PER_SESSION = 8;
const ASKING: Mode[] = ['learn', 'write', 'spell'];
/** The mixed session needs a way that asks for answers, and two ways to mix. */
export function sessionReady(ways: Mode[], cfg: FlashConfig, cards: Card[]): boolean {
  return ways.filter((w) => w === 'flashcards' || ASKING.includes(w)).length > 1 && ways.some((w) => ASKING.includes(w)) && askable(cfg, cards, 'front').length > 0;
}

/** Which words, and what each is asked. Due words first, then the ones being learnt, then new ones. */
export function planSession(cards: Card[], study: Pick<Study, 'progress'>, can: (c: Card, k: Kind) => boolean, size = PER_SESSION): Step[] {
  const plan = reviewPlan(cards, study.progress);
  const p = (c: Card) => study.progress[c.id];
  const pick = [...new Set([...plan.due, ...cards.filter((c) => learning(p(c))), ...plan.fresh.slice(0, NEW_PER_SESSION), ...shuffle(cards.filter((c) => known(p(c))))])].slice(0, size);
  const each = pick.map((c, i) => {
    const writes = (['listen', 'gap', 'write'] as Kind[]).filter((k) => can(c, k));
    const last = writes.length ? writes[i % writes.length] : null;
    const ask: Kind | null = can(c, 'choose') ? 'choose' : null;
    const steps: (Kind | null)[] = known(p(c)) ? [last ?? ask] : learning(p(c)) ? [ask, last] : [can(c, 'flip') ? 'flip' : null, ask, last];
    const list = steps.filter((k): k is Kind => !!k);
    return (list.length ? list : can(c, 'flip') ? (['flip'] as Kind[]) : []).map((kind) => ({ card: c.id, kind }));
  });
  // Four words at a time: each is met, then the four are chosen, then written, so there is always another word between.
  const out: Step[] = [];
  for (let i = 0; i < each.length; i += 4) {
    const four = each.slice(i, i + 4);
    for (let k = 0; k < 3; k++) for (const s of four) if (s[k]) out.push(s[k]);
  }
  return out;
}

const LABEL: Record<Kind, string> = { flip: 'Look at the word, then turn the card over', choose: 'Choose the answer', listen: 'Listen, then write the word', write: 'Write the word', gap: 'Finish the sentence' };

export function PractiseSession({ cfg, cards, all, study, opts, ways, title, onClose, standalone }: { cfg: FlashConfig; cards: Card[]; all: Card[]; study: Study; opts: Opts; ways: Mode[]; title?: string; onClose: () => void; standalone?: boolean }) {
  usePracticeTime(study, !!standalone);
  const voice = useVoice();
  const onFront = !cfg.back.includes(rolesOf(cfg).target ?? '') || cfg.front.includes(rolesOf(cfg).target ?? '');
  // Writing asks for the word itself; where the teacher only gave Learn, for the side they chose.
  const writeAs: Mode = ways.includes('write') ? 'write' : 'learn';
  const writeAsk = writeAs === 'write' ? (onFront ? 'front' : 'back') : opts.ask;
  const flip = useAttempts(study, 'flashcards', opts.ask), choose = useAttempts(study, 'learn', opts.ask), spell = useAttempts(study, 'spell', 'front'), write = useAttempts(study, writeAs, writeAsk);
  const written = (c: Card) => promptOf(sidesOf(cfg, c), writeAsk);
  const can = (c: Card, k: Kind): boolean => {
    if (k === 'flip') return ways.includes('flashcards');
    if (k === 'choose') { const s = promptOf(sidesOf(cfg, c), opts.ask); return ways.includes('learn') && !!s.back && choices(cfg, c, all, opts.ask).length > 2; }
    if (k === 'listen') return ways.includes('spell') && listenOf(targetFirst(cfg, sidesOf(cfg, c)), voice).how !== 'off' && !!targetFirst(cfg, sidesOf(cfg, c)).front;
    if (!ways.includes('write') && !ways.includes('learn')) return false;
    const s = written(c);
    if (k === 'gap') return !!s.back && !!s.frontCue?.gap && s.frontCue.text.includes(GAP);
    return !!s.back && !!(s.front || s.frontPic);
  };
  const [queue, setQueue] = useState<Step[]>(() => planSession(cards, study, can));
  const [words, setWords] = useState<string[]>(() => [...new Set(queue.map((s) => s.card))]);
  const [turn, setTurn] = useState(0);
  const [missed, setMissed] = useState<Record<string, number>>({});
  const [fb, setFb] = useState<{ verdict: Verdict; typed: string; picked?: string; a?: Attempt; mode?: Mode } | null>(null);
  const [turned, setTurned] = useState(false);
  const [typed, setTyped] = useState('');
  const seen = useRef(new Set<string>()); // words whose answer was shown: the next time is with help
  const input = useRef<HTMLInputElement>(null);
  const go = useRef<HTMLButtonElement>(null);

  const step = queue[0];
  const card = step && cards.find((c) => c.id === step.card);
  const kind = step?.kind;
  const s: Sides | null = !card ? null : kind === 'write' || kind === 'gap' ? written(card) : kind === 'listen' ? targetFirst(cfg, sidesOf(cfg, card)) : promptOf(sidesOf(cfg, card), opts.ask);
  const answer = !s ? '' : kind === 'listen' ? s.front : s.back;
  const options = useMemo(() => (card && kind === 'choose' ? choices(cfg, card, all, opts.ask) : []), [turn, card?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const hear = (rate = 1) => s && play(kind === 'listen' ? { text: voice ? s.front : '', audio: s.frontAudio } : { text: s.front, audio: s.frontAudio }, opts.accent, rate);

  useEffect(() => { if (kind) study.opened(kind === 'flip' ? 'flashcards' : kind === 'choose' ? 'learn' : kind === 'listen' ? 'spell' : writeAs); }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (kind === 'write' || kind === 'gap' || kind === 'listen') input.current?.focus({ preventScroll: true });
    if (!s || (kind !== 'listen' && !opts.audio)) return;
    const t = window.setTimeout(() => hear(), 280);
    return () => window.clearTimeout(t);
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (fb) go.current?.focus({ preventScroll: true }); }, [fb]);

  const next = (again: boolean) => {
    setFb(null); setTurned(false); setTyped('');
    setTurn((n) => n + 1);
    setQueue((q) => {
      const rest = q.slice(1);
      // It comes back after a few others; after three misses it waits for another day.
      if (again && (missed[q[0].card] ?? 0) < 3) rest.splice(Math.min(3, rest.length), 0, q[0]);
      return rest;
    });
  };
  const miss = (id: string) => { seen.current.add(id); setMissed((m) => ({ ...m, [id]: (m[id] ?? 0) + 1 })); };
  const sortCard = (yes: boolean) => { if (!card) return; flip(card.id, 'self', 'none', yes ? 'know' : 'learning'); next(false); };
  const pickOne = (o: string) => {
    if (!card || fb) return;
    const right = normalise(o) === normalise(answer);
    choose(card.id, 'choice', 'choices', right ? 'right' : 'wrong');
    if (!right) miss(card.id);
    setFb({ verdict: right ? 'right' : 'wrong', typed: o, picked: o });
  };
  const answerWith = (text: string) => {
    if (!card || !s || fb) return;
    if (kind === 'listen') {
      const v = check(text, answer, ruleFor(cfg, card, s.frontField, true));
      const ok = v === 'right';
      spell(card.id, 'spell', seen.current.has(card.id) ? 'answer' : 'none', ok ? 'right' : writtenOut(v, text));
      if (!ok) miss(card.id);
      setFb({ verdict: v, typed: text });
      return;
    }
    const v = check(text, answer, withGap(ruleFor(cfg, card, s.backField), s));
    const a = write(card.id, 'written', seen.current.has(card.id) ? 'answer' : 'none', writtenOut(v, text));
    if (v !== 'right') miss(card.id);
    setFb({ verdict: v, typed: text, a });
  };
  // “I was right” changes the answer it follows, and the word doesn't come back for it.
  const override = () => {
    if (!fb?.a || !card) return;
    study.record({ ...fb.a, ov: true });
    setMissed((m) => { const n = { ...m, [card.id]: Math.max(0, (m[card.id] ?? 1) - 1) }; if (!n[card.id]) { delete n[card.id]; seen.current.delete(card.id); } return n; });
    setFb({ ...fb, verdict: 'right' });
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (kind !== 'flip' || (e.target as HTMLElement).closest('input')) return;
      if (e.key === ' ' && !(e.target as HTMLElement).closest('button, .fc')) { e.preventDefault(); setTurned((x) => !x); }
      else if (turned && (e.key === '1' || e.key === 'ArrowLeft')) sortCard(false);
      else if (turned && (e.key === '2' || e.key === 'ArrowRight')) sortCard(true);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const left = new Set(queue.map((x) => x.card));
  const done = words.filter((w) => !left.has(w));
  const minutes = Math.max(1, Math.round((queue.length * 9) / 60));
  const again = (list: Card[]) => { const q = planSession(list, study, can); setQueue(q); setWords([...new Set(q.map((x) => x.card))]); setMissed({}); seen.current.clear(); setFb(null); setTurned(false); setTyped(''); setTurn((n) => n + 1); };

  const bar = (
    <>
      <span className="fl-segs" role="progressbar" aria-label="Words finished" aria-valuemin={0} aria-valuemax={words.length} aria-valuenow={done.length}>
        {words.map((w) => { const of = queue.filter((x) => x.card === w).length; return <i key={w} className={!left.has(w) ? (missed[w] ? 'again' : 'done') : w === step?.card ? 'now' : ''} style={{ ['--of' as string]: left.has(w) ? `${Math.max(12, 100 - of * 34)}%` : '100%' }} />; })}
      </span>
      {card ? <StarButton on={!!study.progress[card.id]?.star} onClick={() => study.star(card.id)} /> : <span className="fl-ic" />}
    </>
  );
  if (!card || !s || !kind) {
    const of = (id: string) => cards.find((c) => c.id === id);
    const good = words.filter((w) => !missed[w]).map(of).filter(Boolean) as Card[], hard = words.filter((w) => missed[w]).map(of).filter(Boolean) as Card[];
    const after = reviewPlan(cards, study.progress);
    const more = cards.filter((c) => !words.includes(c.id) && !known(study.progress[c.id]));
    const list = (l: Card[]) => <ul>{l.map((c) => { const x = targetFirst(cfg, sidesOf(cfg, c)); return <li key={c.id}><span><b><Words t={x.front || 'A picture card'} doc={x.frontDoc} /></b><span><Words t={x.back} doc={x.backDoc} /></span></span><SayButton s={x} side="front" accent={opts.accent} /></li>; })}</ul>;
    return (
      <Full label="Practise" onClose={onClose} bar={bar} className="fl-sum-full">
        <MarksOf cfg={cfg} cards={all}>
        <section className="fl-sum" role="status">
          <span className="fl-sum-ic"><UiIcon name="check" size={26} /></span>
          <h2>{words.length ? 'That’s enough for now' : 'Nothing to practise yet'}</h2>
          <p>{!words.length ? 'These cards need words on both sides.' : hard.length ? `You practised ${words.length === 1 ? '1 word' : `${words.length} words`}. ${hard.length === 1 ? 'One needs' : `${hard.length} need`} another look.` : `You practised ${words.length === 1 ? '1 word' : `${words.length} words`} and got ${words.length === 1 ? 'it' : 'every one'} right.`}{after.next && !hard.length ? ` The next word comes back ${whenLabel(after.next)}.` : ''}</p>
          {words.length > 0 && <div className="fl-sum-g">
            {good.length > 0 && <div className="good"><h3>Learnt today <span>{good.length}</span></h3>{list(good)}</div>}
            {hard.length > 0 && <div className="hard"><h3>To see again <span>{hard.length}</span></h3>{list(hard)}</div>}
          </div>}
          <div className="fl-sum-a">
            {hard.length > 0 ? <button type="button" className="btn" onClick={() => again(hard)}>Practise {hard.length === 1 ? 'that word' : `those ${hard.length}`} again</button> : more.length > 0 && <button type="button" className="btn" onClick={() => again(more)}>Do {Math.min(PER_SESSION, more.length)} more</button>}
            <button type="button" className="btn primary" autoFocus onClick={onClose}>Finish</button>
          </div>
        </section>
        </MarksOf>
      </Full>
    );
  }

  const writing = kind === 'write' || kind === 'gap' || kind === 'listen';
  // Heard and finished in a sentence, when the example has a gap: more to go on than the word alone.
  const cue = kind === 'gap' || kind === 'write' ? s.frontCue : kind === 'listen' ? promptOf(s, 'front').frontCue : undefined;
  const gapped = writing && cue?.gap && cue.text.includes(GAP) ? cue.text.split(GAP) : null;
  const hint = kind === 'listen' ? s.back : s.front;
  const pic = kind === 'listen' ? s.backPic ?? s.frontPic : s.frontPic ?? (kind === 'gap' ? s.backPic : undefined);
  // As wide as the answer, and wider for a longer one that was typed.
  const size = Math.max(6, Math.min(18, (cue?.gap ?? answer).length + 2), (fb ? fb.typed : typed).length + 2);
  const field = <input ref={input} className={'fl-in' + (fb ? (fb.verdict === 'right' ? ' ok' : ' no') : '')} value={fb ? fb.typed || (cue?.gap && gapped ? cue.gap : answer) : typed} readOnly={!!fb} style={gapped ? { width: `${size}ch` } : undefined} onChange={(e) => setTyped(e.target.value)} aria-label="Your answer" placeholder={gapped ? '' : 'Write the word'} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />;
  const swapped = opts.ask === 'front' ? { ...cfg, front: cfg.back, back: cfg.front } : cfg;
  return (
    <Full label={title ? `Practise ${title}` : 'Practise'} onClose={onClose} bar={bar}>
      <MarksOf cfg={cfg} cards={all}>
      <form className={'fl-q k-' + kind} key={turn} onSubmit={(e) => { e.preventDefault(); if (fb) next(fb.verdict !== 'right'); else if (writing) answerWith(typed); }}>
        <h2 className="fl-q-k">{kind === 'listen' && gapped ? 'Listen, then finish the sentence' : LABEL[kind]}</h2>
        {kind === 'flip' ? (
          <div className="fl-flip">
            <FlashCard cfg={swapped} card={card} flipped={turned} onFlip={() => setTurned((x) => !x)} big sides={s} exId={rolesOf(cfg).example} />
          </div>
        ) : (
          <div className={'fl-card' + (pic ? ' has-pic' : '')}>
            {pic && <img className="fl-card-pic" src={pic} alt="" />}
            <div className="fl-card-b">
              {kind === 'listen' && <span className="fl-hear"><button type="button" className="fl-big-say" aria-label="Listen again" onClick={() => hear()}><Speaker size={26} /></button><button type="button" className="btn small-btn" onClick={() => hear(0.6)}>Slower</button></span>}
              {kind === 'choose' && <span className="fl-ask">{s.front ? <Words t={s.front} doc={s.frontDoc} /> : null}<SayButton s={s} side="front" accent={opts.accent} /></span>}
              {kind === 'choose' && s.frontIpa && <IpaLine ipa={s.frontIpa} />}
              {kind === 'choose' && s.frontCue && <CueLine cue={s.frontCue} />}
              {writing && hint && <span className={'fl-hint-m' + (gapped ? '' : ' lead')}><Words t={hint} /></span>}
              {gapped ? <p className="fl-sentence">{gapped[0]}{field}{gapped.slice(1).join(GAP)}</p> : writing ? field : null}
              {fb?.verdict === 'close' && writing && fb.typed && <Letters typed={fb.typed} answer={gapped && cue?.gap ? cue.gap : answer} />}
            </div>
          </div>
        )}
        {kind === 'choose' && <Options options={options} answer={answer} picked={fb?.picked ?? null} onPick={pickOne} />}
        <div className={'fl-foot' + (fb ? (fb.verdict === 'right' ? ' ok' : ' no') : '')}>
          {fb && <span className="fl-said" role="status">{fb.verdict === 'right' ? 'Right' : fb.verdict === 'close' ? 'Nearly. Look at the difference.' : fb.typed ? 'Not quite' : 'Here’s the answer'}{fb.verdict !== 'right' && <span className="fl-said-a"> The answer is <b><Words t={gapped && cue?.gap ? cue.gap : answer} /></b>.</span>}</span>}
          {fb ? <>
            {fb.verdict !== 'right' && fb.typed && fb.a && <button type="button" className="btn" onClick={override}>I was right</button>}
            <button ref={go} type="submit" className="btn primary fl-main">Continue</button>
          </> : kind === 'flip' ? (turned ? <>
            <button type="button" className="btn" onClick={() => sortCard(false)}>Still learning</button>
            <button type="button" className="btn primary fl-main" onClick={() => sortCard(true)}>I know it</button>
          </> : <button type="button" className="btn primary fl-main" autoFocus onClick={() => setTurned(true)}>Turn it over</button>)
            : writing ? <>
            <button type="button" className="btn" onClick={() => answerWith('')}>Show me</button>
            <button type="submit" className="btn primary fl-main" disabled={!typed.trim()}>Check</button>
          </> : null}
        </div>
        <span className="fl-left">{done.length} of {words.length} {words.length === 1 ? 'word' : 'words'}. About {minutes === 1 ? '1 minute' : `${minutes} minutes`} left.</span>
      </form>
      </MarksOf>
    </Full>
  );
}
