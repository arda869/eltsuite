import type { CSSProperties } from 'react';
import { Coin } from './QuizCard';
import type { Mate } from './mate';
import { bothSaid, type Mood, type Rival, type Versus } from './rival';
import { Rolling, STAR } from './Tally';
import { full } from './prizeRules';
import './rival-card.css';

// The computer the learner plays against (rival.ts), as it is seen: one small face with its score, the same in every game and look. It is
// always smaller than the learner's own score, and it never lies over a question, an answer or the scene.

const EYES: Record<Mood, string> = { thinks: '', ready: '', right: 'M7.500 14.200q1.500-2.200 3 0M13.500 14.200q1.500-2.200 3 0', later: 'M7.500 14.200q1.500-2.200 3 0M13.500 14.200q1.500-2.200 3 0', missed: 'M7.800 12.700l2.400 1.300-2.400 1.300M16.200 12.700l-2.400 1.300 2.400 1.300', out: 'M7.500 14h3M13.500 14h3' };
/** Its face. built: how much of its answer is there, as a ring round it. */
export function RivalFace({ mood = 'ready', built = null }: { mood?: Mood; built?: number | null }) {
  const eyes = EYES[mood];
  return <span className="riv-face" data-mood={mood} aria-hidden="true">
    <svg viewBox="0 0 24 24"><path className="riv-tin" d="M12 2.200v3M4 11.500H2.600v5H4M20 11.500h1.400v5H20" /><circle className="riv-lamp" cx="12" cy="2.400" r="1.600" /><rect className="riv-head" x="3.800" y="5" width="16.400" height="16.200" rx="4.800" /><rect className="riv-glass" x="6" y="8.800" width="12" height="9.200" rx="3.400" />
      {eyes ? <path className="riv-line" d={eyes} /> : <g className="riv-eyes"><circle cx="9" cy="13" r="1.350" /><circle cx="15" cy="13" r="1.350" /></g>}
      {mood === 'missed' || mood === 'out' ? <path className="riv-line" d="M10.600 16.500h2.800" /> : <path className="riv-line" d="M10.400 15.800q1.600 1.300 3.200 0" />}</svg>
    {built !== null && <svg className="riv-ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" /><circle cx="18" cy="18" r="16" pathLength="100" strokeDasharray={`${Math.round(built * 100)} 100`} /></svg>}
  </span>;
}
/** Whoever plays with them, where it isn't the computer: the first letter of their name. */
const MateFace = ({ name, mood }: { name: string; mood?: Mood }) => <span className="riv-face riv-mate" data-mood={mood} aria-hidden="true"><b>{([...name.trim()][0] ?? '?').toUpperCase()}</b></span>;
/** The other player while the game is played: their name, what they have just done, and their score. */
export function MateCard({ r, coins = false, strip = false, still }: { r: Mate; coins?: boolean; strip?: boolean; still: boolean }) {
  return <div className={'mini-pill riv-card is-mate' + (strip ? ' is-strip' : '')} data-mood={r.mood} role="img" aria-label={`${r.name} has ${r.shown}`}>
    <MateFace name={r.name} mood={r.mood} />
    <span className="riv-says" key={r.says}>{strip && r.says ? <><i>{r.name}</i> {r.says}</> : r.name}</span>
    <b className="riv-score">{coins && <Coin />}<Rolling value={r.score} still={still} by={full} /></b>
  </div>;
}
/** The computer while the game is played. strip: across the screen, with what it has just done in words; else a card beside the score. */
export function RivalCard({ r, coins = false, strip = false, still, style }: { r: Rival; coins?: boolean; strip?: boolean; still: boolean; style?: CSSProperties }) {
  const says = r.says || (r.mood === 'thinks' ? 'Thinking…' : 'Computer'), done = r.mood === 'right' || r.mood === 'later' || r.mood === 'missed';
  return <div className={'mini-pill riv-card' + (strip ? ' is-strip' : '')} data-mood={r.mood} style={style} role="img" aria-label={`The computer has ${r.shown}`}>
    <RivalFace mood={r.mood} built={r.built} />
    <span className="riv-says" key={done ? 'done' : 'now'}>{strip && r.says ? <><i>Computer</i> {says}</> : says}</span>
    <b className="riv-score">{coins && <Coin />}<Rolling value={r.score} still={still} by={full} /></b>
  </div>;
}
/** Both scores with the result: the learner's first, and whoever has won stands higher. */
export function VersusEnd({ v, you = 'You', mate, coins, still }: { v: Versus; /** The learner's name, for a teacher who watches. */ you?: string; /** Who it was, where it wasn't the computer. */ mate?: string; coins: boolean; still: boolean }) {
  const side = (who: 'you' | 'computer', name: string, n: number) => <div className={'riv-side is-' + who + (v.won === who ? ' has-won' : '')}>{who === 'computer' ? mate ? <MateFace name={mate} /> : <RivalFace mood={v.won === 'computer' ? 'right' : v.won === 'draw' ? 'ready' : 'missed'} /> : <span className="riv-face"><svg viewBox="0 0 24 24"><path className="riv-star" d={STAR} /></svg></span>}<span>{name}</span><b>{coins && <Coin />}<Rolling value={n} start={0} long={700} still={still} by={full} /></b></div>;
  return <div className="riv-end" data-long={Math.max(v.you, v.it) > 99999 || undefined} role="img" aria-label={bothSaid(v, coins, mate, you)}>{side('you', you, v.you)}{side('computer', mate ?? 'Computer', v.it)}</div>;
}
