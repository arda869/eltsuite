import { useEffect, useRef, useState, type RefObject } from 'react';
import type { MiniKind } from '../model';
import { freeSpot, runs, type Rect } from './spot';
import { firstTime, wasShown } from './kept';
import { ArrowKeys, HAND, Swipes } from '../guide/Guide';

// The first time somebody plays a game on this device, a hand with arrows shows how, with no words: the same hand as before Play
// (guide/Guide.tsx). A game that is steered shows the arrow keys where there is no touch. It stands where nothing is written and
// nothing can be pressed, so it never covers an answer or points at one. It goes at the first touch or key, or by itself.

type Way = { how: 'tap' | 'swipe' | 'drag'; say: string };
const WAYS: Partial<Record<MiniKind, Way>> = {
  track: { how: 'swipe', say: 'Swipe to run' }, maze: { how: 'swipe', say: 'Swipe to run' }, sort: { how: 'drag', say: 'Drag the word' },
  bridge: { how: 'tap', say: 'Tap the letters' }, train: { how: 'tap', say: 'Tap the words' }, echo: { how: 'tap', say: 'Tap the words' }, bugs: { how: 'tap', say: 'Tap a wrong word' },
  drums: { how: 'tap', say: 'Tap the drums' }, potato: { how: 'tap', say: 'Tap to pass it on' }, noughts: { how: 'tap', say: 'Tap a square' }, safari: { how: 'tap', say: 'Listen, then tap' }, odd: { how: 'tap', say: 'Tap the odd one' },
};
const wayOf = (game: MiniKind): Way => WAYS[game] ?? { how: 'tap', say: 'Tap the answer' };
const Hand = () => <svg viewBox="0 0 48 60" aria-hidden="true"><path d={HAND} /></svg>;

/** How long it stays when nobody touches anything, in ms, and how often it looks whether something has come where it is. */
const STAYS = 5200, LOOKS = 220;
/** What it keeps clear of: all that is read, and all that can be pressed. */
const TAKEN = '.riv-card, .mini-tools button, .mini-hit, .mini-plate, .mini-facts .mini-pill, .mini-dots, .mini-time, .mini-over button, .mini-over input, .mini-over p, .mini-note, .mini-steer button, .mini-quiz button, .mini-quiz-ask > div, .mini-quiz-line, .tp-pips, .pp-go, .pp-wait, .mini-plain button, .mini-plain p, .mini-plain i';

export function Finger({ game, root, on, plain }: { game: MiniKind; root: RefObject<HTMLElement | null>; /** It is being played: the count is over and there is something to answer. */ on: boolean; plain: boolean }) {
  const [first] = useState(() => firstTime(game)), [spot, setSpot] = useState<Rect | null>(null), [told, setTold] = useState(''), over = useRef(!first), way = wayOf(game), keys = way.how === 'swipe' && !matchMedia('(pointer: coarse)').matches;
  useEffect(() => {
    const r = root.current; if (!on || over.current || !r) return;
    const sizes = way.how === 'tap' ? [[84, 92], [84, 62]] : way.how === 'swipe' ? [[186, 130], [143, 100], [103, 72]] : [[186, 92], [186, 62]]; let at: Rect | null = null;
    const look = () => {
      const b = r.getBoundingClientRect(), ground = r.querySelector('.tp-ground')?.getBoundingClientRect(), high = ground ? Math.min(b.height, ground.bottom - b.top) : b.height, taken = [...r.querySelectorAll(TAKEN)].map((e) => e.getBoundingClientRect()).filter((x) => x.width > 2 && x.height > 2).map((x) => ({ x: x.left - b.left, y: x.top - b.top, w: x.width, h: x.height })), part = (x: Rect | null) => (x && game === 'track' ? [{ x: x.x * b.width, y: x.y * b.height, w: x.w * b.width, h: x.h * b.height }] : []);
      taken.push(...part(runs.at));
      // In the maze the runner starts in the middle.
      const m = game === 'maze' ? r.querySelector('.mini-pad')?.getBoundingClientRect() : null, middle = m ? [{ x: m.left - b.left + m.width * 0.36, y: m.top - b.top + m.height * 0.28, w: m.width * 0.28, h: m.height * 0.44 }] : [];
      // Well away from everything if there is such a place, so it seems to choose nothing.
      const place = (full: Rect[]) => [36, 8].flatMap((room) => sizes.map(([x, y]) => [room, x, y])).reduce<Rect | null>((had, [room, x, y]) => had ?? freeSpot(b.width, high, x, y, full, at, room), null), next = place([...taken, ...part(runs.row), ...middle]) ?? place(taken); if (next?.x !== at?.x || next?.y !== at?.y) { at = next; setSpot(next); }
    };
    const end = () => { over.current = true; setSpot(null); window.clearInterval(t); window.clearTimeout(gone); wasShown(game); };
    look(); setTold((keys ? 'Use the arrow keys' : way.say) + '.');
    const t = window.setInterval(look, LOOKS), gone = window.setTimeout(end, STAYS);
    r.addEventListener('pointerdown', end, { capture: true, once: true }); r.addEventListener('keydown', end, { capture: true, once: true });
    return () => { window.clearInterval(t); window.clearTimeout(gone); r.removeEventListener('pointerdown', end, true); r.removeEventListener('keydown', end, true); setSpot(null); };
  }, [on, plain]); // eslint-disable-line react-hooks/exhaustive-deps
  // Said on its own: the question is said at the same moment.
  const said = first && <p className="mini-said" aria-live="polite">{told}</p>;
  if (!spot) return said;
  return <>{said}<div key={`${spot.x}:${spot.y}`} className={'mini-finger is-' + way.how + (spot.h < 90 && way.how !== 'swipe' ? ' is-low' : '')} style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }} aria-hidden="true">{way.how === 'swipe' ? keys ? <ArrowKeys /> : <Swipes /> : <i><b /><Hand />{way.how === 'drag' && <svg className="mini-way" viewBox="0 0 88 20"><path d="M4 10H82M74 3l8 7-8 7" /></svg>}</i>}</div></>;
}
