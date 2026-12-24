import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TalkButton } from '../components/TalkButton';
import { loadFrom, SayAloud } from '../lib/sayAloud';
import { matchSpoken, yesOrNo } from '../lib/spokenMatch';
import { canHear } from '../lib/hear';
import { computerNumber } from './computerPlayer';
import { cardName, FishBack, FishCard, fishOthers, FishPicture, FishSheet } from './FishCard';
import { FISH_WAIT, FISH_WIN, fishMover, fishNeeds, fishQuestion, fishSetOf, fishWords, seatById, seatOf, type FishSeat, type FishState } from './goFish';
import type { ActivityConfig, ActivityItem } from './model';
import { firstName, PlayerPiece, usePinned } from './players';
import type { ActivityAction, ActivityState } from './state';
import { useComputerTurn } from './useComputerTurn';
import './goFish.css';

// Go fish on the screen: the others round the table, what has just been said in the middle, and your own cards in a
// fan. In a group people ask each other out loud and tap what they asked for. On your own the computer players speak,
// and you can too.

type Props = {
  c: ActivityConfig; s: ActivityState; selfId: string; teacher: boolean; canAct: boolean; send: (action: ActivityAction) => void; classId: string; colours: Record<string, number>;
  /** This screen makes the computer players' moves: the learner's own, or a preview on one device. */
  drive: boolean;
};
const vars = (v: Record<string, string | number>) => v as CSSProperties;
const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SOUND = (on: boolean) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" />{on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}</svg>;

/** A seat's disc: a learner's own piece; a team's or a computer player's letter in a plain disc, never a picture. */
export function SeatDisc({ seat, s, colours, size }: { seat: FishSeat; s: ActivityState; colours: Record<string, number>; size: number }) {
  const one = seat.who.length === 1 ? s.people.find(p => p.id === seat.who[0]) : undefined;
  if (one) return <PlayerPiece player={one} colour={colours[one.id]} size={size} />;
  return <span className={`gf-disc${seat.computer ? ' computer' : ''}`} style={vars({ '--ds': `${size}px`, '--n': seat.computer ? computerNumber(seat.id) : 0 })} aria-hidden="true">{seat.computer ? seat.name[0] : seat.who.length}</span>;
}
/** How many cards a seat holds now: one more or fewer between a card and the one given back. */
export const handSize = (f: FishState, id: string) => f.size + (f.step !== 'give' && f.step !== 'won' ? 0 : f.last?.yes && f.last.back === undefined ? (f.last.from === id ? 1 : f.last.to === id ? -1 : 0) : 0);
const Wins = ({ n }: { n: number }) => (n ? <span className="gf-wins" title={`${n} ${n === 1 ? 'round' : 'rounds'} won`}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="m6 1.2 1.5 3.1 3.4.4-2.5 2.3.7 3.4L6 8.7l-3.1 1.7.7-3.4L1.1 4.7l3.4-.4z" fill="currentColor" /></svg>{n}<span className="sr-only"> {n === 1 ? 'round' : 'rounds'} won</span></span> : null);

type Flight = { key: string; from: DOMRect; to: DOMRect; item?: ActivityItem };
/** One card on its way from one hand to another. */
function Flying({ flight, root, classId, done }: { flight: Flight; root: DOMRect; classId: string; done: (key: string) => void }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const at = (r: DOMRect) => `translate(${r.left + r.width / 2 - root.left}px, ${r.top + r.height / 2 - root.top}px) translate(-50%, -50%)`;
    const mid = new DOMRect((flight.from.left + flight.to.left) / 2, Math.min(flight.from.top, flight.to.top) + Math.abs(flight.from.top - flight.to.top) * 0.35 - 12, (flight.from.width + flight.to.width) / 2, (flight.from.height + flight.to.height) / 2);
    const a = el.current?.animate?.([{ transform: `${at(flight.from)} scale(.5) rotate(-8deg)`, opacity: 0 }, { transform: `${at(mid)} scale(1) rotate(5deg)`, opacity: 1, offset: 0.45 }, { transform: `${at(flight.to)} scale(.62) rotate(0deg)`, opacity: 0.2 }], { duration: 900, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' });
    const end = () => done(flight.key);
    if (a) a.onfinish = end; else end();
    return () => { if (a) a.onfinish = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className="gf-flying" ref={el} aria-hidden="true">{flight.item ? <FishCard item={flight.item} classId={classId} /> : <FishBack />}</span>;
}

export function GoFish({ c, s, selfId, teacher, canAct, send, classId, colours, drive }: Props) {
  const f = s.fish, root = useRef<HTMLDivElement>(null);
  usePinned(root);
  const me = teacher ? undefined : seatOf(f, selfId), mover = fishMover(f), hand = useMemo(() => (me && f?.hands[me.id]) || [], [f, me]);
  const words = fishWords(c), item = useCallback((id?: string) => c.items.find(i => i.id === id), [c.items]);
  const key = `${f?.round ?? 0}:${f?.n ?? 0}`, step = f?.step, mine = !!me && mover?.id === me.id;
  const alone = !!f?.seats.some(x => x.computer), others = useMemo(() => { const all = f?.seats ?? [], at = me ? all.findIndex(x => x.id === me.id) : -1; return at < 0 ? all : [...all.slice(at + 1), ...all.slice(0, at)]; }, [f?.seats, me]);

  // What the learner has chosen so far this turn.
  const [picked, setPicked] = useState(''), [want, setWant] = useState(''), [to, setTo] = useState(''), [tell, setTell] = useState(''), [maybe, setMaybe] = useState<string[]>([]), [slow, setSlow] = useState(false);
  useEffect(() => { setPicked(''); setWant(''); setTell(''); setMaybe([]); setSlow(false); setTo(others.length === 1 ? others[0].id : ''); const t = window.setTimeout(() => setSlow(true), FISH_WAIT + 1000); return () => window.clearTimeout(t); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // The computer players speak, one thing at a time, and move on only when they have been heard.
  const aloud = useRef<SayAloud | null>(null), [soundOn, setSoundOn] = useState(true), [saying, setSaying] = useState(false), spoken = useRef(key);
  useEffect(() => { if (!alone || !drive) return; aloud.current = new SayAloud(c.settings.sounds, loadFrom(classId)); return () => { aloud.current?.close(); aloud.current = null; }; }, [alone, drive, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (aloud.current) { aloud.current.lines = c.settings.sounds; aloud.current.on = soundOn; if (!soundOn) aloud.current.stop(); } }, [c.settings.sounds, soundOn, alone]);
  const line = useMemo((): { by: string; text: string } | null => {
    if (!f) return null;
    if (f.step === 'won') return { by: f.winner ?? '', text: FISH_WIN };
    if (f.ask) { const i = item(f.ask.card); return i ? { by: f.ask.from, text: fishQuestion(c, i) } : null; }
    return f.last && f.last.n + 1 === f.n ? { by: f.last.to, text: f.last.yes ? words.yes : words.no } : null;
  }, [f, c, item, words.yes, words.no]);
  const talking = useRef(0);
  const speak = useCallback(async (lines: { by: string; text: string }[]) => {
    if (!aloud.current || !lines.length) return;
    const mine = ++talking.current;
    setSaying(true);
    for (const x of lines) { if (mine === talking.current) await aloud.current?.say(x.text, computerNumber(x.by)); }
    if (mine === talking.current) setSaying(false);
  }, []);
  useEffect(() => {
    if (spoken.current === key || !f) return;
    spoken.current = key;
    // A round won with the card just asked for: the answer comes first, then the winner speaks.
    const first = f.step === 'won' && f.last && f.last.n + 1 === f.n ? [{ by: f.last.to, text: words.yes }] : [];
    void speak([...first, ...(line ? [line] : [])].filter(x => seatById(f, x.by)?.computer));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const waitingFor = drive && s.phase === 'running' && mover?.computer ? key : null;
  useComputerTurn({ turn: waitingFor, quiet: !saying, move: () => { if (f) send({ type: 'fishComputer', n: f.n }); } });
  const warm = () => { aloud.current?.warm(); const next = others.filter(x => x.computer); for (const x of next) aloud.current?.prepare([words.yes, words.no], computerNumber(x.id)); };

  // A card that changes hands crosses the table.
  const [flights, setFlights] = useState<Flight[]>([]), was = useRef<{ key: string; step?: string; last?: FishState['last'] }>({ key, step, last: f?.last });
  const place = (id: string) => (id === me?.id ? root.current?.querySelector('.gf-hand') : root.current?.querySelector(`[data-seat="${CSS.escape(id)}"] .gf-fan`))?.getBoundingClientRect();
  useLayoutEffect(() => {
    const old = was.current; was.current = { key, step, last: f?.last };
    if (!f || !old.key || old.key === key || calm()) return;
    const out: Flight[] = [], last = f.last;
    const fly = (from: string, dest: string, name: string, i?: ActivityItem) => { const a = place(from), b = place(dest); if (a && b) out.push({ key: `${key}:${name}`, from: a, to: b, item: i }); };
    if (last?.yes && old.step === 'answer') fly(last.to, last.from, 'card', item(last.card));
    if (last?.yes && old.step === 'give' && old.last?.n === last.n) fly(last.from, last.to, 'back', item(last.back));
    if (out.length) setFlights(x => [...x.slice(-2), ...out]);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!f) return null;
  if (s.phase === 'revealed') return <FishSheet items={c.items} classId={classId} />;

  const asker = seatById(f, f.ask?.from ?? f.last?.from), asked = seatById(f, f.ask?.to ?? f.last?.to), about = item(f.ask?.card ?? f.last?.card);
  const nameOf = (x?: FishSeat) => (!x ? 'Somebody' : x.id === me?.id ? 'You' : firstNameOf(x));
  const needs = me ? fishNeeds(c, hand) : [], pickedItem = item(picked), wanted = item(want), choices = pickedItem ? needs.filter(i => fishOthers(c.items, pickedItem).includes(i)) : [];
  const ask = (who: string, card: string) => { if (canAct && who && card) send({ type: 'fishAsk', to: who, card }); };
  const choose = (id: string) => { setTell(''); setMaybe([]); if (step === 'ask') { setPicked(id); const left = needs.filter(i => fishOthers(c.items, item(id)!).includes(i)); setWant(left.some(i => i.id === want) ? want : left.length === 1 ? left[0].id : ''); } else setPicked(id); };
  const hasCard = !!f.ask && hand.includes(f.ask.card), answer = hasCard ? words.yes : words.no;

  // Heard: a card and a person, only when both are clear. Anything else is shown to tap.
  const meant = (card: string, who: string) => {
    const i = item(card); if (!i) return;
    setMaybe([]);
    if (hand.includes(card)) { setTell('You have that card already. Ask for one you need.'); return; }
    setPicked(hand.find(id => fishOthers(c.items, i).some(o => o.id === id)) ?? ''); setWant(card);
    if (who) { setTo(who); ask(who, card); } else setTell('Who are you asking? Tap a player.');
  };
  const heardAsk = (said: string[]) => {
    const usesSet = /\{set\}/.test(words.ask), known = c.items.filter(i => needs.includes(i) || hand.includes(i.id));
    const card = matchSpoken(said, known.map(i => ({ id: i.id, parts: usesSet ? [i.match ?? '', i.title] : [i.title] }))), who = matchSpoken(said, others.map(x => ({ id: x.id, parts: [firstName(x.name)] }))).sure ?? to;
    if (who) setTo(who);
    if (card.sure) return meant(card.sure, who);
    if (card.maybe.length) { setMaybe(card.maybe); setTell('Which one did you say?'); return; }
    setMaybe([]); setTell('We couldn’t match that to a card. Try again, or tap a card.');
  };
  const heardAnswer = (said: string[]) => {
    const is = yesOrNo(said);
    if (is === null) setTell(`Say “${words.yes}” or “${words.no}”. Or tap the answer.`);
    else if ((is === 'yes') === hasCard) send({ type: 'fishAnswer' });
    else setTell(hasCard ? 'Look at your cards again. You have that one.' : 'Look at your cards again. You don’t have that one.');
  };
  const quietFor = (x: FishSeat, i?: ActivityItem) => (i ? fishQuestion(c, i, nameOf(x)) : '');

  // What has just been said, by whom.
  const saidBy = f.ask ? asker : f.last ? asked : undefined, saidText = f.ask && about ? quietFor(asked!, about) : f.last ? (f.last.yes ? words.yes : words.no) : '';
  const building = mine && step === 'ask';
  const status = step === 'won' ? `${f.winner === me?.id ? 'You have' : `${nameOf(seatById(f, f.winner ?? ''))} has`} all four cards and ${f.winner === me?.id ? 'win' : 'wins'} the round.`
    : f.ask && about ? `${nameOf(asker)} ${asker?.id === me?.id ? 'ask' : 'asks'} ${asked?.id === me?.id ? 'you' : nameOf(asked)}: ${saidText}`
    : f.last ? `${nameOf(asked)}: ${saidText} ${step === 'give' ? (mine ? 'Give one of your cards back.' : `${nameOf(mover)} gives a card back.`) : mine ? 'Your turn.' : `${nameOf(mover)}’s turn.`}` : mine ? 'Your turn.' : mover ? `${nameOf(mover)}’s turn.` : '';

  const bubble = saidBy && saidText && step !== 'won' ? <div className={`gf-said${building ? ' small' : ''}${saidBy.id === me?.id ? ' self' : ''}${f.ask ? '' : f.last?.yes ? ' yes' : ' no'}`} key={`${key}:said`}>
    <SeatDisc seat={saidBy} s={s} colours={colours} size={building ? 28 : 40} />
    <div className="gf-bubble"><small>{f.ask ? <>{nameOf(asker)} {asker?.id === me?.id ? 'ask' : 'asks'} {asked?.id === me?.id ? 'you' : nameOf(asked)}</> : nameOf(asked)}</small><p>{saidText}</p></div>
    {saidBy.computer && soundOn && !building && <button type="button" className="gf-again" aria-label="Hear it again" title="Hear it again" onClick={() => { warm(); void speak([{ by: saidBy.id, text: line?.text ?? saidText }]); }}>{SOUND(true)}</button>}
  </div> : null;

  let doing: ReactNode;
  if (step === 'won') {
    const w = seatById(f, f.winner ?? undefined), self = f.winner === me?.id;
    doing = <div className={`gf-won${self ? ' self' : ''}`}>
      {!self && w && <SeatDisc seat={w} s={s} colours={colours} size={44} />}
      <h4>{self ? 'You win this round' : `${w ? nameOf(w) : 'Somebody'} wins this round`}</h4>
      <div className="gf-won-cards">{fishSetOf(c.items, f.set).map((i, n) => <span key={i.id} style={vars({ '--i': n })}><FishCard item={i} classId={classId} /></span>)}</div>
      {(me || teacher) && <button type="button" className="btn primary gf-go" disabled={!canAct} onClick={() => { warm(); send({ type: 'fishDeal' }); }}>Deal again</button>}
    </div>;
  } else if (step === 'wait') doing = <p className="gf-line">The game starts when there are enough players.</p>;
  else if (building) {
    const who = seatById(f, to);
    doing = <div className="gf-build">
      <p className="gf-line"><b>Your turn.</b> {!pickedItem ? 'Choose a card from your hand.' : !wanted ? 'Which card do you need?' : !who ? 'Who will you ask?' : 'Ask aloud, then tap.'}</p>
      {maybe.length > 0 ? <div className="gf-choices maybe" role="group" aria-label="Which one did you say?">{maybe.map(id => item(id)).map(i => i && <button type="button" key={i.id} className="gf-choice" disabled={!canAct} onClick={() => meant(i.id, to)}>{i.picture?.src && <FishPicture picture={i.picture} classId={classId} />}<span><small>{i.match}</small>{i.title}</span></button>)}</div>
        : pickedItem && <div className="gf-choices" role="group" aria-label={`Cards you need for ${pickedItem.match}`}>{choices.map(i => <button type="button" key={i.id} className={`gf-choice${want === i.id ? ' on' : ''}`} aria-pressed={want === i.id} disabled={!canAct} onClick={() => { setTell(''); setWant(i.id); }}>{i.picture?.src && <FishPicture picture={i.picture} classId={classId} />}<span><small>{i.match}</small>{i.title}</span></button>)}</div>}
      {wanted && !maybe.length && <p className="gf-question">{who ? quietFor(who, wanted) : fishQuestion(c, wanted)}</p>}
      <div className="gf-acts">
        {alone && drive && c.settings.speaking !== false && <TalkButton label="Tap to ask" disabled={!canAct || saying} onStart={() => { aloud.current?.stop(); warm(); setTell(''); }} onHeard={heardAsk} />}
        {wanted && who && !maybe.length && <button type="button" className="btn primary gf-go" disabled={!canAct} onClick={() => ask(to, want)}>Ask {firstNameOf(who)}</button>}
      </div>
      {tell && <p className="gf-tell" role="status">{tell}</p>}
    </div>;
  } else if (mine && step === 'answer') doing = <div className="gf-build">
    <div className="gf-acts">
      <button type="button" className="btn primary gf-go" disabled={!canAct} onClick={() => { warm(); send({ type: 'fishAnswer' }); }}>{answer}</button>
      {alone && drive && c.settings.speaking !== false && canHear() && <TalkButton label="Tap to answer" disabled={!canAct || saying} onStart={() => { aloud.current?.stop(); warm(); setTell(''); }} onHeard={heardAnswer} />}
    </div>
    <p className="gf-tell" role="status">{tell || (hasCard ? 'You have this card. Say the answer, then tap it.' : 'You don’t have this card. Say the answer, then tap it.')}</p>
  </div>;
  else if (mine && step === 'give') doing = <div className="gf-build">
    <p className="gf-line"><b>{about?.title ? `You have ${set4(c, about)}.` : ''}</b> Now give {asked ? firstNameOf(asked) : 'them'} one of your cards.</p>
    {pickedItem && <button type="button" className="btn primary gf-go" disabled={!canAct} onClick={() => { warm(); send({ type: 'fishGive', card: picked }); }}>Give “{pickedItem.title}”</button>}
  </div>;
  else if (mover) doing = <div className="gf-build">
    <p className="gf-line">{step === 'answer' ? <>Wait for <b>{nameOf(mover)}</b> to answer.</> : step === 'give' ? <><b>{nameOf(mover)}</b> is giving a card back.</> : <><b>{nameOf(mover)}</b> is choosing a card to ask for.</>}</p>
    {!me && !teacher && <p className="gf-tell">You get cards at the next deal.</p>}
    {slow && me && !mover.computer && <button type="button" className="btn small-btn" disabled={!canAct} onClick={() => send({ type: 'fishHelp', n: f.n })}>{helpLabel(f, mover)}</button>}
  </div>;

  const seatBody = (x: FishSeat) => <>
    <SeatDisc seat={x} s={s} colours={colours} size={40} />
    <span className="gf-who"><b>{x.id === me?.id ? 'You' : firstNameOf(x)}</b>{x.computer ? <small>Computer</small> : x.who.length > 2 ? <small>{x.who.length} learners</small> : null}<Wins n={f.wins[x.computer ? x.id : x.who[0]] ?? 0} /></span>
    <span className="gf-fan" aria-hidden="true">{Array.from({ length: Math.max(0, handSize(f, x.id)) }, (_, n) => <i key={n} style={vars({ '--i': n, '--n': handSize(f, x.id) })} />)}</span>
  </>;
  const canPick = canAct && mine && (step === 'ask' || step === 'give');
  return <div className={`gf${building && wanted && !to ? ' asking' : ''}`} ref={root} onPointerDownCapture={alone && drive ? warm : undefined} onKeyDownCapture={alone && drive ? warm : undefined}>
    <div className="gf-in"><div className="gf-table">
      <ul className="gf-others" aria-label={me ? 'The other players' : 'Players'}>{others.map(x => <li key={x.id} data-seat={x.id} className={`${mover?.id === x.id ? 'now' : ''}${to === x.id && building ? ' to' : ''}`}>
        {building ? <button type="button" className="gf-seat" aria-pressed={to === x.id} aria-label={`Ask ${firstNameOf(x)}`} disabled={!canAct} onClick={() => { setTo(x.id); if (tell && want && !maybe.length) { setTell(''); ask(x.id, want); } }}>{seatBody(x)}</button> : <div className="gf-seat">{seatBody(x)}</div>}
      </li>)}</ul>
      <div className="gf-middle">{bubble}{doing}</div>
      {alone && drive && <button type="button" className="gf-sound" aria-pressed={soundOn} aria-label="Sound" title={soundOn ? 'Turn the voices off' : 'Turn the voices on'} onClick={() => setSoundOn(v => !v)}>{SOUND(soundOn)}</button>}
    </div>
    {me && step !== 'wait' && <div className="gf-mine" data-point-none>
      <ul className="gf-hand" aria-label="Your cards" style={vars({ '--n': hand.length })}>{hand.map((id, n) => { const i = item(id); if (!i) return null; const fresh = step === 'give' && mine && f.last?.card === id, showing = mine && step === 'answer' && f.ask?.card === id; return <li key={id} style={vars({ '--i': n })} className={`${picked === id ? 'up' : ''}${fresh ? ' fresh' : ''}${showing ? ' show' : ''}${pickedItem && step === 'ask' && picked !== id && fishOthers(c.items, pickedItem).some(o => o.id === id) ? ' kin' : ''}`}>
        <button type="button" className="gf-card" aria-pressed={picked === id} aria-label={cardName(i) + (fresh ? ', the card you got' : '')} aria-disabled={!canPick || fresh || undefined} onClick={() => { if (canPick && !fresh) choose(picked === id ? '' : id); }}>
          <FishCard item={i} others={fishOthers(c.items, i)} hand={hand} classId={classId} />
        </button></li>; })}</ul>
    </div>}</div>
    {flights.length > 0 && root.current && <div className="gf-air" aria-hidden="true">{flights.map(x => <Flying key={x.key} flight={x} root={root.current!.getBoundingClientRect()} classId={classId} done={k => setFlights(all => all.filter(y => y.key !== k))} />)}</div>}
    <p className="sr-only" role="status" aria-live="polite">{s.phase === 'running' ? status : ''}</p>
  </div>;
}

/** A team with a name of its own keeps it whole: “Team 2”, “Mia and Leo”. */
const firstNameOf = (x: FishSeat) => (x.who.length > 1 ? x.name : firstName(x.name));
const set4 = (c: ActivityConfig, i: ActivityItem) => (/\{set\}/.test(fishWords(c).ask) ? `${i.match}: ${i.title}` : i.title);
export const helpLabel = (f: FishState, mover: FishSeat) => (f.step === 'answer' ? `Answer for ${firstNameOf(mover)}` : f.step === 'give' ? `Give a card for ${firstNameOf(mover)}` : `Skip ${firstNameOf(mover)}’s turn`);

/** The teacher's right-hand pane: everyone's cards, whose turn it is, and help for whoever is away. */
export function FishHands({ c, s, colours, busy, send, classId }: { c: ActivityConfig; s: ActivityState; colours: Record<string, number>; busy: boolean; send: (action: ActivityAction) => void; classId: string }) {
  const f = s.fish, mover = fishMover(f);
  if (!f || s.phase !== 'running' || !f.seats.length) return null;
  const away = s.people.filter(p => f.out.includes(p.id));
  return <section className="lr-after gf-pane" aria-label="Everyone’s cards"><h4>Everyone’s cards</h4>
    <ul className="gf-pane-seats">{f.seats.map(x => {
      const hand = (f.hands[x.id] ?? []).map(id => c.items.find(i => i.id === id)).filter((i): i is ActivityItem => !!i), sets = new Map<string, ActivityItem[]>();
      for (const i of hand) sets.set(i.match ?? '', [...(sets.get(i.match ?? '') ?? []), i]);
      const now = mover?.id === x.id, best = Math.max(0, ...[...sets.values()].map(v => v.length));
      return <li key={x.id} className={now ? 'now' : ''}>
        <div className="gf-pane-who"><SeatDisc seat={x} s={s} colours={colours} size={24} /><b>{x.name}</b>{x.computer && <small>Computer</small>}{now && <span className="gf-pane-turn">{f.step === 'answer' ? 'Answering' : f.step === 'give' ? 'Giving a card' : 'Asking'}</span>}<Wins n={f.wins[x.computer ? x.id : x.who[0]] ?? 0} /></div>
        <dl>{[...sets].sort((a, b) => b[1].length - a[1].length).map(([name, cards]) => <div key={name} className={cards.length === best && best > 2 ? 'near' : ''}><dt>{name}<span>{cards.length} of 4</span></dt><dd>{cards.map(i => <span key={i.id}>{i.picture?.src && <FishPicture picture={i.picture} classId={classId} />}{i.title}</span>)}</dd></div>)}</dl>
        {!x.computer && (now || x.who.length === 1) && <div className="gf-pane-acts">
          {now && <button type="button" className="btn small-btn" disabled={busy} onClick={() => send({ type: 'fishHelp', n: f.n })}>{helpLabel(f, x)}</button>}
          {x.who.length === 1 && f.seats.filter(y => !y.computer).length > 1 && <button type="button" className="btn small-btn" disabled={busy} title="Everyone else gets new cards" onClick={() => send({ type: 'fishOut', id: x.who[0], out: true })}>Take out</button>}
        </div>}
      </li>;
    })}</ul>
    {away.length > 0 && <div className="gf-pane-away">{away.map(p => <div key={p.id}><span>{p.name} is out of the game</span><button type="button" className="btn small-btn" disabled={busy} onClick={() => send({ type: 'fishOut', id: p.id, out: false })}>Bring back</button></div>)}</div>}
    <p className="hint">Taking somebody out or bringing them back deals new cards to everyone.</p>
  </section>;
}
