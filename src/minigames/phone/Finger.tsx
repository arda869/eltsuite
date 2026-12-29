import { useEffect, useRef, useState, type RefObject } from 'react';
import type { MiniKind } from '../model';
import { freeSpot, runs, type Rect } from './spot';
import { firstTime, wasShown } from './kept';

// The first time somebody plays a game on this phone, a small finger shows how it is touched. It stands where nothing is written
// and nothing can be pressed, so it never covers an answer or points at one. It goes at the first touch, or by itself.

type Way = { how: 'tap' | 'swipe' | 'drag'; say: string };
const WAYS: Partial<Record<MiniKind, Way>> = {
  track: { how: 'swipe', say: 'Swipe to run' }, maze: { how: 'swipe', say: 'Swipe to run' }, sort: { how: 'drag', say: 'Drag the word' },
  bridge: { how: 'tap', say: 'Tap the letters' }, train: { how: 'tap', say: 'Tap the words' }, echo: { how: 'tap', say: 'Tap the words' }, bugs: { how: 'tap', say: 'Tap a wrong word' },
  drums: { how: 'tap', say: 'Tap the drums' }, potato: { how: 'tap', say: 'Tap to pass it on' }, noughts: { how: 'tap', say: 'Tap a square' }, safari: { how: 'tap', say: 'Listen, then tap' }, odd: { how: 'tap', say: 'Tap the odd one' },
};
export const wayOf = (game: MiniKind): Way => WAYS[game] ?? { how: 'tap', say: 'Tap the answer' };
export const Hand = () => <svg viewBox="0 0 48 60" aria-hidden="true"><path d="M17 33V9a5 5 0 0 1 10 0v17l2.500-.6a4.500 4.500 0 0 1 5.300 3l.4 1.200 1.300-.2a4.500 4.500 0 0 1 5.100 4.200l.6 9.400c.3 8.400-5.200 15-14 15h-3.700c-4.700 0-8.500-2-11.200-5.800L5.600 41.500a4.700 4.700 0 0 1 7.200-6z" /></svg>;

/** How long it stays when nobody touches anything, in ms, and how often it looks whether something has come where it is. */
const STAYS = 5200, LOOKS = 220;
/** What it keeps clear of: all that is read, and all that can be pressed. */
const TAKEN = '.riv-card, .mini-tools button, .mini-hit, .mini-plate, .mini-facts .mini-pill, .mini-dots, .mini-time, .mini-over button, .mini-over input, .mini-over p, .mini-note, .mini-steer button, .mini-quiz button, .mini-quiz-ask > div, .mini-quiz-line, .tp-pips, .pp-go, .pp-wait, .mini-plain button, .mini-plain p, .mini-plain i';

export function Finger({ game, root, on, plain }: { game: MiniKind; root: RefObject<HTMLElement | null>; /** It is being played: the count is over and there is something to answer. */ on: boolean; plain: boolean }) {
  const [first] = useState(() => firstTime(game)), [spot, setSpot] = useState<Rect | null>(null), [told, setTold] = useState(''), over = useRef(!first), way = wayOf(game);
  useEffect(() => {
    const r = root.current; if (!on || over.current || !r) return;
    const w = way.how === 'tap' ? 168 : 216, sizes = way.how === 'tap' ? [[w, 132], [212, 62]] : [[w, 132], [w, 108], [248, 62]]; let at: Rect | null = null;
    const look = () => {
      const b = r.getBoundingClientRect(), ground = r.querySelector('.tp-ground')?.getBoundingClientRect(), high = ground ? Math.min(b.height, ground.bottom - b.top) : b.height, taken = [...r.querySelectorAll(TAKEN)].map((e) => e.getBoundingClientRect()).filter((x) => x.width > 2 && x.height > 2).map((x) => ({ x: x.left - b.left, y: x.top - b.top, w: x.width, h: x.height })), part = (x: Rect | null) => (x && game === 'track' ? [{ x: x.x * b.width, y: x.y * b.height, w: x.w * b.width, h: x.h * b.height }] : []);
      taken.push(...part(runs.at));
      // Well away from everything if there is such a place, so it seems to choose nothing.
      const place = (full: Rect[]) => [36, 8].flatMap((room) => sizes.map(([x, y]) => [room, x, y])).reduce<Rect | null>((had, [room, x, y]) => had ?? freeSpot(b.width, high, x, y, full, at, room), null), next = place([...taken, ...part(runs.row)]) ?? place(taken); if (next?.x !== at?.x || next?.y !== at?.y) { at = next; setSpot(next); }
    };
    const end = () => { over.current = true; setSpot(null); window.clearInterval(t); window.clearTimeout(gone); wasShown(game); };
    look(); setTold(way.say + '.');
    const t = window.setInterval(look, LOOKS), gone = window.setTimeout(end, STAYS);
    r.addEventListener('pointerdown', end, { capture: true, once: true }); r.addEventListener('keydown', end, { capture: true, once: true });
    return () => { window.clearInterval(t); window.clearTimeout(gone); r.removeEventListener('pointerdown', end, true); r.removeEventListener('keydown', end, true); setSpot(null); };
  }, [on, plain]); // eslint-disable-line react-hooks/exhaustive-deps
  // Said on its own: the question is said at the same moment.
  const said = first && <p className="mini-said" aria-live="polite">{told}</p>;
  if (!spot) return said;
  return <>{said}<div key={`${spot.x}:${spot.y}`} className={'mini-finger is-' + way.how + (spot.h < 70 ? ' is-low' : '')} style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }} aria-hidden="true"><i><b /><Hand /></i><span>{way.say}</span></div></>;
}
