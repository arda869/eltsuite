import type { ReactNode } from 'react';

// The icons of the editing bars and their menus: one fine line, one size, drawn in a 20 × 20 box. Letters are typed in our
// own faces. An icon that isn't here is drawn from its path in CommandIcons, with a line of the same thickness.
const sans = 'Karla, sans-serif', serif = 'Fraunces, serif';
const Letter = ({ t, x = 10, y = 16, s = 17.5, w = 500, f = sans, it }: { t: string; x?: number; y?: number; s?: number; w?: number; f?: string; it?: boolean }) => (
  <text x={x} y={y} textAnchor="middle" fontFamily={f} fontWeight={w} fontStyle={it ? 'italic' : undefined} fontSize={s} fill="currentColor" stroke="none">{t}</text>
);
const Rows = ({ from = 8 }: { from?: number }) => <path d={[5, 10, 15].map((y) => `M${from} ${y}H17`).join('')} />;
const lines = (r: [number, number][]) => <path d={r.map(([a, b], i) => `M${a} ${4.25 + i * 3.85}H${b}`).join('')} />;
const Frame = () => <rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2" />;
// The colour the button will use, under the letter or the pen.
const Bar = ({ c }: { c?: string }) => <rect className="glyph-bar" x="3" y="16.6" width="14" height="2.6" rx="1.3" style={{ fill: c ?? 'currentColor' }} stroke="none" />;
const BUBBLE = 'M4.5 3.5h11A1.75 1.75 0 0 1 17.25 5.25v7a1.75 1.75 0 0 1-1.75 1.75H9.5L6 17v-3H4.5a1.75 1.75 0 0 1-1.75-1.75v-7A1.75 1.75 0 0 1 4.5 3.5z';

const ICONS: Record<string, ReactNode | ((bar?: string) => ReactNode)> = {
  undo: <path d="M6.75 3.75 3.25 7.25l3.5 3.5M3.5 7.25h8.75a4.25 4.25 0 0 1 0 8.5H8" />,
  redo: <path d="M13.25 3.75l3.5 3.5-3.5 3.5M16.5 7.25H7.75a4.25 4.25 0 0 0 0 8.5H12" />,
  bold: <Letter t="B" w={800} />,
  italic: <Letter t="I" it s={17} y={15.8} f={serif} />,
  underline: <><Letter t="U" y={13.6} s={15} /><path d="M4.5 16.75h11" /></>,
  strike: <><Letter t="S" /><path d="M3.5 10h13" /></>,
  heading: <Letter t="H" />,
  textColour: (bar) => <><Letter t="A" y={14} s={16.5} />{bar && <Bar c={bar} />}</>,
  highlight: (bar) => (
    <>
      {/* Without a colour bar it stands in the middle. */}
      <g transform={`translate(10.9 ${bar ? 7 : 9}) rotate(45)`}>
        <path d="M-2.9-6.6a1 1 0 0 1 1-1h3.8a1 1 0 0 1 1 1V1.4h-5.8zM-2.9 1.4v1.2L-1.6 4.5h3.2l1.3-1.9V1.4" />
        <path d="M-1.6 4.5h3.2v1.3l-3.2 1.7z" fill="currentColor" stroke="none" />
      </g>
      {bar && <Bar c={bar} />}
    </>
  ),
  bulletList: <><Rows /><g fill="currentColor" stroke="none">{[5, 10, 15].map((y) => <circle key={y} cx="4" cy={y} r="1.1" />)}</g></>,
  numberedList: <><Rows />{['1', '2', '3'].map((n, i) => <Letter key={n} t={n} x={4.1} y={7.2 + i * 5} s={6.6} w={800} />)}</>,
  checklist: <><Rows from={9} /><path d="M2.75 5.1l1.3 1.3 2.4-2.7M2.75 10.1l1.3 1.3 2.4-2.7M2.75 15.1l1.3 1.3 2.4-2.7" /></>,
  alignLeft: lines([[3, 17], [3, 12], [3, 17], [3, 12]]),
  alignCentre: lines([[3, 17], [5.5, 14.5], [3, 17], [5.5, 14.5]]),
  alignRight: lines([[3, 17], [8, 17], [3, 17], [8, 17]]),
  alignJustify: lines([[3, 17], [3, 17], [3, 17], [3, 17]]),
  link: <path d="M8.4 11.6a3.3 3.3 0 0 0 4.7 0l2.7-2.7a3.3 3.3 0 0 0-4.7-4.7l-1 1M11.6 8.4a3.3 3.3 0 0 0-4.7 0l-2.7 2.7a3.3 3.3 0 0 0 4.7 4.7l1-1" />,
  picture: <><Frame /><circle cx="6.75" cy="7.5" r="1.25" /><path d="M2.9 14.1l3.9-3.7 2.9 2.5 3.3-3.5 4.1 3.9" /></>,
  table: <><Frame /><path d="M2.75 8h14.5M2.75 12.1h14.5M10 8v8.25" /></>,
  definition: <path d="M10 5.5C8.3 4.3 5.8 3.9 2.75 4.15v10.9c3.05-.25 5.55.15 7.25 1.35 1.7-1.2 4.2-1.6 7.25-1.35V4.15C14.2 3.9 11.7 4.3 10 5.5zM10 5.5v10.9" />,
  // Pronunciation: a sound between slashes. Grammar: a word with a label under it.
  ipa: <><Letter t="ə" y={13.9} s={17} w={600} f={serif} /><path d="M4.6 3.75 2.4 16.25M17.6 3.75l-2.2 12.5" /></>,
  labels: <><Letter t="Aa" x={9.6} y={11.6} s={12.5} /><path d="M3 14.4v.6a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 17 15v-.6" /></>,
  emoji: <><circle cx="10" cy="10" r="7.25" /><path d="M6.9 11.9c.8 1.2 1.8 1.8 3.1 1.8s2.3-.6 3.1-1.8" /><path d="M7.6 8v.01M12.4 8v.01" strokeWidth="2.1" /></>,
  marks: <path d="M9 16.5V3.75M13 16.5V3.75M16 3.75H8a3.6 3.6 0 0 0 0 7.2h1" />,
  wordCount: <><Letter t="123" y={12.8} s={10} w={600} /><path d="M3 15.75h14" /></>,
  comment: <><path d={BUBBLE} /><path d="M10 6.25v5M7.5 8.75h5" /></>,
  add: <path d="M10 4v12M4 10h12" />,
  toc: <path d="M3 5h9M6 10h11M6 15h7" />,
  // The PDF bar.
  select: <path d="M4.5 3.25l11.5 5-4.9 1.75L9 15.25z" />,
  draw: <path d="M13.1 3.6a1.6 1.6 0 0 1 2.3 0l1 1a1.6 1.6 0 0 1 0 2.3L7.4 15.9 3.5 16.5l.6-3.9z" />,
  textBox: <><Frame /><path d="M7 7.75h6M10 7.75v5" /></>,
};

/** The size an icon is drawn at where `size` was asked for: 20 px in a bar (18), 18 px in a menu (16). Small ones stay. */
export const barSize = (size: number) => (size >= 16 ? size + 2 : size);
/** One of these icons (hasBarIcon). */
export function BarIcon({ icon, size, className, bar }: { icon: string; size: number; className?: string; bar?: string }) {
  const drawn = ICONS[icon], px = barSize(size);
  return <svg className={className} width={px} height={px} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{typeof drawn === 'function' ? drawn(bar) : drawn}</svg>;
}
/** The same drawing inside another icon set's 24 × 24 box, with that set's line. */
export const BarDrawing = ({ icon, line }: { icon: string; line: number }) => { const drawn = ICONS[icon]; return <svg width="24" height="24" viewBox="0 0 20 20" strokeWidth={line * 20 / 24} strokeLinejoin="round">{typeof drawn === 'function' ? drawn() : drawn}</svg>; };
export const hasBarIcon = (icon: string) => Object.hasOwn(ICONS, icon);
