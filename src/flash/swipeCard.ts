import { type RefObject } from 'react';
import { glide, useSwipe, type Way } from '../lib/touch';
import { lessMotion } from '../lib/motion';

// A card under the finger: it goes with it, turning a little, and lets go again. `ref` is the card's place; the card
// (.fc) moves in it, and the words of the way it is going (.st-way) show more the further it is. `leaves`: the screen
// has the card go by itself (Flashcards), so it is left where the finger let it go.
export function useCardSwipe(ref: RefObject<HTMLElement>, on: boolean, { can, done, leaves }: { can?: (way: 1 | -1) => boolean; done: (way: 1 | -1) => void; leaves?: boolean }, card: unknown) {
  const at = (d: number) => {
    const place = ref.current, fc = place?.querySelector<HTMLElement>('.fc');
    if (!place || !fc) return;
    fc.style.translate = d ? `${d}px 0` : ''; fc.style.rotate = d && !lessMotion() ? `${d / 28}deg` : '';
    place.style.setProperty('--dx', `${d}px`); place.style.setProperty('--turn', fc.style.rotate || '0deg');
    place.style.setProperty('--sure', String(Math.min(1, Math.abs(d) / 90)));
    if (d) place.dataset.going = d > 0 ? 'right' : 'left'; else delete place.dataset.going;
  };
  useSwipe(ref, on, {
    axis: 'x', can, move: at,
    end: (way: Way, d) => {
      const fc = ref.current?.querySelector<HTMLElement>('.fc');
      if (way && leaves) return done(way);
      const left = { translate: `${d}px 0`, rotate: `${d / 28}deg` };
      at(0);
      if (fc) glide(fc, { from: left, to: way ? { translate: `${way * window.innerWidth}px 0`, rotate: `${way * 12}deg` } : { translate: '0px 0', rotate: '0deg' } }, () => { if (way) done(way); });
    },
  }, card);
}
