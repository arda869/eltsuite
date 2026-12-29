import { useCallback, useEffect, useId, useRef } from 'react';
import { BODY, CURL, LIDS, SMILE } from './still';
import { endLive } from './live';
import { openSchwa, rest, setSchwa, schwa, useSchwa } from './store';
import { usePhone } from '../lib/useMedia';
import './schwa.css';

// Schwa's place in the bar, where Help used to be. Asleep it is this still picture and nothing runs. The
// pointer resting on it, or the keyboard, wakes it (wave.ts, loaded then). What it says,
// its window and Show me are drawn here too, but by Stage.tsx, which loads when they are needed.
/** How long the pointer rests on it before it wakes (ms): passing over does nothing. */
const RESTS = 120;
/** `start`: the bar of a start page or a place, the only one a phone has it on. */
export function SchwaSpot({ start }: { start?: boolean }) {
  const { on, now } = useSchwa(), phone = usePhone();
  const id = useId();
  const place = useCallback((el: HTMLSpanElement | null) => {
    if (el) return setSchwa({ spot: el });
    endLive();
    window.setTimeout(() => { if (schwa().spot && !schwa().spot!.isConnected) setSchwa({ spot: null }); });
  }, []);
  const visit = useRef({ over: false, key: false, here: false, timer: 0, rested: 0 }), mode = now.mode;
  const come = (by: 'over' | 'key') => {
    const h = visit.current;
    h[by] = true;
    if (h.here || (by === 'key' && Date.now() - h.rested < 600)) return; // the focus coming back from its window is not a visit
    h.here = true;
    window.clearTimeout(h.timer);
    h.timer = window.setTimeout(() => { void import('./wave').then((m) => { const el = schwa().spot; if (el && (h.over || h.key)) m.wake(el); }).catch(() => {}); }, RESTS);
  };
  const leave = (by: 'over' | 'key') => {
    const h = visit.current;
    h[by] = false;
    if (h.over || h.key && h.here) return;
    h.here = false;
    window.clearTimeout(h.timer);
    if (schwa().spot?.dataset.live !== undefined) void import('./wave').then((m) => { if (!h.over && !h.key) m.doze(); }).catch(() => {});
  };
  // Something else is on: the one in the window, or beside a tip, goes on from its pose (live.ts). If none came, it goes.
  useEffect(() => {
    const h = visit.current;
    if (mode === 'doze') return;
    window.clearTimeout(h.timer);
    const t = window.setTimeout(endLive, 3000);
    return () => { window.clearTimeout(t); h.rested = Date.now(); h.here = false; };
  }, [mode]);
  useEffect(() => () => window.clearTimeout(visit.current.timer), []);
  if (!on || (phone && !start)) return null;
  const open = now.mode === 'open', away = now.mode !== 'doze';
  return (
    <span className={'sw-spot is-' + now.mode} ref={place}>
      <button type="button" className="sw-btn" aria-label="Ask Schwa about ELT Suite" aria-haspopup="dialog" aria-expanded={open} data-tip={away ? undefined : 'Ask about ELT Suite'} onClick={() => (open ? rest() : openSchwa())} onKeyDown={(e) => { if (open && e.key === 'Escape') rest(); /* its window is still loading: once it is there, Escape is the window's */ }}
        onPointerEnter={(e) => { if (e.pointerType !== 'touch') come('over'); }} onPointerLeave={() => leave('over')} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) come('key'); }} onBlur={() => leave('key')}>
        <svg className="sw-still" width="32" height="35" viewBox="-138 -258 250 274" aria-hidden="true">
          <ellipse className="sw-shade" cx="-6" cy="1" rx="74" ry="11" />
          <g className="sw-body" transform="translate(-21.75 1.8) rotate(-15 0 -84)">
            <mask id={id} maskUnits="userSpaceOnUse" x="-260" y="-420" width="520" height="460"><path d="M-260-420h520v460h-520z" fill="#fff" /><path d={SMILE} /></mask>
            <g mask={`url(#${id})`}>
              <g fill="#cb5f3b"><path d={BODY} /><path d={CURL} /></g>
              <g fill="#f28b5b" transform="translate(0 -8)"><path d={BODY} /><path d={CURL} /></g>
            </g>
            {LIDS.map((d) => <path key={d} d={d} fill="none" stroke="#2f2a26" strokeWidth="6" strokeLinecap="round" />)}
          </g>
        </svg>
      </button>
    </span>
  );
}
