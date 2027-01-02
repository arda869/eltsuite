import { useMySupport } from '../../lib/support';
import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { TalkButton } from '../../components/TalkButton';
import { canHear } from '../../lib/hear';
import { usePrepare } from '../../lib/aiVoice';
import { linesToSay, loadFrom, SayAloud } from '../../lib/sayAloud';
import { isMiniLook } from '../../minigames/model';
import type { Sound } from '../../minigames/sound';
import { MiniStyle } from '../../minigames/together';
import { computerNumber } from '../computerPlayer';
import type { ActivityConfig } from '../model';
import { useCalled, usePinned } from '../players';
import type { ActivityAction, ActivityState } from '../state';
import { useComputerTurn } from '../useComputerTurn';
import { useRoom } from '../useRoom';
import { across, againstComputer, GRID_WAIT, SIDES, gridSpoken, moverOf, sameWords, saidBy, sideOf, speakerOf, waitsFor, type SideId } from './game';
import type { GridPress } from './GridTable';
import { slipText } from './hear';
import './grid-plan.css';
import { badDrawing, nextPoint, SECRET } from './secret';
import { canDraw } from '../../lib/canDraw';
import { cellAt, cellId, GRID_TENSES, sentenceAt, shortAnswer, type GridWords } from './sentences';
import { answerFor, badFleet, fleetOf, placesFor, randomFleet, shipCells, shotAt, SHOT_WORDS, type Ship, type ShotIs } from './ships';
import type { GridView, SeaView, Which } from './three/view';

// Battleships and Secret picture on the screen. In a group people speak to each other: whoever fires says the whole
// sentence, whoever listens answers, or marks what they heard. On your own the computer speaks to you and listens.
// Everything decided here is decided again by the game itself (play.ts); this shows it and asks for the next step.

const GridTable = lazy(() => import('./GridTable'));
// A device that couldn't draw it once gets the plain version for the rest of the visit, and so does whoever asks for it. The simple look needs no 3D.
let plainOnly = false, can3D: boolean | undefined;
type Props = { c: ActivityConfig; s: ActivityState; selfId: string; teacher: boolean; canAct: boolean; send: (action: ActivityAction) => void; classId: string; /** This screen makes the computer's moves. */ drive: boolean };
const HEAR = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" /></svg>;
const bareName = (x: string) => x.replace(/\s*\([^)]*\)/, '');
/** What kind of sentence this grid wants, in a few plain words. */
export const wantedForm = (w: GridWords) => (w.pattern === 'verbs' ? `${GRID_TENSES[w.tense]}${w.form === 'ask' ? ', question' : w.form === 'not' ? ', negative' : ''}` : w.form === 'ask' ? 'Question' : w.form === 'not' ? 'Negative' : '');
export const GRID_USEFUL = { ships: ['Can you say that again, please?', 'Whose turn is it?', 'Good shot.'], secretPicture: ['Can you say that again, please?', 'Was that G or J?', 'Is it a boat?', 'Nearly. Guess again.'] };

export function GridStage(p: Props) {
  const { c, s, selfId, teacher, canAct, send, drive } = p, g = s.grid, called = useCalled(s.people), root = useRef<HTMLDivElement>(null);
  usePinned(root); useRoom(root, s.phase === 'running');
  const usual = useContext(MiniStyle), simply = !!useMySupport()?.simple, look = simply ? 'simple' : isMiniLook(c.settings.look) ? c.settings.look : usual, w = sameWords(c), ships = c.kind === 'ships';
  const [plain, setPlain] = useState(() => plainOnly || !(look === 'simple' ? canDraw(true) : (can3D ??= canDraw()))), [soundOn, setSoundOn] = useState(true), [saying, setSaying] = useState(false), play = useRef<((x: Sound) => void) | null>(null);
  const key = `${g?.round ?? 0}:${g?.n ?? 0}`, me: SideId = sideOf(g, selfId) ?? 'a', watching = teacher || !sideOf(g, selfId), them = across(me), alone = againstComputer(g), mover = moverOf(g);
  const mine = !!g && !watching && !!mover && mover === me && speakerOf(g, me) === selfId, team = !!g && !watching && mover === me && !mine;
  // What the learner is doing now.
  const [cell, setCell] = useState<string | null>(null), [flip, setFlip] = useState(false), [typing, setTyping] = useState(false), [typed, setTyped] = useState(''), [guessing, setGuessing] = useState(false), [slow, setSlow] = useState(false), [tell, setTell] = useState(''), [closed, setClosed] = useState('');
  const turnKey = `${g?.round}:${g?.step}:${g?.turn}:${g?.slip?.cell ?? ''}`, wasTurn = useRef(turnKey);
  useEffect(() => { setSlow(false); setTell(''); setTyped(''); setFlip(false); if (wasTurn.current !== turnKey) { wasTurn.current = turnKey; setGuessing(false); if (!g?.slip) setCell(null); } const t = window.setTimeout(() => setSlow(true), GRID_WAIT + 1000); return () => window.clearTimeout(t); }, [key, turnKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opened again after the others carried on without them: they play their own part from here.
  const back = useRef(false);
  useEffect(() => { if (back.current || !g || !canAct || s.phase !== 'running') return; back.current = true; if (!teacher && SIDES.some((id) => g.sides[id].gone?.includes(selfId))) send({ type: 'gridBack' }); }, [g, canAct, s.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // The computer's voice.
  const aloud = useRef<SayAloud | null>(null), talking = useRef(0), spoken = useRef(key);
  useEffect(() => { if (!drive) return; aloud.current = new SayAloud(c.settings.sounds, loadFrom(p.classId)); return () => { aloud.current?.close(); aloud.current = null; }; }, [drive, p.classId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (aloud.current) { aloud.current.lines = c.settings.sounds; aloud.current.on = soundOn; if (!soundOn) aloud.current.stop(); } }, [c.settings.sounds, soundOn]);
  const robot = g ? (['a', 'b'] as const).find((id) => g.sides[id].computer) : undefined, voice = robot ? computerNumber(g!.sides[robot].who[0]) : 0;
  const text = useCallback((id: string) => { const [r, k] = cellAt(id); return sentenceAt(w, r, k); }, [w]);
  const speak = useCallback(async (lines: string[]) => { if (!aloud.current || !lines.length) return; const now = ++talking.current; setSaying(true); for (const x of lines) if (now === talking.current) await aloud.current?.say(x, voice); if (now === talking.current) setSaying(false); }, [voice]);
  usePrepare(drive && robot ? linesToSay(c.settings.sounds, gridSpoken(c), 1) : [], { on: soundOn });
  /** What has just been said by the computer, or has to be heard by everyone. */
  const lines = useMemo((): string[] => {
    if (!g) return [];
    const out: string[] = [], last = g.ships?.last, guess = g.secret?.guess;
    if (last && last.n === g.n && robot && last.by !== robot) out.push(answerFor(w, last.cell, last.is));
    if (g.shown && g.shown.n === g.n) out.push(text(g.shown.cell));
    if (g.ships?.pending && g.ships.pending.by === robot) out.push(text(g.ships.pending.cell));
    if (guess && guess.n === g.n && robot) out.push(guess.by === robot ? `Is it ${/^(?:a|an|the) /i.test(guess.name) ? guess.name : `a ${guess.name}`}?` : guess.right ? 'Yes, it is.' : 'No, it isn’t.');
    if (g.secret?.told && g.secret.told.n === g.n && g.turn === robot && g.step === 'tell') out.push(text(g.secret.told.cell));
    return out;
  }, [g, robot, w, text]);
  useEffect(() => { if (spoken.current === key) return; spoken.current = key; void speak(lines); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useComputerTurn({ turn: drive && s.phase === 'running' && g && mover && g.sides[mover].computer ? key : null, quiet: !saying, move: () => { if (g) send({ type: 'gridComputer', n: g.n }); }, thinking: 1400 });
  const warm = () => aloud.current?.warm();

  // The clock, when the teacher has set one.
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => { const ends = g?.ends; if (!ends || g?.step === 'won' || s.phase !== 'running') { setLeft(null); return; } let sent = 0; const tick = () => { const n = Math.max(0, Math.ceil((ends - Date.now()) / 1000)); setLeft(n); if (!n && (drive || teacher || mine || !alone) && Date.now() - sent > 4000) { sent = Date.now(); send({ type: 'gridTime' }); } }; tick(); const t = window.setInterval(tick, 500); return () => window.clearInterval(t); }, [g?.ends, g?.step, s.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Putting the ships on the sea --------------------------------------------------------------------------------
  const kinds = useMemo(() => fleetOf(c), [c]), placing = !!g && ships && g.step === 'place' && !watching && !g.ships!.ready[me], drawing = !!g && !ships && g.step === 'place' && !watching && !g.secret!.pictures[me];
  const [fleet, setFleet] = useState<Ship[]>([]), [held, setHeld] = useState<{ id: string; dr: number; dc: number; was: Ship } | null>(null), [chosen, setChosen] = useState(''), [lifted, setLifted] = useState<Ship | null>(null); // lifted: picked up with the keyboard, as it lay
  useEffect(() => { setLifted(null); }, [placing]);
  useEffect(() => { if (placing) setFleet(randomFleet(c) ?? []); }, [placing, g?.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const longOf = (id: string) => kinds.find((k) => k.id === id)?.long ?? 2, at = (id: string) => fleet.find((x) => shipCells(x, longOf(x.id)).includes(id)), rows = w.side.length, cols = w.top.length;
  const shift = (ship: Ship, r: number, k: number): Ship => { const long = longOf(ship.id), clamp = (v: number, most: number) => Math.max(0, Math.min(most, v)); return { ...ship, cell: cellId(clamp(r, rows - (ship.down ? long : 1)), clamp(k, cols - (ship.down ? 1 : long))) }; };
  const okWith = (ship: Ship, all: Ship[]) => { const taken = new Set(all.filter((x) => x.id !== ship.id).flatMap((x) => shipCells(x, longOf(x.id)))); return shipCells(ship, longOf(ship.id)).every((x) => { const [a, b] = cellAt(x); return a < rows && b < cols && !taken.has(x) && !w.not.includes(x); }); };
  const put = (next: Ship) => setFleet((f) => f.map((x) => (x.id === next.id ? next : x)));
  const turnShip = (ship: Ship) => {
    // Turns where it is, or in the nearest place that has room.
    const [r, k] = cellAt(ship.cell), taken = new Set(fleet.filter((x) => x.id !== ship.id).flatMap((x) => shipCells(x, longOf(x.id)))), near = placesFor(c, longOf(ship.id), taken).filter((x) => x.down === !ship.down).map((x) => { const [a, b] = cellAt(x.cell); return { x, d: Math.abs(a - r) + Math.abs(b - k) }; }).sort((a, b) => a.d - b.d)[0];
    if (near) { put({ ...ship, ...near.x }); play.current?.('tap'); setTell(''); } else setTell('There’s no room to turn it. Move another ship first.');
  };
  // Drawing your own picture --------------------------------------------------------------------------------------
  const [points, setPoints] = useState<string[]>([]), [name, setName] = useState('');
  useEffect(() => { if (drawing) { setPoints([]); setName(''); } }, [drawing]);

  if (!g) return null;
  const nameOf = (id: SideId) => (id === me && !watching ? 'You' : g.sides[id].who.length > 1 || g.sides[id].name.length < 14 ? g.sides[id].name : called.name(g.sides[id].name)), who = (id: SideId) => { const p2 = s.people.find((x) => x.id === speakerOf(g, id)); return g.sides[id].who.length > 1 && p2 ? called.name(p2.name) : nameOf(id); }, shortOf = (id: SideId) => called.name(s.people.find((x) => x.id === speakerOf(g, id))?.name ?? g.sides[id].name);
  const ended = g.step === 'won' || s.phase === 'revealed';
  // Which board matters now: theirs to fire at, to mark and to guess, yours to answer and to tell.
  const canGuess = !ships && g.step === 'tell' && !watching && !g.secret!.done[them] && g.secret!.marks[them].length > 1 && !g.secret!.waits[me] && !(c.settings.gridWhole && g.turn === me);
  const ask = !ships && g.step === 'tell' ? (g.turn === me && !(guessing && canGuess) ? 'mine' : 'theirs') : g.step === 'place' ? 'mine' : ships && g.step === 'answer' ? (g.turn === me ? 'theirs' : 'mine') : ships && !watching && g.turn !== me && g.step === 'fire' ? 'mine' : 'theirs';
  const usualBig: Which = ask, big: Which = flip ? (usualBig === 'mine' ? 'theirs' : 'mine') : usualBig, sideOn = (x: Which): SideId => (x === 'mine' ? me : them);
  const firing = ships && g.step === 'fire' && mine, telling = !ships && g.step === 'tell' && g.turn === me && !watching && (mine || !g.sides[them].computer), marking = !ships && g.step === 'tell' && mine && g.turn !== me && (!g.sides[them].computer || !!g.secret!.told);
  const next = !ships && g.step === 'tell' ? nextPoint(g.secret!, g.turn) : undefined;

  const seaOf = (x: Which): SeaView => {
    const id = sideOn(x), sea = g.ships!, own = placing && x === 'mine' ? fleet : sea.fleet[id];
    return { ships: own.map((k) => ({ id: k.id, long: longOf(k.id), cell: k.cell, down: k.down, sunk: sea.sunk[id].includes(k.id), ...(held?.id === k.id ? { held: true, bad: !okWith(k, fleet) } : {}) })), shots: sea.shots[id], shut: w.not.filter((n) => { const [r, k] = cellAt(n); return r < rows && k < cols; }), air: sea.pending && sea.pending.by !== id ? sea.pending.cell : null };
  };
  const last = g.ships?.last, guess = g.secret?.guess;
  const news = ((): GridView['news'] => {
    if (g.step === 'won') return { key, on: g.winner === me ? 'theirs' : 'mine', is: g.winner === me || watching ? 'win' : 'lost', ...(last ? { cell: last.cell } : {}) };
    if (last && last.n === g.n) return { key, on: last.by === me ? 'theirs' : 'mine', is: last.is, cell: last.cell };
    if (!ships && g.secret!.wrong) return { key, on: g.turn === me ? 'mine' : 'theirs', is: 'wrong' };
    if (!ships && g.step === 'tell' && (g.secret!.marks.a.length || g.secret!.marks.b.length)) { const n = g.secret!.marks.a.length + g.secret!.marks.b.length; return { key: `${g.round}:m${n}`, on: g.turn === me ? 'theirs' : 'mine', is: 'mark' }; }
    return null;
  })();
  const lineOf = (x: Which) => {
    const id = sideOn(x), sec = g.secret!, pic = sec.pictures[id], done = ended || sec.done[id];
    if (drawing && x === 'mine') return { cells: points, guide: [], more: [], next: null, wrong: null, done: false };
    return { cells: done && pic ? pic.cells : sec.marks[id], guide: !done && pic && (x === 'mine' || watching) ? pic.cells : [], more: done && pic ? pic.more : [], next: !done && g.step === 'tell' && g.turn === id && (x === 'mine' || watching) ? nextPoint(sec, id) ?? null : null, wrong: g.turn === id ? sec.wrong : null, done };
  };
  const view: GridView = { rows, cols, foot: !ships, ...(!ships && ended ? { even: true } : {}), big, pick: firing && big === 'theirs' ? cell : null, turn: g.turn === me ? 'mine' : 'theirs', news, ...(ships ? { seas: { mine: seaOf('mine'), theirs: seaOf('theirs') } } : { lines: { mine: lineOf('mine'), theirs: lineOf('theirs') } }) };
  const theirName = g.sides[them].who.length > 1 ? nameOf(them) : called.name(nameOf(them)), of = (what: string) => (watching ? `${nameOf('b')}’s ${what}` : theirName.length < 13 ? `${theirName}’s ${what}` : `Their ${what}`);
  const names: Record<Which, string> = ships ? { mine: watching ? `${nameOf('a')}’s sea` : 'My sea', theirs: of('sea') } : { mine: watching ? `${nameOf('a')}’s picture` : 'My picture', theirs: of('picture') };

  // Every square in words, for the keyboard and for a screen reader.
  const pair = (id: string) => { const [r, k] = cellAt(id); return `${bareName(w.side[r])}, ${w.top[k]}`; }, plus = (id: string) => { const [r, k] = cellAt(id); return <>{bareName(w.side[r])} <i>+</i> {w.top[k]}</>; };
  const label = (id: string) => {
    const x = sideOn(big), bits = [pair(id)];
    if (ships) { if (w.not.includes(id)) bits.push('we don’t say that'); const shot = g.ships!.shots[x][id]; if (shot) bits.push(shot === 'hit' ? 'hit' : 'miss'); const own = big === 'mine' && placing ? fleet : g.ships!.fleet[x], on = own.find((k) => shipCells(k, longOf(k.id)).includes(id)); if (on) bits.push(kinds.find((k) => k.id === on.id)?.name ?? 'ship'); }
    else { const n = lineOf(big).cells.indexOf(id); if (n >= 0) bits.push(`point ${n + 1}`); if (lineOf(big).next === id) bits.push('your next point'); }
    return bits.join(', ');
  };

  // What can be pressed on the large board.
  const press: GridPress = placing && big === 'mine' ? {
    down: (id) => { const ship = at(id); if (!ship) { setHeld(null); return; } const [r, k] = cellAt(id), [a, b] = cellAt(ship.cell); setHeld({ id: ship.id, dr: r - a, dc: k - b, was: ship }); setChosen(ship.id); setTell(''); },
    move: (id) => { if (!held) return; const ship = fleet.find((x) => x.id === held.id)!, [r, k] = cellAt(id); put(shift(ship, r - held.dr, k - held.dc)); },
    up: (id, moved) => { const ship = held ? fleet.find((x) => x.id === held.id) : at(id); setHeld(null); if (!ship) return; if (!moved) turnShip(ship); else if (!okWith(ship, fleet)) { put(held!.was); setTell('A ship can’t lie there. Try another place.'); play.current?.('wrong'); } else play.current?.('place'); },
    key: (id, k) => { const ship = (lifted && fleet.find((x) => x.id === lifted.id)) ?? at(id) ?? fleet.find((x) => x.id === chosen), go = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k]; if (!ship) return false; if (/^[rt]$/i.test(k)) { turnShip(ship); return true; } if ((k === 'Enter' || k === ' ') && (lifted || at(id))) { if (lifted) { setLifted(null); play.current?.('place'); setTell('The ship is there now. Choose another, or start.'); } else { setChosen(ship.id); setLifted(ship); play.current?.('tap'); setTell('Now move the ship with the arrow keys. Press R to turn it and Enter to put it down.'); } return true; } if (k === 'Escape' && lifted) { put(lifted); setLifted(null); setTell('The ship is back where it was.'); return true; } if (!go || !lifted) return false; const [r, q] = cellAt(ship.cell), to = shift(ship, r + go[0], q + go[1]); if (to.cell === ship.cell) return true; if (okWith(to, fleet)) { put(to); const [a, b] = cellAt(id); window.setTimeout(() => root.current?.querySelector<HTMLButtonElement>(`[data-cell="${cellId(a + go[0], b + go[1])}"]`)?.focus()); } else setTell('There’s no room there.'); return true; },
  } : drawing && big === 'mine' ? { up: (id) => { if (points[points.length - 1] === id) return; if (points.length >= SECRET.most) { setTell(`That’s a lot to say. Use ${SECRET.most} points at most.`); return; } setPoints([...points, id]); play.current?.('tap'); setTell(''); } }
    : firing && big === 'theirs' ? { up: (id) => { if (w.not.includes(id)) { setTell('We don’t say that. Choose another square.'); play.current?.('wrong'); return; } if (g.ships!.shots[them][id]) { setTell('You’ve already fired there. Choose another square.'); return; } setCell(id); setTell(''); play.current?.('tap'); } }
      : marking && big === 'theirs' ? { up: (id) => send({ type: 'gridMark', cell: id }) } : {};
  const can = canAct && ((placing && big === 'mine') || (drawing && big === 'mine') || (firing && big === 'theirs') || (marking && big === 'theirs'));

  // Speaking, or typing ---------------------------------------------------------------------------------------------
  const mic = c.settings.speaking !== false && canHear(), byHand = typing || !mic;
  const sayIt = (said: string[]) => { const v = said.map((x) => x.trim()).filter(Boolean); if (!v.length) return; warm(); setTell(''); if (guessing) { send({ type: 'gridGuess', said: v }); setGuessing(false); setTyped(''); } else if (ships) { if (cell) send({ type: 'gridSay', cell, said: v }); } else send({ type: 'gridSay', said: v }); };
  const speakBox = (labelText: string, typeLabel: string) => <div className="gg-say">
    {byHand ? <form className="gg-type" onSubmit={(e: FormEvent) => { e.preventDefault(); sayIt([typed]); }}><input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={typeLabel} placeholder={typeLabel} maxLength={160} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" /><button type="submit" className="mini-go" disabled={!canAct || !typed.trim()}>Send</button></form>
      : <TalkButton label={labelText} instead="type" disabled={!canAct} onStart={() => aloud.current?.stop()} onHeard={sayIt} onCannot={() => setTyping(true)} />}
    {mic && <button type="button" className="gg-link" onClick={() => setTyping(!typing)}>{byHand ? 'Speak instead' : 'Type instead'}</button>}
  </div>;
  const again = (say: string[]) => <button type="button" className="gg-hear" aria-label="Hear it again" title="Hear it again" onClick={() => { warm(); void speak(say); }}>{HEAR}</button>;

  // The line at the top, what has just been said, and the controls ----------------------------------------------------
  let says = '', isHeard = false;
  const other = nameOf(them), turnName = who(g.turn); let plate: ReactNode, bubble: ReactNode = null, acts: ReactNode = null;
  const say = (by: string, words: ReactNode, hear?: string[]) => <div className="gg-said"><div><small>{by}</small><p>{words}</p></div>{hear && drive && soundOn && again(hear)}</div>;
  /** What the partner has just said is what there is to answer, so it stands in the line at the top. */
  const heard = (words: string, hear?: string[]) => { says = words; isHeard = true; return <span className="gg-heard"><span><small>{turnName}</small>{words}</span>{hear && drive && soundOn && again(hear)}</span>; };
  // Somebody has gone: whoever waited carries on, and the computer plays for them (or a team-mate does) until they are back.
  const waits = watching ? null : waitsFor(g, selfId), gone = g.sides[them].gone && g.sides[them].computer ? shortOf(them) : '', away = !watching && !!g.sides[me].gone?.includes(selfId), playsFor = `The computer is playing for ${gone}.`;
  const without = (side: SideId, className: string) => <button type="button" className={className} disabled={!canAct} onClick={() => send({ type: 'gridHelp', n: g.n })}>{`Carry on without ${shortOf(side)}`}</button>;
  const help = slow && waits && !away ? without(waits, 'gg-link') : null;
  const result = last && last.n === g.n ? say(last.by === me && !watching ? other : nameOf(across(last.by)), answerFor(w, last.cell, last.is), robot && last.by !== robot ? [answerFor(w, last.cell, last.is)] : undefined) : null;
  const shown = g.shown && g.shown.n === g.n ? say('The sentence is', text(g.shown.cell), [text(g.shown.cell)]) : null;
  if (g.step === 'place') {
    if (placing) {
      plate = 'Hide your ships';
      acts = <><p className="gg-tell" role="status">{tell || 'Drag a ship to move it. Tap it to turn it.'}</p><button type="button" className="mini-go" disabled={!canAct || !!badFleet(c, fleet)} onClick={() => { warm(); send({ type: 'gridPlace', ships: fleet }); }}>Start</button><button type="button" className="mini-other" disabled={!canAct} onClick={() => { setFleet(randomFleet(c) ?? fleet); setTell(''); play.current?.('place'); }}>Place them for me</button></>;
    } else if (drawing) {
      const bad = badDrawing(c, points, name || 'x');
      plate = 'Draw your secret picture';
      acts = <><p className="gg-tell" role="status">{tell || (points.length < SECRET.points ? 'Tap the points in order. One line makes the picture.' : 'What is it? Then start.')}</p>{points.length >= SECRET.points && <input className="gg-name" value={name} maxLength={SECRET.name} placeholder="It’s a…" aria-label="What your picture is" onChange={(e) => setName(e.target.value)} />}<div className="gg-two"><button type="button" className="mini-other" disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}>Undo</button><button type="button" className="mini-go" disabled={!canAct || !!bad || !name.trim()} onClick={() => { warm(); send({ type: 'gridDraw', name: name.trim(), cells: points }); }}>Start</button></div></>;
    } else { plate = watching ? (ships ? 'They’re hiding their ships' : 'They’re drawing') : `Waiting for ${other}`; acts = watching ? <button type="button" className="mini-other" disabled={!canAct} onClick={() => send({ type: 'gridHelp', n: g.n })}>{ships ? 'Place their ships' : 'Give them a picture'}</button> : slow ? without(them, 'mini-other') : <p className="gg-tell">{ships ? 'Your ships are ready.' : 'Your picture is ready.'}</p>; }
  } else if (ended) {
    const won = g.winner === me && !watching;
    plate = s.phase === 'revealed' && g.step !== 'won' ? (ships ? 'Both seas' : 'Both pictures') : g.winner === 'none' ? 'It’s a draw' : won ? 'You win' : `${nameOf(g.winner ?? 'a')} ${g.sides[g.winner ?? 'a'].who.length > 1 ? 'win' : 'wins'}`;
    if (!ships) bubble = <div className="gg-said"><div>{(['a', 'b'] as const).map((id) => g.secret!.pictures[id] && <p key={id}><small>{nameOf(id) === 'You' ? 'Yours' : nameOf(id)}</small> {g.secret!.pictures[id]!.name}{g.secret!.stars[id] > 0 && <span className="gg-stars" role="img" aria-label={`${g.secret!.stars[id]} stars`}>{'★'.repeat(g.secret!.stars[id])}</span>}</p>)}</div></div>;
    // Behind the end card there is nothing else to press.
    if (watching || closed === key || s.phase !== 'running') acts = <>{ships && <p className="gg-tell gg-tap">Tap the small picture to see it.</p>}{s.phase === 'running' && <button type="button" className="mini-go" disabled={!canAct} onClick={() => { warm(); setClosed(''); send({ type: 'gridNext' }); }}>Play again</button>}{!watching && closed === key && <button type="button" className="mini-other" onClick={() => setClosed('')}>See how I did</button>}</>;
  } else if (ships && g.step === 'fire') {
    bubble = shown ?? result;
    if (firing) {
      plate = cell ? <span className="gg-pair">{plus(cell)}</span> : 'Choose a square';
      const hint = g.slip && cell === g.slip.cell ? slipText(g.slip) : '', form = wantedForm(w);
      acts = cell && big === 'theirs' ? <><p className={`gg-tell${hint ? ' is-slip' : ''}`} role="status">{tell || hint || (w.form === 'ask' ? 'Ask the whole question.' : 'Say the whole sentence.')}{!hint && !tell && form && <small>{form}</small>}</p>{speakBox(w.form === 'ask' ? 'Ask the question' : 'Say the sentence', w.form === 'ask' ? 'Type the question' : 'Type the sentence')}</> : <p className="gg-tell" role="status">{tell || 'Your turn. Tap a square on their sea.'}</p>;
    } else { plate = `${turnName}’s turn`; acts = <p className="gg-tell">{g.sides[g.turn].computer ? (gone && g.turn === them ? playsFor : `${turnName} is thinking.`) : team ? `${turnName} speaks for your team.` : watching ? `${turnName} chooses a square and says its sentence.` : `Listen to ${turnName}.`}</p>; }
  } else if (ships) {
    const at2 = g.ships!.pending!, short = shortAnswer(w, ...cellAt(at2.cell), true), sentence = text(at2.cell);
    plate = heard(sentence, robot === g.turn ? [sentence] : undefined);
    if (mine) {
      const answer = (is: ShotIs) => { const truth = shotAt(c, g.ships!, me, at2.cell).is; if (is !== truth && !(short && truth === 'sunk' && is === 'hit')) { setTell(truth === 'miss' ? 'Look at your sea again. There’s no ship there.' : truth === 'sunk' && is === 'hit' ? 'Look again. That was the last part of this ship.' : 'Look at your sea again. There’s a ship there.'); play.current?.('wrong'); return; } warm(); send({ type: 'gridAnswer', is }); };
      acts = <><p className="gg-tell" role="status">{tell || 'Look at your sea, and answer.'}</p><div className="gg-answers" data-keys="">{short ? <><button type="button" className="mini-go" disabled={!canAct} onClick={() => answer('hit')}>{short}</button><button type="button" className="mini-other" disabled={!canAct} onClick={() => answer('miss')}>{shortAnswer(w, ...cellAt(at2.cell), false)}</button></> : (['miss', 'hit', 'sunk'] as const).map((is) => <button type="button" key={is} className={is === 'miss' ? 'mini-other' : 'mini-go'} disabled={!canAct} onClick={() => answer(is)}>{SHOT_WORDS[is].replace(/\.$/, '')}</button>)}</div></>;
    } else { acts = <p className="gg-tell">{gone && across(g.turn) === them ? playsFor : `${who(across(g.turn))} ${g.sides[across(g.turn)].computer ? 'is looking' : 'answers'}.`}</p>; }
  } else {
    const wrong = g.secret!.wrong, told = g.secret!.told, listener = who(across(g.turn)), guessed = guess && guess.n === g.n ? say(guess.by === me && !watching ? 'You' : nameOf(guess.by), <>{`Is it ${/^(?:a|an|the) /i.test(guess.name) ? guess.name : `a ${guess.name}`}?`} <b>{guess.right ? 'Yes, it is.' : 'No, it isn’t.'}</b></>) : null;
    bubble = guessed;
    const guessLink = canGuess && !guessing ? <button type="button" className="gg-link" onClick={() => setGuessing(true)}>Name the picture</button> : null;
    if (guessing && canGuess) { plate = 'What is their picture?'; acts = <><p className="gg-tell">Ask: “Is it a…?”</p>{speakBox('Is it…?', 'Is it a…?')}<button type="button" className="gg-link" onClick={() => setGuessing(false)}>Not yet</button></>; }
    else if (telling && mine && g.sides[them].computer) {
      const pairNow = next && !isLetters(w); plate = pairNow ? <span className="gg-pair">{plus(next!)}</span> : isLetters(w) ? 'Say your next point' : 'Say the sentence for your next point'; if (pairNow) says = pair(next!);
      acts = <><p className={`gg-tell${wrong || g.slip ? ' is-slip' : ''}`} role="status">{wrong ? `${listener} marked “${text(wrong)}”. Say the point again.` : g.slip ? (g.slip.word ? `“${g.slip.word.split(' ').map(text).join('” or “')}”? Say the sentence again.` : `${listener} didn’t catch that. Try again.`) : pairNow ? 'Say the whole sentence.' : 'Your next point has a ring round it.'}</p>{speakBox(isLetters(w) ? 'Say the point' : 'Say the sentence', 'Type the point')}{guessLink}</>;
    } else if (g.turn === me && !watching) {
      plate = speakerOf(g, me) === selfId ? 'Say your next point' : `${turnName} says your next point`;
      acts = <><p className={`gg-tell${wrong ? ' is-slip' : ''}`} role="status">{wrong ? `They marked “${text(wrong)}”. Say the point again?` : `Say the point to ${listener}. They mark what they hear.`}</p>{guessLink}</>;
    } else if (watching) { plate = `${turnName} speaks`; acts = <p className="gg-tell">{wrong ? `${listener} marked “${text(wrong)}”. The point is “${next ? text(next) : ''}”.` : `${listener} marks what they hear.`}</p>; }
    else {
      plate = marking ? 'Mark what you hear' : `${turnName} is thinking`;
      if (told && robot === g.turn) plate = heard(g.tries > 1 || !soundOn ? text(told.cell) : 'Listen and mark the point.', [text(told.cell)]);
      acts = <><p className={`gg-tell${wrong ? ' is-slip' : ''}`} role="status">{wrong ? 'Not there. Listen again.' : marking ? 'Tap the point on their picture.' : gone ? playsFor : `Wait for ${turnName}.`}</p>{!robot && <p className="gg-useful">“Can you say that again, please?”</p>}{guessLink}</>;
    }
  }
  if (watching && !ended && g.step !== 'place' && mover && !g.sides[mover].computer) acts = <>{acts}<button type="button" className="gg-link" onClick={() => send({ type: 'gridHelp', n: g.n })}>Move on</button></>;

  // The others thought this learner had gone. Opening the page is being back; otherwise one press is.
  if (away && !ended) acts = <><p className="gg-tell" role="status">{g.sides[me].computer ? 'The computer is playing for you.' : 'Your team is playing without you.'}</p><button type="button" className="mini-go" disabled={!canAct} onClick={() => { warm(); send({ type: 'gridBack' }); }}>I’m back</button></>;

  // The end: who won, and the sentences worth another look.
  const mineSaid = saidBy(g, selfId), practise = mineSaid.again.slice(0, 5);
  const cover = g.step === 'won' && !watching && closed !== key && s.phase === 'running' ? <div className="mini-cover gg-end"><div className="mini-card" role="dialog" aria-label="The end of the game"><h3>{g.winner === 'none' ? 'It’s a draw' : g.winner === me ? 'You win' : `${nameOf(them)} ${g.sides[them].who.length > 1 ? 'win' : 'wins'} this time`}</h3>
    {!ships && g.secret!.pictures[them] && <p>{`Their picture: ${g.secret!.pictures[them]!.name}. Yours: ${g.secret!.pictures[me]?.name ?? ''}.`}</p>}
    <p>{`${isLetters(w) ? 'You said or marked' : 'You said'} ${mineSaid.said} ${isLetters(w) ? (mineSaid.said === 1 ? 'point' : 'points') : mineSaid.said === 1 ? 'sentence' : 'sentences'}. ${mineSaid.first} right first time.`}</p>
    {practise.length > 0 && <div className="gg-again"><b>Say these again</b><ul>{practise.map((x) => <li key={x.cell}>{text(x.cell)}{drive && soundOn && again([text(x.cell)])}</li>)}</ul></div>}
    <div className="mini-row"><button type="button" className="mini-go" autoFocus disabled={!canAct} onClick={() => { warm(); send({ type: 'gridNext' }); }}>Play again</button><button type="button" className="mini-other" onClick={() => setClosed(key)}>{ships ? 'Look at the seas' : 'Look at the pictures'}</button></div></div></div> : null;
  const lit = firing && big === 'theirs' ? cell : ships && g.step === 'answer' ? g.ships!.pending!.cell : telling && big === 'mine' && mine ? next ?? null : null;
  const status = typeof plate === 'string' ? plate : says || (cell ? pair(cell) : '');
  return <div className="gg-room" ref={root} data-step={g.step}>
    <p className="sr-only" role="status">{status}</p>
    <Suspense fallback={<p className="ca-note">One moment…</p>}><GridTable game={ships ? 'ships' : 'secretPicture'} look={look} side={w.side.map(bareName)} top={w.top} view={view} plain={plain} setPlain={(on) => { plainOnly = on; setPlain(on); }} names={names} swap={() => { setFlip(!flip); }} label={label} can={can} playing={!teacher && canAct} press={press} pressed={firing ? cell : null} lit={lit} turn={!ended && g.step !== 'place' ? (g.turn === me && !watching ? 'Your turn' : `${turnName}’s turn`) : undefined} says={says || status} heard={isHeard} plate={plate} bubble={bubble} acts={<>{acts}{help}</>} cover={cover} clock={left === null ? undefined : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`} sound={soundOn} setSound={setSoundOn} onWarm={warm} onFail={() => { if (look !== 'simple') can3D = false; setPlain(true); }} play={play} /></Suspense>
  </div>;
}
const isLetters = (w: GridWords) => w.pattern === 'own';
