import { useRef, type RefObject } from 'react';
import { caught, glide, useSwipe, type Way } from '../lib/touch';
import { lessMotion } from '../lib/motion';

// A card under the finger: it goes with it, turning a little, and lets go again. `ref` is the card's place; the card
// (.fc) moves in it, and the words of the way it is going (.st-way) show more the further it is. `done` is asked once the
// card has gone: until then a finger can take it back.
export function useCardSwipe(ref: RefObject<HTMLElement>, on: boolean, { can, done, may }: { can?: (way: 1 | -1) => boolean; done: (way: 1 | -1) => void; /** Where a finger may start: not on something that is dragged itself. */ may?: (e: PointerEvent) => boolean }, card: unknown) {
  const newest = useRef(done);
  newest.current = done;
  const sure = (d: number) => Math.min(1, Math.abs(d) / 90);
  const at = (d: number) => {
    const place = ref.current, fc = place?.querySelector<HTMLElement>('.fc');
    if (!place || !fc) return;
    fc.style.translate = d ? `${d}px 0` : ''; fc.style.rotate = d && !lessMotion() ? `${d / 28}deg` : '';
    place.style.setProperty('--dx', `${d}px`); place.style.setProperty('--turn', fc.style.rotate || '0deg');
    place.style.setProperty('--sure', String(sure(d)));
    if (d) place.dataset.going = d > 0 ? 'right' : 'left'; else delete place.dataset.going;
  };
  // On a phone the words are on the card, and go with it.
  const words = () => [...(ref.current?.querySelectorAll<HTMLElement>('.fcp .st-way') ?? [])];
  useSwipe(ref, on, {
    axis: 'x', can, may, move: at,
    hold: () => {
      const fc = ref.current?.querySelector<HTMLElement>('.fc'), was = fc ? caught(fc, 'x') : null;
      if (was) { words().forEach((el) => caught(el, 'x')); at(was.at); }
      return was;
    },
    end: (way: Way, d, speed) => {
      const place = ref.current, fc = place?.querySelector<HTMLElement>('.fc');
      if (!place || !fc || !d) return at(0);
      const to = way * window.innerWidth, from = { translate: `${d}px 0`, rotate: `${d / 28}deg` }, goes = { translate: `${to}px 0`, rotate: `${way * 12}deg` };
      // What says which way it goes, and the next card under it, stay until it is there.
      fc.style.translate = way ? `${to}px 0` : ''; fc.style.rotate = '';
      place.style.setProperty('--dx', '0px'); place.style.setProperty('--turn', '0deg');
      for (const el of words()) glide(el, { from, to: goes, speed, leaves: !!way });
      if (!way) place.style.setProperty('--sure', '0');
      glide(fc, { from, to: goes, speed, leaves: !!way }, () => { if (way) newest.current(way); if (fc.isConnected) at(0); });
    },
  }, card);
}
