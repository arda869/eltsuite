import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import '../src/communicative/activities.css';
import '../src/communicative/pieces.css';
import '../src/communicative/players.css';
import { ActivityStage } from '../src/communicative/ActivityStage';
import { initialActivity } from '../src/communicative/state';
import type { ActivityConfig, ActivityItem } from '../src/communicative/model';

// One board game in a frame of any size, for test/communicative-board-screen.mjs: any shape, length and words, with
// counters where the check wants them, and what is wrong with how it is drawn.

export const SHORT = ['won a competition', 'ridden a motorbike', 'planted a tree', 'been to a wedding abroad', 'written a poem', 'run for a bus', 'repaired something yourself', 'eaten something blue', 'found money', 'grown vegetables'];
export const LONG = ['Have you ever missed a flight or a train?', 'Talk about the best meal you’ve ever eaten.', 'What have you done today?', 'Say three things you’ve never tried.', 'Who have you known the longest?', 'Talk about a film you’ve seen twice.', 'What’s the furthest you’ve ever walked?', 'Talk about a place you’ve always wanted to see.', 'Have you ever won a prize?', 'How long have you studied English?'];
export type Case = { style: string; count: number; long?: boolean; w: number; h: number; pieces?: number; at?: number; centre?: string; words?: string[]; kind?: 'board' | 'counters'; cols?: number };
const NAMES = ['Mia Lopez', 'Leo Brandt', 'Ada Kaya', 'Noor Aziz', 'Yuki Sato', 'Ben Carter', 'Eva Novak', 'Omar Haddad'];

export function boardOf({ style, count, long, centre, words, kind = 'board', cols = 4 }: Case): ActivityConfig {
  const from = words ?? (long ? LONG : SHORT);
  const items = Array.from({ length: count }, (_, n): ActivityItem => {
    const special = n === 0 ? 'start' : n === count - 1 ? 'finish' : kind === 'counters' ? undefined : n % 17 === 6 ? 'miss' : n % 17 === 11 ? 'again' : n % 17 === 15 ? 'back' : undefined;
    return { id: 'h' + n, title: special ? '' : from[n % from.length], special, move: special === 'back' ? 2 : undefined, content: special ? [] : [{ type: 'paragraph', content: [{ type: 'text', text: from[n % from.length] }] }] } as unknown as ActivityItem;
  });
  return { id: 'harness', kind, instruction: '', items, settings: { counterCols: cols, counterLinks: 'touching', mode: 'class', boardStyle: style, ...(centre ? { boardCentre: centre } : {}) } } as ActivityConfig;
}

let root: Root | null = null, frame: HTMLElement | null = null;
export async function show(test: Case) {
  if (!frame) { document.body.innerHTML = ''; frame = document.createElement('div'); document.body.append(frame); root = createRoot(frame); }
  frame.style.cssText = `position:fixed;left:0;top:0;overflow:auto;background:var(--paper);width:${test.w}px;height:${test.h}px`;
  const c = boardOf(test), n = test.pieces ?? 2, people = NAMES.slice(0, n).map((name, k) => ({ id: 'p' + k, name }));
  // Everyone on one square, with the first player's turn just played.
  const s = { ...initialActivity(c, people), phase: 'running' as const, turn: 0, die: 3, lastRollSeq: 1, positions: Object.fromEntries(people.map(p => [p.id, test.at ?? 1])) };
  flushSync(() => root!.render(<div className="harness" style={{ display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box' }}><ActivityStage key={JSON.stringify(test)} config={c} state={s as never} selfId="p0" teacher={false} send={() => {}} fit /></div>));
  await document.fonts.ready;
  await new Promise(r => setTimeout(r, 60));
  for (let k = 0; k < 4; k++) await new Promise(r => requestAnimationFrame(r));
  return faults();
}

type R = { left: number; right: number; top: number; bottom: number };
const inkOf = (el: Element): R[] => {
  const out: R[] = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) if (t.textContent?.trim() && !t.parentElement!.closest('.sr-only')) { const range = document.createRange(); range.selectNodeContents(t); for (const r of range.getClientRects()) if (r.width) { const cut = r.height * 0.14; out.push({ left: r.left, right: r.right, top: r.top + cut, bottom: r.bottom - cut }); } }
  return out;
};
const meet = (a: R, b: R, by = 1) => a.left < b.right - by && a.right > b.left + by && a.top < b.bottom - by && a.bottom > b.top + by;
/** What is wrong with the board on the page now: words cut or over something, counters over anything that is read, a board larger than its frame. */
export function faults(root: ParentNode = document) {
  const out: string[] = [], stage = root.querySelector<HTMLElement>('.ca-board-stage'), room = stage?.parentElement;
  if (!stage || !room) return { out: ['no board'], words: '', font: 0, open: false, piece: 0 };
  const full = stage.dataset.words === 'full', font = parseFloat(getComputedStyle(stage).getPropertyValue('--sqf')), box = stage.getBoundingClientRect(), all = room.getBoundingClientRect();
  if (box.left < all.left - 1 || box.right > all.right + 1 || (window.innerWidth >= 760 && (box.top < all.top - 1 || box.bottom > all.bottom + 1))) out.push('the board is larger than its frame');
  if (box.right > window.innerWidth + 1) out.push('the board is wider than the screen');
  if (full && font < 12) out.push(`the words are ${font}px`);
  const open = stage.querySelector<HTMLElement>('.ca-sq-open'), over = open?.getBoundingClientRect();
  const art = [...stage.querySelectorAll<SVGGeometryElement>('.pa-lad-art :is(.sn-body, .sn-head, .lad-rail, .lad-rung)')].map(el => ({ el, r: el.getBoundingClientRect(), m: el.getScreenCTM()!.inverse() }));
  const drawn = (x: number, y: number) => art.some(({ el, r, m }) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && el.isPointInFill(new DOMPoint(x, y).matrixTransform(m)));
  const read: { r: R; what: string; open: boolean }[] = [];
  for (const sq of stage.querySelectorAll<HTMLElement>('[data-sq]')) {
    const q = sq.getBoundingClientRect(), n = Number(sq.dataset.sq) + 1, text = sq.querySelector<HTMLElement>('.ca-sq-text'), round = sq.classList.contains('sf-sq');
    const num = sq.querySelector<HTMLElement>('.ca-sq-n'), icon = sq.querySelector('.ca-sq-icon svg')?.getBoundingClientRect(), pic = sq.querySelector('.ca-pic')?.getBoundingClientRect(), hide = sq.classList.contains('under');
    const ink = text ? inkOf(text) : [], number = num ? inkOf(num) : [];
    if (text && !round && (text.scrollHeight > text.clientHeight + 1 || text.scrollWidth > text.clientWidth + 1)) out.push(`the words on square ${n} are cut`);
    for (const r of [...ink, ...number]) {
      if (!round && (r.left < q.left - 0.5 || r.right > q.right + 0.5 || r.top < q.top - 0.5 || r.bottom > q.bottom + 0.5)) out.push(`something written on square ${n} goes over its edge`);
      if (!hide) for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) if (drawn(r.left + ((r.right - r.left) * i) / 8, r.top + ((r.bottom - r.top) * j) / 4)) { out.push(`a snake or a ladder is on what is written on square ${n}`); i = j = 9; }
    }
    for (const w of ink) { if (number.some(m => meet(w, m))) out.push(`the words on square ${n} are over its number`); if (icon && meet(w, icon)) out.push(`the words on square ${n} are over its drawing`); if (pic && meet(w, pic, 3)) out.push(`the words on square ${n} are over its picture`); }
    if (icon && number.some(m => meet(m, icon))) out.push(`the drawing on square ${n} is over its number`);
    if (hide) continue;
    for (const r of [...ink, ...number]) read.push({ r, what: `what is written on square ${n}`, open: false });
    if (icon) read.push({ r: icon, what: `the drawing on square ${n}`, open: false });
  }
  if (open) {
    const text = open.querySelector<HTMLElement>('.ca-sq-text')!;
    if (parseFloat(getComputedStyle(text).fontSize) < 12) out.push('the open square is too small to read');
    if (text.scrollHeight > text.clientHeight + 1 || text.scrollWidth > text.clientWidth + 1) out.push('the words on the open square are cut');
    if (over!.left < box.left - 1 || over!.right > box.right + 1 || over!.top < box.top - 1 || over!.bottom > box.bottom + 1) out.push('the open square goes over the edge of the board');
    for (const r of [...inkOf(text), ...inkOf(open.querySelector('.ca-sq-n')!)]) read.push({ r, what: 'the open square’s words', open: true });
  }
  const covered = (x: number, y: number) => over && x > over.left && x < over.right && y > over.top && y < over.bottom;
  let piece = 0;
  for (const el of stage.querySelectorAll('.bp-pawns .bp-at')) {
    const p = el.querySelector('.plp')!.getBoundingClientRect(), cx = p.left + p.width / 2, cy = p.top + p.height / 2, rad = p.width / 2 - 1, large = Number((el as HTMLElement).style.zIndex) >= 60;
    piece = p.width;
    if (Math.abs(p.width - p.height) > 1) out.push('a counter is not round');
    if (cx < box.left - 4 || cx > box.right + 4 || cy < box.top - 4 || cy > box.bottom + 4) out.push('a counter is off the board');
    if (!large && covered(cx, cy)) continue; // under the open square
    for (const { r, what, open: onOpen } of read) { if (onOpen !== large) continue; const dx = Math.max(r.left - cx, 0, cx - r.right), dy = Math.max(r.top - cy, 0, cy - r.bottom); if (Math.hypot(dx, dy) < rad) { out.push(`a counter is on ${what}`); break; } }
    if (!large) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; if (drawn(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad) || (k < 12 && drawn(cx + Math.cos(a * 2) * rad * 0.5, cy + Math.sin(a * 2) * rad * 0.5))) { out.push('a counter is on a snake or a ladder'); break; } }
  }
  return { out: [...new Set(out)], words: stage.dataset.words ?? '', font, open: !!open, piece: Math.round(piece) };
}
