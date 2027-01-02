import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { askedOf, creditsOf, seenNow, raised, wardrobeOf } from './dress';
import { kindOf, typedIn, type Ctx } from './kinds';
import { JustGone } from './JustGone';
import { MiniAsk } from './MiniAsk';
import { IN_FILE } from '../offline/inFile';
import { lookOf, miniName, miniSection, type MiniGame, type MiniLook, type MiniResult } from './model';
import { PlainGame } from './PlainGame';
import { climbOf, full as inFull, heldBack, teacherClimb } from './prizeRules';
import { planNow, prizeShape, type PrizeShape } from './prizePlan';
import { arranged, clueSize, filled, placeIn, playShape, type PlayShape } from './playPlan';
import { Coin, QuizCard } from './QuizCard';
import { wornBy } from './characters';
import { answeredCount, answerRight, answerWrong, baseOf, caught, ctxOf, currentWord, gameTime, COUNT, goOn, hasClock, INTRO, isBack, lettersPlaced, LIVES, livesLeft, markOf, missedAt, missedWords, momentOf, newPlay, orderOf, numberOf, partMended, pausePlay, pickUp, replied, resultOf, rushEnds, scoreOf, seedOf, startNow, steered, ownedNow, tidy, timeLeft, turnOf, untilGo, wordsOf, type MiniAnswer, type MiniMark, type MiniPlay } from './rules';
import { beforePlay, besideResult, naturalHeight, shapeOf, type Edges, type Shape } from './shape';
import { musicWanted, Sounds, wantMusic, type Sound } from './sound';
import { saysOf } from '../../functions/minigames/play.js';
import { usePrepare } from '../lib/aiVoice';
import { loadFrom, MiniVoice, saidByVoice, SAYS, saidIn, type Load } from './voice';
import type { Hit, Move, World, WorldApi } from './world';
import { keyed, MINI_WHOLE } from './together';
import { ARROWS, choiceOf, notForGame, pressesIt, stepTo, WASD } from '../lib/gameKeys';
import { Dressed, MiniCloset, pictureFrom, Worn, WornClue, type Closet } from './Worn';
import { canDraw } from '../lib/canDraw';
import { coverKey, coverOf, fetchWorlds, keptCover, quick } from './cover';
import { pictureOf } from './worlds';
import type { Engine } from './three/engine';
import { Feel, landsIn, LANDS_AT, streakOf, struckIn, whatOf } from './feel';
import { arrivals, blows } from './impact';
import { alone, answersBy, mateOf, pairOf, watched } from './classicRules';
import { mateNow, matesEnd, matesSay, matesScore, ownScore } from './mate';
import { bothSaid, rivalNow, rivalPlays, seenBy, versusOf } from './rival';
import { MateCard, RivalCard, RivalFace, VersusEnd } from './RivalCard';
import { ResultStars, Rolling, Score, STAMPS, Tries } from './Tally';
import { buzz, type Buzz } from '../lib/buzz';
import { T } from '../lib/motion';
import { flushSync } from 'react-dom';
import './minigames.css';
import { useMySupport } from '../lib/support';
import './simple.css';
import './feel.css';
import './play-plan.css';
import './board.css';
import { onGamePhone, underKeyboard, useGrowing, usePhoneGame } from './phone/phone';
import { bestOf, gameKey, keepBest } from './phone/kept';
import { Finger } from './phone/Finger';
import { arrived } from './phone/cross';
import { unitOf } from './final';
import { gameAhead, type Next } from './phone/ahead';
import { PausedOnPhone } from './phone/PausedOnPhone';
import { Guide } from './guide/Guide';
import './phone/phone.css';

export type MiniPerson = { id: string; name: string; /** Helps, and is on no side. */ teacher?: boolean; /** Unless they play with one learner: since when (classicRules.ts, pairOf). */ plays?: number; /** In a learner's own copy and not playing (classicRules.ts, watched). */ watches?: true; /** Their profile picture. */ avatar?: string };
export type MiniPlayerProps = {
  game: MiniGame;
  /** Each word answered, right or wrong, by the person at this screen. */
  onAnswer?: (a: MiniAnswer) => void;
  onDone?: (r: MiniResult) => void;
  /** In a task, as learners see it: a game that can’t be played yet says so in words for them. */
  learner?: boolean;
  /** Go straight in, without the start screen. */
  start?: boolean;
  /** The play kept with a learner's answers, or by several people together. With `onPlay`, whoever holds it says what it
   * is: a change of their own and one from somebody else arrive the same way. */
  saved?: MiniPlay | null; onPlay?: (p: MiniPlay) => void;
  /** Mixes the words and places: the same for everyone in one copy. */
  seed?: string;
  /** Who is at this screen, and everyone in the copy now, this screen's person too. */
  me?: string; people?: MiniPerson[]; /** The profile picture of the person here. */ face?: string;
  /** The server's time, where several people play together. */
  clock?: () => number;
  /** Where the recordings of its words are kept: a class's id, "user:…", "share:…" or "doc:…" (media.ts). Or `load`, which
   * gets one of them, for somebody who can't read that place. A word with none is said by the AI voice. */
  space?: string; load?: Load;
  /** As high as what it stands in, instead of its own height. */
  fill?: boolean;
  /** The look its class usually has, where the game doesn't say (model.ts, lookOf). */
  look?: MiniLook;
  /** To look at, not to play. */
  still?: boolean;
  /** Stands with the result (the class's leaderboard), and where this learner is in it now (“2nd”). */
  aside?: ReactNode; place?: string;
  /** The class's final scores, over everything here while they are shown (FinalScores.tsx). The game waits under them. */
  finals?: ((sound: (s: Sound) => void, whole: { on: boolean; set: (on: boolean) => void }) => ReactNode) | null;
  /** On a phone: it opens on the whole screen at once, from this picture, and what follows when it is left there. */
  opened?: { from?: DOMRect | null; /** The picture has grown already. */ grown?: boolean; leave: () => void };
  /** Whether this person may play only what was missed. In a live lesson that is the teacher's choice. */
  missedToo?: boolean;
  /** The game after this one, offered with the result on a phone. */
  next?: Next | null;
};

const Icon = ({ d, fill }: { d: string; fill?: boolean }) => <svg width="20" height="20" viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={fill ? 0 : 2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const PAUSE = 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z', PLAY = 'M7 4.5v15l12.5-7.5z', LOUD = 'M4 9.500v5h3.500L12 19V5L7.5 9.500zM15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', MUTE = 'M4 9.500v5h3.500L12 19V5L7.5 9.500zM16 9.500l5 5M21 9.500l-5 5', BIG = 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', SMALL = 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5';
const EYE = 'M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6';
const STEERS: [Move, string, string][] = [['left', 'Go left', 'M14.500 5l-7 7 7 7'], ['right', 'Go right', 'M9.500 5l7 7-7 7'], ['up', 'Jump', 'M5 14.500l7-7 7 7'], ['down', 'Slide', 'M5 9.500l7 7 7-7']];
const clockWords = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// A … on its own stands for a word that is left out: it shows as a line to fill.
const withGaps = (t: string) => t.split(/(?<=^|\s)…(?=$|[\s.,?;:])/).flatMap((x, i) => (i ? [<span key={i} className="mini-gap"><b className="mini-said">gap</b></span>, x] : [x]));
const calmNow = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The games whose answers stand still: they come in one after another. In the others they fly, run or rise in by themselves. */
const COMES_IN = new Set(['odd', 'maze', 'sort', 'bugs', 'echo', 'missing']);
/** No time to wait for a start: less motion was asked for, or a test says so. */
/** The middle of something, in the game's own box. */
const middle = (e: Element, box: Element) => { const a = e.getBoundingClientRect(), b = box.getBoundingClientRect(); return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top }; };
const noIntro = () => calmNow() || (window as { __miniIntro?: boolean }).__miniIntro === false;
const NOBODY: MiniPerson[] = [];
/** One of the things in the scene is chosen first, and then it is asked about. */
/** A picture that is higher than it is wide. */
const stands = ({ frame }: Shape) => frame.h > frame.w;
const ASKS = new Set<string>(['noughts', 'odd']);
/** The pictures with no words of their own in them. In the others the signs are blurred, so nobody takes them for the teacher's words. */
const WORDLESS = new Set(['potato:young', 'potato:adult', 'track:young', 'track:adult', ...['ladder', 'double'].flatMap((k) => ['young', 'adult', 'simple'].map((l) => `${k}:${l}`))]);
/** How much of the top of its frame a game leaves free in the simple look, so its picture can stand larger. */
const AIR: Partial<Record<MiniGame['game'], number>> = { bridge: 0.16 };

export function MiniPlayer({ game: given0, onAnswer, onDone, learner = false, start = false, saved, onPlay, seed: givenSeed, me = '', people = NOBODY, face, clock: real = Date.now, space, load, look: usual, fill = false, still = false, aside, place = '', finals, opened, next, missedToo = true }: MiniPlayerProps) {
  const helps = useMySupport(), simply = !!helps?.simple;
  // More time for a learner who has it, in a game they play alone: the game's own clock goes slower, so everything that is
  // timed gets longer by the same part. A game played with others has one clock for everyone.
  const pace = learner && !still && !people.length ? 1 + (helps?.extra ?? 0) / 100 : 1, slow = useRef({ at: 0, mine: 0, pace: 1, real }), clock = useRef(() => { const s = slow.current; return s.mine + (s.real() - s.at) / s.pace; }).current;
  slow.current.real = real; if (!slow.current.at) { const at = real(); slow.current = { at, mine: at, pace, real }; } else if (slow.current.pace !== pace) slow.current = { mine: clock(), at: real(), pace, real };
  // How What’s missing is answered goes with the look, where the teacher left it open.
  const game = useMemo(() => (given0.game === 'missing' && given0.settings.by === undefined ? { ...given0, settings: { ...given0.settings, by: answersBy(given0.settings, lookOf(given0, usual)) } } : given0), [given0, usual]);
  const [ownSeed] = useState(() => Math.random().toString(36).slice(2, 10));
  const seed = givenSeed ?? ownSeed, words = useMemo(() => wordsOf(game), [game]), kind = kindOf(game.game), look = lookOf(game, usual, simply), flat = look === 'simple', picture = pictureOf(game.game, look), held = !!onPlay, others = people.filter((p) => p.id !== me).length;
  // Its words with formatting and its pictures. The words themselves stay plain everywhere else (dress.ts).
  const closet = useMemo((): Closet => ({ game: game.game, look: wardrobeOf(game), picture: (src) => pictureFrom(now.current.load, now.current.space)(src), pale: look === 'adult' && !arranged(game.game) }), [game, look]);
  const [large, setLarge] = useState<{ url: string; alt: string } | null>(null);
  const [own, setOwn] = useState<MiniPlay | null>(null);
  // While Top prize holds its breath, everything on the screen shows the moment before the answer (prizeRules.ts).
  const given = held ? saved ?? null : own, hold = given ? heldBack(game, given, gameTime(given, clock())) : null, play = hold?.play ?? given, total = play?.only ? orderOf(game, play).length : words.length;
  const [inside, setInside] = useState(false), [state, setState] = useState<'out' | 'loading' | 'world' | 'plain'>('out'), [build, setBuild] = useState(0);
  const [hits, setHits] = useState<Hit[]>([]), [said, setSaid] = useState(''), [, beat] = useState(0);
  const [loud, setLoud] = useState(game.settings.sound), [full, setFull] = useState(false);
  // On a phone the game is an app of its own (phone/phone.ts).
  const [phone] = useState(() => !still && onGamePhone()), app = phone && full;
  const [size, setSize] = useState({ w: 0, h: 0, safe: { top: 0, right: 0, bottom: 0, left: 0 } as Edges });
  const [width, setWidth] = useState(0), [screen, setScreen] = useState(() => (typeof window === 'undefined' ? 800 : window.innerHeight));
  const [spare, setSpare] = useState(0), [under, setUnder] = useState(0);
  // The keyboard is in use: the numbers of the answers show.
  const [byKey, setByKey] = useState(false);
  const outer = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), safe = useRef<HTMLSpanElement>(null), layer = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null), world = useRef<World | null>(null), sounds = useRef<Sounds>(), voice = useRef<MiniVoice | null>(null);
  // For somebody who can't hear, and for when the sound can't be had: the word is shown for a moment instead of said.
  const [reading, setReading] = useState(false), [flash, setFlash] = useState(''), flashing = useRef(0), asking = useRef(0), [waiting, setWaiting] = useState(false);
  const faces = useRef(new Map<string, { img: HTMLImageElement | null }>());
  // Stars picked up on the way, not yet in the score.
  const [extra, setExtra] = useState(0);
  // What an answer feels like (feel.ts): `landing` waits for the moment its world says the hit has landed.
  const feel = useRef<Feel>(); feel.current ??= new Feel(() => root.current, calmNow);
  /** The next answers come in one after another, this many ms apart. 0: they are there. */
  const speaking = useRef(0), coming = useRef(0), pressable = useRef<Hit[]>([]), pressed = useRef<{ id: string | null; el: Element | null; x: number; y: number; at: number } | null>(null), landing = useRef<{ how: 'right' | 'wrong' | 'lost' | 'part'; hit: Hit | null; el: Element | null; spot: { x: number; y: number }; streak: number; own: boolean; timer: number } | null>(null);
  // The word this person has just answered. Only their own answers make their phone vibrate, sound on or off, and none in an exam.
  const mine = useRef<number | null>(null), feelIt = useRef((what: Buzz) => { if (!root.current?.closest('[data-still]')) buzz(what); });
  sounds.current ??= new Sounds(game.settings.sound, game.game, look === 'adult');
  // Everything a world or a clock may ask for between two drawings of this page.
  const now = useRef({ play: given, game, me, others, people, clock, onPlay, onAnswer, onDone, onScreen: true, reading, space, load, look, face });
  now.current = { ...now.current, face, game, me, others, people, clock, onPlay, onAnswer, onDone, reading, space, load, look };
  const shown = useRef<{ go: number; i: number; from: number; mark: string } | null>(null), told = useRef(0), built = useRef(0), entering = useRef(0);
  const g = () => (now.current.play ? gameTime(now.current.play, now.current.clock()) : 0);

  /** The hit lands: the picture, the sound and what is in the bar answer in the same moment. */
  const land = useCallback(() => {
    const l = landing.current; if (!l) return; landing.current = null; window.clearTimeout(l.timer);
    const f = feel.current!, bad = l.how === 'wrong' || l.how === 'lost';
    if (l.hit && !calmNow()) engine.current?.strike(blows(l.how === 'part' ? 'part' : bad ? 'wrong' : 'right', l.hit, pressable.current.length > 1 ? pressable.current : [], performance.now()));
    if (l.how === 'part') return;
    if (l.own) feelIt.current(bad ? 'no' : 'tick');
    if (l.el) f.press(l.el, bad ? 'wrong' : 'right');
    f.hit(bad ? 'wrong' : 'right', l.spot, l.how === 'lost' ? 1.3 : Math.min(1.6, 1 + l.streak * 0.12));
    if (bad) f.come(); else f.stars(l.streak >= 3 ? 5 : 3, l.spot, (k) => sounds.current!.star(k));
  }, []);
  /** An answer came, from here or from somebody else: what it touched, and where that stands. */
  const feels = useCallback((p: MiniPlay, i: number, mark: MiniMark, before: MiniMark) => {
    const how = whatOf(mark, before), r = root.current; if (!how || !r) return;
    if (landing.current) land();
    const ownOne = mine.current === i; mine.current = null;
    const q = now.current.game, it = wordsOf(q, p)[baseOf(i)], k = kindOf(q.game), last = pressed.current && performance.now() - pressed.current.at < 2500 ? pressed.current : null, more = (mark.n ?? 0) > (before.n ?? 0);
    const hit = how === 'lost' && !more ? null : struckIn(pressable.current, how === 'right' ? k.answer(it) : how === 'part' ? undefined : mark.w?.[mark.w.length - 1], last?.id ?? (mark.q !== undefined ? `q${mark.q}` : null)), v = room.current.frame;
    // On a card it is the answer that was chosen, whoever chose it.
    const chosen = k.card && !last?.el ? r.querySelector('.mini-quiz-answers .is-chosen, .mini-quiz-answers .is-right') : null, own = last?.el ? { el: last.el, x: last.x, y: last.y } : chosen && { el: chosen, ...middle(chosen, r) };
    const at = how === 'right' && hit && !calmNow() ? LANDS_AT[q.game] ?? hit : hit, spot = at ? { x: v.x + at.x * v.w, y: v.y + at.y * v.h } : own ? { x: own.x, y: own.y } : { x: v.x + v.w / 2, y: v.y + v.h * 0.5 };
    if (how !== 'part') feel.current!.expect();
    landing.current = { how, hit, el: hit ? null : own?.el ?? null, spot, streak: how === 'right' ? streakOf(p) : 0, own: ownOne, timer: window.setTimeout(land, how === 'part' || k.card ? 0 : 1100) };
    if (how === 'part' || !world.current) land();
  }, [land]);
  /** A world's sounds. Those of an answer say that it has landed. */
  const sounding = useCallback((n: Sound) => {
    const late = landing.current && (n === 'word' || n === 'wrong' || n === 'lost' || n === 'splat' || n === 'caught') ? landsIn(now.current.game.game, now.current.look) : -1;
    const l = landing.current, side = l && root.current ? (l.spot.x / root.current.clientWidth - 0.5) * 0.9 : 0;
    const go = () => { if (l && late >= 0) sounds.current!.streak = l.streak; sounds.current!.play(n, side); if (late >= 0) queueMicrotask(land); };
    if (late > 0 && !calmNow()) window.setTimeout(go, late); else go();
  }, [land]);
  // What is in the picture follows the play, whoever changed it.
  const follow = useCallback(() => {
    const raw = now.current.play, w = world.current;
    if (!raw) return;
    const p = heldBack(now.current.game, raw, g())?.play ?? raw;
    const m = momentOf(now.current.game, p, g());
    if (!m) { beat((n) => n + 1); return; }
    const mark = markOf(p, m.i), j = JSON.stringify(mark), was = shown.current, steer = p.m && (p.m.t >= m.from || kindOf(now.current.game.game).steers) ? p.m : null;
    if (!was || was.go !== p.go || was.i !== m.i || (kindOf(now.current.game.game).later && was.from !== m.from)) {
      if (!calmNow() && !opens.current && COMES_IN.has(now.current.game.game) && !(now.current.game.game === 'sort' && was?.go === p.go)) coming.current = was?.go === p.go ? 45 : 80;
      shown.current = { go: p.go, i: m.i, from: m.from, mark: j }; w?.load(m.i, m.from, mark); w?.steer?.(steer); beat((n) => n + 1);
    } else {
      if (was.mark !== j) { const before = JSON.parse(was.mark); was.mark = j; feels(p, m.i, mark, before); w?.change(mark, before); beat((n) => n + 1); }
      if (steer) w?.steer?.(steer);
    }
  }, [feels]);
  const commit = useCallback((p: MiniPlay) => {
    if (p === now.current.play) return;
    now.current.play = p;
    if (now.current.onPlay) now.current.onPlay(p); else setOwn(p);
    follow();
  }, [follow]);
  // Its own change comes back the same; somebody else's arrives here.
  useEffect(() => { if (held) { now.current.play = saved ?? null; follow(); } }, [held, saved, follow]);

  const act = useMemo(() => {
    const turn = () => { const seen = watched(now.current.people, now.current.me); if (seen) return seen.id; const { play: p, people: all, game: q } = now.current, m = p && pairOf(all) ? momentOf(q, p, g()) : null; return m ? turnOf(q, p!, m.i, all) : null; };
    const word = () => {
      const p = now.current.play, whose = turn(); if (!p || p.z || p.d || (whose !== null && whose !== now.current.me)) return null;
      const m = momentOf(now.current.game, p, g()); return m && !m.ended ? { p: ownedNow(now.current.game, p, m.i, now.current.people), i: m.i, it: wordsOf(now.current.game, p)[baseOf(m.i)] } : null;
    };
    const onTheWay = () => { const p = now.current.play, whose = turn(); return p && !p.z && !p.d && (whose === null || whose === now.current.me) && momentOf(now.current.game, p, g())?.ended ? { p } : null; };
    const tell = (i: number, w: string, ok: boolean, what: string) => { const k = markOf(now.current.play!, i); now.current.onAnswer?.({ index: i, word: w, ok, said: what, tries: (k.n ?? 0) + (k.r ? 1 : 0) }); };
    return {
      turn,
      right: () => { const c = word(); if (!c) return; mine.current = c.i; commit(answerRight(now.current.game, c.p, c.i, g(), now.current.me)); tell(c.i, kindOf(now.current.game.game).name(c.it), true, kindOf(now.current.game.game).answer(c.it)); setSaid(`Right. ${stop(kindOf(now.current.game.game).name(c.it))}`); },
      wrong: (what: string) => { const c = word(); if (!c) return; setSaid(`Not ${stop(what)}`); mine.current = c.i; commit(answerWrong(now.current.game, c.p, c.i, what, g(), now.current.me)); tell(c.i, kindOf(now.current.game.game).name(c.it), false, what); },
      caught: () => { const c = word(); if (!c) return; mine.current = c.i; commit(caught(now.current.game, c.p, c.i, g())); },
      placed: (n: number) => { const c = word(); if (c) commit(lettersPlaced(c.p, c.i, n, g())); },
      mended: (n: number) => { const c = word(); if (c) commit(partMended(c.p, c.i, n, g())); },
      reply: (v: string) => {
        const c = word(); if (!c) return;
        const { game: q, me: by, people: all } = now.current, next = replied(q, c.p, v, g(), by, all), a = markOf(c.p, c.i), b = markOf(next, c.i);
        if (next === c.p) return;
        if ((b.n ?? 0) > (a.n ?? 0)) setSaid(`Not ${stop(b.w?.[b.w.length - 1] ?? 'that')}`);
        mine.current = c.i; commit(next);
        if (b.r || (b.n ?? 0) > (a.n ?? 0)) tell(c.i, c.it.w, !!b.r, b.r ? (v.startsWith('a:') && v.slice(2)) || kindOf(q.game).answer(c.it) : b.w?.[b.w.length - 1] ?? '');
      },
      // The runner on the tracks runs on while an answer is shown, and can change tracks then too: the next question starts from there.
      steer: (v: unknown) => { const c = word() ?? (kindOf(now.current.game.game).steers ? onTheWay() : null); if (c) commit(steered(c.p, v, g(), now.current.me)); },
    };
  }, [commit]);
  // Fetched as the game opens, so its first word is there when somebody presses Play.
  usePrepare(saidByVoice(game), { on: loud });
  // What it says aloud: its recordings, or the AI voice (voice.ts). Made in the press that starts the game.
  const voiceNow = useCallback(() => {
    const { game: q, space: where, load: get } = now.current;
    return voice.current ??= new MiniVoice(q.sounds, get ?? (where ? loadFrom(where) : async () => ''), true, saysOf(q));
  }, []);
  /** Said, with everything else quieter until it has been. */
  const aloud = useCallback(async (v: MiniVoice, text: string) => { const n = ++speaking.current; sounds.current!.hush(true); try { return await v.play(text); } finally { if (n === speaking.current) sounds.current?.hush(false); } }, []);
  const listen = useCallback(() => {
    const p = now.current.play, m = p && momentOf(now.current.game, p, g()), it = m && wordsOf(now.current.game)[baseOf(m.i)];
    const words = it && SAYS[now.current.game.game]?.(it);
    if (!words) return;
    const ask = ++asking.current, show = () => { if (kindOf(now.current.game.game).listen !== true) return; window.clearTimeout(flashing.current); setFlash(words); flashing.current = window.setTimeout(() => setFlash(''), 1700); };
    if (now.current.reading) { show(); return; }
    if (!sounds.current!.on) return;
    const v = voiceNow();
    setWaiting(v.waiting());
    void aloud(v, words).then((how) => { if (how === 'none' && ask === asking.current && v === voice.current && sounds.current!.on && !v.waiting()) { setReading(true); show(); } });
  }, [voiceNow, aloud]);

  const readOut = useCallback(async (text: string) => {
    if (!sounds.current!.on || now.current.reading) return false;
    const v = voiceNow(); setWaiting(v.waiting());
    return (await aloud(v, text)) !== 'none';
  }, [voiceNow, aloud]);

  // The shape of the screen.
  const sized = useRef({ w: 0, h: 0 });
  const letters = useMemo(() => kind.letters?.(game) ?? (kind.shown && state !== 'plain' ? 0 : Math.max(10, ...words.map((w) => kind.ask(w).length))), [words, kind.ask, state === 'plain']); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const o = outer.current, r = root.current;
    if (!o || !r) return;
    const look = () => {
      const s = safe.current ? getComputedStyle(safe.current) : null, n = (v?: string) => (r.matches('.is-full') ? parseFloat(v ?? '') || 0 : 0);
      const bar = barUnder(o); setUnder(bar); setWidth(o.clientWidth); setScreen(window.innerHeight - bar); if (!r.matches('.is-full')) setSpare(spareIn(o, part));
      if (phone && underKeyboard(r, sized.current)) return;
      sized.current = { w: r.clientWidth, h: r.clientHeight };
      const next = { w: r.clientWidth, h: r.clientHeight, safe: { top: n(s?.paddingTop), right: n(s?.paddingRight), bottom: n(s?.paddingBottom), left: n(s?.paddingLeft) } };
      setSize((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    const part = partOf(o);
    look();
    const watch = new ResizeObserver(look); watch.observe(o); watch.observe(r); if (part) watch.observe(part);
    window.addEventListener('resize', look);
    return () => { watch.disconnect(); window.removeEventListener('resize', look); };
  }, [full, words.length]);
  const thanks = useMemo(() => creditsOf(game).join('; '), [game]);
  const upright = !!kind.tall && state !== 'plain', ear = !!kind.listen, clues = useMemo(() => { const all = closet.look ? words.map((w) => askedOf(game.game, w, kind.ask(w), closet.look)) : [], up = Math.max(0, ...all.map((d) => raised(d?.nodes))); return { pic: all.some((d) => d?.pic) && !(kind.shown && state !== 'plain'), line: [1.2, 1.8, 2.4][up] }; }, [words, closet, state === 'plain']), word = useMemo(() => Math.max(0, ...words.flatMap((w) => kind.ask(w).split(/[\s-]+/).map((x) => x.length))), [words, kind.ask]), wants = useMemo(() => ({ upright, ear, word, under: kind.plain === 'classic' ? 84 : 0, flat, air: AIR[game.game] ?? 0, ...clues }), [upright, ear, word, kind.plain, flat, clues]); // eslint-disable-line react-hooks/exhaustive-deps
  // Top prize and Double up stand as prizePlan.ts says, some of the others as playPlan.ts does, and the rest as shape.ts does.
  const over = !!play?.d && momentOf(game, play, g()) === null, quiz = !!kind.card, plays = arranged(game.game), asks = plays && play ? momentOf(game, play, g()) : null, rivals = rivalPlays(game, people) || matesScore(game, people), mate = mateOf(people, me), helping = !!mate && !mate.teacher, chosen = !!asks && ASKS.has(game.game) && !asks.ended && markOf(play!, asks.i).q !== undefined, moments = JSON.stringify(quiz ? { ...planNow(game, play, g(), inside && !over && (state === 'world' || state === 'plain'), state === 'world'), ...(rivals ? { rival: true } : {}) } : null);
  const timed = hasClock(game);
  const shape = useMemo((): Shape | PlayShape | PrizeShape => { const w = Math.max(size.w, 200), h = Math.max(size.h, 200); return quiz ? prizeShape(w, h, size.safe, JSON.parse(moments), app) : plays ? playShape(game.game, w, h, size.safe, { pic: clues.pic, asking: chosen, look, rival: rivals, timed, app }) : shapeOf(w, h, letters, size.safe, app ? { ...wants, app } : wants); }, [size, letters, wants, quiz, moments, plays, clues.pic, chosen, look, rivals, timed, game.game, app]), spots = 'spots' in shape ? shape.spots : null, set = 'play' in shape ? shape.play : null;
  // Answers laid over the picture's foot don't hide it: the picture stands over them, smaller, in the same 4 by 3.
  const [covered, setCovered] = useState(0);
  // At the end of a game on a board, the board stands beside the result.
  const ended = useRef<HTMLDivElement>(null), [ends, setEnds] = useState<{ w: number; h: number } | null>(null);
  const view = useMemo(() => { if (ends) return besideResult(shape, ends); const f = shape.frame; if (!covered || shape.how === 'tall' || 'play' in shape) return f; const h = Math.max(f.h * 0.5, f.h - covered), w = h * (4 / 3); return { x: f.x + (f.w - w) / 2, y: f.y, w, h }; }, [shape, covered, ends]);
  const stand = useMemo(() => ({ ...shape, frame: view }), [shape, view]), room = useRef(stand); room.current = stand;
  useEffect(() => { engine.current?.resize(stand); }, [stand]);

  // Before Play the picture stands between the game's name and its Play button, so neither lies over an answer.
  const nameSign = useRef<HTMLDivElement>(null), playFoot = useRef<HTMLDivElement>(null), [bands, setBands] = useState<{ head: number; foot: number } | null>(null), opens = useRef<Shape | null>(null);
  const before = useMemo((): Shape => (bands ? { ...shape, ...(quiz ? { how: 'wide' as const } : {}), frame: beforePlay(shape, bands.head, bands.foot) } : shape), [shape, bands, quiz]), beside = shape.h < 440 && shape.w >= 560;
  useLayoutEffect(() => {
    const a = nameSign.current, b = playFoot.current; if (!a || !b) return;
    const see = () => setBands((was) => { const n = { head: a.offsetHeight, foot: b.offsetHeight }; return was && Math.abs(was.head - n.head) < 3 && Math.abs(was.foot - n.foot) < 3 ? was : n; }); see();
    const watch = new ResizeObserver(see); watch.observe(a); watch.observe(b); return () => watch.disconnect();
  }, [inside, words.length > 0]);

  // On a phone the game takes the whole screen: there is no room to spare for the page round it.
  const setWhole = useCallback((on: boolean) => {
    const r = root.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!r) return;
    try { if (on) { r.setAttribute('popover', 'manual'); r.showPopover?.(); } else { r.hidePopover?.(); r.removeAttribute('popover'); } } catch { /* it covers the page without it */ }
    setFull(on);
  }, []);

  useEffect(() => { if (!full) return; document.dispatchEvent(new Event(MINI_WHOLE)); return () => { window.setTimeout(() => document.dispatchEvent(new Event(MINI_WHOLE))); }; }, [full]);

  const close = useCallback(() => { engine.current?.dispose(); engine.current = null; world.current = null; shown.current = null; }, []);
  const api = useCallback((p: MiniPlay): WorldApi => ({
    game: now.current.game, seed: seedOf(p), calm: calmNow(), me: now.current.me, people: () => now.current.people.length ? now.current.people : [{ id: now.current.me, name: '' }],
    hits: (list) => { if (list.length) { pressable.current = list; const each = coming.current; if (each) { coming.current = 0; const t = performance.now() + (each > 60 ? 300 : 0); queueMicrotask(() => engine.current?.strike(arrivals(list.filter((h) => h.id !== 'parcel'), t, each))); } } setHits((was) => {
      const same = was.length === list.length && was.every((h, i) => h.id === list[i].id && h.label === list[i].label && h.key === list[i].key && !!h.drag === !!list[i].drag && String(h.votes ?? '') === String(list[i].votes ?? ''));
      if (!same) return list.map((h) => ({ ...h }));
      // Only moved: put straight where they are, many times a second, without drawing the page again.
      list.forEach((h, i) => { Object.assign(was[i], h); const el = layer.current?.children[i] as HTMLElement | undefined; if (el?.dataset.point === h.id) Object.assign(el.style, placeOf(h)); });
      return was;
    }); },
    sound: sounding, ...act, listen, read: readOut, now: () => { const { game: q, play: p, me: by, people: all } = now.current, h = p && heldBack(q, p, g()), c = p && ctxOf(q, h?.play ?? p, g(), by, all); return c && h ? { ...c, held: h.said } : c; },
    picture: (src) => pictureFrom(now.current.load, now.current.space)(src),
    zones: () => (room.current as Partial<PlayShape>).zones ?? filled(now.current.game.game, stands(room.current)),
    worn: (id) => wornBy(now.current.play, now.current.people, id)?.n ?? 0,
    face: (id) => {
      const { people: all, me: by, face: own } = now.current, key = (now.current.game.game === 'potato' ? wornBy(now.current.play, all, id)?.k : undefined) ?? (id === by ? own : all.find((p) => p.id === id)?.avatar), had = faces.current.get(id + key); if (had) return had;
      const p: { img: HTMLImageElement | null } = { img: null }; faces.current.set(id + key, p); void import('./flat/faces').then((m) => m.faceOf(key, id)).then((i) => { p.img = i; }, () => {}); return p;
    },
    rival: () => { const { game: q, play: p, people: all } = now.current, c = p && rivalNow(q, p, momentOf(q, p, g()), g(), all); return c && { lead: c.lead, mood: c.mood }; },
    tally: setExtra, keyed: (id) => keyed(layer.current?.querySelector(`[data-point="${CSS.escape(id)}"]`)), mine: () => { const m = now.current.play?.m; return !m || m.u === now.current.me; }, say: setSaid,
  }), [act, listen, readOut, sounding]);

  /** What a new play begins with: only what was missed in the one before, and the best of three for a learner alone in Noughts and crosses. */
  const onlyMissed = useRef(false), opening = (p: MiniPlay | null) => {
    const { game: q, people: all } = now.current, only = p?.d && onlyMissed.current ? missedAt(q, p) : [];
    return { ...(only.length ? { only } : {}), ...(q.game === 'noughts' && !q.settings.best && alone(all) ? { bo: 3 } : {}) };
  };
  /** In: this screen starts, joins or goes on with the game, in a picture of its own. */
  const enter = useCallback(async () => {
    const turn = ++entering.current, off = () => entering.current !== turn;
    setInside(true);
    const ready = (quick = false) => {
      const p = now.current.play, t = now.current.clock(), wait = quick || start || noIntro() ? 0 : p ? INTRO.again : INTRO.first;
      if (!p || p.d) commit(newPlay(p?.k || seed, t + wait, p, game, opening(p)));
      // Nothing has happened in it yet: it starts as a new one does.
      else if (!now.current.others && !p.e && !Object.keys(p.a).length && !p.m) commit({ ...goOn(p, t), s: t + wait });
      // Nobody else is in it: it goes on from where it was left.
      else if (!now.current.others) commit(goOn(pickUp(p, t), t));
      else if (p.z) commit(goOn(p, t));
      follow();
    };
    const plain = () => { close(); setState('plain'); ready(true); };
    const simple = now.current.look === 'simple';
    if (!canDraw(simple)) { plain(); return; }
    close(); setHits([]); setBuild(turn); setState('loading');
    try {
      // The simple look is drawn flat, and three.js is never fetched for it.
      const open = simple ? (await import('./flat/engine')).startFlat : await import('./three/engine').then(({ startEngine }) => (c: HTMLCanvasElement, k: MiniGame['game'], ...rest: [WorldApi, Shape, () => number, () => void]) => startEngine(c, k, now.current.look, ...rest));
      // A canvas can hold only one picture's graphics, so each time it is a new one: wait until it is there.
      for (let i = 0; i < 200 && canvas.current?.dataset.build !== String(turn) && !off(); i++) await new Promise((r) => setTimeout(r, 10));
      const on = canvas.current; if (off() || !on) return;
      const p = now.current.play, next = !p || p.d ? newPlay(p?.k || seed, 0, p, game, opening(p)) : p;
      // Formatting and pictures are fetched before the picture is drawn, and nothing is fetched for a plain game.
      const dress = closet.look ? await import('./dressDraw').then((m) => m.dressFor(now.current.game, now.current.look === 'simple' ? 'simple' : now.current.look, closet.picture)).catch(() => null) : null; if (off()) return;
      const made = await open(on, now.current.game.game, { ...api(next), dress }, opens.current ?? room.current, g, () => { if (!off()) plain(); });
      if (off()) { made.dispose(); return; }
      engine.current = made; world.current = made.world; shown.current = null; built.current = next.go;
      // The picture grows from between the name and Play to its own place.
      const from = opens.current; if (!from) made.resize(room.current);
      ready(); opens.current = null; if (from) window.setTimeout(() => { if (!off()) made.resize(room.current); }, 90); else if (now.current.play && untilGo(now.current.play, now.current.clock()) > 1) feel.current!.open();
      setState('world');
    } catch (e) { if (!off()) { console.warn('The game is shown without its world.', e); plain(); } }
  }, [api, close, closet, commit, follow, seed, start]);

  // Before Play: the scene it opens with, drawn once when the card is seen, and drawn again a moment after its words change.
  const [cover, setCover] = useState<{ of: string; url: string; /** How wide it is for its height. */ r: number } | null>(null), [seen, setSeen] = useState(false);
  useEffect(() => { const e = root.current; if (!e || seen) return; const w = new IntersectionObserver((x) => { if (x.some((y) => y.isIntersecting)) setSeen(true); }, { rootMargin: '200px' }); w.observe(e); return () => w.disconnect(); }, [seen, words.length]);
  const sight = `${game.game}:${look}`, wide = Math.round(size.w / 40), high = Math.round(size.h / 40);
  useEffect(() => {
    if (inside || start || !seen || !bands || !words.length || !wide || !high || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const was = now.current.play, p = !was || was.d ? newPlay(was?.k || seed, 0, was, game) : was, key = coverKey(game, look, p, before), kept = keptCover(key);
    if (kept) { setCover({ of: sight, url: kept, r: before.w / before.h }); return; }
    // On a phone the picture from the page has grown already, and drawing it once more would hold up Play. The flat ones cost nothing.
    if (app && !flat && cover?.of === sight) return;
    let off = false;
    const wait = window.setTimeout(() => {
      if (!quick(look)) { if (canDraw(flat)) fetchWorlds(); return; }
      const dress = async () => (closet.look ? (await import('./dressDraw')).dressFor(game, look, closet.picture) : null);
      void coverOf(key, { game, look, play: p, room: before, api: { ...api(p), zones: () => filled(game.game, stands(before)) }, dress, off: () => off }).then((url) => { if (url && !off) setCover({ of: sight, url, r: before.w / before.h }); });
    }, cover ? 700 : 0);
    return () => { off = true; window.clearTimeout(wait); };
  }, [inside, start, seen, wide, high, before, game, look, seed, closet, play?.go, play?.d]); // eslint-disable-line react-hooks/exhaustive-deps
  const scene = (!inside || state === 'loading') && cover?.of === sight ? cover.url : '';

  const begin = (missed = false) => {
    away.current = null; onlyMissed.current = missed;
    if (saidIn(game).length) { const v = voiceNow(); v.warm(); v.prepare(saidIn(game)); }
    setWaiting(false); sounds.current!.warm(); sounds.current!.play('tap');
    if (app) { wholeScreen(); }
    else if (phone) { open(); if (!calmNow()) { root.current?.focus({ preventScroll: true }); window.setTimeout(() => void enter(), T.pane); return; } }
    else if (Math.min(window.innerWidth, window.innerHeight) < 500 && !fill) setWhole(true);
    root.current?.focus({ preventScroll: true });
    opens.current = !inside && scene && !calmNow() ? before : null;
    void enter();
  };
  const again = () => { const p = now.current.play; if (p && !p.d) commit(newPlay(p.k, now.current.clock(), p, game, { ...(p.only ? { only: p.only } : {}), ...(p.bo ? { bo: p.bo } : {}) })); begin(); };
  const calm = state === 'plain' || calmNow();
  const running = inside && !!play && !play.z && (state === 'world' || state === 'plain');
  // Moved to another copy, or its answers were cleared: the game they were in has gone, so this one starts from its card.
  const had = useRef(false);
  useEffect(() => { if (!held) return; if (had.current && !play) { entering.current++; close(); setInside(false); setState('out'); setHits([]); setWaiting(false); } had.current = !!play; }, [held, play, close]);
  // Somebody else in the copy started it: this screen is in it too.
  useEffect(() => { if (still || inside || !others || !play || play.d || play.z || away.current === play.go) return; root.current?.scrollIntoView({ block: 'center' }); void enter(); }, [still, inside, others, play, enter]);
  // A new play (Play again, pressed by anyone) needs the world of its own order.
  const go = play?.go ?? 0;
  useEffect(() => { if (state === 'world' && go && go !== built.current && !play?.d) void enter(); }, [go, state, enter, play?.d]);
  useEffect(() => { if (start && words.length) { root.current?.focus({ preventScroll: true }); if (phone && opened && !calmNow()) window.setTimeout(() => void enter(), T.pane); else void enter(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The beat: the next word, the clocks, the end.
  useEffect(() => {
    if (!running) return;
    let last = -1, seen = '', count = 0;
    const t = window.setInterval(() => {
      const p = now.current.play; if (!p) return;
      // Three, two, one: the same on every screen, from the play itself.
      const n = Math.ceil(untilGo(p, now.current.clock()) / COUNT - 0.05); if (n !== count) { if (n < 4) { if (n) sounds.current!.play((['one', 'two', 'three'] as const)[n - 1]); else if (count) sounds.current!.play('go'); } count = n; beat((x) => x + 1); }
      const at = g(), fixed = tidy(now.current.game, p, at, now.current.me, now.current.people);
      if (fixed !== p) commit(fixed); else follow();
      // What the plate says and what there is to answer with can change with the time alone.
      const h = now.current.play && heldBack(now.current.game, now.current.play, at), c = kind.plate && now.current.play && ctxOf(now.current.game, h?.play ?? now.current.play, at, now.current.me, now.current.people, calm), says = c ? (h ? 'held' : '') + kind.plate!(c) + JSON.stringify(kind.panel?.(c) ?? '') + (kind.card ? JSON.stringify(planNow(now.current.game, now.current.play, at, true)) : '') : '';
      const shownPlay = h?.play ?? now.current.play, thisMoment = shownPlay && momentOf(now.current.game, shownPlay, at), other = shownPlay && (mateNow(now.current.game, shownPlay, thisMoment, now.current.people, now.current.me) ?? rivalNow(now.current.game, shownPlay, thisMoment, at, now.current.people)), all = says + (other ? other.mood + other.says + other.built : '');
      if (all !== seen) { seen = all; beat((n) => n + 1); }
      const left = timeLeft(now.current.game, at);
      if (left !== null && Math.ceil(left) !== last) { last = Math.ceil(left); beat((n) => n + 1); if (last <= 5 && last > 0 && !p.d) sounds.current!.play('tick'); }
    }, 100);
    return () => window.clearInterval(t);
  }, [running, commit, follow, kind.plate, calm]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nothing is drawn while nobody can see it. Alone, the game waits; with others it goes on for them.
  useLayoutEffect(() => { const e = over && state === 'world' && game.game === 'noughts' ? ended.current : null; setEnds((was) => (!e ? null : was?.w === e.offsetWidth && was.h === e.offsetHeight ? was : { w: e.offsetWidth, h: e.offsetHeight })); }, [over, state, game.game, shape]);
  useEffect(() => {
    const e = root.current; if (!e) return;
    const see = () => {
      const on = now.current.onScreen && !document.hidden, p = now.current.play;
      sounds.current?.away(!on);
      engine.current?.run(on && !!p && !p.z && state === 'world' && !over);
      // The game is over: its last picture is drawn whole, behind the result.
      if (over && state === 'world') engine.current?.resize(room.current);
      if (!on && inside && state !== 'loading' && p && !p.z && !p.d && !now.current.others) commit(pausePlay(p, now.current.clock()));
    };
    see();
    const watch = new IntersectionObserver((x) => { now.current.onScreen = x[x.length - 1].isIntersecting; see(); });
    watch.observe(e); document.addEventListener('visibilitychange', see);
    return () => { watch.disconnect(); document.removeEventListener('visibilitychange', see); };
  }, [state, inside, running, over, commit]);
  // Left: the graphics are given back, and the game waits where it is.
  useEffect(() => () => {
    const p = now.current.play;
    if (p && !p.d && !p.z && !now.current.others && shown.current) now.current.onPlay?.(pausePlay(p, now.current.clock()));
    entering.current++; engine.current?.dispose(); engine.current = null; world.current = null; shown.current = null; sounds.current?.close(); voice.current?.close(); voice.current = null; feel.current?.close(); window.clearTimeout(landing.current?.timer); landing.current = null; window.clearTimeout(flashing.current);
  }, []);
  // The result, once for each play that ends here.
  useEffect(() => {
    if (!over || !play || !inside || told.current === play.go) return;
    told.current = play.go; if (stars && ending?.stars !== null && !kind.talk) feelIt.current('done'); sounds.current!.play(ending?.stars === null || kind.talk ? 'end' : stars === 3 ? 'end3' : stars ? 'end1' : 'end0'); if (ending?.stars !== null && !kind.talk) { if (!calmNow()) for (let k = 0; k < stars; k++) window.setTimeout(() => { if (now.current.play?.d) sounds.current!.star(k * 2); }, STAMPS[k]); if (stars && versus?.won !== 'computer') feel.current!.party(look === 'adult' ? ['#f0c27c', '#d98f63', '#8fb8a8', '#f8f5ef', '#7f9bbf'] : ['#ffd23e', '#ff6b6b', '#36b37e', '#3b9fec', '#ff9f43', '#ffffff'], stars === 3 ? 84 : 28); } { const r = resultOf(game, play); onDone?.(r); setSaid(versus ? `${stop(versus.title)} ${bothSaid(versus, !!kind.card, mated?.mate.name)} ${helping ? `${mate!.name}: ` : ''}${r.right} of ${r.total} right.` : kind.card && ending ? `${stop(ending.title)}${ending.line ? ' ' + stop(ending.line) : ''}` : ['Finished.', ending && stop(ending.title), kind.talk ? stop(many(r.right, kind.noun)) : `${r.right} of ${r.total} right.`].filter(Boolean).join(' ')); } /* Under the final scores it waits: `stay` brings the keyboard here when they go. */ if (!finals) root.current?.querySelector<HTMLElement>('.mini-card .mini-go')?.focus({ preventScroll: true });
  }, [over, play, inside]); // eslint-disable-line react-hooks/exhaustive-deps

  // Music: quiet, only on this device's own game, or on the teacher's screen when several play. Not in the games that are listened to.
  const [music, setMusic] = useState(musicWanted), tuned = kind.listen !== true && game.game !== 'drums' && (!others || !!people.find((p) => p.id === me)?.teacher), last3 = !!play && answeredCount(play) >= total - 3;
  const tune = music && loud && tuned && inside && !!play && !over && !finals && (state === 'world' || state === 'plain') ? (play.z ? 'pause' : 'play') : 'off', run = play ? streakOf(play) : 0;
  useEffect(() => { const m = sounds.current?.music; m?.set(tune); m?.layer(run >= 2, last3 && total > 4); }, [tune, run >= 2, last3, total]); // eslint-disable-line react-hooks/exhaustive-deps

  const covering = !!finals, waits = useRef(false), lent = useRef(false);
  useEffect(() => { if (!covering && lent.current) { lent.current = false; setWhole(false); } }, [covering, setWhole]);
  useEffect(() => {
    const p = now.current.play; if (!p || p.d) return;
    if (covering && inside && !p.z) { waits.current = true; asking.current++; voice.current?.stop(); commit(pausePlay(p, now.current.clock())); }
    if (!covering && waits.current) { waits.current = false; commit(goOn(p, now.current.clock())); root.current?.focus({ preventScroll: true }); }
  }, [covering, inside, commit]);

  // A button in the picture goes when its word is over. The keyboard stays in the game.
  const within = useRef(false);
  const stay = useRef(() => { /* Nothing to keep yet. */ });
  stay.current = () => { if (within.current && inside && (!document.activeElement || document.activeElement === document.body)) ((over && root.current?.querySelector<HTMLElement>('.mini-card .mini-go')) || root.current)?.focus({ preventScroll: true }); };
  useEffect(() => { stay.current(); });
  const pause = () => { asking.current++; voice.current?.stop(); const p = now.current.play; if (p && !p.d) commit(p.z ? goOn(p, now.current.clock()) : pausePlay(p, now.current.clock())); };
  // On a phone: opened from its picture on the page, and left by going back to it. Somebody who left a game that others go on with stays out of it.
  const away = useRef<number | null>(null), leaving = useRef(false), grown = useGrowing(root, outer, full);
  const open = () => { away.current = null; grown.from(root.current?.getBoundingClientRect() ?? null); setWhole(true); wholeScreen(); };
  const leave = async () => {
    if (leaving.current) return; leaving.current = true;
    const p = now.current.play;
    if (!over) {
      asking.current++; voice.current?.stop(); away.current = p?.go ?? null;
      if (p && !p.d && !p.z && shown.current && !others) commit(pausePlay(p, now.current.clock()));
      entering.current++; close(); setInside(false); setState('out'); setHits([]); setWaiting(false);
    }
    const there = await grown.back(opened?.from); leaving.current = false;
    flushSync(() => { if (opened) opened.leave(); else setWhole(false); }); there?.();
  };
  const wholeScreen = usePhoneGame(root, { on: app, playing: running && !over && !covering, pause, leave: () => void leave() });
  useLayoutEffect(() => { if (phone && opened) { grown.from(opened.grown ? null : opened.from ?? null); setWhole(true); wholeScreen(); arrived(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The best score on this phone, and what may be played next, ready before it is asked for.
  const [best, setBest] = useState<number>();
  useEffect(() => {
    if (!phone || !over || !play || !inside || IN_FILE) return;
    const k = gameKey(game, me); setBest(bestOf(k)); keepBest(k, scoreOf(play, game)); if (next) gameAhead(next.game, next.look);
  }, [phone, over, play?.go, inside]); // eslint-disable-line react-hooks/exhaustive-deps
  const hear = () => { const on = !loud; setLoud(on); sounds.current!.on = on; if (on) { sounds.current!.play('tap'); now.current.reading = false; setReading(false); setFlash(''); if (kind.listen) { voiceNow().warm(); if (inside && kind.listen === true) listen(); } } else { asking.current++; voice.current?.stop(); } };
  const tuneOn = () => { const on = !(music && loud); if (on && !loud) hear(); setMusic(on); wantMusic(on); };
  // Somebody else began the game, and the browser waited for a press here before it would make a sound.
  const wake = () => { if (!waiting) return; setWaiting(false); voice.current?.warm(); if (kind.listen === true) listen(); };
  const read = () => { now.current.reading = true; setReading(true); voice.current?.stop(); listen(); };
  // Letters are typed into a word, or a word is found by its first one: there they choose nothing. In a game that is steered, W A S D steer.
  /** Where two take turns, the other one looks on. */
  const mayPress = () => { const w = act.turn(); return w === null || w === me; };
  const spells = kind.plain === 'letters' || kind.plain === 'order', steers = !!kind.steers || game.game === 'maze', typed = useRef<((k: string) => boolean) | null>(null);
  const all = (what: string) => [...(root.current?.querySelectorAll<HTMLButtonElement>(what) ?? [])];
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // On the whole screen the page lies hidden under the game, so Tab goes round in the game.
    if (e.key === 'Tab' && full) { const b = all('button:not(:disabled), input:not(:disabled)').filter((x) => x.offsetParent), edge = e.shiftKey ? b[0] : b[b.length - 1]; if (b.length && (document.activeElement === edge || (e.shiftKey && document.activeElement === root.current))) { e.preventDefault(); (e.shiftKey ? b[b.length - 1] : b[0]).focus(); } return; }
    const itself = e.target === e.currentTarget, go = e.key === 'Enter' || e.key === ' ';
    if ((!inside || over) && go && itself && !still && state !== 'loading') { e.preventDefault(); begin(); return; }
    if (!inside) return;
    e.stopPropagation();
    if (large && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setLarge(null); return; }
    if (e.key === 'Escape') { if (!over) pause(); return; }
    if (!running || over || notForGame(e) || pressesIt(e) || !mayPress()) return;
    // What stands on a card of its own says which keys press it.
    const mine = /^[1-9a-z]$/i.test(e.key) ? root.current!.querySelector<HTMLElement>(`.mini-quiz [data-key~="${e.key.toLowerCase()}"]`) : null;
    if (mine) { e.preventDefault(); if (!e.repeat && mine.getAttribute('aria-disabled') !== 'true') { keyed(mine); mine.click(); } return; }
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).closest('.mini-quiz')) { e.preventDefault(); return; }
    const w = world.current, choose = (b?: HTMLElement) => { e.preventDefault(); if (b && !(b as HTMLButtonElement).disabled) { keyed(b); b.click(); } }, asks = all('.mini-ask .mini-choices button, .mini-ask .mini-row button');
    const n = choiceOf(e.key, !spells && !steers), way = ARROWS[e.key] ?? (steers ? WASD[e.key.toLowerCase()] : undefined);
    if (n >= 0 && asks[n]) { choose(asks[n]); return; }
    const press = hits.find((h) => h.key === e.key) ?? (n >= 0 ? hits.find((h) => h.key === String(n + 1)) : undefined);
    if (press) { choose(all('.mini-hit').find((b) => b.dataset.point === press.id)); return; }
    if (way) {
      e.preventDefault();
      if (kind.steers && e.repeat) return; // a key that is held down is one track, too
      if (w?.move && !asks.length) { w.move(way); const at = w.where?.(), r = layer.current?.getBoundingClientRect(); if (r) keyed(root.current!.querySelector('.mini-pad'), { moved: true, ...(at && { x: r.left + at.x * r.width, y: r.top + at.y * r.height }) }); return; }
      if (kind.card) { arrows(root.current!, document.activeElement, way); return; }
      stepTo((asks.length ? asks : all('.mini-hit, .mini-plain button')).filter((b) => !b.disabled && b.tabIndex >= 0), document.activeElement, way)?.focus({ preventScroll: true });
      return;
    }
    if (e.key === ' ') { e.preventDefault(); if (!w) choose(all('.mini-plain .mini-listen, .mini-plain .is-one button')[0]); return; }
    // No word is typed and no answer is M: it turns the sound off and on.
    if (e.key.toLowerCase() === 'm' && !spells) { hear(); setSaid(loud ? 'Sound off.' : 'Sound on.'); return; }
    if (!w) {
      // The plain version takes the same keys: a letter of the word, the first letter of a word, or an answer's number.
      if (kind.plain === 'order') { if (typed.current?.(e.key)) e.preventDefault(); return; }
      const plain = all('.mini-plain .mini-choices button, .mini-plain .mini-grid button'), hit = kind.plain === 'letters' ? plain.find((b) => !b.disabled && b.textContent?.toLowerCase() === e.key.toLowerCase()) : plain[n];
      if (hit) choose(hit);
      return;
    }
    if (e.key !== 'Enter' && w.key?.(e.key)) e.preventDefault();
  };

  /** What was pressed last, by hand or with a key: an answer is felt where it was given. */
  /** Nobody has to wait for the count: a press or a key starts the game, and an answer is an answer at once. */
  const hurry = () => { const p = now.current.play; if (p && inside) commit(startNow(p, now.current.clock(), kindOf(now.current.game.game).card ? 0.35 : 0)); };
  const touched = (e: { target: EventTarget }) => {
    const el = (e.target as Element).closest?.<HTMLElement>('.mini-hit, .mini-choices button, .mini-quiz-answers button, .mini-grid button, .mini-ask .mini-go'), r = root.current; if (!el || !r) return;
    pressed.current = { id: el.dataset.point ?? null, el: el.matches('.mini-hit') ? null : el, ...middle(el, r), at: performance.now() };
  };
  // One press is one press. A square chosen in the picture can bring the answers up under the same finger: the click that ends that press,
  // or the second half of a double press, is not an answer. An answer counts when the press began on it.
  const began = useRef<{ el: Element; again: boolean } | null>(null), /** When the answers came up: on a slow phone that is long after the press. */ asksAt = useRef(Infinity), chose = useRef<{ x: number; y: number; at: number } | null>(null);
  const strayed = (e: { target: EventTarget; detail: number }) => { const b = (e.target as Element).closest?.('.mini-ask button'), s = began.current; return !!b && e.detail !== 0 && !!s && (s.again || !b.contains(s.el)); };
  // Pressing and dragging what is in the picture, and swiping or tapping the picture itself.
  const inFrame = (e: PointerEvent) => { const r = layer.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const grip = useRef<{ id: string | null; x: number; y: number; moved: boolean } | null>(null);
  // On tracks and in the maze the picture itself follows the finger: an answer can go while a finger is on it, and the swipe still counts.
  const pad = useRef<HTMLDivElement>(null);
  const down = (id: string | null) => (e: PointerEvent) => { if (e.button) return; grip.current = { id, x: e.clientX, y: e.clientY, moved: false }; try { ((steers && pad.current) || (e.currentTarget as Element)).setPointerCapture(e.pointerId); } catch { /* the finger is up again already */ } };
  const moving = (drag: boolean) => (e: PointerEvent) => {
    const q = grip.current; if (!q || !running || !mayPress()) return;
    const dx = e.clientX - q.x, dy = e.clientY - q.y, far = Math.hypot(dx, dy);
    // On tracks and in the maze a swipe is a swipe wherever it begins, on an answer too.
    if (q.id !== null && (drag || !steers)) { if (!drag || (!q.moved && far < 8)) return; q.moved = true; const p = inFrame(e); world.current?.drag?.(q.id, p.x, p.y, false); return; }
    // In the maze each stretch of a swipe is one move, so a finger can stay down and turn corners. On tracks a swipe is one track, however long it is.
    if (far > 22 && !(kind.steers && q.moved)) { q.moved = true; q.x = e.clientX; q.y = e.clientY; world.current?.move?.(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'); }
  };
  const up = (e: PointerEvent) => {
    const q = grip.current; grip.current = null;
    if (!q || !running || !mayPress()) return;
    const p = inFrame(e);
    if (q.id !== null) { if (!q.moved) { chose.current = { x: e.clientX, y: e.clientY, at: e.timeStamp }; world.current?.press(q.id); } else if (!steers) world.current?.drag?.(q.id, p.x, p.y, true); } else if (!q.moved) world.current?.tap?.(p.x, p.y);
  };

  // What feels a swipe or a tap on the picture. On tracks and in the maze it is the whole picture, not only the part the game is played in: on a phone held upright a finger often comes down above that.
  const touchPad = <div ref={pad} className="mini-pad" role="img" aria-label="The picture" onPointerDown={down(null)} onPointerMove={moving(false)} onPointerUp={up} onPointerCancel={() => { grip.current = null; }} />;
  const at = g(), moment = play ? momentOf(game, play, at) : null, list = play ? wordsOf(game, play) : words, asked = moment ? list[baseOf(moment.i)] : null, ctx: Ctx | null = play && moment ? { game, play, words: list, g: at, me, people, ...(calm ? { still: true } : {}), ...(hold ? { held: hold.said } : {}), ...moment } : null, lives = play && livesLeft(game, play, moment?.i ?? currentWord(game, play)), left = timeLeft(game, at);
  const turn = play && moment && !kind.later ? numberOf(game, play, moment.i) : null; // those that are back are counted by themselves
  const count = play && moment ? kind.later ? Math.min(total, answeredCount(play) + (moment.ended && (markOf(play, moment.i).r || markOf(play, moment.i).x) ? 0 : 1)) : turn!.n : 0, among = turn?.of ?? total, playing = inside && !!play && !over && (state === 'world' || state === 'plain'), waitsFor = playing && play ? Math.ceil(untilGo(play, clock()) / COUNT - 0.05) : 0;
  useEffect(() => { if (playing && asked && !moment?.ended && !kind.plate) setSaid(kind.ask(asked)); }, [playing, moment?.i, go]); // eslint-disable-line react-hooks/exhaustive-deps
  // What is heard waits for the count.
  useEffect(() => { if (playing && asked && !moment?.ended && !kind.plate && kind.listen === true && !waitsFor) { voice.current?.prepare(words.map((w) => SAYS[game.game]?.(w) ?? '')); listen(); } }, [playing, moment?.i, go, waitsFor > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const mark = play && moment ? markOf(play, moment.i) : null;
  // The clue lands: large in the middle at the start, and dropped into its place after that.
  const clue = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (playing && clue.current) feel.current!.clue(clue.current, !!play && untilGo(play, clock()) > 1.6); }, [playing, moment?.i, go]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the plate says and offers, in a game that is listened to.
  const muted = !!kind.listen && !loud && !reading, hearing = kind.listen === true || (kind.listen === 'after' && (!!mark?.n || !!moment?.ended));
  const plate = !asked ? '' : kind.plate ? kind.plate(ctx!) : kind.listen !== true ? kind.ask(asked) : flash || (moment?.ended ? kind.answer(asked) : reading ? 'Find the word you saw.' : muted ? 'This game needs sound.' : waiting ? 'Tap to hear the word.' : kind.ask(asked));
  useEffect(() => { if (playing && kind.plate && plate) setSaid((mark?.r && moment?.ended && game.game !== 'noughts' && !/^Right\.|right/.test(plate) ? 'Right. ' : '') + plate); }, [playing, plate]); // eslint-disable-line react-hooks/exhaustive-deps
  const lateWord = !!asked && !!moment?.ended && !kind.plate && !!closet.look?.w(kind.answer(asked))?.late, reads = lateWord ? kind.answer(asked!) : plate;
  // What was asked, as its teacher dressed it. What would give the answer away waits until it is over.
  const worn = !asked ? undefined : lateWord ? closet.look!.w(reads) : seenNow(askedOf(game.game, asked, plate, closet.look), !!moment?.ended);
  const panel = playing && ctx ? kind.panel?.(ctx) ?? null : null, note = playing && ctx && !panel ? kind.note?.(ctx) ?? '' : '', facts = playing && ctx ? kind.facts?.(ctx) ?? (lives !== null && run > 1 ? [{ text: `${run} in a row` } as NonNullable<ReturnType<NonNullable<typeof kind.facts>>>[number]] : []) : [], signs = facts.some((f) => f.icon);
  useEffect(() => { if (mark?.x && asked && !kind.plate) setSaid(`The answer is ${stop(kind.answer(asked))}`); }, [mark?.x]); // eslint-disable-line react-hooks/exhaustive-deps

  const panelAt = useRef<HTMLDivElement>(null), panelId = panel?.id ?? (note ? 'note' : '');
  useEffect(() => { asksAt.current = Infinity; if (!panel) return; let b = 0; const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => { asksAt.current = performance.now(); }); }); return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); }; }, [panel?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const e = panelAt.current?.firstElementChild as HTMLElement | null; if (!panelId || !e) { setCovered(0); return; }
    const see = () => setCovered(Math.round(e.offsetHeight + 16)); see();
    const watch = new ResizeObserver(see); watch.observe(e); return () => watch.disconnect();
  }, [panelId]);

  const problem = kind.problem?.(game.items);
  if (learner && (problem || !words.length)) return <div className="mini-outer"><p className="mini-none">This game isn’t ready yet. Your teacher is still making it.</p></div>;
  if (problem) return <div className="mini-outer"><p className="mini-none">{problem}</p></div>;
  if (!words.length) return <div className="mini-outer"><p className="mini-none">{kind.plain === 'classic' || typedIn(game.game)[0] !== 'word' ? `No ${typedIn(game.game)[1]} yet. Add some to see the game.` : `No words yet. Add ${miniSection(game.game).toLowerCase()} to see the game.`}</p></div>;
  // These stand in 4 by 3 on a laptop too, and never higher than the window has room for.
  const planned = quiz || plays, put = (b: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h }), tallness = planned && width >= 620 ? Math.min(naturalHeight(width, letters, screen, spare, wants), Math.round(width * 0.75)) : naturalHeight(width, letters, screen, spare, wants);
  const frame: CSSProperties = { left: shape.frame.x, top: shape.frame.y, width: shape.frame.w, height: shape.frame.h };
  // On a tall screen the answers stand under the picture as far as there is room, not over it.
  const answers: CSSProperties = set?.panel ? put(set.panel) : shape.how === 'tall' ? { ...frame, height: Math.max(shape.frame.h, shape.h - shape.frame.y - (flat ? 8 : 60)) } : frame;
  const mated = over ? matesEnd(game, play, people, me) : null, versus = over ? mated ?? seenBy(versusOf(game, play, people), watched(people, me)?.name) : null, foe = playing && play ? rivalNow(game, play, moment, at, people) : null, other = playing && play ? mateNow(game, play, moment, people, me) : null;
  /** Whoever they play against: a strip on a phone held upright, else a card beside the score. */
  const apart = set?.versus ?? spots?.versus, strip = !!apart && apart.w > 160, rival = other ? <MateCard r={other} coins={!!kind.card} strip={strip} still={calmNow()} /> : foe && <RivalCard r={foe} coins={!!kind.card} strip={strip} still={calmNow()} />;
  const result = play && resultOf(game, play), redo = play ? missedWords(game, play).filter((w, i, all) => all.findIndex((x) => x.w === w.w) === i) : [], ending = play && over ? kind.result?.({ game, play, words: list, i: -1, from: 0, g: at, ended: true, me, people }) ?? null : null, stars = ending?.stars === null ? 0 : ending?.stars ?? (result ? starsOf(result) : 0), most = shape.how === 'tall' ? 6 : shape.low ? 2 : 4;
  // On a narrow page the result is as high as what it says: the page grows, and nothing in it is out of sight.
  const grows = over && !!result && state !== 'loading' && !fill && !full && !app && !ends && width > 0 && width < 620;
  const title = game.title.trim() || miniName(game.game), begun = !!play && !play.d && Object.keys(play.a).length > 0;
  const sound = <button type="button" className="mini-pill mini-round" aria-label={loud ? 'Turn sound off' : 'Turn sound on'} title={loud ? 'Turn sound off' : 'Turn sound on'} onClick={hear}><Icon d={loud ? LOUD : MUTE} /></button>;
  const watching = watched(people, me), whose = act.turn(), yours = whose === null || whose === me, turnName = whose === null || (watching && game.game === 'noughts') ? '' : watching ? `${watching.name} is playing` : whose === me ? 'Your turn' : `${people.find((p) => p.id === whose)?.name ?? ''}’s turn`;
  const has = playing && play && moment && !moment.ended && people.length > 1 ? kind.with?.(seedOf(play), moment.i, { ...play, m: play.m && play.m.t >= moment.from ? play.m : undefined }, people.map((p) => p.id)) : undefined;
  const hasIt = !has ? '' : has === me ? 'You have it' : `${people.find((p) => p.id === has)?.name || 'Somebody'} has it`;
  // Who it is about: their place in the class, whose turn it is, or who has it.
  const who = <>{place && !kind.talk && <span className="mini-pill"><b className="mini-said">Your place in the class </b>{place}</span>}{turnName && <span className="mini-pill mini-turn">{turnName}</span>}{hasIt && <span className={'mini-pill pp-has' + (has === me ? ' mini-turn' : '')}>{hasIt}</span>}</>;
  // A clue's picture stands beside its words, or above them where the clue is a column beside the scene.
  const across = !!set && set.clue.w > set.clue.h * 1.4;
  // The two sides of a game for two, with how many games each has won.
  const sides = signs && facts.map((f, i) => <span key={i} className={'mini-pill' + (f.now ? ' mini-turn' : '')}>{f.say && <b className="mini-said">{f.say} </b>}{f.icon === 'coin' ? <Coin /> : f.icon && <Sign what={f.icon} />}{f.text}{f.now && <b className="mini-said">, now playing</b>}</span>);
  const rush = left === null && set && play && moment && !moment.ended ? rushEnds(game, play, moment.i) : null, hurried = rush === null ? 0 : Math.max(0, rush - (at - moment!.from));
  /** The time for the whole game, or for one set where that is hurried. */
  const clockFace = left !== null ? <Clock left={Math.ceil(left * pace)} part={left / game.settings.time} late={left <= 10} /> : rush !== null && <Clock left={Math.ceil(hurried * pace)} part={hurried / rush} late={hurried <= 4} />;
  const guide = <Guide game={game.game}>{kind.touch} {kind.keys}{game.game === 'double' && ' Right: your coins double. Wrong: you keep what you have.'}{kind.listen && ' This game needs sound.'}</Guide>;
  return (
    <MiniCloset.Provider value={closet}><div ref={outer} className={'mini-outer' + (fill ? ' is-fill' : '') + (grows ? ' is-result' : '')} style={fill || !width ? undefined : grows ? { minHeight: tallness } : { height: tallness }}>
      <div ref={root} className={`mini is-${shape.how}${shape.low ? ' is-low' : ''}${!app && shape.w >= 860 && shape.h >= 560 ? ' is-roomy' : ''}${full ? ' is-full' : ''}${playing && play?.z ? ' is-paused' : ''}${playing ? ' is-on' : ''}${kind.card ? ' is-quiz' : ''}${rival ? ' riv-on' : ''}${planned ? ' is-planned' : ''}${steers ? ' is-steered' : ''}${app ? ' is-app' : phone && !inside && !over ? ' is-door' : ''}`} onClick={phone && !full && !inside && !over ? (e) => { if (!(e.target as Element).closest('button, a')) open(); } : undefined} data-play={plays ? game.game : undefined} data-open={('open' in shape && playing && shape.open) || undefined} data-game={game.game} data-look={look} data-keys={byKey || undefined} tabIndex={-1} onPointerUpCapture={wake} onClickCapture={(e) => { if (e.detail && (e.target as Element).closest?.('.mini-grid button')) chose.current = { x: e.clientX, y: e.clientY, at: e.timeStamp }; if (strayed(e)) { e.preventDefault(); e.stopPropagation(); } else touched(e); }} onPointerDownCapture={(e) => { setByKey(false); hurry(); touched(e); const c = chose.current; began.current = { el: e.target as Element, again: !!c && Math.hypot(e.clientX - c.x, e.clientY - c.y) < 56 && (e.timeStamp - c.at < 450 || e.timeStamp - asksAt.current < 350) }; }} onKeyDownCapture={(e) => { if (!notForGame(e) && e.key !== 'Shift') setByKey(true); if (!e.repeat && !['Shift', 'Tab', 'Escape', 'Control', 'Alt', 'Meta'].includes(e.key)) hurry(); }} onKeyDown={key} onFocus={() => { within.current = true; }} onBlur={(e) => { const t = e.target as Element, gone = !e.relatedTarget && (!t.isConnected || t.matches(':disabled, [inert] *')); within.current = gone || e.currentTarget.contains(e.relatedTarget); if (gone) window.setTimeout(() => stay.current()); }} role="group" aria-label={title}
        style={{ ...(planned && !fill && !full && width >= 620 && tallness >= 520 ? { width: Math.round((tallness * 4) / 3), maxWidth: '100%', marginInline: 'auto' } : {}), ...((set ?? spots) ? { '--ctl': `${(set ?? spots)!.ctl}px`, '--u': `${(set ?? spots)!.u}px`, '--small': `${(set ?? spots)!.small}px` } : {}), '--plate': `${shape.plate.h}px`, '--plate-w': `${shape.plate.w}px`, '--text': `${shape.text}px`, '--col': `${shape.col}px`, '--under': `${under}px`, '--pic': `${shape.pic}px`, '--st': `${size.safe.top}px`, '--sl': `${size.safe.left}px`, '--sr': `${size.safe.right}px`, '--sb': `${size.safe.bottom}px` } as CSSProperties}>
        <span ref={safe} className="mini-safe" aria-hidden="true" />
        <div className={'mini-back' + (playing ? ' is-soft' : WORDLESS.has(`${game.game}:${look}`) ? '' : ' is-signs')} aria-hidden="true">{(!playing || state === 'plain') && picture && <img src={picture} alt="" />}</div>
        {(state === 'loading' || state === 'world') && <canvas key={build} data-build={build} ref={canvas} className="mini-canvas" aria-hidden="true" />}
        {scene && <div key={app ? scene : undefined} className={'mini-scene' + (app && Math.abs(cover!.r / (size.w / size.h) - 1) > 0.12 ? ' is-other' + (cover!.r < size.w / size.h ? ' is-beside' : '') : '')} style={app ? { ['--r' as string]: cover!.r } : undefined} aria-hidden="true"><img src={scene} alt="" />{app && <img src={scene} alt="" />}</div>}
        {playing && state === 'world' && steers && touchPad}
        {playing && state === 'world' && <div className="mini-frame" style={{ left: view.x, top: view.y, width: view.w, height: view.h, ...(steers ? { pointerEvents: 'none' } : {}) }}>
          {!steers && touchPad}
          <div ref={layer} className="mini-hits">{running && hits.map((h) => (
            <button key={h.id} type="button" className="mini-hit" disabled={!yours} tabIndex={h.drag && !h.key && hits.some((x) => x.key) ? -1 : undefined /* A word that is only dragged: with the keyboard its number is pressed instead. */} data-point={h.id} data-key={h.key?.trim() || undefined} data-told={h.told} aria-keyshortcuts={!h.key ? undefined : h.key === ' ' ? 'Space' : spells || steers ? h.key : `${h.key} ${'ABCDEFGHI'[Number(h.key) - 1]}`} aria-label={h.label} style={placeOf(h)} onPointerDown={down(h.id)} onPointerMove={moving(!!h.drag)} onPointerUp={up}
              onPointerCancel={() => { const q = grip.current; grip.current = null; if (q?.moved) world.current?.drag?.(h.id, -1, 2, true); }}
              onClick={(e) => { if (e.detail === 0) world.current?.press(h.id); }}>{h.votes?.length ? <span className="mini-votes">{h.votes.map((n, k) => <i key={k}>{n}</i>)}</span> : null}</button>
          ))}</div>
          <JustGone hits={running ? hits : NONE} place={placeOf} />
        </div>}
        <div className="mini-dim" aria-hidden="true" />
        {playing && 'spots' in shape && ctx && <QuizCard ctx={ctx} shape={shape} running={running} plain={state === 'plain'} aloud={!IN_FILE && (!learner || people.length > 1 || people.some((p) => p.teacher))} reply={act.reply} sound={(n) => sounds.current!.play(n)} note={(n) => sounds.current!.star(n - 4)} say={setSaid} onLook={(url, alt) => setLarge({ url, alt })} />}
        {playing && state === 'plain' && !kind.card && play && moment && <div className="mini-frame mini-plain" style={'zones' in shape ? put(placeIn(shape)) : covered && shape.how !== 'tall' ? { ...frame, height: view.h } : frame}><PlainGame game={game} play={play} moment={moment} ctx={ctx!} act={act} ready={running && yours} hurry={rushEnds(game, play, moment.i)} typed={typed} sound={(n) => sounds.current!.play(n)} listen={listen} read={readOut} me={me} people={people} now={g} /></div>}
        {playing && running && state === 'world' && kind.steers && <div className="mini-frame mini-steer" style={{ left: view.x, top: view.y, width: view.w, height: view.h }}>
          {STEERS.map(([to, name, d]) => <button key={to} type="button" className={'mini-pill mini-round is-' + to} aria-label={name} title={name} disabled={!yours} onPointerDown={(e) => { if (e.button) return; e.preventDefault(); world.current?.move?.(to); }} onClick={(e) => { if (e.detail === 0) world.current?.move?.(to); }}><Icon d={d} /></button>)}
        </div>}
        {panel && <div ref={panelAt} className="mini-frame mini-over" style={answers}><MiniAsk key={panel.id} panel={panel} at={`${play?.k}:${play?.go}:${panel.id}`} ready={running && yours} low={shape.frame.h < 330} reply={act.reply} tried={mark?.n ?? 0} /></div>}
        {note && <div ref={panelAt} className="mini-frame mini-over" style={answers}><p className="mini-note">{note}</p></div>}
        {playing && <>
          <div className="mini-tools" style={set || spots ? put((set ?? spots)!.tools) : undefined}>
            <button type="button" className="mini-pill mini-round" aria-label={play?.z ? 'Carry on' : 'Pause'} title={play?.z ? 'Carry on' : 'Pause'} onClick={pause}><Icon d={play?.z ? PLAY : PAUSE} fill /></button>
            {!app && sound}
            {!app && !fill && <button type="button" className="mini-pill mini-round" aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen' : 'Full screen'} onClick={() => setWhole(!full)}><Icon d={full ? SMALL : BIG} /></button>}
          </div>
          {asked && !kind.card && <div ref={clue} style={set ? { ...put(set.clue), '--text': `${clueSize(reads, set.clue.w - (shape.how === 'wide' ? set.u * 6 : 28) - (worn?.pic && across ? shape.pic * 1.6 + 30 : 0), set.clue.h - 14 - (worn?.pic && !across ? shape.pic + 8 : 0), set.most)}px` } as CSSProperties : undefined} className={'mini-plate' + (across ? ' is-across' : '') + (kind.shown && state !== 'plain' ? ' mini-said' : '')} data-long={reads.length > 60 || undefined}>
            {hearing && (muted ? <button type="button" className="mini-hear" aria-label="Turn sound on" title="Turn sound on" onClick={hear}><Icon d={MUTE} /></button>
              : reading && kind.listen === true ? <button type="button" className="mini-hear" aria-label="Show the word again" title="Show the word again" onClick={listen}><Icon d={EYE} /></button>
                : <button type="button" className="mini-hear" aria-label="Listen again" title="Listen again" onClick={listen}><Icon d={LOUD} /></button>)}
            {(isBack(moment!.i) || (!!kind.later && !moment!.ended && mark?.t !== undefined)) && <Returned noun={kind.noun[0]} />}
            {worn ? <Dressed text={reads} d={worn} plain={<span>{withGaps(reads)}</span>} pale={closet.pale} onLook={(url, alt) => setLarge({ url, alt })} /> : <span>{withGaps(plate)}</span>}
            {muted && kind.listen === true && !moment?.ended && <button type="button" className="mini-read" onClick={read}>Read it instead</button>}
          </div>}
          {set && <div className="mini-facts"><div className={'pp-mid' + (rival ? ' has-riv' : '')} style={put(set.mid)}>
              {signs ? sides : <>
              {lives !== null && <Tries one={set?.one} left={lives} all={LIVES} feel={feel.current} still={calmNow()} />}
              <span className="mini-pill pp-asked"><b className="mini-said">{cap(kind.noun[0])} </b>{count} / {among}</span>
              {kind.talk && <span className="mini-pill">{many(mark?.p ?? 0, kind.talk)}</span>}
              {facts.map((f, i) => <span key={i} className="mini-pill pp-asked">{f.text}</span>)}</>}
              {who}
            </div>
            <div className={'pp-right' + (set.two ? ' is-left' : '')} style={put(set.right)}>{clockFace}{!signs && !kind.talk && <Score value={play ? ownScore(game, play, people, me) + (yours ? extra : 0) : 0} feel={feel.current} still={calmNow()} />}{!apart && rival}</div>{apart && rival && <div className="riv-at" style={put(apart)}>{rival}</div>}</div>}
          {kind.talk && set?.panel && running && !moment?.ended && (yours && hits.some((h) => h.id === 'potato') ? <button type="button" className="pp-go" style={put(set.panel)} onClick={() => world.current?.press('potato')}>Pass the potato</button> : <p className="pp-wait" style={put(set.panel)}>{watching ? `${watching.name} is playing` : 'Wait for your turn'}</p>)}
          {spots && <div className="mini-facts"><div className="pp-right" style={put(spots.time)}>{who}{clockFace}{!apart && rival}<PurseBox game={game} play={play} g={at} own={helping} /><b className="mini-said">Question {count} of {among}</b></div>{apart && rival && <div className="riv-at" style={put(apart)}>{rival}</div>}</div>}
          {!planned && left !== null && <div className="mini-time" role="timer" aria-label={`${clockWords(Math.ceil(left * pace))} left`}><i style={{ width: `${(left / game.settings.time) * 100}%` }} /></div>}
          {!planned && <div className="mini-facts">
            {signs ? sides : <>
            {flat && among <= 12 ? <span className="mini-dots" role="img" aria-label={`${cap(kind.noun[0])} ${count} of ${among}`}>{Array.from({ length: among }, (_, i) => <i key={i} className={i + 1 === count ? 'is-now' : i < count ? 'is-done' : ''} />)}</span>
              : <span className={'mini-pill' + (flat ? ' mini-count' : '')}><b className={kind.talk ? undefined : 'mini-said'}>{cap(kind.noun[0])} </b>{count} / {among}</span>}
            {kind.talk ? <span className="mini-pill">{many(mark?.p ?? 0, kind.talk)}</span>
              : <Score value={play ? ownScore(game, play, people, me) + (yours ? extra : 0) : 0} feel={feel.current} still={calmNow()} />}
            {rival}
            {facts.map((f, i) => <span key={i} className="mini-pill mini-more">{f.text}</span>)}</>}
            {lives !== null && !kind.talk && <Tries one={set?.one} left={lives} all={LIVES} feel={feel.current} still={calmNow()} />}
            {who}
          </div>}
        </>}
        <div className="mini-feel" aria-hidden="true" />
        {waitsFor > 0 && waitsFor < 4 && !play?.z && <div className="mini-count3" style={{ left: view.x, top: view.y, width: view.w, height: view.h }} aria-hidden="true"><b key={waitsFor} style={app && view.h < 148 ? { width: view.h - 12, height: view.h - 12, fontSize: (view.h - 12) * 0.62 } : undefined}>{waitsFor}</b></div>}
        {!still && <Finger game={game.game} root={root} on={playing && running && !waitsFor && !moment?.ended} plain={state === 'plain'} />}
        {!inside && !over && <div className="mini-cover is-start">{app && <button type="button" className="mini-leave" aria-label="Leave the game" title="Leave the game" onClick={() => void leave()}><Icon d="M6 6l12 12M18 6L6 18" /></button>}<div className={'mini-card is-title' + (beside ? ' is-beside' : '')}>
          <div ref={nameSign} className="mini-name">
            <h3>{title}</h3>
            <p>{many(words.length, kind.noun)}{timeLeft(game, 0) ? ` · ${clockWords(Math.round(game.settings.time * pace))}` : ''}</p>
          </div>
          <div ref={playFoot} className="mini-foot">
            {!still && <div className="mini-row">{kind.listen && !loud ? <button type="button" className="mini-other" onClick={hear}>Turn sound on</button> : <i className="mini-even" />}<button type="button" className="mini-go" onClick={() => begin()}><Icon d={PLAY} fill />{begun ? 'Carry on' : 'Play'}</button>{sound}</div>}
            <div className="mini-tells">
              {mate ? <p className="mini-how riv-first">{matesSay(game, mate.name)}</p> : rivals && <p className="mini-how riv-first"><RivalFace />{watched(people, me) ? `${watched(people, me)!.name} plays` : 'You play'} against the computer.</p>}
              {guide}
              {kind.listen && !still && !loud && <p className="mini-ears">This game needs sound. Turn your sound on.</p>}
              {thanks && <p className="mini-thanks">Pictures: {thanks}</p>}
            </div>
          </div>
        </div></div>}
        {state === 'loading' && <div className="mini-cover" role="status"><div className="mini-wait">One moment…</div></div>}
        {playing && play?.z && app && <PausedOnPhone how={guide} onCarryOn={() => { wholeScreen(); pause(); }} onAgain={again} onLeave={() => void leave()}><Switch on={loud} name="Sound" set={hear} />{tuned && <Switch on={music && loud} name="Music" set={tuneOn} />}</PausedOnPhone>}
        {playing && play?.z && !app && <div className="mini-cover is-hung"><div className="mini-card is-board" role="dialog" aria-label="Paused">
          <h3>Paused</h3>
          {guide}
          <div className="mini-row"><button type="button" className="mini-go" autoFocus onClick={pause}><Icon d={PLAY} fill />Carry on</button><button type="button" className="mini-other" onClick={again}>Start again</button></div>
          <div className="mini-row mini-switches"><Switch on={loud} name="Sounds" set={hear} />{tuned && <Switch on={music && loud} name="Music" set={tuneOn} />}</div>
        </div></div>}
        {over && result && state !== 'loading' && <div className={'mini-cover is-hung' + (ends ? ' is-beside-board' : '')}><div ref={ended} className="mini-card is-board is-end" role="dialog" aria-label="Your result">
          {kind.talk ? <><h3>{many(result.right, kind.noun)}</h3><p>{many(Object.values(play!.a).reduce((n, m) => n + (m.p ?? 0), 0), kind.talk)} · {clockWords(result.seconds)}</p></> : <>
          {ending?.stars !== null && !helping && <ResultStars n={stars} />}
          {app && !versus && !helping && (!ending || (!!kind.card && result.score > 0)) && <p className={'mini-total' + (String(unitOf(game).show(result.score)).length > 6 ? ' is-long' : '')}><span>{kind.card ? 'Coins' : 'Score'}</span> <b><Rolling value={result.score} start={0} long={900} by={unitOf(game).show} still={calmNow()} /></b></p>}
          <h3>{versus ? versus.title : ending ? ending.title : `${result.right} of ${result.total} right`}</h3>
          {versus && <VersusEnd v={versus} you={watching?.name} mate={mated?.mate.name} coins={!!kind.card} still={calmNow()} />}
          {versus?.line && <p className="riv-kind">{versus.line}</p>}
          <p>{helping && `${mate!.name}: `}{versus ? `${result.right} of ${result.total} right` : ending ? [app && kind.card ? '' : ending.line, `${result.right} of ${result.total} right`].filter(Boolean).join(' · ') : app ? null : <>Score <Rolling value={result.score} start={0} long={700} still={calmNow()} /></>}{versus || ending || !app ? ' · ' : 'Time '}{clockWords(result.seconds)}</p>
          {helping ? null : app && ending?.stars !== null && !IN_FILE && Math.max(result.score, best ?? 0) > 0 ? <p className="mini-bests">{result.score > (best ?? 0) && best !== undefined ? 'Your best score on this phone' : `Best score on this phone: ${unitOf(game).show(Math.max(result.score, best ?? 0))}`}</p> : play.bs !== undefined && ending?.stars !== null && !IN_FILE && result.score > 0 && <p className="mini-bests">{result.score > play.bs ? 'Your best score yet' : `Best score ${play.bs}`}</p>}
          {redo.length > 0 && <div className="mini-again"><h4>Look at these again</h4><ul>{redo.slice(0, most).map((w, i) => <li key={i}><b><Worn text={kind.name(w)} over /></b><span><WornClue it={w} /></span></li>)}</ul>{redo.length > most && <p>and {redo.length - most} more</p>}</div>}
          </>}
          {aside}
          {!still && <div className="mini-row"><button type="button" className="mini-go" onClick={() => begin()}><Icon d={PLAY} fill />Play again</button>{missedToo && redo.length > 0 && !!play && missedAt(game, play).length > 0 && <button type="button" className="mini-other mini-redo" onClick={() => begin(true)}>Play the ones you missed</button>}{app && next && <button type="button" className="mini-other mini-next" onClick={next.go}><span>Next game<small>{next.name}</small></span><Icon d="M9 5l7 7-7 7" /></button>}{full && <button type="button" className="mini-other mini-close" onClick={() => (app ? void leave() : setWhole(false))}>{app ? 'Leave' : 'Close'}</button>}</div>}
        </div></div>}
        {large && playing && <button type="button" className="mini-large" autoFocus aria-label={`${large.alt || 'The picture'}. Close it`} title="Close" onClick={() => setLarge(null)}><img src={large.url} alt="" /></button>}
        <p className="mini-said" role="status" aria-live="polite">{said}</p>
        {foe && <p className="mini-said" role="status" aria-live="polite">{foe.lead > 0 ? 'The computer is in front.' : foe.lead < 0 ? (watching ? `${watching.name} is in front.` : 'You are in front.') : foe.score ? `${watching?.name ?? 'You'} and the computer have the same.` : ''}</p>}
        {finals?.((n) => { if (navigator.userActivation?.hasBeenActive !== false) sounds.current!.play(n); }, { on: full, set: (on) => { lent.current = on; setWhole(on); } })}
      </div>
    </div></MiniCloset.Provider>
  );
}
/** The time that is left, as a ring that runs out and in numbers. */
const Clock = ({ left, part, late }: { left: number; part: number; late: boolean }) => <span className={'mini-pill pp-clock' + (late ? ' is-late' : '')} role="timer" aria-label={`${clockWords(left)} left`}><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" pathLength="100" strokeDasharray={`${part * 100} 100`} /></svg>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>;
/** The coins of Top prize. Those of Double up stand on the table. */
const PurseBox = ({ game, play, g, own }: { game: MiniGame; play: MiniPlay | null; g: number; /** The teacher's own, in a game with one learner. */ own: boolean }) => game.game === 'double' ? null
  : <span className="mini-pill tp-coins"><b className="mini-said">Coins: </b><Coin />{inFull(play ? (own ? teacherClimb : climbOf)(game, heldBack(game, play, g)?.play ?? play).money : 0)}</span>;
/** One of the two switches while the game is paused. */
const Switch = ({ on, name, set }: { on: boolean; name: string; set: () => void }) => <button type="button" role="switch" aria-checked={on} className="mini-switch" onClick={set}><i aria-hidden="true" />{name}</button>;
/** This one was missed before. The same small sign in every game, with no words on it. */
const Returned = ({ noun }: { noun: string }) => <i className="mini-return" role="img" aria-label={`This ${noun} is back.`}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11" /></svg></i>;
const Sign = ({ what }: { what: 'x' | 'o' }) => <svg className={'mini-sign is-' + what} width="18" height="18" viewBox="0 0 24 24" role="img" aria-label={what === 'x' ? 'Crosses' : 'Noughts'}>{what === 'x' ? <path d="M5 5l14 14M19 5L5 19" /> : <circle cx="12" cy="12" r="8" />}</svg>;
const many = (n: number, [one, more]: [string, string]) => `${n} ${n === 1 ? one : more}`;
/** Ends as a sentence, once. */
const stop = (s: string) => (/[.!?…]$/.test(s) ? s : s + '.');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const starsOf = (r: MiniResult) => (!r.right ? 0 : r.full ? 3 : r.right / r.total >= 0.6 ? 2 : 1);
/** The part of the page round the game that scrolls on its own, if there is one: a lesson's task. */
function partOf(e: HTMLElement) {
  for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return null;
}
/** On a phone on its side: how high the lesson's own bar is, which stays at the foot of the screen, over the page. */
function barUnder(e: HTMLElement) {
  const bar = window.innerHeight < 500 ? e.closest('.frame-inner')?.querySelector<HTMLElement>(':scope > .frame-foot') : null;
  return bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
}
/** How high that part is with nothing in the game's place, less its own edges and what stands above the game (a long
 * text above it scrolls away, so then the game has the whole part). 0: it grows with what is in it, so the screen decides. */
function spareIn(e: HTMLElement, part: HTMLElement | null) {
  if (!part) return 0;
  const was = e.style.height, css = getComputedStyle(part);
  e.style.height = e.style.minHeight = '0px';
  const high = part.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
  const above = e.getBoundingClientRect().top - part.getBoundingClientRect().top + part.scrollTop - parseFloat(css.paddingTop);
  e.style.height = was; e.style.minHeight = '';
  const left = above > 0 && high - above >= Math.max(300, high * 0.55) ? high - above : high;
  return high > 240 && high < window.innerHeight ? Math.floor(left) : 0;
}
const NONE: Hit[] = [];
/** From answer to answer in the way the arrow points, and out of the last row to the helps. */
function arrows(root: HTMLElement, on: Element | null, to: Move) {
  const all = [...root.querySelectorAll<HTMLElement>('.mini-quiz-answers button, .mini-quiz-helps button, .mini-quiz-count button')], at = on ? all.indexOf(on as HTMLElement) : -1, group = on?.closest<HTMLElement>('.mini-quiz-answers'), cols = Number(group?.dataset.cols) || 1, step = to === 'left' ? -1 : to === 'right' ? 1 : to === 'up' ? -cols : cols;
  all[at < 0 ? 0 : (at + step + all.length) % all.length]?.focus();
}
const placeOf = (h: Hit) => ({ left: `${h.x * 100}%`, top: `${h.y * 100}%`, width: `${h.w * 100}%`, height: `${h.h * 100}%` });
export default MiniPlayer;
