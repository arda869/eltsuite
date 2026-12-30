import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ActivityColours, ActivityKind, ActivityConfig } from './model';
import { ACTIVITY_LABELS } from './model';
import { WAY_NAME_LEARNER, wayOfSettings } from './way';
import './gameBox.css';
import { Guide, type TableKind } from '../minigames/guide/Guide';
import { TABLE_GAMES } from '../offline/tableGames';
import { PAIR_ART, PAIR_GAME_BOXES } from './pairGameBox';
import type { PairKind } from './pairModel';

// Board 24: before an activity starts it is a game box on a table, with the ELT Suite mark on the lid.
// Teachers start it; learners wait. When it starts, the lid lifts, the pieces come out and the box goes.

type Art = 'board' | 'bingo' | 'dominoes' | 'memory' | 'strips' | 'cards' | 'survey' | 'tags' | 'ranking' | 'opinion' | 'spot' | 'taboo' | 'timer' | 'chart' | 'maze' | 'grid' | 'form' | 'fold' | 'tiles' | 'snap' | 'counters' | 'fish' | 'ships' | 'points' | PairKind;
const KINDS: Record<ActivityKind, { skill: string; colour: string; art: Art }> = {
  board: { skill: 'Speaking', colour: '#b5603f', art: 'board' },
  bingo: { skill: 'Listening', colour: '#3f6f8f', art: 'bingo' },
  dominoes: { skill: 'Matching', colour: '#2f2e2d', art: 'dominoes' },
  memory: { skill: 'Memory', colour: '#6a4f72', art: 'memory' },
  strips: { skill: 'Reading', colour: '#7b6a3a', art: 'strips' },
  cue: { skill: 'Speaking', colour: '#5d7560', art: 'cards' },
  survey: { skill: 'Mingle', colour: '#a97b2d', art: 'survey' },
  findSomeone: { skill: 'Mingle', colour: '#c0563f', art: 'tags' },
  ranking: { skill: 'Discussion', colour: '#2f5f7a', art: 'ranking' },
  opinion: { skill: 'Discussion', colour: '#8a4a5c', art: 'opinion' },
  spot: { skill: 'Speaking', colour: '#3d6b66', art: 'spot' },
  taboo: { skill: 'Vocabulary', colour: '#9a3d3d', art: 'taboo' },
  speaking: { skill: 'Fluency', colour: '#4e5a7a', art: 'timer' },
  guessChart: { skill: 'Speaking', colour: '#7a5a3a', art: 'chart' },
  languageMaze: { skill: 'Reading', colour: '#456b3f', art: 'maze' },
  logicGrid: { skill: 'Reasoning', colour: '#5a4a7a', art: 'grid' },
  formFill: { skill: 'Writing', colour: '#6b5d4f', art: 'form' },
  ...PAIR_GAME_BOXES,
  passWrite: { skill: 'Writing', colour: '#5f6b4a', art: 'fold' },
  tiles: { skill: 'Matching', colour: '#4a5f7a', art: 'tiles' },
  snap: { skill: 'Matching', colour: '#3f7a73', art: 'snap' },
  counters: { skill: 'Speaking', colour: '#7a5a3f', art: 'counters' },
  goFish: { skill: 'Speaking', colour: '#2f6f86', art: 'fish' },
  ships: { skill: 'Speaking', colour: '#2d5f8a', art: 'ships' },
  secretPicture: { skill: 'Listening', colour: '#5a4f8a', art: 'points' },
};
const PALETTE: Record<Exclude<ActivityColours, 'class'>, string> = { coral: '#c9654a', ocean: '#3d6f9f', forest: '#3f7a57', plum: '#7a4f93', sunshine: '#b88420', slate: '#5b6b7a' };
const SHORT: Partial<Record<ActivityKind, string>> = { formFill: 'Real-world form' };

const esc = (s: string) => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)).map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
};
const hexOf = (value: string) => {
  const v = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + [...v.slice(1)].map(ch => ch + ch).join('');
  const m = v.match(/rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  return m ? '#' + m.slice(1, 4).map(x => Number(x).toString(16).padStart(2, '0')).join('') : '';
};

// Cover drawings, in a 160 × 70 space.
const ART: Record<Art, (c: string) => string> = {
  board: c => `<rect x="20" y="10" width="60" height="50" rx="4" fill="none" stroke="${c}" stroke-width="2"/>${[0, 1, 2, 3].map(i => `<rect x="${24 + i * 14}" y="14" width="11" height="11" rx="2" fill="${c}" opacity="${i % 2 ? .5 : .9}"/>`).join('')}<rect x="98" y="22" width="26" height="26" rx="5" fill="${c}"/><circle cx="105" cy="29" r="2.4" fill="#0003"/><circle cx="117" cy="41" r="2.4" fill="#0003"/><circle cx="111" cy="35" r="2.4" fill="#0003"/><path d="M138 50a6 6 0 1 1 8 0l3 10h-14z" fill="${c}"/>`,
  bingo: c => [0, 1, 2].map(i => `<circle cx="${45 + i * 35}" cy="${30 + (i % 2) * 10}" r="15" fill="${c}"/><circle cx="${45 + i * 35}" cy="${30 + (i % 2) * 10}" r="8" fill="#fff8"/><text x="${45 + i * 35}" y="${34 + (i % 2) * 10}" text-anchor="middle" font-family="Karla" font-weight="800" font-size="10" fill="#333">${[7, 23, 41][i]}</text>`).join(''),
  dominoes: c => [0, 1, 2].map(i => `<g transform="rotate(${-14 + i * 14} ${50 + i * 30} 35)"><rect x="${38 + i * 30}" y="10" width="24" height="48" rx="4" fill="${c}"/><path d="M${40 + i * 30} 34h20" stroke="#0003"/><circle cx="${50 + i * 30}" cy="22" r="2.5" fill="#0005"/><circle cx="${50 + i * 30}" cy="46" r="2.5" fill="#0005"/></g>`).join(''),
  memory: c => [0, 1, 2, 3].map(i => `<rect x="${32 + i * 26}" y="${12 + (i % 2) * 6}" width="22" height="30" rx="3" fill="${c}" opacity="${i == 1 ? 1 : .75}"/>`).join('') + `<text x="69" y="33" text-anchor="middle" font-family="Fraunces" font-size="12" fill="#333">?</text>`,
  strips: c => [0, 1, 2, 3].map(i => `<rect x="${34 + (i % 2) * 8}" y="${10 + i * 13}" width="90" height="9" rx="2" fill="${c}" transform="rotate(${[-3, 2, -1, 3][i]} 80 35)"/>`).join(''),
  cards: c => [0, 1, 2].map(i => `<rect x="${50 + i * 16}" y="${8 + i * 4}" width="40" height="52" rx="5" fill="${c}" opacity="${.6 + i * .2}" transform="rotate(${-10 + i * 10} 80 40)"/>`).join(''),
  survey: c => `<rect x="56" y="6" width="48" height="58" rx="4" fill="${c}"/><rect x="70" y="2" width="20" height="8" rx="2" fill="${c}" opacity=".7"/>${[0, 1, 2].map(i => `<path d="M63 ${22 + i * 12}l3 3 6-6" stroke="#0005" stroke-width="2" fill="none"/><path d="M76 ${22 + i * 12}h20" stroke="#0004" stroke-width="2"/>`).join('')}`,
  tags: c => [0, 1].map(i => `<g transform="rotate(${-8 + i * 14} ${60 + i * 40} 35)"><rect x="${36 + i * 44}" y="16" width="42" height="32" rx="5" fill="${c}"/><rect x="${36 + i * 44}" y="16" width="42" height="10" rx="5" fill="#0002"/><path d="M${42 + i * 44} 38h28" stroke="#0004" stroke-width="2"/></g>`).join(''),
  ranking: c => [3, 1, 2].map((n, i) => `<rect x="${44 + i * 26}" y="${62 - [30, 48, 38][i]}" width="22" height="${[30, 48, 38][i]}" rx="3" fill="${c}"/><text x="${55 + i * 26}" y="${58 - [30, 48, 38][i] + 14}" text-anchor="middle" font-family="Karla" font-weight="800" font-size="11" fill="#0006">${n}</text>`).join(''),
  opinion: c => `<path d="M30 40h100" stroke="${c}" stroke-width="3"/><path d="M30 40l8-6v12zM130 40l-8-6v12z" fill="${c}"/>${[55, 80, 105].map(x => `<circle cx="${x}" cy="28" r="7" fill="${c}"/><path d="M${x - 7} 46a7 7 0 0 1 14 0" fill="${c}"/>`).join('')}`,
  spot: c => `<rect x="30" y="12" width="44" height="40" rx="3" fill="${c}" opacity=".7"/><rect x="86" y="12" width="44" height="40" rx="3" fill="${c}" opacity=".7"/><circle cx="104" cy="30" r="12" fill="none" stroke="${c}" stroke-width="4"/><path d="M112 39l10 12" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`,
  taboo: c => `<rect x="44" y="6" width="44" height="58" rx="5" fill="${c}" transform="rotate(-8 66 35)"/><path d="M58 24l16 16M74 24L58 40" stroke="#0005" stroke-width="3" transform="rotate(-8 66 35)"/><ellipse cx="114" cy="50" rx="18" ry="7" fill="${c}" opacity=".7"/><path d="M98 48a16 14 0 0 1 32 0" fill="${c}"/>`,
  timer: c => `<path d="M64 8h32M64 62h32" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="M68 10q0 18 12 25q-12 7-12 25h24q0-18-12-25q12-7 12-25z" fill="none" stroke="${c}" stroke-width="3"/><path d="M73 52q7-6 14 0v6H73z" fill="${c}"/>`,
  chart: c => [22, 40, 30, 50].map((h, i) => `<rect x="${46 + i * 18}" y="${60 - h}" width="12" height="${h}" rx="2" fill="${c}" opacity="${i == 3 ? 1 : .7}"/>`).join('') + `<path d="M40 60h80" stroke="${c}" stroke-width="2"/>`,
  maze: c => `<path d="M34 14h40v16H54v16h40V20h30v36" fill="none" stroke="${c}" stroke-width="5" stroke-linejoin="round"/><path d="M118 50l6 8 6-8" fill="none" stroke="${c}" stroke-width="3"/>`,
  grid: c => [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(q => `<rect x="${52 + q * 14}" y="${8 + r * 14}" width="12" height="12" rx="2" fill="${c}" opacity="${(r + q) % 3 ? .45 : 1}"/>`).join('')).join('') + `<path d="M55 14l3 3 5-5" stroke="#0006" stroke-width="2" fill="none"/>`,
  // A sheet folded back in bands, with only the last line showing.
  fold: c => `${[0, 1, 2].map(i => `<path d="M${52 + i * 3} ${8 + i * 9}h${56 - i * 6}l-3 7h-${50 - i * 6}z" fill="${c}" opacity="${.45 + i * .15}"/>`).join('')}<rect x="58" y="36" width="44" height="28" rx="2" fill="${c}"/><path d="M64 46h32M64 54h22" stroke="#fff8" stroke-width="2.5" stroke-linecap="round"/><path d="M110 58l14-22 5 3-14 22-6 3z" fill="${c}" opacity=".7"/>`,
  // Four square tiles, one turning.
  tiles: c => `${[[48, 6], [80, 6], [48, 38]].map(([x, y]) => `<rect x="${x}" y="${y}" width="30" height="30" rx="3" fill="${c}"/><path d="M${x + 9} ${y + 5}h12M${x + 25} ${y + 9}v12M${x + 9} ${y + 25}h12M${x + 5} ${y + 9}v12" stroke="#fff8" stroke-width="2" stroke-linecap="round"/>`).join('')}<g transform="rotate(14 97 53)"><rect x="82" y="38" width="30" height="30" rx="3" fill="${c}" opacity=".75"/></g><path d="M122 22a14 14 0 1 1-8-10" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><path d="M110 6l5 6-7 3z" fill="${c}"/>`,
  // Two cards face up, the second turning, with a burst for Snap.
  snap: c => `<rect x="44" y="10" width="34" height="48" rx="4" fill="${c}" opacity=".55"/><g transform="rotate(8 99 34)"><rect x="82" y="10" width="34" height="48" rx="4" fill="${c}"/></g><path d="M52 26h18M52 34h12M90 28h18M90 36h12" stroke="#fff8" stroke-width="2.5" stroke-linecap="round"/><path d="M124 10l3 7 7-2-4 6 6 4-8 1 1 7-5-5-5 5 1-7-8-1 6-4-4-6 7 2z" fill="${c}" opacity=".8"/>`,
  // A hand of cards, fanned out, with one on its way to somebody.
  ships: c => `<path d="M22 14h104M22 30h104M22 46h104M22 62h104M32 6v62M56 6v62M80 6v62M104 6v62" stroke="${c}" stroke-opacity=".35" stroke-width="1.5"/><path d="M36 38q6-6 12-6h22q6 0 6 6t-6 6H48q-6 0-12-6z" fill="${c}"/><path d="M92 18q-6 6-6 12v22q0 4 6 4t6-4V30q0-6-6-12z" fill="${c}" opacity=".7"/><circle cx="44" cy="54" r="4" fill="none" stroke="${c}" stroke-width="2.5"/><path d="M112 34l8 8M120 34l-8 8" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`,
  points: c => `${[0, 1, 2, 3].flatMap(r => [0, 1, 2, 3, 4, 5].map(k => `<circle cx="${34 + k * 16}" cy="${12 + r * 17}" r="1.6" fill="${c}" opacity=".45"/>`)).join('')}<path d="M50 63h32l16-17H34zM66 46V12l16 34" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${[[50, 63], [82, 63], [98, 46], [34, 46], [66, 12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${c}"/>`).join('')}`,
  fish: c => `${[-22, -8, 6].map((a, i) => `<g transform="rotate(${a} 74 78)"><rect x="58" y="12" width="32" height="44" rx="4" fill="${c}" opacity="${.55 + i * .2}"/><path d="M64 18h20M64 50h5M72 50h5M80 50h5" stroke="#0004" stroke-width="2" stroke-linecap="round"/></g>`).join('')}<g transform="rotate(16 126 26)"><rect x="114" y="8" width="25" height="34" rx="4" fill="${c}"/></g><path d="M100 58q16 2 24-10" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 4"/>`,
  // Round spaces joined by lines, with two counters and a dashed move.
  counters: c => `<path d="M52 18L86 12L120 22M52 18L60 50L100 54L86 12M100 54L120 22" stroke="${c}" stroke-width="2.5" opacity=".5" fill="none"/>${[[52, 18], [86, 12], [120, 22], [60, 50], [100, 54]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${c}" stroke-width="2.5"/>`).join('')}<circle cx="52" cy="18" r="4.5" fill="${c}"/><circle cx="100" cy="54" r="4.5" fill="${c}" opacity=".6"/><path d="M56 12Q70 2 82 10" stroke="${c}" stroke-width="2" stroke-dasharray="3 3" fill="none"/>`,
  form: c => `<rect x="54" y="6" width="52" height="58" rx="3" fill="${c}"/>${[0, 1, 2, 3].map(i => `<rect x="60" y="${14 + i * 12}" width="40" height="7" rx="1.5" fill="#fff5"/>`).join('')}<path d="M110 52l14-22 5 3-14 22-6 3z" fill="${c}" opacity=".7"/>`,
  ...PAIR_ART,
};

// The ELT Suite mark, as in src/components/Wordmark.tsx.
const MARK = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s / 48})"><rect width="48" height="48" rx="12" fill="#d98f63"/><rect x="14" y="12" width="5.5" height="24" rx="2.75" fill="#fff"/><rect x="14" y="12" width="21" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="21.25" width="15" height="5.5" rx="2.75" fill="#fff"/><rect x="14" y="30.5" width="21" height="5.5" rx="2.75" fill="#fff"/></g>`;

const A = [14, 132], B = [204, 158], C = [262, 38], D = [72, 12], HL = 26, HB = 16, W = 220, H = 150;
const pt = (p: number[]) => p.join(' ');

function boxSvg(uid: string, kind: ActivityKind, line: string, col: string, part: 'whole' | 'lid' | 'base' = 'whole') {
  const id = 'gb' + uid.replace(/[^a-z0-9]/gi, ''), cream = '#f8f1e4', dark = shade(col, -.45);
  const name = SHORT[kind] ?? ACTIVITY_LABELS[kind];
  const top = `matrix(${(C[0] - D[0]) / W} ${(C[1] - D[1]) / W} ${(A[0] - D[0]) / H} ${(A[1] - D[1]) / H} ${D[0]} ${D[1]})`;
  const front = `matrix(${(B[0] - A[0]) / W} ${(B[1] - A[1]) / W} 0 1 ${A[0]} ${A[1]})`;
  const right = `matrix(${(C[0] - B[0]) / 150} ${(C[1] - B[1]) / 150} 0 1 ${B[0]} ${B[1]})`;
  const rays = [...Array(18)].map((_, i) => { const a = i * Math.PI / 9, b = a + Math.PI / 18; return `<path d="M110 52L${110 + 220 * Math.cos(a)} ${52 + 220 * Math.sin(a)}L${110 + 220 * Math.cos(b)} ${52 + 220 * Math.sin(b)}Z"/>`; }).join('');
  const art = ART[KINDS[kind].art];
  const cover = `<g transform="${top}">
    <defs><linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(col, .16)}"/><stop offset="1" stop-color="${shade(col, -.18)}"/></linearGradient>
    <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="${id}k"><rect width="${W}" height="${H}" rx="3"/></clipPath></defs>
    <rect width="${W}" height="${H}" rx="3" fill="url(#${id}c)"/>
    <g clip-path="url(#${id}k)"><g fill="#fff" opacity=".06">${rays}</g></g>
    <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="2" fill="none" stroke="${cream}" stroke-opacity=".45" stroke-width="1"/>
    <g transform="translate(30 10)"><g opacity=".25" transform="translate(2 3)">${art('#000')}</g>${art(cream)}</g>
    <path d="M14 92h192l-8 13 8 13H14l8-13z" fill="${cream}"/>
    <text x="110" y="110" text-anchor="middle" font-family="Fraunces, serif" font-weight="700" font-size="${name.length > 14 ? 15 : 19}" fill="${dark}">${esc(name)}</text>
    <rect x="0" y="${H - 22}" width="${W}" height="22" fill="${dark}" opacity=".55" clip-path="url(#${id}k)"/>
    <text x="110" y="${H - 8}" text-anchor="middle" font-family="Karla, sans-serif" font-weight="800" font-size="8.5" letter-spacing=".12em" fill="${cream}">${esc(line.toUpperCase())}</text>
    <g transform="translate(${W - 74} 11)"><rect x="-4" y="-3" width="66" height="22" rx="11" fill="${cream}"/>${MARK(0, 0, 16)}<text x="20" y="12" font-family="Karla, sans-serif" font-weight="800" font-size="9" fill="#33302c">ELT Suite</text></g>
    <rect width="${W}" height="${H}" rx="3" fill="url(#${id}s)"/></g>`;
  const lid = `<g>
    <path d="M${pt(A)}L${pt(B)}L${B[0]} ${B[1] + HL}L${A[0]} ${A[1] + HL}Z" fill="${shade(col, -.1)}"/>
    <g transform="${front}"><rect y="6" width="${W}" height="3" fill="${cream}" opacity=".5"/><text x="12" y="20" font-family="Karla, sans-serif" font-weight="800" font-size="7.5" letter-spacing=".14em" fill="${cream}" opacity=".85">${esc(name.toUpperCase())}</text><g transform="translate(${W - 52} 11)">${MARK(0, 0, 11)}<text x="14" y="9" font-family="Karla, sans-serif" font-weight="800" font-size="8" fill="${cream}">ELT Suite</text></g></g>
    <path d="M${pt(B)}L${pt(C)}L${C[0]} ${C[1] + HL}L${B[0]} ${B[1] + HL}Z" fill="${shade(col, -.3)}"/>
    <g transform="${right}"><rect y="6" width="150" height="3" fill="${cream}" opacity=".35"/>${[0, 1, 2].map(i => `<circle cx="${40 + i * 30}" cy="17" r="4" fill="${cream}" opacity=".35"/>`).join('')}</g>
    ${cover}
    <path d="M${pt(A)}L${pt(B)}L${pt(C)}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/></g>`;
  const base = `<g>
    <path d="M${A[0] + 4} ${A[1] + HL}L${B[0]} ${B[1] + HL}L${B[0]} ${B[1] + HL + HB}L${A[0] + 4} ${A[1] + HL + HB}Z" fill="${shade(col, -.38)}"/>
    <path d="M${B[0]} ${B[1] + HL}L${C[0] - 4} ${C[1] + HL}L${C[0] - 4} ${C[1] + HL + HB}L${B[0]} ${B[1] + HL + HB}Z" fill="${shade(col, -.55)}"/>
    <path d="M${A[0] + 4} ${A[1] + HL}L${B[0]} ${B[1] + HL}L${C[0] - 4} ${C[1] + HL}L${D[0] + 2} ${D[1] + HL}Z" fill="${shade(col, -.65)}"/></g>`;
  const shadow = `<ellipse cx="146" cy="${B[1] + HL + HB + 10}" rx="128" ry="16" fill="#3a2a1a" opacity=".18"/><ellipse cx="140" cy="${B[1] + HL + HB + 2}" rx="110" ry="8" fill="#000" opacity=".14"/>`;
  return `<svg viewBox="0 0 280 222" aria-hidden="true" focusable="false">${part !== 'lid' ? shadow + base : ''}${part !== 'base' ? lid : ''}</svg>`;
}

const PIECES: Record<string, (c: string) => string> = {
  die: c => `<svg viewBox="0 0 40 40"><rect x="4" y="4" width="32" height="32" rx="7" fill="#fffdf8" stroke="#0002"/><circle cx="13" cy="13" r="3" fill="${c}"/><circle cx="20" cy="20" r="3" fill="${c}"/><circle cx="27" cy="27" r="3" fill="${c}"/></svg>`,
  pawn: c => `<svg viewBox="0 0 40 40"><circle cx="20" cy="12" r="7" fill="${c}"/><path d="M12 36l4-18h8l4 18z" fill="${c}"/></svg>`,
  card: c => `<svg viewBox="0 0 40 52"><rect x="2" y="2" width="36" height="48" rx="5" fill="#fffdf8" stroke="#0002"/><path d="M10 16h20M10 24h16M10 32h18" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  ball: c => `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="${c}"/><circle cx="20" cy="20" r="8" fill="#fffdf8"/></svg>`,
  tile: c => `<svg viewBox="0 0 24 44"><rect x="2" y="2" width="20" height="40" rx="4" fill="${c}"/><path d="M4 22h16" stroke="#fff6"/><circle cx="12" cy="12" r="2.4" fill="#fff"/><circle cx="12" cy="32" r="2.4" fill="#fff"/></svg>`,
  sand: c => `<svg viewBox="0 0 40 40"><path d="M10 4h20M10 36h20" stroke="${c}" stroke-width="3" stroke-linecap="round"/><path d="M12 6q0 10 8 14q-8 4-8 14h16q0-10-8-14q8-4 8-14z" fill="#fffdf8" stroke="${c}" stroke-width="2"/></svg>`,
};
const PIECES_FOR: Partial<Record<Art, string[]>> = { board: ['die', 'pawn', 'pawn', 'die'], bingo: ['ball', 'ball', 'ball', 'card'], dominoes: ['tile', 'tile', 'tile', 'tile'], timer: ['sand', 'card', 'card', 'sand'] };
const FLIGHT = [[-130, -120, -200], [-40, -160, 20], [56, -150, -14], [124, -104, 26], [-160, -40, -30], [130, -24, 160]];

export function gameBoxColour(config: ActivityConfig, el?: HTMLElement | null) {
  const choice = config.settings.colours;
  if (choice && choice !== 'class') return PALETTE[choice];
  if (choice === 'class' && el) return hexOf(getComputedStyle(el).getPropertyValue('--accent')) || KINDS[config.kind].colour;
  return KINDS[config.kind].colour;
}
const lineFor = (config: ActivityConfig) => {
  // The box is what learners see first, so it says it their way.
  const name = WAY_NAME_LEARNER[wayOfSettings(config.kind, config.settings)];
  return `${KINDS[config.kind].skill} · ${name[0].toLowerCase()}${name.slice(1)}`;
};

function useColour(config: ActivityConfig) {
  const ref = useRef<HTMLDivElement>(null);
  const [colour, setColour] = useState(() => gameBoxColour(config));
  useEffect(() => { setColour(gameBoxColour(config, ref.current)); }, [config]);
  return [ref, colour] as const;
}

// The closed box with what to do under it: a button for the teacher, a quiet waiting line for learners.
export function GameBox({ config, children, note }: { config: ActivityConfig; children: ReactNode; note?: ReactNode }) {
  const uid = useId();
  const [ref, colour] = useColour(config);
  return (
    <div ref={ref} className="gb-table">
      <div className="gb-box" dangerouslySetInnerHTML={{ __html: boxSvg(uid, config.kind, lineFor(config), colour) }} />
      {TABLE_GAMES[config.kind] && <Guide game={config.kind as TableKind}>{TABLE_GAMES[config.kind].how}</Guide>}
      {children}
      {note && <p className="gb-note">{note}</p>}
    </div>
  );
}

export function GameBoxWaiting({ children }: { children: ReactNode }) {
  return <span className="gb-wait" role="status"><i aria-hidden="true" />{children}</span>;
}

export function StartIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5l12 7-12 7z" /></svg>;
}

// The opening, laid over the activity as it appears: the lid lifts and tips away, the pieces arc out,
// the box sinks. About 1.5 seconds; with reduced motion the box only fades.
export function GameBoxOpening({ config }: { config: ActivityConfig }) {
  const uid = useId();
  const [ref, colour] = useColour(config);
  const kinds = PIECES_FOR[KINDS[config.kind].art] ?? ['card', 'card', 'die', 'card'];
  const pieces = [...kinds, ...kinds].slice(0, FLIGHT.length);
  return (
    <div ref={ref} className="gb-opening" aria-hidden="true">
      <div className="gb-anim">
        <div className="gb-base" dangerouslySetInnerHTML={{ __html: boxSvg(uid + 'b', config.kind, lineFor(config), colour, 'base') }} />
        <div className="gb-lid" dangerouslySetInnerHTML={{ __html: boxSvg(uid + 'l', config.kind, lineFor(config), colour, 'lid') }} />
        {pieces.map((p, i) => <div key={i} className="gb-piece" style={{ ['--x' as string]: FLIGHT[i][0] + 'px', ['--y' as string]: FLIGHT[i][1] + 'px', ['--r' as string]: FLIGHT[i][2] + 'deg', animationDelay: i * 40 + 'ms' }} dangerouslySetInnerHTML={{ __html: PIECES[p](colour) }} />)}
      </div>
    </div>
  );
}

export const OPENING_MS = 1500;

// Plays the opening once when the box, seen on screen, opens. `closed` is null until the activity
// has loaded, so a page opened on a running activity shows it straight away.
export function useOpening(closed: boolean | null) {
  const wasClosed = useRef(false);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    if (closed === null) return;
    if (closed) { wasClosed.current = true; return; }
    if (!wasClosed.current) return;
    wasClosed.current = false;
    setOpening(true);
    const t = window.setTimeout(() => setOpening(false), OPENING_MS);
    return () => window.clearTimeout(t);
  }, [closed]);
  return opening;
}
