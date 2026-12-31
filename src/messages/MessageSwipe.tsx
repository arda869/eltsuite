import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { caught, glide, held, swipe, type Way } from '../lib/touch';
import { UiIcon } from '../components/UiIcon';

// On a phone a message moved to the right is replied to; your own moved to the left says when it was sent, delivered and
// read. One for the whole chat, inside the box that holds the messages (each has data-mid). `does`: what a message has.
const ENOUGH = 56, FAR = 60;
type Does = { reply?: () => void; info?: () => void };

export function MessageSwipe({ does }: { does: (id: string) => Does | null }) {
  const me = useRef<HTMLSpanElement>(null), asked = useRef(does), [way, setWay] = useState<{ el: HTMLElement; to: Way } | null>(null);
  asked.current = does;
  useEffect(() => {
    let el: HTMLElement | null = null, can: Does = {};
    // As far as it needs to go it follows the finger; from there it gives less and less.
    const seen = (d: number) => { const past = Math.max(0, Math.abs(d) - ENOUGH); return Math.sign(d) * (Math.abs(d) - past + held(past, false, ENOUGH * 4)); };
    const put = (d: number) => {
      if (!el) return;
      const x = seen(d), to = Math.sign(d) as Way, on = el;
      on.style.translate = d ? `${x}px 0` : ''; on.style.setProperty('--sure', String(Math.min(1, Math.abs(x) / FAR)));
      setWay((w) => (!to ? w : w?.el === on && w.to === to ? w : { el: on, to }));
    };
    return swipe(me.current!.parentElement!, {
      axis: 'x', size: ENOUGH * 4,
      may: (e) => {
        el = (e.target as Element).closest<HTMLElement>('[data-mid][data-hold]');
        const what = el && asked.current(el.dataset.mid!);
        if (what) can = what;
        return !!what;
      },
      can: (to) => !!(to > 0 ? can.reply : can.info),
      hold: (e) => { const was = el?.contains(e.target as Node) ? caught(el, 'x') : null; if (was) put(was.at); return was; },
      move: put,
      end: (to, d, speed) => {
        const on = el;
        if (!on) return;
        on.style.translate = '';
        if (d) glide(on, { from: { translate: `${seen(d)}px 0` }, to: { translate: '0px 0' }, speed }, () => { on.style.removeProperty('--sure'); setWay(null); });
        if (to > 0) can.reply?.(); else if (to < 0) can.info?.();
      },
    });
  }, []);
  return <>
    <span ref={me} hidden />
    {way?.el.isConnected && createPortal(<span className={'bub-swipe-ic ' + (way.to > 0 ? 'r' : 'l')} aria-hidden="true">{way.to > 0 ? <UiIcon name="reply" size={16} /> : 'i'}</span>, way.el)}
  </>;
}
