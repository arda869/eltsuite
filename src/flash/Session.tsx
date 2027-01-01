import { numberPressed, pressed, useShortcutPlace } from '../lib/shortcuts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, FlashConfig } from '../lib/flash';
import { MarksOf } from './CardText';
import type { Attempt } from './evidence';
import { FlashCard } from './FlashCard';
import { useCardSwipe } from './swipeCard';
import { Full } from './Full';
import { usePrepare } from '../lib/aiVoice';
import { StarButton, useAttempts, useHeard, usePracticeTime, writtenOut, type Mode, type Opts } from './Modes';
import { QuestionCard, RoundEnd } from './QuestionCard';
import { NEW_PER_SESSION, reviewPlan, whenLabel } from './review';
import { askable, fieldIs, GAP } from './sides';
import { check, choices, known, learning, listenOf, normalise, promptOf, readSide, saidOn, rolesOf, ruleFor, shuffle, sidesOf, targetFirst, withGap, type Sides, type Study, type Verdict } from './study';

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

export function PractiseSession({ cfg, cards, all, study, opts, ways, title, onClose, standalone }: { cfg: FlashConfig; cards: Card[]; all: Card[]; study: Study; opts: Opts; ways: Mode[]; title?: string; onClose: () => void; standalone?: boolean }) {
  useShortcutPlace(['flashcards']);
  usePracticeTime(study, !!standalone);
  const onFront = !cfg.back.includes(rolesOf(cfg).target ?? '') || cfg.front.includes(rolesOf(cfg).target ?? '');
  // Writing asks for the word itself; where the teacher only gave Learn, for the side they chose.
  const writeAs: Mode = ways.includes('write') ? 'write' : 'learn';
  const writeAsk = writeAs === 'write' ? (onFront ? 'front' : 'back') : opts.ask;
  const flip = useAttempts(study, 'flashcards', opts.ask), choose = useAttempts(study, 'learn', opts.ask), spell = useAttempts(study, 'spell', 'front'), write = useAttempts(study, writeAs, writeAsk);
  const written = (c: Card) => promptOf(sidesOf(cfg, c), writeAsk);
  const can = (c: Card, k: Kind): boolean => {
    if (k === 'flip') return ways.includes('flashcards');
    if (k === 'choose') { const s = promptOf(sidesOf(cfg, c), opts.ask); return ways.includes('learn') && !!s.back && choices(cfg, c, all, opts.ask).length > 2; }
    if (k === 'listen') return ways.includes('spell') && listenOf(targetFirst(cfg, sidesOf(cfg, c))).how !== 'off' && !!targetFirst(cfg, sidesOf(cfg, c)).front;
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
  // “Turn it over” goes when the card is turned. The cursor waits just before the two answers, on neither: Tab goes to them.
  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!turned) return;
    const t = window.setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) foot.current?.focus({ preventScroll: true }); }, 0);
    return () => window.clearTimeout(t);
  }, [turned]);
  const seen = useRef(new Set<string>()); // words whose answer was shown: the next time is with help

  const step = queue[0];
  const card = step && cards.find((c) => c.id === step.card);
  const kind = step?.kind;
  const s: Sides | null = !card ? null : kind === 'write' || kind === 'gap' ? written(card) : kind === 'listen' ? targetFirst(cfg, sidesOf(cfg, card)) : promptOf(sidesOf(cfg, card), opts.ask);
  const answer = !s ? '' : kind === 'listen' ? s.front : s.back;
  const options = useMemo(() => (card && kind === 'choose' ? choices(cfg, card, all, opts.ask) : []), [turn, card?.id, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const heard = useHeard(kind === 'listen' ? s : null, opts.accent);
  const hear = (rate = 1) => { if (kind === 'listen') void heard.hear(rate); else if (s) void readSide(s, 'front', opts.accent); };
  // This word and the next few, so each is there when its turn comes.
  usePrepare(saidOn(cfg, [...new Set(queue.slice(0, 8).map((x) => x.card))].map((id) => cards.find((c) => c.id === id)!).filter(Boolean), opts.accent));

  useEffect(() => { if (kind) study.opened(kind === 'flip' ? 'flashcards' : kind === 'choose' ? 'learn' : kind === 'listen' ? 'spell' : writeAs); }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!s || (kind !== 'listen' && !opts.audio)) return;
    const t = window.setTimeout(() => hear(), 280);
    return () => window.clearTimeout(t);
  }, [turn]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = (again: boolean) => {
    setFb(null); setTurned(false);
    setTurn((n) => n + 1);
    setQueue((q) => {
      const rest = q.slice(1);
      // It comes back after a few others; after three misses it waits for another day.
      if (again && (missed[q[0].card] ?? 0) < 3) rest.splice(Math.min(3, rest.length), 0, q[0]);
      return rest;
    });
  };
  // The last card sorted, so that answer can be taken back.
  const [last, setLast] = useState<{ id: string; was: Study['progress'][string] | undefined; queue: Step[] } | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const undo = () => { if (!last) return; study.putBack(last.id, last.was); setQueue(last.queue); setFb(null); setTurned(true); setTurn((n) => n + 1); setLast(null); };
  const miss = (id: string) => { seen.current.add(id); setMissed((m) => ({ ...m, [id]: (m[id] ?? 0) + 1 })); };
  const sortCard = (yes: boolean) => { if (!card) return; setLast({ id: card.id, was: study.progress[card.id], queue }); flip(card.id, 'self', 'none', yes ? 'know' : 'learning'); next(false); };
  // With a finger, once it is turned: the same as the two buttons under it.
  useCardSwipe(place, kind === 'flip' && turned, { done: (way) => sortCard(way > 0) }, turn);
  const pickOne = (o: string) => {
    if (!card || fb) return;
    setLast(null);
    const right = normalise(o) === normalise(answer);
    choose(card.id, 'choice', 'choices', right ? 'right' : 'wrong');
    if (!right) miss(card.id);
    setFb({ verdict: right ? 'right' : 'wrong', typed: o, picked: o });
  };
  const answerWith = (text: string) => {
    if (!card || !s || fb) return;
    setLast(null);
    if (kind === 'listen') {
      const v = check(text, answer, withGap(ruleFor(cfg, card, s.frontField, true), promptOf(s, 'front')));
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
      const n = numberPressed(e);
      if (pressed(e, 'turn') && !(e.target as HTMLElement).closest('button, .fc')) { e.preventDefault(); setTurned((x) => !x); }
      else if (turned && (n === 1 || n === 2)) sortCard(n === 2);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const togo = new Set(queue.map((x) => x.card));
  const done = words.filter((w) => !togo.has(w));
  // How many questions each word was given at the start: its piece of the line fills a little with every answer.
  const planned = useRef<Record<string, number>>({});
  for (const w of words) planned.current[w] = Math.max(planned.current[w] ?? 0, queue.filter((x) => x.card === w).length);
  const again = (list: Card[]) => { const q = planSession(list, study, can); setQueue(q); setWords([...new Set(q.map((x) => x.card))]); setMissed({}); seen.current.clear(); setFb(null); setTurned(false); setLast(null); setTurn((n) => n + 1); };

  const bar = (
    <>
      <span className="fl-segs" role="progressbar" aria-label="Words finished" aria-valuemin={0} aria-valuemax={words.length} aria-valuenow={done.length}>
        {words.map((w) => { const of = queue.filter((x) => x.card === w).length; return <i key={w} className={!togo.has(w) ? (missed[w] ? 'again' : 'done') : w === step?.card ? 'now' : ''} style={{ ['--of' as string]: togo.has(w) ? `${Math.max(8, Math.round(100 * (1 - of / (planned.current[w] + 1))))}%` : '100%' }} />; })}
      </span>
      {card ? <StarButton on={!!study.progress[card.id]?.star} onClick={() => study.star(card.id)} /> : <span className="fl-ic" />}
    </>
  );
  if (!card || !s || !kind) {
    const of = (id: string) => cards.find((c) => c.id === id);
    const good = words.filter((w) => !missed[w]).map(of).filter(Boolean) as Card[], hard = words.filter((w) => missed[w]).map(of).filter(Boolean) as Card[];
    const after = reviewPlan(cards, study.progress);
    const more = cards.filter((c) => !words.includes(c.id) && !known(study.progress[c.id]));
    return (
      <Full label="Practise" onClose={onClose} bar={bar} className="fl-sum-full">
        <MarksOf cfg={cfg} cards={all}>
        <RoundEnd cfg={cfg} accent={opts.accent} title={words.length ? 'That’s enough for now' : 'Nothing to practise yet'} good={good} hard={hard} names={['Right today', 'To see again']}
          line={<>{!words.length ? 'These cards need words on both sides.' : hard.length ? `You practised ${words.length === 1 ? '1 word' : `${words.length} words`}. ${hard.length === 1 ? 'One needs' : `${hard.length} need`} another look.` : `You practised ${words.length === 1 ? '1 word' : `${words.length} words`} and got ${words.length === 1 ? 'it' : 'every one'} right.`}{after.next && !hard.length ? ` Your next review is ${whenLabel(after.next)}.` : ''}</>}
          actions={<>
            {hard.length > 0 ? <button type="button" className="btn" onClick={() => again(hard)}>Practise {hard.length === 1 ? 'that word' : `those ${hard.length}`} again</button> : more.length > 0 && <button type="button" className="btn" onClick={() => again(more)}>Do {Math.min(PER_SESSION, more.length)} more</button>}
            <button type="button" className="btn primary" autoFocus onClick={onClose}>Finish</button>
          </>} />
        </MarksOf>
      </Full>
    );
  }

  const left = <span className="fl-left">{queue.length === 1 ? 'The last question.' : queue.length <= 3 ? `The last ${queue.length} questions.` : `${queue.length} questions left.`}{last && !fb && <> <button type="button" className="btn link fl-undo" onClick={undo}>Undo the last answer</button></>}</span>;
  const swapped = opts.ask === 'front' ? { ...cfg, front: cfg.back, back: cfg.front } : cfg;
  return (
    <Full label={title ? `Practise ${title}` : 'Practise'} onClose={onClose} bar={bar}>
      <MarksOf cfg={cfg} cards={all}>
      {kind === 'flip' ? (
        <div className="fl-q k-flip" key={turn}>
          <h2 className="fl-q-k">{turned ? 'How well did you know it?' : `Look at the ${{ word: 'word', meaning: 'meaning', answer: 'front' }[fieldIs(cfg, s.frontField)]}, then turn the card over`}</h2>
          <div className="fl-flip" ref={place}>
            {turned && <><span className="st-way know" aria-hidden="true">I know it</span><span className="st-way learn" aria-hidden="true">Still learning</span></>}
            <FlashCard cfg={swapped} card={card} flipped={turned} onFlip={() => setTurned((x) => !x)} big sides={s} exId={rolesOf(cfg).example} />
          </div>
          <div className="fl-foot" ref={foot} tabIndex={-1} role="group" aria-label="How well did you know it?">
            {turned ? <>
              <button key="learning" type="button" className="btn" onClick={() => sortCard(false)}>Still learning</button>
              <button key="know" type="button" className="btn primary fl-main" onClick={() => sortCard(true)}>I know it</button>
            </> : <button key="turn" type="button" className="btn primary fl-main" autoFocus onClick={() => setTurned(true)}>Turn it over</button>}
          </div>
          {left}
        </div>
      ) : (
        <QuestionCard key={turn} cfg={cfg} kind={kind} s={s} answer={answer} options={options} accent={opts.accent} fb={fb} onHear={hear} sound={heard.now} onSkip={() => next(false)} onPick={pickOne} onWrite={answerWith} onNext={() => next(fb?.verdict !== 'right')} onOverride={fb?.a ? override : undefined}>{left}</QuestionCard>
      )}
      </MarksOf>
    </Full>
  );
}
