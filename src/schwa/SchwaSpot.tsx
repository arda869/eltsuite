import { useCallback, useId } from 'react';
import { BODY, CURL, LIDS, SMILE } from './still';
import { openSchwa, rest, setSchwa, schwa, useSchwa } from './store';
import { usePhone } from '../lib/useMedia';
import './schwa.css';

// Schwa's place in the bar, where Help used to be. Asleep it is this still picture and nothing runs. What it says,
// its window and Show me are drawn here too, but by Stage.tsx, which loads when they are needed.
/** `start`: the bar of a start page or a place, the only one a phone has it on. */
export function SchwaSpot({ start }: { start?: boolean }) {
  const { on, now } = useSchwa(), phone = usePhone();
  const id = useId();
  const place = useCallback((el: HTMLSpanElement | null) => {
    if (el) setSchwa({ spot: el });
    else window.setTimeout(() => { if (schwa().spot && !schwa().spot!.isConnected) setSchwa({ spot: null }); });
  }, []);
  if (!on || (phone && !start)) return null;
  const open = now.mode === 'open', away = now.mode !== 'doze';
  return (
    <span className={'sw-spot is-' + now.mode} ref={place}>
      <button type="button" className="sw-btn" aria-label="Ask Schwa about ELT Suite" aria-haspopup="dialog" aria-expanded={open} data-tip={away ? undefined : 'Ask about ELT Suite'} onClick={() => (open ? rest() : openSchwa())}>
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
