import { useEffect, useRef, useState } from 'react';
import type { Desk } from './desk';
import type { Line } from './line';
import { pageOf, RIM, type Place, type Shape } from './sizes';

// One device: a page of ours in a frame, at the size it has on the real thing, made smaller to fit. Its line to the desk
// is on the frame before the page loads. Should the frame ever come to hold a page that isn't a device, it is loaded
// again as one; until then that page reaches nothing (base/where.ts).

type Framed = HTMLIFrameElement & { line?: Line; /** The page waits for its line (frame/start.ts). */ given?: () => void };

/** The activity the teacher came from is on the screen as soon as the lesson has it. */
function toShow(el: Framed, id: string, on: () => boolean, tries = 40) {
  if (!on() || !tries) return;
  const found = el.contentDocument?.querySelector(`[data-at="${CSS.escape(id)}"]`);
  if (!found) return void setTimeout(() => toShow(el, id, on, tries - 1), 200);
  const { top, bottom } = found.getBoundingClientRect(), tall = el.contentWindow!.innerHeight;
  if (top > tall * 0.6 || bottom < 0) found.scrollIntoView({ block: 'start' });
}

/** Escape on a device is the desk's, unless the page on it is closing something with it. */
function escape(el: Framed) {
  const page = el.contentWindow!;
  let own = false;
  page.addEventListener('keydown', (e) => { own = e.key !== 'Escape' || !!page.document.querySelector('[role=menu], [role=listbox], [role=dialog], [role=alertdialog], .is-full') || !!(e.target as Element | null)?.closest?.('.mini'); }, true);
  page.addEventListener('keydown', (e) => { if (!own && !e.defaultPrevented) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
}

export function Device({ desk, person, taskId, shape, place, name, go, bare, toward = '', onReady, onAt }: { /** An activity to have in view when the page opens. */ toward?: string; /** The page's own size, with nothing drawn round it: the teacher's own phone is the device. */ bare?: [number, number]; /** Null while the lesson is being read: the page loads meanwhile. */ desk: Desk | null; person: string; taskId: string; shape: Shape; place: Place; name: string; /** Its turn to load. */ go: boolean; onReady: () => void; onAt?: (path: string) => void }) {
  const frame = useRef<Framed>(null), at = useRef<string | null>(null), tries = useRef(0);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [again, setAgain] = useState(0);
  const touch = shape.kind !== 'laptop', [w, h] = bare ?? pageOf(shape), rim = RIM[shape.kind];
  const told = useRef({ onReady, onAt });
  told.current = { onReady, onAt };
  useEffect(() => { at.current = null; tries.current = 0; }, [person]);
  // The page loads once. The desk may still be reading the lesson then, and gives the page its line when it has.
  useEffect(() => {
    const el = frame.current;
    if (!go || !el) return;
    el.src = '/device.html';
    const look = () => {
      try { if (!el.src || el.contentDocument?.documentElement.hasAttribute('data-device')) return el.src ? escape(el) : undefined; } catch { /* a page from elsewhere */ }
      if (el.line) setAgain((n) => n + 1);
    };
    el.addEventListener('load', look);
    return () => { el.removeEventListener('load', look); };
  }, [person, taskId, touch, go, again]);
  useEffect(() => {
    const el = frame.current;
    if (!go || !el || !desk) return;
    setReady(false); setFailed(false);
    let on = true, close = () => {};
    desk.connect(person, taskId, touch, at.current, (what, about) => {
      if (what === 'at' && about) { at.current = about; told.current.onAt?.(about); }
      if (what === 'ready' && on) { setReady(true); told.current.onReady(); if (toward) toShow(el, toward, () => on); }
      // Some of the app didn’t reach it. It is opened again, twice at most, then it says so.
      if (what === 'cannot' && on) { if (tries.current++ < 2) setAgain((n) => n + 1); else { setFailed(true); told.current.onReady(); } }
    }).then((made) => {
      if (!on) return made.close();
      close = made.close;
      el.line = made.line;
      el.given?.();
    }, () => { if (on) { setFailed(true); told.current.onReady(); } });
    return () => { on = false; close(); delete el.line; delete el.given; };
  }, [desk, person, taskId, touch, go, again]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`dv-body is-${shape.kind}${bare ? ' is-bare' : ''}`} style={bare ? { width: place.w, height: place.h } : { width: place.w, height: place.h, ['--rim' as string]: `${rim * place.scale}px`, ['--round' as string]: `${(shape.kind === 'phone' ? 44 : shape.kind === 'tablet' ? 30 : 16) * place.scale}px` }}>
      <div className="dv-screen">
        <iframe key={`${again} ${person} ${touch}`} ref={frame} title={name} data-device-frame="" sandbox="allow-same-origin allow-scripts allow-forms allow-modals" allow="camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'; autoplay *; fullscreen 'none'"
          style={{ width: w, height: h, transform: `scale(${place.scale})` }} />
        {!ready && !failed && <div className="dv-wait" role="status"><span>One moment…</span></div>}
        {failed && <div className="dv-wait"><span>We couldn’t open this device. Check your connection.</span><button type="button" className="btn small-btn" onClick={() => { tries.current = 0; setAgain((n) => n + 1); }}>Try again</button></div>}
      </div>
    </div>
  );
}
