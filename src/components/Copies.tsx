import { changeSays, textChanged, type Taught } from '../lib/teacherChanged';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Chevron } from './Chevron';
import { Avatar } from './avatars';
import { tr } from '../lib/terms';
import { playerColour, playerColours } from '../communicative/players';
import { movedTo } from '../lib/copies';
import type { Here, Pointers, Say } from '../lib/copyStore';
import { PointingLayer, usePointing } from './Pointing';
import './copies.css';
import { shortName } from '../lib/shortNames';
import { zoomOf } from '../lib/zoom';

// What a shared copy of a task looks like: who is in it (their pictures), and where each person is
// typing (their cursor, with their name; the teacher's is a little larger) or pointing (Pointing.tsx).

export type Face = { id: string; name: string; avatar?: string | null; away?: boolean; /** The person looking at this. */ you?: boolean };
export function Faces({ people, size, max = 6, label }: { people: Face[]; size: number; max?: number; label?: string }) {
  if (!people.length) return null;
  const names = people.map((p) => (p.you ? 'You' : p.name) + (p.away ? ' (not here now)' : '')).join(', ');
  return (
    <span className="cp-faces" role="img" aria-label={label ? `${label}: ${names}` : names} data-tip={names}>
      {people.slice(0, max).map((p) => <span key={p.id} className={'cp-face' + (p.away ? ' is-away' : '')}><Avatar k={p.avatar ?? undefined} name={p.name} size={size} /></span>)}
      {people.length > max && <span className="cp-face cp-more" style={{ width: size, height: size }}>+{people.length - max}</span>}
    </span>
  );
}

/** Everyone in a copy now, with the picture they have in the class. */
export const facesIn = (people: Record<string, Here>, self: string | undefined, avatars: Record<string, string>): Face[] =>
  Object.entries(people).map(([id, p]) => ({ id, name: p.n, avatar: p.a ?? (p.l ? avatars[p.l] : undefined), you: id === self }));

/** A learner's colour is the one they have in every activity (communicative/players.tsx). */
const colourOf = (uid: string, p: Pick<Here, 'l' | 'teacher'>) => (p.teacher ? 'var(--accent-strong)' : playerColour(playerColours([{ id: uid, name: '', learnerId: p.l ?? undefined }])[uid]));
/** The name and colour a person has on the task: the same for their cursor and what they point at. */
const look = (uid: string, p: Here, people: Record<string, Here>) => ({ name: p.teacher ? p.n : shortName(p.n, Object.values(people).map((x) => x.n)), tint: colourOf(uid, p) });

type TextBox = HTMLInputElement | HTMLTextAreaElement;
const TYPED = 'input:not([type=radio]):not([type=checkbox]):not([type=range]):not([type=file]):not([type=button]), textarea, [contenteditable=true]';
const isBox = (e: Element | null): e is TextBox => !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') && e.matches(TYPED);
const boxesIn = (q: Element) => [...q.querySelectorAll<HTMLElement>(TYPED)];

/** The place in a rich answer's text, counted in characters. */
function placeIn(root: HTMLElement): number | null {
  const s = root.ownerDocument.getSelection();
  if (!s?.focusNode || !root.contains(s.focusNode)) return null;
  const r = root.ownerDocument.createRange();
  r.selectNodeContents(root);
  r.setEnd(s.focusNode, s.focusOffset);
  return r.toString().length;
}
function rectIn(root: HTMLElement, at: number): DOMRect {
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let left = at, last: Text | null = null;
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    last = n;
    if (left <= n.length) break;
    left -= n.length;
  }
  if (!last) { const b = root.getBoundingClientRect(); return new DOMRect(b.left, b.top, 0, 22); }
  const r = root.ownerDocument.createRange();
  r.setStart(last, Math.min(left, last.length));
  r.collapse(true);
  const b = r.getBoundingClientRect();
  return b.height ? b : root.getBoundingClientRect();
}
let ruler: CanvasRenderingContext2D | null = null;
function rectInBox(box: TextBox, at: number): DOMRect {
  const css = getComputedStyle(box), b = box.getBoundingClientRect();
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return new DOMRect(b.left, b.top, 0, b.height);
  ruler.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  const width = (s: string) => ruler!.measureText(s).width + (parseFloat(css.letterSpacing) || 0) * s.length;
  // The sizes a style says are before the zoom of the task (its text size, full screen); the box is measured after it.
  const z = zoomOf(box), pad = parseFloat(css.paddingLeft) + parseFloat(css.borderLeftWidth);
  if (box.tagName === 'TEXTAREA') {
    const lines = box.value.slice(0, at).split('\n'), line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.4;
    return new DOMRect(b.left + Math.min(b.width - 4, (pad + width(lines[lines.length - 1])) * z), b.top + Math.min(b.height - line * z, (parseFloat(css.paddingTop) + (lines.length - 1) * line - box.scrollTop) * z), 0, line * z);
  }
  const all = width(box.value), start = css.textAlign === 'center' ? Math.max(pad, (b.width / z - all) / 2) : pad;
  return new DOMRect(b.left + Math.max(0, Math.min(b.width, (start + width(box.value.slice(0, at)) - box.scrollLeft) * z)), b.top, 0, b.height);
}

type Flag = { uid: string; name: string; teacher: boolean; tint: string; x: number; y: number; h: number; ring?: { w: number; h: number } };

/**
 * Lays everyone else's cursors over the task, and says where this person is. `version` is the version on
 * the screen: someone working on another one is in the copy, but has no cursor here. `point` says what this
 * person points at; null where nothing is said (an exam).
 */
export function CopyCursors({ body, people, self, version, onMove, sig, point, pointers }: { body: RefObject<HTMLElement>; people: Record<string, Here>; self: string; version: string; onMove: (c: Pick<Here, 'v' | 'q' | 'i' | 's'> | null) => void; sig: unknown; point: Say | null; pointers: Pointers }) {
  const layer = useRef<HTMLDivElement>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [pointing, setPointing] = useState('');
  const same = Object.entries(people).some(([uid, p]) => uid !== self && p.v === version);
  usePointing({ body, version, teacher: !!people[self]?.teacher, seen: same, point });
  // Where this person is typing.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const say = () => {
      const a = el.ownerDocument.activeElement as HTMLElement | null, q = a && el.contains(a) ? a.closest('[data-qid]') : null;
      // A game has nothing to type in, and shows where people are by their pointers.
      if (!a || !q || a.closest('.mini')) return onMove({ v: version });
      const i = boxesIn(q).indexOf(a);
      let s: number | null = null;
      try { s = i < 0 ? null : isBox(a) ? a.selectionStart : placeIn(a); } catch { /* a box with no cursor place */ }
      onMove({ v: version, q: q.getAttribute('data-qid'), i, s });
    };
    say();
    const out = () => window.setTimeout(say, 0);
    el.addEventListener('focusin', say); el.addEventListener('focusout', out); el.addEventListener('click', out); el.addEventListener('input', out);
    document.addEventListener('selectionchange', say);
    return () => { el.removeEventListener('focusin', say); el.removeEventListener('focusout', out); el.removeEventListener('click', out); el.removeEventListener('input', out); document.removeEventListener('selectionchange', say); };
  }, [body, version, onMove]);
  // A partner's letters arriving in the box this person is typing in: their cursor keeps its place.
  const mine = useRef<{ box: TextBox; value: string; at: number } | null>(null);
  useEffect(() => {
    const note = () => {
      const a = document.activeElement;
      try { mine.current = isBox(a) && body.current?.contains(a) && a.selectionStart !== null ? { box: a, value: a.value, at: a.selectionStart } : null; } catch { mine.current = null; }
    };
    // First of all listeners: the page may be drawn again before the last one hears of a letter typed here.
    document.addEventListener('selectionchange', note);
    document.addEventListener('input', note, true);
    return () => { document.removeEventListener('selectionchange', note); document.removeEventListener('input', note, true); };
  }, [body]);
  useLayoutEffect(() => {
    const m = mine.current;
    if (!m || document.activeElement !== m.box || m.box.value === m.value) return;
    const at = movedTo(m.value, m.box.value, m.at);
    try { m.box.setSelectionRange(at, at); } catch { /* no cursor in this kind of box */ }
    mine.current = { box: m.box, value: m.box.value, at };
  }, [sig]);

  const who = useRef(people);
  who.current = people;
  const others = JSON.stringify(Object.entries(people).filter(([uid, p]) => uid !== self && p.q && (!p.v || p.v === version)));
  const place = useCallback(() => {
    const el = body.current, l = layer.current;
    if (!el || !l) return;
    const o = l.getBoundingClientRect(), z = zoomOf(l), next: Flag[] = [];
    for (const [uid, p] of JSON.parse(others) as [string, Here][]) {
      const q = el.querySelector(`[data-qid="${CSS.escape(p.q!)}"]`);
      if (!q) continue;
      const box = typeof p.i === 'number' && p.i >= 0 ? boxesIn(q)[p.i] : undefined;
      const at = box ? p.s ?? 0 : 0;
      const r = !box ? q.getBoundingClientRect() : isBox(box) ? rectInBox(box, Math.min(at, box.value.length)) : rectIn(box, at);
      next.push({ uid, ...look(uid, p, who.current), teacher: !!p.teacher, x: (r.left - o.left) / z, y: (r.top - o.top) / z, h: r.height / z, ...(box ? {} : { ring: { w: r.width / z, h: r.height / z } }) });
    }
    setFlags((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [body, others]);
  useLayoutEffect(place, [place, sig]);
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const o = new ResizeObserver(place);
    o.observe(el);
    void document.fonts?.ready.then(place);
    return () => o.disconnect();
  }, [body, place]);
  const shown = pointing.split(',');
  return (<>
    <PointingLayer body={body} people={people} self={self} version={version} pointers={pointers} look={(uid, p) => look(uid, p, who.current)} onShown={setPointing} />
    <div ref={layer} className="cp-cursors" aria-hidden="true">
      {flags.map((f) => (
        <span key={f.uid} className={'cp-cur' + (f.teacher ? ' is-teacher' : '') + (f.ring ? ' is-ring' : '') + (shown.includes(f.uid) ? ' is-pointing' : '')} data-who={f.uid}
          style={{ ['--c' as string]: f.tint, transform: `translate(${Math.round(f.x)}px, ${Math.round(f.y)}px)`, height: Math.round(f.h), width: f.ring ? Math.round(f.ring.w) : undefined }}>
          <b>{f.name}</b>
        </span>
      ))}
    </div>
  </>);
}

/** What the teacher has just changed in the learner's own answer, beside it, for a moment. Nothing on the page moves. */
export function TaughtNote({ body, people, taught }: { body: RefObject<HTMLElement>; people: Record<string, Here>; taught: Taught | null }) {
  const layer = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ x: number; y: number; says: string } | null>(null);
  useLayoutEffect(() => {
    const el = body.current, l = layer.current, id = taught && CSS.escape(taught.q), c = taught && textChanged(taught.from, taught.now);
    const q = id && el?.querySelector(`[data-qid="${id}"], [data-writes="${id}"]`), box = q && boxesIn(q)[people[taught!.by]?.i ?? 0] || q && boxesIn(q)[0];
    if (!el || !l || !c || !box) return setAt(null);
    // Under the box. Under what is in view of it, when the text is longer than the screen.
    const r = box.getBoundingClientRect(), o = l.getBoundingClientRect(), z = zoomOf(l), low = Math.min(r.bottom, innerHeight - 150);
    setAt({ x: Math.max(0, Math.min((r.left - o.left) / z, o.width / z - 320)), y: (low - o.top) / z + 6, says: changeSays(people[taught!.by]?.n.split(' ')[0] || 'Your teacher', c) });
    const t = window.setTimeout(() => setAt(null), 8000);
    return () => window.clearTimeout(t);
  }, [taught]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={layer} className="cp-cursors">{at && <p className="cp-taught" role="status" style={{ left: Math.round(at.x), top: Math.round(at.y) }}>{at.says}</p>}</div>;
}

/** Up to this many copies are listed under their task. A bigger class has one row that opens them, so the rest of the lesson stays in view. */
export const FEW_COPIES = 8;
export function CopiesFold({ n, open, onOpen }: { n: number; open: boolean; onOpen: () => void }) {
  return (
    <div className="task-row variant-row copies-fold">
      <button type="button" className="task-pick" aria-expanded={open} onClick={onOpen}>
        <span className="n variant-n" aria-hidden="true"><Chevron side open={open} /></span>
        <span className="variant-label">{n} copies</span>
      </button>
    </div>
  );
}
/** One copy in the task list, under its task: the learner or group, the versions they have, who is there. */
export function CopyRow({ name, letters, faces, on, onOpen }: { name: string; letters: string; faces: Face[]; on: boolean; onOpen: () => void }) {
  return (
    <div className={'task-row variant-row copy-row' + (on ? ' on' : '')}>
      <button type="button" className="task-pick" aria-current={on ? 'true' : undefined} title={on ? undefined : tr(`Open ${name}’s copy`)} onClick={onOpen}>
        <span className="n variant-n" aria-hidden="true">↳</span>
        <span className="variant-label">{name}</span>
        {letters && <span className="cp-letters">{letters}</span>}
        <Faces people={faces} size={20} max={4} label="In this copy" />
      </button>
    </div>
  );
}
