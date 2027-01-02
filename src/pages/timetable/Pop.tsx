import { Window } from '../../components/Window';
import { PhoneSheet } from '../../components/phone';
import { useBackCloses } from '../../lib/touch';
import { usePhone } from '../../lib/useMedia';
import { keepClear } from '../../components/windowPlace';
import type { Verb } from '../../lib/scopeWords';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// A card that opens beside what was clicked, as in Google Calendar: to the right if there is
// room, else to the left, else below. On a phone it is a sheet, as everything that opens there is.

export type Anchor = { left: number; top: number; right: number; bottom: number };
export const rectOf = (el: Element | null | undefined): Anchor | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};

// Moving a window by a handle, to see what is behind it: returns the offset and the handle's
// pointer handler. Phones keep their sheets where they are.
export function useMove() {
  const [off, setOff] = useState({ x: 0, y: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || window.innerWidth < 640 || (e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    e.preventDefault();
    const sx = e.clientX - off.x;
    const sy = e.clientY - off.y;
    const box = (e.currentTarget as HTMLElement).closest<HTMLElement>('[role="dialog"]');
    const r = box?.getBoundingClientRect();
    const move = (m: PointerEvent) => {
      let x = m.clientX - sx;
      let y = m.clientY - sy;
      // Keep a corner of it on the screen.
      if (r) {
        x = Math.max(-r.left - r.width + 80 + off.x, Math.min(window.innerWidth - r.left - 80 + off.x, x));
        y = Math.max(-r.top + 8 + off.y, Math.min(window.innerHeight - r.top - 40 + off.y, y));
      }
      setOff({ x, y });
    };
    const up = () => (window.removeEventListener('pointermove', move), window.removeEventListener('pointerup', up), document.body.classList.remove('ttb-moving'));
    document.body.classList.add('ttb-moving');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { off, onPointerDown, style: off.x || off.y ? { transform: `translate(${off.x}px, ${off.y}px)` } : undefined };
}

// Clicks in these are not "outside": menus, drop-down lists and tooltips open in their own layer.
const INSIDE = '.ttb-toast, .undo-toast-wrap, .wn-toast-wrap, .sel-list, .pick-over, .ctx-menu, .ctx-scrim, .tip-float, .wn-back';

type PopProps = { at: Anchor; onClose: () => void; label: string; className?: string; children: ReactNode; width?: number };
export function Pop(props: PopProps) {
  return usePhone() ? <PhoneSheet title={props.label} onClose={props.onClose} className={'ttb-pop-sheet ' + (props.className ?? '')}>{props.children}</PhoneSheet> : <Beside {...props} />;
}

function Beside({ at, onClose, label, className = '', children, width = 360 }: PopProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const mv = useMove();
  const back = useRef<HTMLElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useBackCloses(true, onClose);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 10;
    let left: number;
    let top: number;
    // Beside what was clicked; for something wide, like a row in the schedule, under it.
    if (at.right - at.left > 420) left = Math.max(8, Math.min(vw - w - 8, at.left + 120));
    else if (at.right + gap + w <= vw - 8) left = at.right + gap;
    else if (at.left - gap - w >= 8) left = at.left - gap - w;
    else left = Math.max(8, Math.min(vw - w - 8, (at.left + at.right) / 2 - w / 2));
    const beside = left >= at.right || left + w <= at.left;
    if (beside) top = Math.max(8, Math.min(vh - h - 8, at.top));
    else top = at.bottom + gap + h <= vh - 8 ? at.bottom + gap : Math.max(8, at.top - gap - h);
    setPos({ left, top });
  }, [at.left, at.top, at.right, at.bottom]);
  useEffect(() => (pos && ref.current ? keepClear(ref.current) : undefined), [pos]);
  useEffect(() => {
    back.current = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el;
    first?.focus({ preventScroll: true });
    const down = (e: MouseEvent) => {
      const t = e.target as Element;
      if (el?.contains(t) || t.closest?.(INSIDE)) return;
      close.current();
    };
    const key = (e: KeyboardEvent) => {
      // Escape closes an open drop-down first, then the card.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.wn-back:not(.wn-hidden), .sel-list, .pick-over, .ctx-menu')) return;
      e.preventDefault();
      close.current();
    };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      document.removeEventListener('keydown', key);
      if (back.current?.isConnected && document.activeElement && (document.activeElement === document.body || el?.contains(document.activeElement))) back.current.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div ref={ref} role="dialog" aria-label={label} tabIndex={-1} className={'ttb-pop ' + className + (pos ? ' in' : '')} style={{ width, left: (pos?.left ?? -9999) + mv.off.x, top: (pos?.top ?? 0) + mv.off.y }}>
      <span className="ttb-grip" data-swiped="" onPointerDown={mv.onPointerDown} aria-hidden="true" title="Drag to move" />
      {children}
    </div>,
    document.body,
  );
}

// "This one, this one and the ones after, or every time?" for a repeating class or meeting.
export type Scope = 'one' | 'later' | 'all';
// ends: it is the first of its times or the last, where the one in the middle would say the same as another.
// says: what each choice covers, in days and numbers (lib/scopeWords.ts).
export type ScopeReq = { verb: Verb; title: string; day: string; /** The day in full. */ long: string; ends: boolean; says: { later: string; all: string }; resolve: (v: Scope | null) => void };
export function ScopeAsk({ req, onDone }: { req: ScopeReq; onDone: () => void }) {
  const [v, setV] = useState<Scope>('one');
  const done = (r: Scope | null) => (req.resolve(r), onDone());
  return (
    <Window title={req.verb === 'Cancel' ? `Cancel the lesson on ${req.long}?` : <>{req.verb} “{req.title}”</>} label={`${req.verb} a repeating session`} size="xs" className="ttb-scope" onClose={() => done(null)} onSubmit={() => done(v)}
      actions={<>
        <button type="button" className="btn" onClick={() => done(null)}>
            {req.verb === 'Cancel' ? 'Back' : 'Cancel'}
          </button>
          <button type="submit" className="btn primary">
            {req.verb === 'Cancel' ? (v === 'one' ? 'Cancel the lesson' : 'Cancel the lessons') : req.verb}
          </button>
      </>}
    >
      <div className="ttb-scope-opts" role="radiogroup" aria-label="Which">
          {(
            [
              ['one', 'Only this one', req.day],
              ...(req.ends ? [] : [['later', 'This one and the ones after', req.says.later]]),
              ...(req.verb === 'Cancel' ? [] : [['all', 'Every time', req.says.all]]),
            ] as [Scope, string, string][]
          ).map(([k, l, h], i) => (
            <button key={k} type="button" role="radio" aria-checked={v === k} className={v === k ? 'on' : ''} onClick={() => setV(k)} data-autofocus={i === 0 || undefined} autoFocus={i === 0}>
              <i aria-hidden="true" />
              <span>
                <b>{l}</b>
                <span className="hint">{h}</span>
              </span>
            </button>
          ))}
        </div>
    </Window>
  );
}

// A short note at the bottom, with Undo. tell: the class whose learners may want to know; again: they have a message that is wrong now.
export type Toast = { id: number; text: string; undo?: () => Promise<unknown> | void; tell?: string; /** More classes to tell after that one. */ more?: string[]; again?: boolean; /** The class that has just been told. */ sent?: string };
export function ToastBar({ toast, onTell, onDone }: { toast: Toast; onTell?: () => void; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, onTell ? 12000 : 7000);
    return () => window.clearTimeout(t);
  }, [toast.id, !!onTell]); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className={'ttb-toast' + (onTell ? ' has-tell' : '')} role="status" key={toast.id}>
      <span>{toast.sent && `Sent to ${toast.sent}. `}{toast.text}</span>
      {toast.undo && (
        <button type="button" onClick={() => (void toast.undo?.(), onDone())}>
          Undo
        </button>
      )}
      {onTell && <button type="button" onClick={onTell}>{toast.again ? 'Tell them again' : 'Tell the class'}</button>}
      <button type="button" className="ttb-toast-x" aria-label="Close" onClick={onDone}>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>,
    document.body,
  );
}
