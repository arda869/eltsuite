import { useLayoutEffect, type RefObject } from 'react';

/**
 * The room a game has on a phone, upright or on its side, where a lesson is one long page (frame.css): from its top to
 * the rows held at the foot of the screen. Where too little is left under the lesson's heading, the game takes the
 * whole screen above those rows instead, and comes into view when it starts. Sets --room, which the styles use as the
 * height. On a computer, and in a preview, useFitFrame does this.
 */
export function useRoom(ref: RefObject<HTMLElement | null>, playing: boolean) {
  useLayoutEffect(() => {
    const el = ref.current, layout = el?.closest<HTMLElement>('.lesson-layout.learner');
    if (!el || !layout) return;
    let shown = false, offered = false, raf = 0;
    const measure = () => {
      raf = 0;
      if (window.innerWidth > 900 && window.innerHeight > 500) { el.style.removeProperty('--room'); return; }
      const scale = (el as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1, side = window.innerHeight <= 500;
      const foot = layout.querySelector<HTMLElement>('.frame-foot')?.offsetHeight ?? 0, live = side ? 0 : layout.querySelector<HTMLElement>('.live-float')?.offsetHeight ?? 0;
      const bar = layout.parentElement?.querySelector<HTMLElement>(':scope > .topbar'), held = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0; // a bar that stays at the top covers what is under it
      const top = el.getBoundingClientRect().top + window.scrollY, offer = layout.querySelector<HTMLElement>('.ca-own-game'), over = offer ? el.getBoundingClientRect().top - offer.getBoundingClientRect().top : 0; // “Play on your own” stays in view above the game
      const whole = window.innerHeight - held - foot - live - 12 - over, below = whole + held + over - top, fits = below >= 480;
      el.style.setProperty('--room', `${Math.max(side ? 260 : 380, fits ? below : whole) / scale}px`);
      if (!fits && playing && (!shown || (over && !offered))) { shown = true; offered = !!over; window.scrollTo({ top: Math.max(0, top - over - held - 6), behavior: 'auto' }); }
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    const ro = new ResizeObserver(ask); ro.observe(layout);
    window.addEventListener('resize', ask);
    return () => { ro.disconnect(); window.removeEventListener('resize', ask); if (raf) cancelAnimationFrame(raf); };
  }, [ref, playing]);
}
