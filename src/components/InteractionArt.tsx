import type { Interaction } from '../lib/interaction';
import './interaction.css';

// The three ways to do a task, drawn as what really happens: a sheet for each learner, a sheet for each pair or
// group, or one sheet for everyone. Flat paper shapes; the answers are the short lines in each learner's colour.
const C = ['#c9694f', '#3f8a84', '#d9a441', '#4f7fb0', '#7b9a52'];

function Learner({ x, y, c, s = 1 }: { x: number; y: number; c: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={C[c % C.length]}>
      <path d="M-8.5 17.5V14C-8.5 8.7-5 6.2 0 6.2S8.5 8.7 8.5 14v3.5z" />
      <circle r="5.2" stroke="var(--ia-back)" strokeWidth="1.4" />
    </g>
  );
}
const Sheet = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => <g><rect x={x} y={y + 1.2} width={w} height={h} rx="2" className="ia-under" /><rect x={x} y={y} width={w} height={h} rx="2" className="ia-sheet" /></g>;
const Words = ({ d }: { d: string }) => <path d={d} className="ia-words" />;
const Answer = ({ d, c, n = 0 }: { d: string; c: number; n?: number }) => <path d={d} pathLength={1} className="ia-answer" style={{ stroke: C[c % C.length], animationDelay: `${80 + n * 90}ms` }} />;

function Own() {
  return <>{[16, 48, 80].map((x, i) => (
    <g key={x}>
      <Learner x={x} y={14} c={i} />
      <Sheet x={x - 11} y={29} w={22} h={27} />
      <Words d={`M${x - 7} 35.5h14M${x - 7} 49.5h9`} />
      <Answer d={`M${x - 7} 42.5h${[11, 8, 13][i]}`} c={i} n={i} />
    </g>
  ))}</>;
}
/** Two at one sheet and three at the other: pairs or groups. */
function Groups() {
  return <>
    <Learner x={15.5} y={14} c={0} s={.94} /><Learner x={31.5} y={14} c={1} s={.94} />
    <Sheet x={6} y={30} w={35} h={26} /><Words d="M10.5 36.5h26" />
    <Answer d="M10.5 43.5h11" c={0} n={0} /><Answer d="M23.5 50h13" c={1} n={2} />
    <Learner x={70} y={11} c={2} s={.86} /><Learner x={58} y={15.5} c={3} s={.86} /><Learner x={82} y={15.5} c={4} s={.86} />
    <Sheet x={50} y={30} w={40} h={26} /><Words d="M54.5 36.5h31" />
    <Answer d="M54.5 43.5h12" c={3} n={1} /><Answer d="M71 43.5h14" c={4} n={3} /><Answer d="M54.5 50h16" c={2} n={4} />
  </>;
}
function Class() {
  return <>
    {[11, 29.5, 48, 66.5, 85].map((x, i) => <Learner key={x} x={x} y={14} c={i} s={.94} />)}
    <Sheet x={5} y={29} w={86} h={27} />
    <Words d="M11 35.5h46M63 35.5h22" />
    <Answer d="M11 42.5h14" c={0} n={0} /><Answer d="M31 42.5h20" c={1} n={1} /><Answer d="M57 42.5h12" c={2} n={2} />
    <Answer d="M11 49.5h22" c={3} n={3} /><Answer d="M39 49.5h15" c={4} n={4} />
  </>;
}
export function InteractionPicture({ way }: { way: Interaction }) {
  return <svg className="ia-pic" viewBox="2 5.5 92 54" aria-hidden="true">{way === 'own' ? <Own /> : way === 'groups' ? <Groups /> : <Class />}</svg>;
}

/** What each person in a group has: one sheet they share, or a sheet each, not the same, and talk between them. */
export function EachPicture({ has }: { has: 'same' | 'different' }) {
  return <svg className="ia-pic" viewBox="2 5.5 92 54" aria-hidden="true">{has === 'same' ? <>
    {[26, 48, 70].map((x, i) => <Learner key={x} x={x} y={14} c={i} />)}
    <Sheet x={14} y={30} w={68} h={26} /><Words d="M20 36.5h38M64 36.5h12" />
    <Answer d="M20 43.5h15" c={0} n={0} /><Answer d="M41 43.5h20" c={1} n={1} /><Answer d="M20 50h26" c={2} n={2} />
  </> : <>
    <Learner x={21} y={14} c={0} /><Learner x={75} y={14} c={1} />
    <path d="M35 11h11a2.5 2.5 0 0 1 2.5 2.5v3a2.5 2.5 0 0 1-2.5 2.5h-7l-4 3.2V19a2.5 2.5 0 0 1-2.5-2.5v-3A2.5 2.5 0 0 1 35 11z" fill={C[0]} />
    <path d="M61 20.5H50a2.5 2.5 0 0 0-2.5 2.5v3a2.5 2.5 0 0 0 2.5 2.5h7l4 3.2v-3.2a2.5 2.5 0 0 0 2.5-2.5v-3a2.5 2.5 0 0 0-2.5-2.5z" fill={C[1]} stroke="var(--ia-back)" strokeWidth="1.2" />
    <Sheet x={6} y={30} w={30} h={26} /><Words d="M11 36.5h20M11 50h13" /><Answer d="M11 43.5h15" c={0} n={0} />
    <Sheet x={60} y={30} w={30} h={26} /><rect x="64.5" y="34" width="21" height="11" rx="1.5" fill={C[2]} opacity=".55" /><path d="M66 45l5.5-6.5 4 4 2.5-2.5 5.5 5z" fill={C[4]} /><Answer d="M65 50.5h14" c={1} n={2} />
  </>}</svg>;
}

const one = (x: number, c: number, y = 5.5, r = 2.7) => <g key={x} fill={C[c]}><path d={`M${x - r * 1.5} ${y + r * 3.2}v-1.2a${r * 1.5} ${r * 1.5} 0 0 1 ${r * 3} 0v1.2z`} /><circle cx={x} cy={y} r={r} /></g>;
/** The same three, small enough for a button or a row. */
export function InteractionIcon({ way, size = 20 }: { way: Interaction; size?: number }) {
  return (
    <svg className="ia-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {way === 'own' ? <>{one(12, 0, 5.5, 3)}<rect x="6" y="14.5" width="12" height="7.5" rx="1.4" className="ia-sheet" /><path d="M8.5 18.2h7" stroke={C[0]} strokeWidth="1.7" /></>
        : way === 'groups' ? <>{one(7.2, 0)}{one(16.8, 1)}<rect x="3" y="14.5" width="18" height="7.5" rx="1.4" className="ia-sheet" /><path d="M5.8 18.2h4.7" stroke={C[0]} strokeWidth="1.7" /><path d="M13.5 18.2h4.7" stroke={C[1]} strokeWidth="1.7" /></>
        : <>{one(4.6, 0, 6, 2.2)}{one(12, 1, 6, 2.2)}{one(19.4, 2, 6, 2.2)}<rect x="1.2" y="14.5" width="21.6" height="7.5" rx="1.4" className="ia-sheet" /><path d="M3.7 18.2h4" stroke={C[0]} strokeWidth="1.7" /><path d="M10 18.2h4" stroke={C[1]} strokeWidth="1.7" /><path d="M16.3 18.2h4" stroke={C[2]} strokeWidth="1.7" /></>}
    </svg>
  );
}
