import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { boardSpecialLabel, plainText, type ActivityConfig, type ActivityItem } from './model';
import { SPECIAL_ICONS, ownWords, roadPaths, shapeOf } from './boardPlan';
import { fitBoard, LEAST_FONT, lookOf, openSquare, pieceOn, placePieces, type Box, type FitRoom, type Measure } from './boardFit';
import { PlayerPiece, type Player } from './players';
import './boardShapes.css';
import './board.css';
import './boardLive.css';

// The board of a board game on screen, for the editor, a preview, the learner and the teacher: the drawing from paper
// (boardPlan.ts, ladders.ts, boardShapes.css) laid out in the room it has (boardFit.ts). The screen adds the
// learners' counters, the square whose turn it is, the landing, and a light tint in Start and Finish.

const px = (b: Box): CSSProperties => ({ left: b.x, top: b.y, width: b.w, height: b.h });
const vars = (v: Record<string, string | number>) => v as CSSProperties;
/** What a square says: the teacher's words, or what a special square does. */
export const squareWords = (item: ActivityItem) => boardSpecialLabel(item) || item.title || plainText(item.content);
/** The drawing of a special square (go back, miss a turn, roll again), as on paper. */
export const SquareIcon = ({ special, style }: { special?: string; style?: CSSProperties }) => special && SPECIAL_ICONS[special] ? <span className="ca-sq-icon" aria-hidden="true" style={style} dangerouslySetInnerHTML={{ __html: SPECIAL_ICONS[special] }} /> : null;

/** Widths as the browser draws them, in the fonts of this board. */
function measureIn(host: HTMLElement | null): Measure {
  const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d'), known = new Map<string, number>();
  const look = host ? getComputedStyle(host) : null, face = (name: string, or: string) => look?.getPropertyValue(name).trim() || or;
  const fonts = { words: `500 14px ${face('--serif', 'Fraunces, serif')}`, label: `800 14px ${face('--sans', 'Karla, sans-serif')}` };
  return (text, font) => {
    const key = font + text; let w = known.get(key);
    if (w === undefined) { if (pen) pen.font = fonts[font]; w = pen ? pen.measureText(text).width / 14 : text.length * 0.55; known.set(key, w); }
    return w;
  };
}

export function BoardDrawing({ c, people, positions, colours, activeId, landedAt = -1, openAt = -1, words, picture }: {
  c: ActivityConfig; people: Player[]; positions: Record<string, number>; colours: Record<string, number>; activeId?: string;
  /** The square a counter has just landed on. */ landedAt?: number;
  /** The square whose turn it is: it opens large when the board shows numbers. */ openAt?: number;
  words: (item: ActivityItem, text: string) => ReactNode; picture: (item: ActivityItem) => ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<FitRoom>({ w: 760, h: 420 });
  const [fonts, setFonts] = useState(0);
  const shape = shapeOf(c.settings.boardStyle), centre = c.settings.boardCentre?.trim() ?? '';
  const key = shape + centre + c.items.map(i => `${i.special ?? ''}${i.move ?? ''}:${squareWords(i)}:${i.picture?.src ? 1 : 0}`).join('|');
  const [tight, setTight] = useState({ key: '', most: 20 });
  const seen = `${key}:${room.w}:${room.h}:${fonts}`, most = tight.key === seen ? tight.most : 20;

  useLayoutEffect(() => {
    const host = stage.current?.parentElement; if (!host) return;
    // On a phone the whole board fits between the top bar and the strip with the die, above Previous, Next and the live bar.
    // The keyboard makes some windows lower: the board keeps the height it had.
    let tallest = 0, wide = 0;
    const look = () => {
      if (wide !== window.innerWidth) { wide = window.innerWidth; tallest = 0; }
      tallest = Math.max(tallest, window.innerHeight);
      const phone = window.innerWidth < 760, w = Math.max(200, host.clientWidth - 4), h = phone ? Math.max(300, Math.min(640, tallest - 246)) : Math.max(160, host.clientHeight - 4);
      setRoom(r => (r.w === w && r.h === h && !!r.phone === phone ? r : { w, h, phone }));
    };
    look();
    const ro = new ResizeObserver(look); ro.observe(host);
    window.addEventListener('resize', look);
    let on = true; void document.fonts?.ready.then(() => { if (on) setFonts(n => n + 1); });
    return () => { on = false; ro.disconnect(); window.removeEventListener('resize', look); };
  }, []);

  const measure = useMemo(() => measureIn(stage.current), [fonts, room]); // eslint-disable-line react-hooks/exhaustive-deps
  const fit = useMemo(() => fitBoard(c.items, shape, centre, squareWords, room, measure, most), [seen, most, measure]); // eslint-disable-line react-hooks/exhaustive-deps

  // Words with marks, or a font drawn a little wider, can take more room than was measured: then one size smaller.
  useLayoutEffect(() => {
    if (!fit.full || !stage.current) return;
    const over = [...stage.current.querySelectorAll<HTMLElement>('.ca-board .ca-sq-text:not(.sf-text)')].some(el => el.clientHeight > 0 && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1));
    if (over) setTight({ key: seen, most: fit.font > LEAST_FONT ? fit.font - 0.5 : 0 });
  });

  // Who stands where. The one playing is last, so in front.
  const at = (id: string) => Math.min(fit.squares.length - 1, positions[id] ?? 0), standing = new Map<number, string[]>();
  for (const p of people) standing.set(at(p.id), [...(standing.get(at(p.id)) ?? []), p.id]);
  for (const list of standing.values()) list.sort((a, b) => Number(a === activeId) - Number(b === activeId));
  const place = (n: number, id: string) => { const list = standing.get(n)!, sq = fit.squares[n], p = placePieces(sq.slot, list.length, pieceOn(sq.slot, list.length, fit.piece))[list.indexOf(id)]; return { x: sq.x + p.x, y: sq.y + p.y, k: list.indexOf(id) }; };
  // The open square, over a board of numbers.
  const item = openAt > 0 && !fit.full ? c.items[openAt] : undefined, opened = item && item.special !== 'start' && item.special !== 'finish' ? item : undefined;
  const others = opened ? people.filter(p => at(p.id) !== openAt).map(p => { const s = place(at(p.id), p.id); return { x: s.x - fit.piece / 2, y: s.y - fit.piece / 2, w: fit.piece, h: fit.piece }; }) : [];
  const open = opened ? openSquare(fit, openAt, lookOf(opened, squareWords(opened)), others, measure) : null;
  // A number or drawing half under the open square would be read wrongly, so it is left out.
  const hidden = (n: number) => { const sq = fit.squares[n]; const over = (b?: { x: number; y: number }, w = fit.numberFont * 1.4, h: number = fit.numberFont) => !!open && !!b && sq.x + b.x < open.x + open.w + 3 && sq.x + b.x + w > open.x - 3 && sq.y + b.y < open.y + open.h + 3 && sq.y + b.y + h > open.y - 3;
    return over(sq.number) || over(sq.icon, sq.icon?.w, sq.icon?.h); };

  const turnAt = activeId !== undefined && people.some(p => p.id === activeId) ? at(activeId) : -1;
  const ladders = fit.ladders, svg = (cls: string, inside: string, H: number) => <svg className={cls} viewBox={`0 0 178 ${H.toFixed(2)}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: inside }} />;
  return <div className="ca-board-stage" ref={stage} data-words={fit.full ? 'full' : 'short'} style={vars({ width: `${fit.W}px`, height: `${fit.H}px`, '--sqf': `${fit.font}px`, '--road': `${fit.road}px` })}>
    <div className={`ca-board ca-board-${shape}${ladders ? ' pa-ladders' : ''}`}>
      {ladders && svg('pa-lad-grid', ladders.grid, ladders.H)}
      {fit.path && <svg className="pa-ct-lines" viewBox={`0 0 ${fit.path.W} ${fit.path.H.toFixed(2)}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: roadPaths(fit.path.d) }} />}
      {fit.roads.map((r, n) => <i key={n} className={`pa-road ${r.way}`} aria-hidden="true" style={px(r)} />)}
      {centre && fit.centre && <div className="ca-board-centre" style={{ ...px(fit.centre), fontSize: fit.centre.font }}><span>{centre}</span></div>}
      {c.items.map((it, n) => {
        const sq = fit.squares[n], end = it.special === 'start' || it.special === 'finish', text = squareWords(it);
        const cls = `ca-sq pa-sq ${it.special ? `special ${it.special}` : ''}${end ? ` sf-sq sf-${it.special}` : ''}${sq.shape}${standing.has(n) ? ' held' : ''}${n === turnAt ? ' turn' : ''}${n === landedAt ? ' landed' : ''}${hidden(n) ? ' under' : ''}`;
        if (end) {
          const r = sq.round!, own = ownWords(it);
          return <div key={it.id} data-sq={n} className={cls} style={px(sq)} title={own || undefined}>
            <span className="pa-ring ca-sq-text sf-text" style={vars({ '--d': `${r.d}px`, '--up': `${r.up}px`, left: `${r.x}px`, top: `${r.y}px` })}><b className="sf-word" style={{ fontSize: r.font }}>{it.special === 'start' ? 'Start' : 'Finish'}</b>{own && <small className={r.small ? 'sf-small' : 'sr-only'}>{own}</small>}</span>
          </div>;
        }
        return <div key={it.id} data-sq={n} className={cls} style={px(sq)} title={!fit.full ? text || undefined : undefined}>
          <span className="ca-sq-n" style={{ left: sq.number?.x, top: sq.number?.y, fontSize: fit.numberFont }}>{n + 1}</span>
          {sq.spot && <i className="pa-counter-slot" aria-hidden="true" style={{ left: sq.slot.x + sq.slot.w - fit.piece + 3, top: sq.slot.y + 3, width: fit.piece - 6, height: fit.piece - 6 }} />}
          {sq.icon && <SquareIcon special={it.special} style={px(sq.icon)} />}
          {fit.full && sq.words
            ? <div className={`ca-sq-words${sq.middle ? ' middle' : ''}`} style={px(sq.words)}>{!it.special && picture(it)}<span className="ca-sq-text">{it.special ? text : words(it, text)}</span></div>
            : <span className="sr-only">{text}</span>}
        </div>;
      })}
      {ladders && svg('pa-lad-art', ladders.art, ladders.H)}
    </div>
    {open && opened && <div className={`ca-sq-open ${opened.special ?? ''}`} key={openAt} aria-hidden="true" style={px(open)}>
      <span className="ca-sq-n">{openAt + 1}</span>
      <div className="ca-sq-words">{opened.special ? <SquareIcon special={opened.special} /> : picture(opened)}<span className="ca-sq-text" style={{ fontSize: open.font }}>{opened.special ? squareWords(opened) : words(opened, squareWords(opened))}</span></div>
    </div>}
    <div className="bp-pawns" aria-hidden="true">
      {people.map(p => {
        const n = at(p.id), now = p.id === activeId, large = !!open && n === openAt, list = standing.get(n)!, k = list.indexOf(p.id);
        const spot = large ? (() => { const s = placePieces({ x: open!.x + 48, y: open!.y + 6, w: open!.w - 56, h: 32, from: 'right' }, list.length, 32)[k]; return { ...s, k }; })() : place(n, p.id);
        return <span key={p.id} className="bp-at" style={{ left: spot.x, top: spot.y, zIndex: large ? 60 + k : 3 + k + (now ? 20 : 0) }}>
          <span key={n} className="bp-hop"><PlayerPiece player={p} colour={colours[p.id]} size={Math.round(large ? 32 : pieceOn(fit.squares[n].slot, list.length, fit.piece))} token now={now} label={`${p.name}: square ${n + 1}`} /></span>
        </span>;
      })}
    </div>
  </div>;
}
