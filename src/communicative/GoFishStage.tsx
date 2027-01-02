import { useMySupport } from '../lib/support';
import { lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { TalkButton } from '../components/TalkButton';
import { canDraw } from '../lib/canDraw';
import { zoomOf } from '../lib/zoom';
import { canHear } from '../lib/hear';
import { firstLetters } from '../lib/nounPhrase';
import { usePrepare } from '../lib/aiVoice';
import { linesToSay, loadFrom, SayAloud } from '../lib/sayAloud';
import { namesFor } from '../lib/otherNames';
import { heardOf, matchSpoken, saidWell, yesOrNo } from '../lib/spokenMatch';
import { computerNumber } from './computerPlayer';
import { useBack } from './PlayOn';
import { FishBack, FishCard, fishOthers, FishPicture, FishSheet } from './FishCard';
import { fishArt } from './fishPictures';
import { FISH_HERE, FISH_WAIT, FISH_WHAT, FISH_WIN, fishMover, fishNames, fishNeeds, fishPlease, fishQuestion, fishQuestions, fishSetOf, fishSpoken, fishWords, seatById, seatOf, type FishSeat, type FishState } from './goFish';
import type { ActivityConfig, ActivityItem } from './model';
import { firstName, playerColour, PlayerPiece, useCalled, usePinned } from './players';
import type { ActivityAction, ActivityState } from './state';
import { useComputerTurn } from './useComputerTurn';
import { useRoom } from './useRoom';
import { isMiniLook } from '../minigames/model';
import { MiniStyle } from '../minigames/together';
import type { TableCard, TableSeat } from './FishTable';
import './goFish.css';

// Go fish on the screen: everyone round the table with their cards, what has just been said in the middle, and your own
// cards in a fan. You choose a picture and a person; the word is yours to remember. In a group people ask each other
// out loud and tap when they have. On your own the computer players speak, and you speak to them, or type.

// The 3D table comes with a game, not with the page.
const FishTable = lazy(() => import('./FishTable'));
// A device that couldn't draw it once gets the plain table for the rest of the visit. The simple look needs no 3D.
let can3D: boolean | undefined;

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
  return <span className={`gf-disc${robot(seat) ? ' computer' : ''}`} style={vars({ '--ds': `${size}px`, '--n': robot(seat) ? computerNumber(seat.id) : 0 })} aria-hidden="true">{robot(seat) ? seat.name[0] : seat.who.length}</span>;
}
/** A computer player's own seat: not one that it plays for somebody who has gone. */
const robot = (x: FishSeat) => !!x.computer && !x.gone;
const winsOf = (f: FishState, x: FishSeat) => f.wins[x.who[0] ?? x.id] ?? 0;
/** How many cards a seat holds now: one more or fewer between a card and the one given back. */
export const handSize = (f: FishState, id: string) => (f.sizes[id] ?? 0) + (f.step !== 'give' && f.step !== 'won' ? 0 : f.last?.yes && f.last.back === undefined ? (f.last.from === id ? 1 : f.last.to === id ? -1 : 0) : 0);
const Wins = ({ n }: { n: number }) => (n ? <span className="gf-wins" title={`${n} ${n === 1 ? 'round' : 'rounds'} won`}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="m6 1.2 1.5 3.1 3.4.4-2.5 2.3.7 3.4L6 8.7l-3.1 1.7.7-3.4L1.1 4.7l3.4-.4z" fill="currentColor" /></svg>{n}<span className="sr-only"> {n === 1 ? 'round' : 'rounds'} won</span></span> : null);

type Flight = { key: string; from: DOMRect; to: DOMRect; item?: ActivityItem };
/** One card on its way from one hand to another. */
function Flying({ flight, root, zoom, classId, done }: { flight: Flight; root: DOMRect; /** How much larger the task is drawn. */ zoom: number; classId: string; done: (key: string) => void }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const at = (r: DOMRect) => `translate(${(r.left + r.width / 2 - root.left) / zoom}px, ${(r.top + r.height / 2 - root.top) / zoom}px) translate(-50%, -50%)`;
    const mid = new DOMRect((flight.from.left + flight.to.left) / 2, Math.min(flight.from.top, flight.to.top) + Math.abs(flight.from.top - flight.to.top) * 0.35 - 12, (flight.from.width + flight.to.width) / 2, (flight.from.height + flight.to.height) / 2);
    const a = el.current?.animate?.([{ transform: `${at(flight.from)} scale(.5) rotate(-8deg)`, opacity: 0 }, { transform: `${at(mid)} scale(1) rotate(5deg)`, opacity: 1, offset: 0.45 }, { transform: `${at(flight.to)} scale(.62) rotate(0deg)`, opacity: 0.2 }], { duration: 900, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' });
    const end = () => done(flight.key);
    if (a) a.onfinish = end; else end();
    return () => { if (a) a.onfinish = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className="gf-flying" ref={el} aria-hidden="true">{flight.item ? <FishCard item={flight.item} classId={classId} /> : <FishBack />}</span>;
}

export function GoFish({ c, s, selfId, teacher, canAct, send, classId, colours, drive }: Props) {
  const firstNameOf = shortOf(useCalled(s.people));
  const f = s.fish, root = useRef<HTMLDivElement>(null);
  usePinned(root);
  useRoom(root, s.phase === 'running');
  const me = teacher ? undefined : seatOf(f, selfId), mover = fishMover(f), hand = useMemo(() => (me && f?.hands[me.id]) || [], [f, me]);
  const words = fishWords(c), labels = c.settings.fishLabels === true, item = useCallback((id?: string) => c.items.find(i => i.id === id), [c.items]);
  const key = `${f?.round ?? 0}:${f?.n ?? 0}`, step = f?.step, mine = !!me && !me.computer && mover?.id === me.id;
  // The computer's voice, and speaking to it, are for somebody with nobody else at the table. With others there, its words are on the screen.
  const alone = !!f?.seats.some(robot) || (!!me && !!f && f.seats.every(x => x.computer || x.id === me.id)), others = useMemo(() => { const all = f?.seats ?? [], at = me ? all.findIndex(x => x.id === me.id) : -1; return at < 0 ? all : [...all.slice(at + 1), ...all.slice(0, at)]; }, [f?.seats, me]);

  const usual = useContext(MiniStyle), simply = !!useMySupport()?.simple, look = simply ? 'simple' : isMiniLook(c.settings.look) ? c.settings.look : usual, [plain, setPlain] = useState(() => !(look === 'simple' ? canDraw(true) : (can3D ??= canDraw()))), [paused, setPaused] = useState(false);
  // What the learner has chosen so far this turn.
  const [picked, setPicked] = useState(''), [want, setWant] = useState(''), [to, setTo] = useState(''), [tell, setTell] = useState(''), [maybe, setMaybe] = useState<string[]>([]), [slow, setSlow] = useState(false);
  // Help: the first letters, then the whole question. Typing: when a learner can't speak now. `form` is the right way to say what was just understood.
  const [help, setHelp] = useState(0), [typing, setTyping] = useState(false), [typed, setTyped] = useState(''), [peek, setPeek] = useState(false), [form, setForm] = useState<{ n: number; text: string } | null>(null);
  useEffect(() => { setPicked(''); setWant(''); setTell(''); setHelp(0); setTyped(''); setPeek(false); setMaybe([]); setSlow(false); setTo(others.length === 1 ? others[0].id : ''); const t = window.setTimeout(() => setSlow(true), FISH_WAIT + 1000); return () => window.clearTimeout(t); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // The computer players speak, one thing at a time, and move on only when they have been heard.
  const aloud = useRef<SayAloud | null>(null), [soundOn, setSoundOn] = useState(true), [saying, setSaying] = useState(false), spoken = useRef(key);
  useEffect(() => { if (!alone || !drive) return; aloud.current = new SayAloud(c.settings.sounds, loadFrom(classId)); return () => { aloud.current?.close(); aloud.current = null; }; }, [alone, drive, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (aloud.current) { aloud.current.lines = c.settings.sounds; aloud.current.on = soundOn; if (!soundOn) aloud.current.stop(); } }, [c.settings.sounds, soundOn, alone]);
  usePrepare(alone && drive ? linesToSay(c.settings.sounds, fishSpoken(c), f!.seats.filter(x => x.computer).length) : [], { on: soundOn });
  // What has just been said, by which seat.
  const line = useMemo((): { by: string; text: string } | null => {
    if (!f) return null;
    if (f.step === 'won') return { by: f.winner ?? '', text: FISH_WIN };
    if (f.ask) { const i = item(f.ask.card); return i ? { by: f.ask.from, text: fishQuestion(c, i) } : null; }
    if (!f.last) return null;
    if (f.step === 'please') return { by: f.last.to, text: words.yes };
    if (f.step === 'give') return { by: f.last.to, text: FISH_HERE };
    return !f.last.yes && f.last.n + 1 === f.n ? { by: f.last.to, text: words.no } : null;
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
    // A computer player asks for the card politely as it crosses the table, and the winner speaks after that.
    const about = item(f.last?.card), crossed = f.last && f.last.back === undefined && (f.step === 'give' || f.step === 'won');
    const first = crossed && about ? [{ by: f.last!.from, text: fishPlease(about) }, ...(f.step === 'won' ? [{ by: f.last!.to, text: FISH_HERE }] : [])] : [];
    void speak([...first, ...(line ? [line] : [])].filter(x => alone && seatById(f, x.by)?.computer));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const waitingFor = drive && !paused && s.phase === 'running' && mover?.computer ? key : null;
  useComputerTurn({ turn: waitingFor, quiet: !saying, move: () => { if (f) send({ type: 'fishComputer', n: f.n }); }, thinking: alone ? undefined : READING });
  const away = !!me?.gone;
  useBack(!!f && canAct && s.phase === 'running', !!f?.gone?.includes(selfId), () => send({ type: 'fishBack' }));
  const warm = () => { aloud.current?.warm(); const next = others.filter(x => x.computer); for (const x of next) aloud.current?.prepare([words.yes, words.no, FISH_HERE], computerNumber(x.id)); };

  // A card that changes hands crosses the table.
  const [flights, setFlights] = useState<Flight[]>([]), was = useRef<{ key: string; step?: string; last?: FishState['last'] }>({ key, step, last: f?.last });
  const place = (id: string) => (id === me?.id ? root.current?.querySelector('.gf-hand') : root.current?.querySelector(`[data-seat="${CSS.escape(id)}"] .gf-fan`))?.getBoundingClientRect();
  useLayoutEffect(() => {
    const old = was.current; was.current = { key, step, last: f?.last };
    if (!f || !old.key || old.key === key || calm()) return;
    const out: Flight[] = [], last = f.last;
    const fly = (from: string, dest: string, name: string, i?: ActivityItem) => { const a = place(from), b = place(dest); if (a && b) out.push({ key: `${key}:${name}`, from: a, to: b, item: i }); };
    if (last?.yes && old.step === 'please') fly(last.to, last.from, 'card', item(last.card));
    if (last?.yes && old.step === 'give' && old.last?.n === last.n) fly(last.from, last.to, 'back', item(last.back));
    // A card already on its way isn't sent twice when the same news comes again.
    if (out.length) setFlights(x => [...x.filter(y => !out.some(o => o.key === y.key)).slice(-2), ...out]);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!f) return null;
  if (s.phase === 'revealed') return <FishSheet items={c.items} classId={classId} />;
  if (step === 'look') return <div className="gf" ref={root}><LookFirst items={c.items} classId={classId} canAct={canAct} onDone={() => send({ type: 'fishDeal' })} /></div>;

  const asker = seatById(f, f.ask?.from ?? f.last?.from), asked = seatById(f, f.ask?.to ?? f.last?.to), about = item(f.ask?.card ?? f.last?.card);
  const nameOf = (x?: FishSeat) => (!x ? 'Somebody' : x.id === me?.id ? 'You' : firstNameOf(x)), them = (x?: FishSeat) => (x && x.id === me?.id ? 'you' : nameOf(x));
  const needs = me ? fishNeeds(c, hand) : [], pickedItem = item(picked), wanted = item(want), choices = pickedItem ? needs.filter(i => fishOthers(c.items, pickedItem).includes(i)) : [];
  // Playing the computer, the question is spoken, or typed; with speaking turned off, or among people, it is said aloud and tapped.
  const talk = alone && drive && c.settings.speaking !== false, byHand = talk && (typing || !canHear());
  const ask = (who: string, card: string) => { if (canAct && who && card) send({ type: 'fishAsk', to: who, card }); };
  const choose = (id: string, small = '') => {
    setTell(''); setMaybe([]); setHelp(0);
    if (step !== 'ask') { setPicked(id); return; }
    const left = id ? needs.filter(i => fishOthers(c.items, item(id)!).includes(i)) : [];
    setPicked(id); setWant(left.some(i => i.id === small) ? small : left.some(i => i.id === want) ? want : left.length === 1 ? left[0].id : '');
  };
  const hasCard = !!f.ask && hand.includes(f.ask.card);
  /** Understood: carry on, and show the right form with what was said if it was a little different. */
  const well = (said: string[], right: string[]) => setForm(saidWell(said, right) ? null : { n: f.n + 1, text: right[0] });

  /** The word on a card and other fair words for its picture. */
  const called = (i: ActivityItem) => namesFor(i.title, c.items.map(x => x.title));
  // Heard: a thing and a person, only when both are clear. The word itself is never given away.
  const meant = (card: string, who: string, said?: string[]) => {
    const i = item(card); if (!i) return;
    setMaybe([]);
    if (hand.includes(card)) { setTell('You have that one already. Ask for something you need.'); return; }
    setPicked(hand.find(id => fishOthers(c.items, i).some(o => o.id === id)) ?? ''); setWant(card);
    if (!who) { setTell('Who are you asking? Tap a player.'); return; }
    if (said) well(said, called(i).flatMap((title, n) => fishQuestions(c, n ? { title } : i)));
    setTo(who); ask(who, card);
  };
  const heardAsk = (said: string[]) => {
    const known = c.items.filter(i => needs.includes(i) || hand.includes(i.id)), heard = matchSpoken(said, known.map(i => ({ id: i.id, parts: [called(i)] })));
    const who = matchSpoken(said, others.map(x => ({ id: x.id, parts: [firstName(x.name)] }))).sure ?? to;
    if (who) setTo(who);
    if (wanted) {
      // The picture is chosen, so the question is only whether this is its word.
      if (heard.sure === want || (!heard.sure && heardOf(said, called(wanted)) >= 0.78)) return meant(want, who, said);
      setTell(heard.sure ? 'We heard the word for a different picture. Look again and try once more.' : heardOf(said, called(wanted)) >= 0.45 ? 'Nearly. Try again, or tap “Help me”.' : 'We couldn’t match that to your picture. Try again, or tap “Help me”.');
      return;
    }
    if (heard.sure) return meant(heard.sure, who, said);
    const near = heard.maybe.filter(id => !hand.includes(id));
    if (near.length) { setMaybe(near); setTell('Which one do you mean? Tap its picture.'); return; }
    // The word of another family: understood, but not one to ask for with these cards.
    if (matchSpoken(said, c.items.map(i => ({ id: i.id, parts: [called(i)] }))).sure) { setTell('You don’t need that one. Ask for a small picture on your cards.'); return; }
    setTell('We couldn’t match that to a card. Try again, or choose a card first.');
  };
  const answerWith = (yes: boolean, said?: string[]) => {
    if (yes === hasCard) { if (said) well(said, yes ? [words.yes, 'Yes, here you are', 'Yes, I have', 'Yes, I do'] : [words.no, 'No, sorry', 'No, I haven’t', 'No, I don’t', 'No, sorry, I haven’t', 'No, sorry, I don’t']); warm(); send({ type: 'fishAnswer' }); }
    else setTell(hasCard ? 'Look at your cards again. You have that one.' : 'Look at your cards again. You don’t have that one.');
  };
  const heardAnswer = (said: string[]) => { const is = yesOrNo(said); if (is === null) setTell(`Say “${words.yes}” or “${words.no}”. Or tap the answer.`); else answerWith(is === 'yes', said); };
  const please = (said?: string[]) => { if (about && said) well(said, [fishPlease(about), fishPlease(about).replace('Can', 'Could')]); warm(); send({ type: 'fishPlease' }); };
  const heardPlease = (said: string[]) => { if (/\b(can|could|may|please|have|give)\b/i.test(said.join(' '))) please(said); else setTell(`Say “${about ? fishPlease(about) : 'Can I have it, please?'}” Or tap it.`); };

  // What the middle of the table shows: who said what, and the picture it was about.
  const building = mine && step === 'ask', selfAsks = !!me && (f.last?.from === me.id || f.ask?.from === me.id);
  const note = form && form.n === f.n ? form.text : '';
  const saidBy = f.ask ? asker : f.last && step !== 'won' && (!f.last.yes || step === 'please' || step === 'give') ? asked : undefined;
  // The question in words: to whoever asked it, and from a computer player. Others hear it, and see its picture.
  const saidText = f.ask && about ? (selfAsks || asker?.computer || labels || !me ? fishQuestion(c, about) : '') : step === 'please' ? words.yes : step === 'give' ? FISH_HERE : words.no;
  const listen = !!f.ask && mine && step === 'answer' && !peek, showPicture = !!about && !listen;
  const status = step === 'won' ? `${f.winner === me?.id ? 'You have' : `${nameOf(seatById(f, f.winner ?? ''))} has`} all four and ${f.winner === me?.id ? 'win' : 'wins'} the round.`
    : f.ask && about ? `${nameOf(asker)} ${asker?.id === me?.id ? 'ask' : 'asks'} ${them(asked)}: ${fishQuestion(c, about)}`
    : step === 'please' ? `${nameOf(asked)}: ${words.yes}` : step === 'give' ? `${nameOf(asked)}: ${FISH_HERE} ${mine ? 'Give one of your cards back.' : `${nameOf(mover)} gives a card back.`}`
    : `${f.last && !f.last.yes ? `${nameOf(asked)}: ${words.no} ` : ''}${mine ? 'Your turn.' : mover ? `${nameOf(mover)}’s turn.` : ''}`;

  const bubble = saidBy ? <div className={`gf-said${building ? ' small' : ''}`} key={`${key}:said`}>
    <SeatDisc seat={saidBy} s={s} colours={colours} size={building ? 28 : 40} />
    <div className="gf-bubble">{showPicture && about && <FishPicture item={about} classId={classId} />}
      <div><small>{f.ask ? <>{nameOf(asker)} {asker?.id === me?.id ? 'ask' : 'asks'} {them(asked)}</> : nameOf(saidBy)}</small>
        {saidText && <p>{saidText}</p>}
        {listen && !saidText && <p className="gf-listen">Listen to {nameOf(asker)}.</p>}</div></div>
    {alone && saidBy.computer && soundOn && !building && <button type="button" className="gf-again" aria-label="Hear it again" title="Hear it again" onClick={() => { warm(); void speak([{ by: saidBy.id, text: line?.text ?? saidText }]); }}>{SOUND(true)}</button>}
  </div> : null;
  // The right form of what the learner has just said, quietly.
  const gentle = note ? <p className="gf-form" role="note">You can say: <b>“{note}”</b></p> : null;

  let doing: ReactNode;
  if (step === 'won') {
    const w = seatById(f, f.winner ?? undefined), self = f.winner === me?.id;
    doing = <div className={`gf-won${self ? ' self' : ''}`}>
      <h4>{!self && w && <SeatDisc seat={w} s={s} colours={colours} size={40} />}{self ? 'You win this round' : `${w ? nameOf(w) : 'Somebody'} wins this round`}</h4>
      <div className="gf-won-cards" role="img" aria-label={`The four cards: ${fishSetOf(c.items, f.set).map(i => i.title).join(', ')}`}>{fishSetOf(c.items, f.set).map((i, n) => <span key={i.id} style={vars({ '--i': n })}><FishCard item={i} classId={classId} labels={labels} /></span>)}</div>
      {(me || teacher) && <button type="button" className="btn primary gf-go" disabled={!canAct} aria-keyshortcuts="Space" onClick={() => { warm(); send({ type: 'fishDeal' }); }}>Deal again</button>}
    </div>;
  } else if (away) doing = <div className="gf-build"><p className="gf-line">{PLAYS_FOR_YOU}</p><button type="button" className="btn primary gf-go" disabled={!canAct} onClick={() => { warm(); send({ type: 'fishBack' }); }}>I’m back</button></div>;
  else if (step === 'wait') doing = <p className="gf-line">The game starts when there are enough players.</p>;
  else if (building) {
    const who = seatById(f, to), ready = !!wanted && !!who && !maybe.length;
    const shown = maybe.length ? maybe.map(id => item(id)).filter((i): i is ActivityItem => !!i) : choices;
    doing = <div className="gf-build">
      <p className="gf-line"><b>Your turn.</b> {maybe.length ? 'Which one do you mean?' : !pickedItem ? 'Choose a card from your hand.' : !wanted ? 'Which one do you need?' : !who ? 'Who will you ask?' : talk ? <>Ask {firstNameOf(who)} for it.</> : <>Ask {firstNameOf(who)} out loud. Then tap.</>}</p>
      {shown.length > 0 && <div className="gf-choices" data-keys="" role="group" aria-label={maybe.length ? 'Which one do you mean?' : 'What you need'}>{shown.map(i => <button type="button" key={i.id} className={`gf-choice${want === i.id && !maybe.length ? ' on' : ''}`} aria-label={i.title} aria-pressed={want === i.id} disabled={!canAct} onClick={() => { if (maybe.length) meant(i.id, to); else { setTell(''); setHelp(0); setWant(i.id); } }}><FishPicture item={i} classId={classId} />{labels && fishArt(i) && <span>{i.title}</span>}</button>)}</div>}
      {help > 0 && wanted && <p className="gf-question" role="status">{help === 1 ? <small>It starts like this: <b>{firstLetters(wanted.title)}</b></small> : fishQuestion(c, wanted)}</p>}
      {/* The other ways in stand beside speaking: help with the word, and typing. */}
      <div className="gf-acts">
        {talk && !byHand && <TalkButton label={who && wanted ? `Tap and ask ${firstNameOf(who)}` : 'Tap and ask'} instead="type" disabled={!canAct || saying} onCannot={() => setTyping(true)} onStart={() => { aloud.current?.stop(); warm(); setTell(''); }} onHeard={heardAsk} />}
        {byHand && <form className="gf-type" onSubmit={e => { e.preventDefault(); if (typed.trim()) { warm(); heardAsk([typed]); } }}><input value={typed} onChange={e => setTyped(e.target.value)} maxLength={120} autoComplete="off" autoCapitalize="sentences" spellCheck={false} placeholder={`${words.ask}…`} aria-label="Type your question" /><button type="submit" className="btn primary" disabled={!canAct || !typed.trim()}>Ask</button></form>}
        {ready && (!talk || help > 1) && <button type="button" className={`btn gf-go${talk ? '' : ' primary'}`} disabled={!canAct} aria-keyshortcuts="Space" data-next="" onClick={() => { warm(); ask(to, want); }}>Ask {firstNameOf(who)}</button>}
        {wanted && !maybe.length && help < 2 && <button type="button" className="gf-link" onClick={() => setHelp(help + 1)}>{help ? 'Show me the question' : 'Help me'}</button>}
        {talk && canHear() && <button type="button" className="gf-link" onClick={() => setTyping(v => !v)}>{typing ? 'Speak instead' : 'Type instead'}</button>}
      </div>
      {tell && <p className="gf-tell" role="status">{tell}</p>}
    </div>;
  } else if (mine && step === 'answer') doing = <div className="gf-build">
    <div className="gf-acts">
      <button type="button" className="btn gf-go" disabled={!canAct} aria-keyshortcuts="Y 1" onClick={() => answerWith(true)}>{words.yes}</button>
      <button type="button" className="btn gf-go" disabled={!canAct} aria-keyshortcuts="N 2" onClick={() => answerWith(false)}>{words.no}</button>
      {talk && canHear() && <TalkButton label="Tap to answer" disabled={!canAct || saying} onStart={() => { aloud.current?.stop(); warm(); setTell(''); }} onHeard={heardAnswer} />}
      {listen && <button type="button" className="gf-link" onClick={() => setPeek(true)}>See the picture</button>}
    </div>
    <p className="gf-tell" role="status">{tell || 'Look at your cards. Say the answer, then tap it.'}</p>
  </div>;
  else if (mine && step === 'please') doing = <div className="gf-build">
    <div className="gf-acts">
      <button type="button" className="btn primary gf-go" disabled={!canAct} aria-keyshortcuts="Space" onClick={() => please()}>{about ? fishPlease(about) : 'Can I have it, please?'}</button>
      {talk && canHear() && <TalkButton label="Tap and ask" disabled={!canAct || saying} onStart={() => { aloud.current?.stop(); warm(); setTell(''); }} onHeard={heardPlease} />}
    </div>
    <p className="gf-tell" role="status">{tell || (talk && canHear() ? 'Say the question, or tap it.' : 'Say the question, then tap it.')}</p>
  </div>;
  else if (mine && step === 'give') doing = <div className="gf-build">
    <p className="gf-line">Now give {asked ? firstNameOf(asked) : 'them'} one of your cards.</p>
    {pickedItem ? <button type="button" className="btn primary gf-go" disabled={!canAct} aria-keyshortcuts="Space" data-next="" onClick={() => { warm(); send({ type: 'fishGive', card: picked }); }}>Give this card</button> : <p className="gf-tell">Choose one from your hand.</p>}
  </div>;
  else if (mover) doing = <div className="gf-build">
    <p className="gf-line">{mover.gone ? playsFor(firstNameOf(mover)) : step === 'answer' ? <><b>{nameOf(mover)}</b> is answering.</> : step === 'please' ? <><b>{nameOf(mover)}</b> asks for it politely.</> : step === 'give' ? <><b>{nameOf(mover)}</b> is choosing a card to give back.</> : <><b>{nameOf(mover)}</b> is choosing what to ask for.</>}</p>
    {!me && !teacher && <p className="gf-tell">You’ll get cards in the next deal.</p>}
    {slow && me && !mover.computer && <button type="button" className="btn small-btn" disabled={!canAct} onClick={() => send({ type: 'fishHelp', n: f.n })}>{`Carry on without ${firstNameOf(mover)}`}</button>}
  </div>;

  if (!plain) {
    // The 3D table: the same moves and words, laid over it.
    const winning = step === 'won' ? fishSetOf(c.items, f.set) : [], family = new Set(winning.map(i => i.id)), selfWon = f.winner === me?.id, give = mine && step === 'give';
    const pick = canAct && mine && (step === 'ask' || step === 'give'), shownHand = hand.filter(id => !(selfWon && family.has(id)));
    const cards: TableCard[] | null = me && step !== 'wait' ? shownHand.map(id => { const i = item(id)!, fresh = give && f.last?.card === id; return { item: i, fresh, label: i.title + (fresh ? ', the card you got' : ''), press: pick && !fresh ? () => choose(picked === id ? '' : id, '') : undefined }; }) : null;
    const seats: TableSeat[] = others.map(x => ({ id: x.id, name: x.id === me?.id ? 'You' : firstNameOf(x), note: x.who.length > 2 ? `${x.who.length} learners` : '', wins: winsOf(f, x), cards: Math.max(0, handSize(f, x.id) - (f.winner === x.id && step === 'won' ? 4 : 0)), now: mover?.id === x.id, asked: (building ? to : f.ask?.to) === x.id,
      colour: robot(x) ? ['#7a5aa8', '#2f7f86', '#b0603a', '#8a4a6e', '#4a6ea8'][computerNumber(x.id) % 5] : playerColour(colours[x.who[0]]), colourNo: colours[x.who[0]], person: x.who.length === 1 ? s.people.find(q => q.id === x.who[0]) : undefined,
      label: building ? `Ask ${firstNameOf(x)}` : `${firstNameOf(x)}${robot(x) ? ', computer' : ''}`, press: building && canAct ? () => { setTo(x.id); setTell(''); } : undefined }));
    const who = seatById(f, to), ready = !!wanted && !!who && !maybe.length, w = seatById(f, f.winner ?? undefined);
    const plate = step === 'won' ? (selfWon ? 'You win this round' : `${w ? nameOf(w) : 'Somebody'} wins this round`) : step === 'wait' ? 'The game starts when there are enough players.'
      : building ? (help > 0 && wanted ? (help === 1 ? <>It starts like this: {firstLetters(wanted.title)}</> : fishQuestion(c, wanted)) : maybe.length ? 'Which one do you mean?' : !pickedItem ? 'Choose a card' : !wanted ? 'Which one do you need?' : !who ? 'Who will you ask?' : `Ask ${firstNameOf(who)} for this.`)
      : mine && step === 'answer' ? `${words.ask} it?` : mine && step === 'please' ? 'Now ask politely.' : give ? `Give ${asked ? firstNameOf(asked) : 'them'} one of your cards.`
      : away ? PLAYS_FOR_YOU : mover?.gone ? playsFor(firstNameOf(mover)) : mover ? (step === 'answer' ? `${nameOf(mover)} is answering.` : step === 'please' ? `${nameOf(mover)} asks for it politely.` : step === 'give' ? `${nameOf(mover)} is choosing a card to give back.` : `${nameOf(mover)}’s turn.`) : '';
    const speak3 = (label: string, onHeard: (said: string[]) => void, instead?: 'type') => <TalkButton label={label} instead={instead} disabled={!canAct || saying} onCannot={instead ? () => setTyping(true) : undefined} onStart={() => { aloud.current?.stop(); warm(); setTell(''); }} onHeard={onHeard} />;
    const say3 = tell || (note ? `You can say: “${note}”` : '');
    const acts = away && step !== 'won' ? <button type="button" className="mini-go" disabled={!canAct} onClick={() => { warm(); send({ type: 'fishBack' }); }}>I’m back</button> : <>
      {step === 'won' && (me || teacher) && <button type="button" className="mini-go" disabled={!canAct} aria-keyshortcuts="Space" onClick={() => { warm(); send({ type: 'fishDeal' }); }}>Deal again</button>}
      {building && <>
        {talk && !byHand && speak3(who && wanted ? `Ask ${firstNameOf(who)}` : 'Tap and ask', heardAsk, 'type')}
        {byHand && <form className="gft-type" onSubmit={e => { e.preventDefault(); if (typed.trim()) { warm(); heardAsk([typed]); } }}><input value={typed} onChange={e => setTyped(e.target.value)} maxLength={120} autoComplete="off" autoCapitalize="sentences" spellCheck={false} placeholder={`${words.ask}…`} aria-label="Type your question" /><button type="submit" className="mini-go" disabled={!canAct || !typed.trim()}>Ask</button></form>}
        {ready && (!talk || help > 1) && <button type="button" className={talk ? 'mini-other' : 'mini-go'} disabled={!canAct} aria-keyshortcuts="Space" data-next="" onClick={() => { warm(); ask(to, want); }}>Ask {firstNameOf(who)}</button>}
        {wanted && !maybe.length && help < 2 && <button type="button" className="mini-other" onClick={() => setHelp(help + 1)}>{help ? 'Show me the question' : 'Help me'}</button>}
        {talk && canHear() && <button type="button" className="mini-other" onClick={() => setTyping(v => !v)}>{typing ? 'Speak instead' : 'Type instead'}</button>}
      </>}
      {mine && step === 'answer' && <>
        {talk && canHear() && speak3('Tap to answer', heardAnswer)}
        {listen && <button type="button" className="mini-other gft-peek" onClick={() => setPeek(true)}>See the picture</button>}
        <button type="button" className={talk ? 'mini-other' : 'mini-go'} disabled={!canAct} aria-keyshortcuts="Y 1" onClick={() => answerWith(true)}>{words.yes}</button>
        <button type="button" className={talk ? 'mini-other' : 'mini-go'} disabled={!canAct} aria-keyshortcuts="N 2" onClick={() => answerWith(false)}>{words.no}</button>
      </>}
      {mine && step === 'please' && <>{talk && canHear() && speak3('Tap and ask', heardPlease)}<button type="button" className={`${talk ? 'mini-other' : 'mini-go'} is-long`} disabled={!canAct} aria-keyshortcuts="Space" onClick={() => please()}>{about ? fishPlease(about) : 'Can I have it, please?'}</button></>}
      {give && pickedItem && <button type="button" className="mini-go" disabled={!canAct} aria-keyshortcuts="Space" data-next="" onClick={() => { warm(); send({ type: 'fishGive', card: picked }); }}>Give this card</button>}
      {!mine && slow && me && mover && !mover.computer && <button type="button" className="mini-other" disabled={!canAct} onClick={() => send({ type: 'fishHelp', n: f.n })}>{`Carry on without ${firstNameOf(mover)}`}</button>}
    </>;
    // The ask card: what somebody says, or what to do now.
    const said = step !== 'won' && saidBy && !(building && pickedItem) && !(give && pickedItem), again = said && alone && saidBy.computer && soundOn && !building;
    const ask3 = { key, note: say3 || (!mine && mover && !me && !teacher ? 'You’ll get cards in the next deal.' : undefined), ...(said ? {
      by: `${plate}`, text: saidText || (listen ? `Listen to ${nameOf(asker)}.` : `${nameOf(asker)} asks ${them(asked)}.`),
      picture: showPicture && about && (f.ask || step === 'please') ? <FishPicture item={about} classId={classId} /> : undefined,
      hear: again ? <button type="button" className="gft-hear" aria-label="Hear it again" title="Hear it again" onClick={() => { warm(); void speak([{ by: saidBy.id, text: line?.text ?? saidText }]); }}>{SOUND(true)}</button> : undefined,
    } : { text: plate }) };
    const wanted3 = (i: ActivityItem) => ({ item: i, have: hand.includes(i.id), on: want === i.id, press: choices.some(x => x.id === i.id) ? () => { setTell(''); setHelp(0); setWant(i.id); } : undefined });
    const choose3 = !building ? null : maybe.length ? { label: 'Which one do you mean?', of: maybe.map(id => item(id)).filter((i): i is ActivityItem => !!i).map(i => ({ item: i, press: canAct ? () => meant(i.id, to) : undefined })) } : pickedItem ? { label: 'What you need', of: fishOthers(c.items, pickedItem).map(wanted3) } : null;
    return <div className="gf-3d gf" ref={root} onPointerDownCapture={alone && drive ? warm : undefined} onKeyDownCapture={alone && drive ? warm : undefined}>
      <Suspense fallback={null}><FishTable look={look} classId={classId} accent={accentOf(root.current)} words={labels} items={c.items} round={f.round} dealt={!f.ask && !f.last} seats={seats} hand={cards} chosen={step === 'answer' || step === 'please' ? '' : picked} family={winning} winner={f.winner ?? ''}
        speaker={line ? (line.by === me?.id ? '' : line.by) : mover ? (mover.id === me?.id ? '' : mover.id) : null}
        mood={step === 'won' && f.winner ? { key: `${key}:win`, seat: f.winner, is: 'win' } : f.last && step === 'please' ? { key: `${f.round}:${f.last.n}:yes`, seat: f.last.to, is: 'yes' } : f.last && !f.last.yes && !f.ask ? { key: `${f.round}:${f.last.n}:no`, seat: f.last.to, is: 'no' } : null}
        turn={step === 'wait' || step === 'won' ? undefined : mine ? 'Your turn' : mover ? `${firstNameOf(mover)}’s turn` : undefined} won={me ? f.wins[selfId] ?? 0 : undefined} ask={ask3} choices={choose3} acts={acts}
        pause={alone && drive ? { on: paused, set: v => { setPaused(v); if (v) aloud.current?.stop(); } } : undefined} sound={soundOn} setSound={setSoundOn} onFail={() => { if (look !== 'simple') can3D = false; setPlain(true); }} /></Suspense>
      <p className="sr-only" role="status" aria-live="polite">{s.phase === 'running' ? status : ''}</p>
    </div>;
  }

  const seatBody = (x: FishSeat) => <>
    <span className="gf-tag"><SeatDisc seat={x} s={s} colours={colours} size={36} />
      <span className="gf-who"><b>{x.id === me?.id ? 'You' : firstNameOf(x)}</b>{x.computer ? <small>Computer</small> : x.who.length > 2 ? <small>{x.who.length} learners</small> : null}<Wins n={winsOf(f, x)} /></span></span>
    <span className="gf-fan" aria-hidden="true">{Array.from({ length: Math.max(0, handSize(f, x.id)) }, (_, n) => <i key={n} style={vars({ '--i': n, '--n': handSize(f, x.id) })} />)}</span>
  </>;
  const canPick = canAct && mine && (step === 'ask' || step === 'give');
  const places = PLACES[me ? 'mine' : 'all'][others.length] ?? [], askedNow = building ? to : f.ask?.to, asking = building ? want : f.ask && selfAsks ? f.ask.card : '';
  return <div className={`gf${building && wanted && !to ? ' asking' : ''}${me ? '' : ' watching'}`} ref={root} onPointerDownCapture={alone && drive ? warm : undefined} onKeyDownCapture={alone && drive ? warm : undefined}>
    <div className="gf-in"><div className="gf-table">
      <ul role="list" className="gf-others" data-keys="" data-n={others.length} aria-label={me ? 'The other players' : 'Players'}>{others.map((x, n) => <li key={x.id} data-seat={x.id} data-place={places[n]} className={`${mover?.id === x.id ? 'now' : ''}${askedNow === x.id ? ' to' : ''}`}>
        {building ? <button type="button" className="gf-seat" aria-pressed={to === x.id} aria-label={`Ask ${firstNameOf(x)}`} disabled={!canAct} onClick={() => { setTo(x.id); setTell(''); }}>{seatBody(x)}</button> : <div className="gf-seat">{seatBody(x)}</div>}
      </li>)}</ul>
      <div className="gf-middle">{bubble}{gentle}{doing}</div>
      {alone && drive && <button type="button" className="gf-sound" aria-pressed={soundOn} aria-label="Sound" title={soundOn ? 'Turn the voices off' : 'Turn the voices on'} onClick={() => setSoundOn(v => !v)}>{SOUND(soundOn)}</button>}
    </div>
    {me && step !== 'wait' && <div className="gf-mine" data-point-none>
      <ul className="gf-hand" data-keys="" data-n={hand.length} aria-label="Your cards" style={vars({ '--n': hand.length })}>{hand.map((id, n) => { const i = item(id); if (!i) return null; const rest = fishOthers(c.items, i), fresh = step === 'give' && mine && f.last?.card === id; return <li key={id} style={vars({ '--i': n })} className={`${picked === id ? 'up' : ''}${fresh ? ' fresh' : ''}${pickedItem && step === 'ask' && picked !== id && rest.some(o => o.id === picked) ? ' kin' : ''}`}>
        <button type="button" className="gf-card" aria-pressed={picked === id} aria-label={i.title + (fresh ? ', the card you got' : '')} aria-disabled={!canPick || fresh || undefined} onClick={e => { if (!canPick || fresh) return; const small = (e.target as Element).closest('[data-mini]')?.getAttribute('data-mini') ?? ''; choose(picked === id && !small ? '' : id, small); }}>
          <FishCard item={i} others={rest} hand={hand} want={asking} classId={classId} labels={labels} />
        </button></li>; })}</ul>
    </div>}</div>
    {flights.length > 0 && root.current && <div className="gf-air" aria-hidden="true">{flights.map(x => <Flying key={x.key} flight={x} root={root.current!.getBoundingClientRect()} zoom={zoomOf(root.current)} classId={classId} done={k => setFlights(all => all.filter(y => y.key !== k))} />)}</div>}
    <p className="sr-only" role="status" aria-live="polite">{s.phase === 'running' ? status : ''}</p>
  </div>;
}
/** The class colour, dark enough for white to be read on it, as a plain colour. */
const accentOf = (el: Element | null) => { const v = getComputedStyle(el ?? document.documentElement).getPropertyValue('--accent-text').trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : '#8f4a2c'; };
/** Where everyone sits, going round from the left of whoever is looking: left, top, right, and the near side for a teacher. */
const PLACES: Record<'mine' | 'all', Record<number, string[]>> = {
  mine: { 1: ['top'], 2: ['left', 'right'], 3: ['left', 'top', 'right'], 4: ['left', 'left2', 'right2', 'right'], 5: ['left', 'left2', 'top', 'right2', 'right'] },
  all: { 2: ['left', 'right'], 3: ['left', 'top', 'right'], 4: ['near', 'left', 'top', 'right'], 5: ['left', 'left2', 'top', 'right2', 'right'], 6: ['near', 'left', 'left2', 'top', 'right2', 'right'] },
};

/** Before the first deal: each picture in turn, at everyone's own speed. “What’s this?” “It’s an apple.” */
function LookFirst({ items, classId, canAct, onDone }: { items: readonly ActivityItem[]; classId: string; canAct: boolean; onDone: () => void }) {
  const [n, setN] = useState(0), [told, setTold] = useState(false), i = items[n], last = n >= items.length - 1;
  if (!i) return null;
  return <div className="gf-look" role="group" aria-label="Look at the pictures">
    <small>{n + 1} of {items.length}</small>
    <span className="gf-look-pic"><FishPicture item={i} classId={classId} /></span>
    <p className="gf-question" role="status">{told ? fishNames(i) : fishNames(i).startsWith('They') ? 'What are these?' : FISH_WHAT}</p>
    <div className="gf-acts">
      {!told ? <button type="button" className="btn primary gf-go" onClick={() => setTold(true)}>Show the answer</button> : !last && <button type="button" className="btn primary gf-go" onClick={() => { setN(n + 1); setTold(false); }}>Next picture</button>}
      <button type="button" className={`btn gf-go${told && last ? ' primary' : ''}`} disabled={!canAct} onClick={onDone}>Deal the cards</button>
    </div>
  </div>;
}

/** With nobody listening to a voice, its words stay long enough to be read. */
const READING = 3000;
const playsFor = (name: string) => `The computer is playing for ${name}.`, PLAYS_FOR_YOU = 'The computer is playing for you.';
/** A team with a name of its own keeps it whole: “Team 2”, “Mia and Leo”. */
const shortOf = (called: ReturnType<typeof useCalled>) => (x: FishSeat) => (x.who.length > 1 ? x.name : called.name(x.name));
const helpLabel = (f: FishState, mover: FishSeat, firstNameOf: (x: FishSeat) => string) => (f.step === 'answer' ? `Answer for ${firstNameOf(mover)}` : f.step === 'please' ? `Take the card for ${firstNameOf(mover)}` : f.step === 'give' ? `Give a card for ${firstNameOf(mover)}` : `Skip ${firstNameOf(mover)}’s turn`);

/** The teacher's right-hand pane: everyone's cards, whose turn it is, and help for whoever is away. */
export function FishHands({ c, s, colours, busy, send, classId }: { c: ActivityConfig; s: ActivityState; colours: Record<string, number>; busy: boolean; send: (action: ActivityAction) => void; classId: string }) {
  const firstNameOf = shortOf(useCalled(s.people)), f = s.fish, mover = fishMover(f);
  if (!f || s.phase !== 'running' || !f.seats.length) return null;
  const away = s.people.filter(p => f.out.includes(p.id));
  return <section className="lr-after gf-pane" aria-label="Everyone’s cards"><h4>Everyone’s cards</h4>
    <ul className="gf-pane-seats">{f.seats.map(x => {
      const hand = (f.hands[x.id] ?? []).map(id => c.items.find(i => i.id === id)).filter((i): i is ActivityItem => !!i), sets = new Map<string, ActivityItem[]>();
      for (const i of hand) sets.set(i.match ?? '', [...(sets.get(i.match ?? '') ?? []), i]);
      const now = mover?.id === x.id, best = Math.max(0, ...[...sets.values()].map(v => v.length));
      return <li key={x.id} className={now ? 'now' : ''}>
        <div className={`gf-pane-who${x.gone ? ' gone' : ''}`}><SeatDisc seat={x} s={s} colours={colours} size={24} /><b>{x.name}</b>{x.computer && <small>{x.gone ? 'The computer plays for them' : 'Computer'}</small>}{now && <span className="gf-pane-turn">{f.step === 'answer' ? 'Answering' : f.step === 'please' || f.step === 'give' ? 'Swapping a card' : 'Asking'}</span>}<Wins n={winsOf(f, x)} /></div>
        <dl>{[...sets].sort((a, b) => b[1].length - a[1].length).map(([name, cards]) => <div key={name} className={cards.length === best && best > 2 ? 'near' : ''}><dt>{name}<span>{cards.length} of 4</span></dt><dd>{cards.map(i => <span key={i.id}>{fishArt(i) && <FishPicture item={i} classId={classId} />}{i.title}</span>)}</dd></div>)}</dl>
        {!robot(x) && ((now && !x.gone) || x.who.length === 1) && <div className="gf-pane-acts">
          {now && !x.gone && <button type="button" className="btn small-btn" disabled={busy} onClick={() => send({ type: 'fishHelp', n: f.n })}>{helpLabel(f, x, firstNameOf)}</button>}
          {x.who.length === 1 && f.seats.filter(y => !robot(y)).length > 1 && <button type="button" className="btn small-btn" disabled={busy} title="Everyone else gets new cards" onClick={() => send({ type: 'fishOut', id: x.who[0], out: true })}>Remove</button>}
        </div>}
      </li>;
    })}</ul>
    {away.length > 0 && <div className="gf-pane-away">{away.map(p => <div key={p.id}><span>{p.name} is out of the game</span><button type="button" className="btn small-btn" disabled={busy} onClick={() => send({ type: 'fishOut', id: p.id, out: false })}>Bring back</button></div>)}</div>}
    <p className="hint">If you remove someone or add them again, everyone gets new cards.</p>
  </section>;
}
