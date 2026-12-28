import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useImageSrc } from '../lib/imageSrc';
import type { MiniLook } from '../minigames/model';
import { Sounds, type Sound } from '../minigames/sound';
import { MINI_WHOLE } from '../minigames/together';
import '../minigames/minigames.css';
import '../minigames/simple.css';
import type { Engine } from '../minigames/three/open';
import type { Face } from './fish3d/cards';
import { handPlaces, tableLayout, type Box } from './fish3d/layout';
import type { SeatView, TableView, TableWorld } from './fish3d/table';
import { cutOut, fishArt } from './fishPictures';
import type { ActivityItem } from './model';
import { PlayerPiece } from './players';
import { FishPicture } from './FishCard';
import './fishTable.css';

// The 3D card table on the page (fish3d/): the canvas, and what is read and pressed over it. Everything that can be
// pressed is a real button lying over its card or player, so a keyboard, a screen reader and a finger all work the
// same way. It looks and feels like the minigames: the same boards, buttons and sounds, in the same places.

export type TableSeat = Omit<SeatView, 'face'> & { person?: { id: string; name: string }; colourNo?: number; press?: () => void; label: string };
export type TableCard = { item: ActivityItem; label: string; fresh?: boolean; press?: () => void };
/** One of a few cards to choose from on the ask card. */
export type TableChoice = { item: ActivityItem; have?: boolean; on?: boolean; press?: () => void };
type Props = {
  look: MiniLook; classId: string; accent: string; words: boolean; items: readonly ActivityItem[];
  round: number; dealt: boolean; seats: TableSeat[]; hand: TableCard[] | null; chosen: string; family: ActivityItem[]; winner: string;
  speaker: string | null; mood: TableView['mood'];
  /** Whose turn it is, and the rounds this learner has won. */ turn?: string; won?: number;
  /** What the ask card says: what to do now, or what somebody says (`by`), with its picture and its sound; what else there is to know; and what to choose from. */
  ask: { key: string; by?: string; text: ReactNode; picture?: ReactNode; hear?: ReactNode; note?: string }; choices: { label: string; of: TableChoice[] } | null; acts: ReactNode;
  pause?: { on: boolean; set: (on: boolean) => void }; sound: boolean; setSound: (on: boolean) => void;
  onFail: () => void;
};
const Icon = ({ d, fill }: { d: string; fill?: boolean }) => <svg width="20" height="20" viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={fill ? 0 : 2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const PAUSE = 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z', PLAY = 'M7 4.5v15l12.5-7.5z', LOUD = 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', MUTE = 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5', BIG = 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', SMALL = 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5';
const at = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });
/** A canvas can't read a colour that is a variable of the page. */
const plainColour = (c: string, el: Element | null) => { const v = /^var\((--[\w-]+)\)$/.exec(c); return v ? getComputedStyle(el ?? document.documentElement).getPropertyValue(v[1]).trim() || '#57396a' : c; };
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One picture for the cards, from the teacher's files or ours. */
function Load({ item, classId, paper, onImage }: { item: ActivityItem; classId: string; /** Cut out, for the simple look. */ paper: boolean; onImage: (id: string, image: HTMLImageElement) => void }) {
  const drawn = useImageSrc(classId, fishArt(item)?.src ?? ''), src = paper && drawn ? cutOut(drawn) : drawn;
  useEffect(() => { if (!src) return; let on = true; const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => { if (on) onImage(item.id, i); }; i.src = src; return () => { on = false; }; }, [src, item.id, onImage]);
  return null;
}

export default function FishTable({ hand: held, ...rest }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 }), laid = rest.family.length > 0;
  // A finished family has the front of the table to itself, in the place of the hand.
  const p: Props = { ...rest, hand: held && laid ? [] : held };
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), portraits = useRef<HTMLDivElement>(null), engine = useRef<Engine<TableWorld> | null>(null);
  const [ready, setReady] = useState(false), [places, setPlaces] = useState<Record<string, Box & { fx: number; fy: number }>>({}), [full, setFull] = useState(false);
  const images = useRef(new Map<string, HTMLImageElement>()), faces = useRef(new Map<string, HTMLImageElement>()), now = useRef(p); now.current = p;
  const sounds = useRef<Sounds | null>(null); sounds.current ??= new Sounds(p.sound); sounds.current.on = p.sound;
  useEffect(() => () => sounds.current?.close(), []);

  useLayoutEffect(() => {
    const el = root.current!; const measure = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) setSize((s) => (s.w === w && s.h === h ? s : { w, h })); };
    measure(); const ro = new ResizeObserver(measure); ro.observe(el); return () => ro.disconnect();
  }, []);
  const n = p.hand?.length ?? 0, chosen = p.hand?.findIndex((x) => x.item.id === p.chosen) ?? -1, cards = laid ? p.family.length : p.hand ? Math.max(1, n) : 0;
  const l = useMemo(() => tableLayout(Math.max(size.w, 240), Math.max(size.h, 240), cards), [size, cards]);

  const face = useCallback((id: string): { key: string; face: Face } => {
    const { items, words } = now.current, item = items.find((i) => i.id === id), image = images.current.get(id) ?? null;
    return { key: `${id}|${words}|${!!image}`, face: { main: { image, word: item?.title ?? '' }, set: (item?.match ?? '').trim().toLowerCase(), words } };
  }, []);
  const view = useCallback((): TableView => { const q = now.current; return { round: q.round, fresh: q.dealt, seats: q.seats.map((x) => ({ ...x, colour: plainColour(x.colour, root.current), face: faces.current.get(x.id) ?? null })), hand: q.hand?.map((x) => x.item.id) ?? [], chosen: q.chosen, family: q.family.map((i) => i.id), winner: q.winner, speaker: q.speaker, mood: q.mood }; }, []);
  const room = useRef(l); room.current = l;
  const box = (x: typeof l) => ({ w: x.w, h: x.h, frame: { x: 0, y: 0, w: x.w, h: x.h } });

  const sized = size.w > 0;
  useEffect(() => {
    if (!sized) return; let on = true; setReady(false);
    // The names are painted on boards, so our own letters have to be here first.
    const open3d = p.look !== 'simple', letters = Promise.all(['600 90px Fraunces', '90px "Lilita One"', '700 50px Karla'].map((f) => document.fonts.load(f).catch(() => [])));
    void Promise.all([open3d ? import('./fish3d/open') : import('./paper/table'), letters]).then(([m]) => { const api = { calm: calm(), accent: now.current.accent, sound: (s: Sound) => sounds.current?.play(s), face, placed: (x: typeof places) => setPlaces(x) }, at = box(room.current); return 'openTable' in m ? m.openTable(canvas.current!, p.look as 'young', api, at, () => now.current.onFail()) : m.openPaperTable(canvas.current!, api, at); }).then((e) => {
      if (!on) { e.dispose(); return; }
      engine.current = e; e.world.lay(room.current); e.world.show(view()); e.run(true); setReady(true);
      if (import.meta.env.DEV) Object.assign(window, { fishEngine: e });
    }).catch(() => { if (on) now.current.onFail(); });
    return () => { on = false; engine.current?.dispose(); engine.current = null; };
  }, [p.look, sized, face, view]);
  useEffect(() => { const e = engine.current; if (!e) return; e.world.lay(l); e.resize(box(l)); }, [l]);
  // Everything the picture is told, as one word: it is only told again when something is different.
  const told = JSON.stringify([p.round, p.seats.map((x) => [x.id, x.name, x.note, x.wins, x.cards, x.now, x.asked]), p.hand?.map((x) => x.item.id), p.chosen, p.family.map((i) => i.id), p.speaker, p.mood?.key]);
  useEffect(() => { engine.current?.world.show(view()); }, [told, ready, view]);
  const onImage = useCallback((id: string, i: HTMLImageElement) => { images.current.set(id, i); engine.current?.world.repaint(); }, []);

  // Learners' own pictures, from the piece the rest of the app shows.
  const who = p.seats.map((x) => x.person?.id ?? '').join('|');
  useEffect(() => {
    let on = true;
    portraits.current?.querySelectorAll<HTMLElement>('[data-face]').forEach((el) => {
      const svg = el.querySelector('svg'), img = el.querySelector('img'), id = el.dataset.face!; if (!svg && !img?.src) return;
      const i = new Image(); i.onload = () => { if (on) { faces.current.set(id, i); engine.current?.world.show(view()); } };
      if (svg) { const copy = svg.cloneNode(true) as SVGElement; copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', '160'); copy.setAttribute('height', '160'); i.src = `data:image/svg+xml,${encodeURIComponent(copy.outerHTML)}`; } else { i.crossOrigin = 'anonymous'; i.src = img!.src; }
    });
    return () => { on = false; };
  }, [who, ready, view]);

  const setWhole = (on: boolean) => {
    const r = root.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null; if (!r) return;
    try { if (on) { r.setAttribute('popover', 'manual'); r.showPopover?.(); } else { r.hidePopover?.(); r.removeAttribute('popover'); } } catch { /* it covers the page without it */ }
    setFull(on);
  };
  useEffect(() => { if (!full) return; document.dispatchEvent(new Event(MINI_WHOLE)); return () => { window.setTimeout(() => document.dispatchEvent(new Event(MINI_WHOLE))); }; }, [full]);

  const spots = handPlaces(l, n, chosen), wide = l.how === 'wide', { ask } = l, of = p.choices?.of ?? [], tap = (f?: () => void) => () => { sounds.current?.play('tap'); f?.(); };
  // What is said has its place beside the choices on a wide card, and over them on a phone.
  const pad = wide ? l.u * 3 : 12, extra = (l.how === 'low' ? 0 : (p.ask.picture ? (wide ? l.u * 22 : 92) : 0) + (p.ask.hear ? 56 : 0)), says = of.length ? (wide ? { w: ask.w * 0.33, h: ask.h - l.u * 3 } : { w: ask.w - 2 * pad, h: l.how === 'tall' ? Math.max(36, ask.h * 0.26) : ask.h * 0.36 }) : { w: ask.w - 2 * pad - extra, h: l.how === 'low' ? (ask.h - 24 - (p.ask.hear ? 52 : 0)) * (p.ask.picture ? 0.56 : 1) : ask.h - (wide ? l.u * 3 : 16) };
  const vars = { ['--u']: `${l.u}px`, ['--ctl']: `${Math.round(wide ? Math.max(38, 7.4 * l.u) : 40)}px`, ['--small']: `${wide ? Math.max(15, 3.4 * l.u) : 16}px`, ['--mx']: `${ask.x}px` } as CSSProperties;
  return <div className={`mini gft is-${l.how}${full ? ' is-full' : ''}`} style={vars} data-look={p.look} data-game="goFish" data-ready={ready || undefined} ref={root} tabIndex={-1} onPointerDownCapture={() => sounds.current?.warm()} onKeyDown={(e) => { if (e.key === 'Escape' && full) { e.stopPropagation(); setWhole(false); } }}>
    <div className="mini-back" aria-hidden="true" />
    <canvas key={p.look} ref={canvas} className="mini-canvas" aria-hidden="true" />
    {p.items.map((i) => <Load key={i.id} item={i} classId={p.classId} paper={p.look === 'simple'} onImage={onImage} />)}
    <div className="gft-portraits" ref={portraits} aria-hidden="true">{p.seats.map((x) => x.person && <span key={x.id} data-face={x.id}><PlayerPiece player={x.person} colour={x.colourNo} size={64} /></span>)}</div>
    {ready && <>
      <ul role="list" className="gft-seats" data-keys="" aria-label={p.hand ? 'The other players' : 'Players'}>{p.seats.map((x) => places[x.id] && <li key={x.id} data-seat={x.id} style={at(places[x.id])}>
        {x.press ? <button type="button" className="mini-hit gft-hit" aria-pressed={x.asked} aria-label={x.label} onClick={tap(x.press)} /> : <span className="mini-said">{x.label}</span>}</li>)}</ul>
      <div className="mini-tools">
        {p.pause && <button type="button" className="mini-pill mini-round" aria-label={p.pause.on ? 'Carry on' : 'Pause'} title={p.pause.on ? 'Carry on' : 'Pause'} onClick={() => p.pause!.set(!p.pause!.on)}><Icon d={p.pause.on ? PLAY : PAUSE} fill /></button>}
        <button type="button" className="mini-pill mini-round" aria-label={p.sound ? 'Turn sound off' : 'Turn sound on'} title={p.sound ? 'Turn sound off' : 'Turn sound on'} onClick={() => p.setSound(!p.sound)}><Icon d={p.sound ? LOUD : MUTE} /></button>
        <button type="button" className="mini-pill mini-round" aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen' : 'Full screen'} onClick={() => setWhole(!full)}><Icon d={full ? SMALL : BIG} /></button>
      </div>
      <div className="gft-now" style={at(l.turn)}>{p.turn && <span className="mini-pill mini-turn">{p.turn}</span>}{p.won !== undefined && <span className="mini-pill" role="img" aria-label={`Rounds won: ${p.won}`}><i>★</i>{p.won}</span>}</div>
      <div className={`gft-ask${of.length ? ' has-choices' : ''}`} style={at(ask)}>
        {!of.length && p.ask.picture}
        <Fitted {...says} most={wide ? 7 * l.u : l.how === 'tall' ? 28 : 34} id={`${p.ask.key}|${p.ask.note ?? ''}|${typeof p.ask.text === 'string' ? p.ask.text : ''}`}>{p.ask.by && <small>{p.ask.by}</small>}<p>{p.ask.text}</p>{p.ask.note && <small role="status">{p.ask.note}</small>}</Fitted>
        {!of.length && p.ask.hear}
        {of.length > 0 && <div className="gft-choices" data-keys="" role="group" aria-label={p.choices!.label}>{of.map((c) => <button key={c.item.id} type="button" className={c.on ? 'is-on' : c.have ? 'is-had' : ''} disabled={!c.press} aria-pressed={!!c.on} aria-label={c.have ? `${c.item.title}, you have it` : c.item.title} onClick={tap(c.press)}><FishPicture item={c.item} classId={p.classId} />{p.words && <span>{c.item.title}</span>}{c.have && <i aria-hidden="true">✓</i>}</button>)}</div>}
      </div>
      {p.hand && n > 0 && <ul role="list" className="gft-hand" data-keys="" aria-label="Your cards" data-point-none>{p.hand.map((c, i) => <li key={c.item.id} style={{ left: spots[i].x, top: spots[i].y, width: spots[i].w, height: spots[i].w * 1.4, zIndex: i === chosen ? 2 : 1 }}>
        <button type="button" className="mini-hit gft-hit" aria-pressed={i === chosen} aria-disabled={!c.press || undefined} aria-label={c.label} onClick={tap(c.press)} />
      </li>)}</ul>}
      <div className="gft-acts" style={at(l.acts)}>{p.acts}</div>
    </>}
    {!ready && <div className="mini-cover" role="status"><div className="mini-wait">One moment…</div></div>}
    {p.pause?.on && <div className="mini-cover"><div className="mini-card" role="dialog" aria-label="Paused"><h3>Paused</h3><p>The other players are waiting for you.</p><div className="mini-row"><button type="button" className="mini-go" autoFocus onClick={() => p.pause!.set(false)}><Icon d={PLAY} fill />Carry on</button></div></div></div>}
  </div>;
}
/** Words as large as fit in their place, measured on the page. */
function Fitted({ w, h, most, id, children }: { w: number; h: number; most: number; id: string; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null), [size, setSize] = useState(most);
  useLayoutEffect(() => {
    const e = el.current!; let n = Math.round(most); for (; n > 12; n--) { e.style.fontSize = `${n}px`; if (e.scrollHeight <= h + 1 && e.scrollWidth <= w + 1) break; } setSize(n);
  }, [w, h, most, id]);
  return <div ref={el} className="gft-says" style={{ width: w, fontSize: size }}>{children}</div>;
}
