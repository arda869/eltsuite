import type { ReactNode } from 'react';
import { pictureOf } from './worlds';
import type { MiniKind, MiniLook } from './model';

// The small picture of each game in the simple look: drawn, so it takes the class's colour and the dark theme. Four strokes
// of one hand (simple.css): f a filled shape, t a tinted one, l a line, c a white card.
const Man = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <g className="f" transform={`translate(${x} ${y}) scale(${s})`}><path d="M-7 0c-2 0-2-2-1-3 3-3 4-6 4-10h8c0 4 1 7 4 10 1 1 1 3-1 3z" /><circle cy="-19" r="6" /></g>;
const DRAWN: Partial<Record<MiniKind, ReactNode>> = {
  bridge: <><path className="l" d="M4 50h32M112 50h32M10 50l22-28q42 34 84 0l22 28M32 50V20M116 50V20M8 80q5-3 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0" /><rect className="t" x="39" y="52" width="16" height="16" rx="3" /><rect className="t" x="57" y="52" width="16" height="16" rx="3" /><rect className="d" x="75" y="52" width="16" height="16" rx="3" /><rect className="d" x="93" y="52" width="16" height="16" rx="3" /><Man x={65} y={50} /></>,
  balloon: <><path className="l" d="M44 50q3 5 0 11M104 38q-3 5 0 11" /><path className="f" d="M44 48C34 43 27 32 27 23a17 17 0 0 1 34 0c0 9-7 20-17 25z" /><path className="t" d="M104 36C96 32 90 23 90 16a14 14 0 0 1 28 0c0 7-6 16-14 20z" /><rect className="c" x="18" y="61" width="52" height="18" rx="4" /><rect className="c" x="78" y="49" width="52" height="18" rx="4" /><path className="b" d="M30 70h28M90 58h28" /></>,
  noughts: <><path className="i" d="M61 8v76M87 8v76M36 33h76M36 59h76" /><path className="x" d="M42 14l12 12M54 14L42 26M68 40l12 12M80 40L68 52M94 66l12 12M106 66L94 78" /><g className="o"><circle cx="100" cy="20" r="7" /><circle cx="48" cy="46" r="7" /></g></>,
};
export const Emblem = ({ game }: { game: MiniKind }) => <svg className="mini-emblem" viewBox="0 0 148 92" aria-hidden="true">{DRAWN[game]}</svg>;
/** How a game looks before it is opened, in the look it has. */
export const MiniPicture = ({ game, look, className }: { game: MiniKind; look: MiniLook; className?: string }) => (look === 'simple' ? <span className={'mini-drawn' + (className ? ' ' + className : '')}><Emblem game={game} /></span> : <img className={className} src={pictureOf(game, look)} alt="" loading="lazy" />);
