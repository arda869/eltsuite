import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { waiting, type Look } from '../lib/waiting';
import { isMaking, leaveMaking, setGoTo } from '../lib/useMaking';
import { useLeaving } from '../lib/leaving';
import { AppLogo } from './AppGrid';
import { FileIcon } from './FileIcon';
import './waiting.css';

const SLOW = 'This is taking longer than usual. Keep this page open.';

/** While `on`, the waiting screen stays if it is there; with a `look` it comes if it isn't. `most`: no longer than this. */
export function useWaiting(on: boolean, look?: Look, most?: number) {
  const { kind, sub, line } = look ?? {};
  useLayoutEffect(() => {
    if (!on) return;
    const done = waiting.hold(kind ? { kind, sub, line: line! } : null);
    const t = most ? window.setTimeout(done, most) : 0;
    return () => { window.clearTimeout(t); done(); };
  }, [on, kind, sub, line, most]);
}
/** In place of a page or a part of one that is still being fetched. */
export function Opening({ kind = 'file', sub, line = 'Opening…' }: Partial<Look>) {
  useWaiting(true, { kind, sub, line });
  return null;
}

export function WaitingHost() {
  const w = useSyncExternalStore(waiting.watch, waiting.now);
  const navigate = useNavigate(), { pathname } = useLocation();
  const box = useRef<HTMLDivElement>(null), shown = !!w?.shown;
  useLeaving(box, shown, true);
  // Somewhere else, by a link or the browser's Back: what is still being made is made, and doesn't open over it.
  useEffect(() => { leaveMaking(pathname); }, [pathname]);
  useEffect(() => setGoTo((to) => navigate(to)), [navigate]);
  useEffect(() => {
    if (!shown) return;
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('.ask-scrim')) return;
      if (e.key === 'Escape') {
        const back = (window.history.state as { idx?: number } | null)?.idx;
        if (leaveMaking()) { /* the page is still here */ } else if (back) { waiting.stop(); navigate(-1); } else return;
      } else if (!isMaking() || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return;
      // The page behind can't be used by keyboard either while the file is made.
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [shown, navigate]);
  return (
    <>
      <span className="sr-only" role="status">{shown && w ? `${w.line}${w.slow ? ` ${SLOW}` : ''}` : ''}</span>
      {shown && w && (
        <div ref={box} className="waiting" data-kind={w.kind}>
          <div className="waiting-in" aria-hidden="true">
            <span className="waiting-ic">{w.kind === 'class' ? <AppLogo k="classes" size={88} /> : <FileIcon kind={w.kind} sub={w.sub} size={88} />}</span>
            <b>{w.line}</b>
            {w.slow && <span className="waiting-slow">{SLOW}</span>}
          </div>
        </div>
      )}
    </>
  );
}
