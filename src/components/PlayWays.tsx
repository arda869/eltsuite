import { PLAY_WAY_NAME, type WhoPlays } from '../lib/playWays';
import './play-ways.css';

const ART: Record<WhoPlays, JSX.Element> = {
  own: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  groups: <><circle cx="12" cy="7.5" r="2.6" /><circle cx="5.8" cy="10" r="2" /><circle cx="18.2" cy="10" r="2" /><path d="M7.5 19a4.5 4.5 0 0 1 9 0M2.5 18a3.4 3.4 0 0 1 4.7-3.1M21.5 18a3.4 3.4 0 0 0-4.7-3.1" /></>,
  // Everybody in one circle.
  class: <>{[[12, 4], [18.9, 8], [18.9, 16], [12, 20], [5.1, 16], [5.1, 8]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="2.2" />)}</>,
  computer: <><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M2.5 19.5h19M9.5 10h.01M14.5 10h.01" /></>,
};
export const PlayWayIcon = ({ way }: { way: WhoPlays }) => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ART[way]}</svg>;

/** How a game can be played, under its name: a small icon and its words for each way. */
export const PlayWays = ({ ways }: { ways: readonly WhoPlays[] }) => (
  <span className="play-ways">{ways.map((w, i) => <span key={w}><PlayWayIcon way={w} />{PLAY_WAY_NAME[w]}{i < ways.length - 1 && <span className="play-ways-and">, </span>}</span>)}</span>
);
