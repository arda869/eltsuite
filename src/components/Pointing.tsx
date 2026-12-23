import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { findPointed, covers, pointAt, type Found, type Pointed } from '../lib/pointAt';
import type { Here, Pointers, Pointing as Said } from '../lib/copyStore';
import './pointing.css';

// Seeing what the others in the same copy point at and click, while a task is taught live. The thing itself
// lights up on every screen (pointAt.ts), with the person's name beside it; the teacher's is the strongest.
// It lies over the task, catches no clicks and moves nothing.

/** Hovers go out at most this often; the same thing again only while the pointer still moves over it. */
const EVERY = 125, AGAIN = 1800;
/** How long a mark stays after the last word from that person, and how long it takes to fade. */
const STAYS = 2500, FADES = 400;
const PLACES = '.frame-head, .frame-body', NOT_THE_TASK = '.task-tools, .cp-cursors, .frame-foot';
const frameOf = (body: HTMLElement | null) => body?.closest<HTMLElement>('.frame-inner') ?? body;

/** Says what this person points at. Nothing is said while nobody else is there to see it. */
export function usePointing({ body, version, teacher, seen, point }: { body: RefObject<HTMLElement>; version: string; teacher: boolean; seen: boolean; point: ((h: Said | null, version: string) => void) | null }) {
  useEffect(() => {
    const frame = frameOf(body.current);
    if (!frame || !seen || !point) return;
    const doc = frame.ownerDocument;
    let last = '', lastAt = 0, on = false, n = Date.now(), timer = 0, at: { t: Element; x: number; y: number } | null = null;
    const stop = () => { window.clearTimeout(timer); timer = 0; at = null; if (on) point(null, version); on = false; last = ''; };
    const say = (click: boolean) => {
      window.clearTimeout(timer); timer = 0;
      const p: Pointed | null = at && at.t.isConnected && at.t.closest(PLACES) && !at.t.closest(NOT_THE_TASK) ? pointAt(at.t, at.x, at.y, frame, teacher) : null;
      if (!p) { if (on) point(null, version); on = false; last = ''; return; }
      const j = JSON.stringify(p), now = Date.now();
      if (!click && j === last && now - lastAt < AGAIN) return;
      n = Math.max(n + 1, now); last = j; lastAt = now; on = true;
      point({ ...p, n, ...(click ? { c: n } : {}) }, version);
    };
    const move = (e: PointerEvent | DragEvent) => {
      if ('pointerType' in e && e.pointerType === 'touch') return;
      // The page moving under a still pointer is not pointing.
      if (at && at.x === e.clientX && at.y === e.clientY) return;
      at = { t: e.target as Element, x: e.clientX, y: e.clientY };
      if (!timer) timer = window.setTimeout(() => say(false), Math.max(0, EVERY - (Date.now() - lastAt)));
    };
    const press = (e: PointerEvent) => { at = { t: e.target as Element, x: e.clientX, y: e.clientY }; say(true); };
    // Without a mouse: Enter or Space on a button, and the control reached with Tab.
    const middle = (t: Element) => { const r = t.getBoundingClientRect(); at = { t, x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const click = (e: MouseEvent) => { if (e.detail === 0 && e.isTrusted) { middle(e.target as Element); say(true); } };
    const focus = (e: FocusEvent) => { const t = e.target as Element; if (t.matches(':focus-visible') && !t.matches('input, textarea, [contenteditable=true]')) { middle(t); say(false); } };
    // Someone who types is shown by their typing cursor.
    const typed = (e: Event) => { if ((e.target as Element).matches('input:not([type=radio]):not([type=checkbox]):not([type=range]), textarea, [contenteditable=true]')) stop(); };
    const away = () => { if (doc.hidden) stop(); };
    frame.addEventListener('pointermove', move); frame.addEventListener('dragover', move); frame.addEventListener('pointerdown', press, true);
    frame.addEventListener('click', click, true); frame.addEventListener('focusin', focus); frame.addEventListener('input', typed);
    frame.addEventListener('pointerleave', leave); doc.addEventListener('visibilitychange', away);
    // A finger lifted is not someone leaving: what they tapped stays a moment.
    function leave(e: PointerEvent) { if (e.pointerType !== 'touch') stop(); }
    return () => {
      stop();
      frame.removeEventListener('pointermove', move); frame.removeEventListener('dragover', move); frame.removeEventListener('pointerdown', press, true);
      frame.removeEventListener('click', click, true); frame.removeEventListener('focusin', focus); frame.removeEventListener('input', typed);
      frame.removeEventListener('pointerleave', leave); doc.removeEventListener('visibilitychange', away);
    };
  }, [body, version, teacher, seen, point]);
}

type Mark = { uid: string; k: string; x?: number; y?: number; name: string; teacher: boolean; tint: string; until: number; pulse: number };

/** Shows what the others point at. `onShown` hears who is shown now, so nobody has two names on the screen. */
export function PointingLayer({ body, people, self, version, pointers, look, onShown }: {
  body: RefObject<HTMLElement>; people: Record<string, Here>; self: string; version: string; pointers: Pointers;
  look: (uid: string, p: Here) => { name: string; tint: string }; onShown: (uids: string) => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [now, setNow] = useState(0);
  const who = useRef({ people, look });
  who.current = { people, look };
  useLayoutEffect(() => setHost(body.current?.closest<HTMLElement>('.task-frame') ?? null), [body]);

  useEffect(() => {
    // What was pointed at before this screen opened is over.
    let seen: Record<string, number> | null = null;
    const clicks: Record<string, number | undefined> = {};
    const hear = () => {
      const all = pointers.now();
      if (!all) return;
      const first = !seen, fresh: Mark[] = [];
      for (const [uid, h] of Object.entries(all)) {
        const p = who.current.people[uid];
        if (uid === self || h.n === seen?.[uid]) continue;
        const pulse = h.c && h.c !== clicks[uid] ? h.c : 0;
        clicks[uid] = h.c;
        if (first || !p || !h.k) continue;
        fresh.push({ uid, k: h.k, x: h.x, y: h.y, teacher: !!p.teacher, ...who.current.look(uid, p), until: Date.now() + STAYS, pulse });
      }
      seen = Object.fromEntries(Object.entries(all).map(([uid, h]) => [uid, h.n]));
      // Gone, or pointing at nothing now: taken off at once.
      setMarks((was) => {
        const kept = was.filter((m) => all[m.uid] && !fresh.some((f) => f.uid === m.uid));
        return fresh.length || kept.length !== was.length ? [...kept, ...fresh] : was;
      });
    };
    hear();
    const off = pointers.watch(hear);
    return () => { off(); setMarks([]); };
  }, [pointers, self, version]);

  // Someone on another version of the task sees other words: their pointing means nothing here.
  const here = marks.filter((m) => people[m.uid] && people[m.uid].v === version && m.until + FADES > now);
  const next = here.length ? Math.min(...here.map((m) => (m.until > now ? m.until : m.until + FADES))) : 0;
  useEffect(() => {
    if (!next) return;
    const t = window.setTimeout(() => setNow(Date.now()), Math.max(20, next - Date.now() + 10));
    return () => window.clearTimeout(t);
  }, [next]);
  const shown = here.map((m) => m.uid).sort().join();
  useEffect(() => onShown(shown), [shown, onShown]);

  // Several people on one thing share one place: their names stand side by side.
  const groups = new Map<string, Mark[]>();
  for (const m of [...here].sort((a, b) => Number(b.teacher) - Number(a.teacher) || (a.uid < b.uid ? -1 : 1))) {
    const key = m.x === undefined ? m.k : `${m.k}@${m.uid}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const list = JSON.stringify([...groups].map(([key, g]) => [key, g[0].k, g[0].x, g[0].y]));
  useLayoutEffect(() => {
    const frame = frameOf(body.current), l = layer.current;
    if (!frame || !l || list === '[]') return;
    const found = new Map<string, { at: Found | null; tried: number }>();
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const o = l.getBoundingClientRect();
      for (const [key, k, x, y] of JSON.parse(list) as [string, string, number | null | undefined, number | null | undefined][]) {
        const box = [...l.children].find((c) => (c as HTMLElement).dataset.k === key) as HTMLElement | undefined;
        if (!box) continue;
        let f = found.get(key);
        // Looked for again when the page has drawn it anew, or a little later when it isn't there yet.
        if (!f || (f.at ? !f.at.el.isConnected || (f.at.word && !f.at.word.startContainer.isConnected) : Date.now() - f.tried > 300)) { f = { at: findPointed(k, frame), tried: Date.now() }; found.set(key, f); }
        const spot = typeof x === 'number' && typeof y === 'number';
        let r = f.at ? (f.at.word ?? f.at.el).getBoundingClientRect() : null;
        if (r && spot) r = new DOMRect(r.left + x * r.width, r.top + y * r.height, 0, 0);
        const c = f.at && r ? visible(f.at.el, o) : null;
        const left = r && c ? Math.max(r.left, c.left) : 0, right = r && c ? Math.min(r.right, c.right) : -1, top = r && c ? Math.max(r.top, c.top) : 0, bottom = r && c ? Math.min(r.bottom, c.bottom) : -1;
        const on = !!r && !!c && right >= left && bottom >= top && (spot || (r.width > 0 && r.height > 0));
        box.style.visibility = on ? '' : 'hidden';
        if (!on) continue;
        box.style.transform = `translate(${left - o.left}px, ${top - o.top}px)`;
        box.style.width = `${right - left}px`; box.style.height = `${bottom - top}px`;
        // The names go outside the thing, where they cover the least: beside it when that is free, else above it,
        // or below it when there is no room; never off the screen. A thing that stays put keeps its names where they are.
        const tags = box.querySelector<HTMLElement>('.pt-tags')!, w = tags.offsetWidth, h = tags.offsetHeight;
        const sig = [left, top, right, bottom, w, h].map(Math.round).join();
        if (tags.dataset.at === sig) continue;
        tags.dataset.at = sig;
        const gap = 8, start = left + (spot ? 12 : 0);
        const end = right - w - (spot ? 12 : 0), mid = (top + bottom - h) / 2, above = top - h - gap, below = bottom + gap + (spot ? 10 : 0);
        const sides = [[right + gap + (spot ? 8 : 6), mid], [start, above], [start, below], [end, above], [end, below], [left - w - gap - 4, mid]]
          .filter(([tx, ty]) => tx >= c!.left + 2 && tx + w <= c!.right - 2 && ty >= c!.top + 2 && ty + h <= c!.bottom - 2)
          .map((at) => ({ at, on: covers({ left: at[0], top: at[1], width: w, height: h }, frame) }));
        const [tx, ty] = sides.sort((p, q) => p.on - q.on)[0]?.at ?? [start, top - h - gap >= c!.top + 2 ? above : below];
        tags.style.transform = `translate(${Math.max(c!.left + 2, Math.min(tx, c!.right - w - 2)) - left}px, ${Math.max(c!.top + 2, Math.min(ty, c!.bottom - h - 2)) - top}px)`;
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [body, list, host]);

  if (!host) return null;
  return createPortal(
    <div ref={layer} className="pt-layer" aria-hidden="true">
      {[...groups].map(([key, g]) => (
        <div key={key} data-k={key} className={'pt-mark' + (g[0].teacher ? ' is-teacher' : '') + (g[0].x === undefined ? '' : ' is-spot') + (g.every((m) => m.until <= now) ? ' is-fading' : '')} style={{ visibility: 'hidden' }}>
          {g.map((m, i) => (
            <span key={m.uid} className={'pt-one' + (m.teacher ? ' is-teacher' : '') + (m.until <= now ? ' is-fading' : '')} data-who={m.uid} style={{ ['--c' as string]: m.tint, ['--i' as string]: g[0].teacher && i ? i + 1 : i }}>
              {m.x === undefined && <i className="pt-ring" />}
              {!!m.pulse && <i key={m.pulse} className="pt-pulse" />}
              {(m.teacher || m.x !== undefined) && <svg className="pt-arrow" viewBox="0 0 24 24"><path d="M4 2.5 20 11l-7 2.2L9.6 20z" /></svg>}
            </span>
          ))}
          <span className="pt-tags">{g.map((m) => <b key={m.uid} className={(m.teacher ? 'is-teacher' : '') + (m.until <= now ? ' is-fading' : '')} style={{ ['--c' as string]: m.tint }}>{m.name}</b>)}</span>
        </div>
      ))}
    </div>, host);
}

/** The part of the screen this thing can be seen in: the task's frame, less what is scrolled away. */
function visible(el: Element, frame: DOMRect) {
  let left = Math.max(0, frame.left), top = Math.max(0, frame.top), right = Math.min(window.innerWidth, frame.right), bottom = Math.min(window.innerHeight, frame.bottom);
  for (let p = el.parentElement; p && !p.matches('.task-frame'); p = p.parentElement) {
    const css = getComputedStyle(p), cx = css.overflowX !== 'visible', cy = css.overflowY !== 'visible';
    if (!cx && !cy) continue;
    const r = p.getBoundingClientRect();
    if (cx) { left = Math.max(left, r.left); right = Math.min(right, r.right); }
    if (cy) { top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  return { left, top, right, bottom };
}
