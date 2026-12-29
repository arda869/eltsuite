import './moves.css';
import { Component, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Msg } from '../../lib/chat';
import { E, T, lessMotion } from '../../lib/motion';
import { serverNow } from '../../lib/serverTime';
import { changeOf, type Change } from './still';

// How a chat moves (src/motion.css has the times). The page is always already right: a message is in its place, saved
// and there to be read or pressed, before anything moves, and what moves starts from where it was a moment ago. The next
// thing that happens takes over from wherever it has got to. What flies is a picture nobody can reach, hear or find.

/** Pictures longer or fuller than this aren't worth copying for a fifth of a second. */
const MOST = 90;
/** Words that travel further than this to the side fade across instead of flying. */
const SIDE = 72;
const HOLD = 450;

const LOOK = ('display position float box-sizing width height min-width min-height max-width margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left top right bottom left '
  + 'font-family font-size font-style font-weight font-variant-numeric line-height letter-spacing word-spacing text-align text-decoration direction unicode-bidi white-space overflow-wrap word-break color '
  + 'background-color background-image background-size background-position background-repeat border-top border-right border-bottom border-left border-top-left-radius border-top-right-radius border-bottom-left-radius border-bottom-right-radius box-shadow '
  + 'flex-direction flex-grow flex-shrink flex-basis align-items align-self justify-content gap vertical-align opacity visibility overflow object-fit aspect-ratio').split(' ');

/** The same to look at, with nothing of the page left in it: no names, ids or classes. */
function likeness(el: HTMLElement): HTMLElement | null {
  const from = [el, ...el.querySelectorAll<HTMLElement>('*')];
  if (from.length > MOST || el.querySelector('iframe, video, audio, canvas, input, textarea, object')) return null;
  const copy = el.cloneNode(true) as HTMLElement, to = [copy, ...copy.querySelectorAll<HTMLElement>('*')], view = el.ownerDocument.defaultView ?? window;
  from.forEach((a, i) => {
    const css = view.getComputedStyle(a), b = to[i];
    for (const n of b.getAttributeNames()) if (!/^(src|d|viewBox|fill|stroke.*|c[xy]|r|x|y|points|width|height)$/.test(n)) b.removeAttribute(n);
    for (const p of LOOK) b.style.setProperty(p, css.getPropertyValue(p));
  });
  Object.assign(copy.style, { margin: '0', position: 'relative', inset: 'auto' });
  return copy;
}

/** Where the first line of words in `el` is, and which way it is read. */
function wordsAt(el: Element | null | undefined) {
  if (!el?.textContent?.trim()) return null;
  const line = el.querySelector('p, li, h1, h2, h3') ?? el, range = el.ownerDocument.createRange();
  range.selectNodeContents(line);
  const r = [...range.getClientRects()].find((x) => x.width > 0);
  return r ? { r, rtl: getComputedStyle(line).direction === 'rtl' } : null;
}

type Look = { on: boolean; msgs: Msg[] | null; chat: string; bar: boolean; typing: string[] };
type Held = { text: string; words: NonNullable<ReturnType<typeof wordsAt>>; picture: HTMLElement | null };

class Moves {
  private was: Look | null = null;
  private running = new Set<Animation>();
  private pictures = new Set<HTMLElement>();
  private before: { change: Change | null; tops: Map<HTMLElement, number>; gone: Map<string, { at: DOMRect; copy: HTMLElement | null }> } | null = null;
  private held: Held | null = null;
  private box: { at: DOMRect; css: Record<string, string> } | null = null;
  private timer = 0;
  private wrote = new Map<string, number>();
  private lid: { host: HTMLElement; a: Animation } | null = null;
  private spoke = 0;
  constructor(private find: () => HTMLElement | null) {}

  private get body() { return this.find()?.closest<HTMLElement>('.chat-body') ?? null; }
  private get chat() { return this.find()?.closest<HTMLElement>('.chat') ?? null; }
  private get compose() { return this.chat?.querySelector<HTMLElement>('.chat-compose') ?? null; }

  /** Everything that moves is where it belongs, now. `box`: also what belongs to the writing box. */
  drop(box = true) {
    for (const a of [...this.running]) if (box || a !== this.lid?.a) { this.running.delete(a); a.cancel(); }
    for (const p of [...this.pictures]) if (box || (p !== this.lid?.host && p !== this.held?.picture)) this.away(p);
  }
  /** The room kept for the words on their way is given up. */
  release() {
    window.clearTimeout(this.timer);
    if (this.held?.picture) { this.held.picture.remove(); this.pictures.delete(this.held.picture); }
    this.held = null;
    this.quiet(false);
    const c = this.compose;
    if (c) c.style.minHeight = '';
  }
  /** The box says nothing (“Write to…”) while the words that were in it are still leaving. */
  private quiet(on: boolean) { const c = this.compose; if (c) { if (on) c.dataset.keeps = ''; else delete c.dataset.keeps; } }
  end() { this.drop(); this.release(); this.was = null; }

  private run(el: Element, frames: Keyframe[], ms: number, easing: string, then?: () => void, delay = 0) {
    const a = el.animate(frames, { duration: ms, easing, delay, fill: 'backwards' });
    this.running.add(a);
    const over = () => { this.running.delete(a); then?.(); };
    a.onfinish = over; a.oncancel = over;
    return a;
  }
  /** A picture over the page, at a place on the screen, in a tree of its own that no search, reader or selection goes into. */
  private put(inside: HTMLElement, at: { left: number; top: number; width: number; height: number }, clip = false) {
    const chat = this.chat!, host = chat.ownerDocument.createElement('span');
    host.dataset.flying = ''; host.setAttribute('aria-hidden', 'true'); host.inert = true;
    Object.assign(host.style, { position: 'fixed', zIndex: '4', left: at.left + 'px', top: at.top + 'px', width: at.width + 'px', height: at.height + 'px', pointerEvents: 'none', overflow: clip ? 'hidden' : 'visible' });
    host.attachShadow({ mode: 'closed' }).append(inside);
    chat.append(host);
    // A window that has been moved is what "fixed" counts from inside it.
    const r = host.getBoundingClientRect();
    if (Math.abs(r.left - at.left) > .5 || Math.abs(r.top - at.top) > .5) { host.style.left = 2 * at.left - r.left + 'px'; host.style.top = 2 * at.top - r.top + 'px'; }
    this.pictures.add(host);
    return host;
  }
  private away(p: HTMLElement) { this.pictures.delete(p); p.remove(); }

  /** Pressed Send: where the words and the box are. The room they had is kept until their message is in the chat. */
  sending(text: string) {
    const compose = this.compose, edit = compose?.querySelector<HTMLElement>('.chat-editor'), pm = edit?.querySelector<HTMLElement>('.ProseMirror');
    if (!compose || !edit || !pm || lessMotion(compose) || compose.ownerDocument.visibilityState !== 'visible') return;
    this.drop();
    this.release();
    const words = wordsAt(pm), at = edit.getBoundingClientRect(), css = getComputedStyle(edit), clear = /^(transparent|rgba\(.*, 0\))$/;
    let paper = css.backgroundColor;
    for (let e: HTMLElement | null = edit; e && clear.test(paper); e = e.parentElement) paper = getComputedStyle(e).backgroundColor;
    this.box = { at, css: { background: paper, boxShadow: css.boxShadow, borderRadius: css.borderRadius } };
    if (words) {
      const copy = likeness(pm), inner = pm.getBoundingClientRect();
      let picture: HTMLElement | null = null;
      if (copy) {
        Object.assign(copy.style, { position: 'absolute', left: inner.left - at.left + 'px', top: inner.top - at.top + 'px', background: 'none' });
        picture = this.put(copy, at, true);
      }
      this.held = { text, words, picture };
    }
    compose.style.minHeight = compose.offsetHeight + 'px';
    this.quiet(true);
    this.timer = window.setTimeout(() => { this.release(); }, HOLD);
  }
  /** The box is empty again: its top comes down to one line. */
  emptied() {
    const old = this.box, edit = this.compose?.querySelector<HTMLElement>('.chat-editor');
    this.box = null;
    if (!old || !edit) return;
    const now = edit.getBoundingClientRect(), by = now.top - old.at.top, round = 16;
    if (by < 8) return;
    const lid = edit.ownerDocument.createElement('div');
    Object.assign(lid.style, { position: 'absolute', left: '2px', top: '2px', width: old.at.width + 'px', height: old.at.height + 'px', ...old.css });
    const host = this.put(lid, { left: old.at.left - 2, top: old.at.top - 2, width: old.at.width + 4, height: by + round }, true);
    host.style.zIndex = '1'; // under the buttons, which are already in their place
    this.lid = { host, a: this.run(lid, [{ transform: 'none' }, { transform: `translateY(${by}px)` }], T.move, E.move, () => this.away(host)) };
  }
  /** A voice note is on its way: from this bar. */
  speaking() { this.spoke = Date.now(); }

  /** Just before the page changes. */
  look(next: Look) {
    const was = this.was, body = this.body;
    this.was = next;
    this.before = null;
    for (const k of next.typing) this.wrote.set(k, Date.now());
    if (was && was.chat !== next.chat) { this.drop(); this.release(); this.wrote.clear(); return; }
    if (!was?.msgs || !next.msgs || !was.on || !next.on || !body || (was.msgs === next.msgs && was.bar === next.bar)) return;
    if (body.ownerDocument.visibilityState !== 'visible' || lessMotion(body)) return;
    const change = was.msgs === next.msgs ? null : changeOf(was.msgs, next.msgs, serverNow());
    if (!change && was.bar === next.bar) return;
    const view = body.getBoundingClientRect(), tops = new Map<HTMLElement, number>(), all = body.querySelectorAll<HTMLElement>('.bub, .chat-day-h, .chat-older');
    for (let i = all.length - 1; i >= 0; i--) { const r = all[i].getBoundingClientRect(); if (r.bottom < view.top - 40) break; if (r.top < view.bottom + 40) tops.set(all[i], r.top); }
    const gone = new Map<string, { at: DOMRect; copy: HTMLElement | null }>();
    for (const m of change?.gone ?? []) {
      const el = body.querySelector<HTMLElement>(`[data-mid="${CSS.escape(m.id)}"] .bub-box`), at = el?.getBoundingClientRect();
      if (el && at && at.top >= view.top && at.bottom <= view.bottom) gone.set(m.id, { at, copy: likeness(el) });
    }
    const bar = was.bar && !next.bar ? this.compose?.querySelector<HTMLElement>('.chat-replying:not(.vn-kept, .aq-waits)') : null;
    this.drop(false);
    if (bar) {
      const at = bar.getBoundingClientRect(), copy = likeness(bar);
      if (copy) { const p = this.put(copy, at); this.run(copy, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(6px)' }], T.leave, E.move, () => this.away(p)); }
    }
    this.before = { change, tops, gone };
  }

  /** The message being waited for is here: the room kept for it closes before the chat is scrolled to its end. */
  settle() { const h = this.held; if (this.before?.change?.fresh.some((m) => h && m.text === h.text)) { const c = this.compose; window.clearTimeout(this.timer); if (c) c.style.minHeight = ''; } }

  /** The page has changed and the chat is where it should be: everything comes from where it was. */
  play(me: string, atEnd: boolean) {
    const b = this.before, body = this.body;
    this.before = null;
    if (!b || !body) return;
    const view = body.getBoundingClientRect();
    let up = 0; // how far the messages above go: a new one comes up with them, never over them
    for (const [el, top] of b.tops) {
      if (!el.isConnected) continue;
      const now = el.getBoundingClientRect().top, by = top - now;
      if (Math.abs(by) < 1 || Math.abs(by) > view.height) continue;
      up = Math.max(up, by);
      this.run(el, [{ translate: `0 ${by}px` }, { translate: '0 0' }], T.pane, E.out);
    }
    const el = (m: Msg) => body.querySelector<HTMLElement>(`[data-mid="${CSS.escape(m.id)}"]`);
    for (const m of b.change?.gone ?? []) {
      const old = b.gone.get(m.id), box = el(m)?.querySelector<HTMLElement>('.bub-box');
      if (!box) continue;
      // First the old words go, then what is said in their place comes: the two are never read over each other.
      this.run(box, [{ opacity: 0 }, { opacity: 1 }], T.show, E.move, undefined, old?.copy ? T.leave : 0);
      if (!old?.copy) continue;
      const now = box.getBoundingClientRect(), p = this.put(old.copy, old.at), mine = m.by === me;
      old.copy.style.transformOrigin = `${mine ? 'right' : 'left'} ${Math.abs(now.top - old.at.top) < 2 ? 'top' : 'bottom'}`;
      this.run(old.copy, [{ opacity: 1 }, { opacity: 0, transform: `scale(.96, ${Math.max(.4, now.height / old.at.height)})` }], T.leave, E.move, () => this.away(p));
    }
    for (const m of b.change?.back ?? []) { const box = el(m)?.querySelector('.bub-box'); if (box) this.run(box, [{ opacity: 0 }, { opacity: 1 }], T.move, E.move); }
    if (!atEnd) return this.release();
    for (const m of b.change?.fresh ?? []) {
      const row = el(m);
      if (row) this.arrive(m, row, m.by === me, view, Math.max(8, up));
    }
  }

  private arrive(m: Msg, row: HTMLElement, mine: boolean, view: DOMRect, up: number) {
    row.dataset.fresh = '';
    const box = row.querySelector<HTMLElement>('.bub-box');
    if (!box) return;
    const to = box.getBoundingClientRect(), h = this.held;
    // Its own side: the right for mine, unless the page is read the other way.
    const side = to.left + to.right > view.left + view.right ? 1 : -1;
    if (mine && h && h.text === m.text && !m.voice) {
      this.held = null;
      this.fly(h, row, box, to, view, up);
      return;
    }
    if (mine && m.voice && Date.now() - this.spoke < 20_000) {
      const from = this.compose?.querySelector('.vn-bar')?.getBoundingClientRect();
      this.spoke = 0;
      if (from) return this.fold(from, box, to, up);
    }
    if (box.classList.contains('is-emoji')) return this.land(row, side, up);
    const wrote = !mine && Date.now() - (this.wrote.get(m.by) ?? 0) < 1500;
    this.wrote.delete(m.by);
    // From the three dots, when they were there; otherwise a small step up, from its own side.
    row.style.transformOrigin = `${side < 0 ? 'left' : 'right'} bottom`;
    this.run(row, [{ opacity: 0, translate: `${wrote ? 0 : side * 6}px ${up}px`, ...(wrote ? { scale: '.92' } : {}) }, { opacity: 1, offset: .6 }, { opacity: 1, translate: '0 0', ...(wrote ? { scale: '1' } : {}) }], T.pane, E.out, () => { row.style.transformOrigin = ''; });
  }
  /** One emoji by itself: it lands, and settles once. */
  private land(row: HTMLElement, side: number, up: number) {
    row.style.transformOrigin = `${side < 0 ? 'left' : 'right'} bottom`;
    this.run(row, [{ opacity: 0, scale: '.8', translate: `0 ${up}px` }, { opacity: 1, scale: '1.05', translate: '0 -1px', offset: .65 }, { opacity: 1, scale: '1', translate: '0 0' }], T.pane, 'ease-out', () => { row.style.transformOrigin = ''; });
  }
  /** The words leave the box for their bubble. The bubble itself waits, unseen, for a picture of it to arrive. */
  private fly(h: Held, row: HTMLElement, box: HTMLElement, to: DOMRect, view: DOMRect, up: number) {
    const over = h.picture, ends = wordsAt(box.querySelector('.bub-doc'));
    const a = h.words, dx0 = !ends ? 0 : a.rtl ? a.r.right - ends.r.right : a.r.left - ends.r.left, dy = Math.max(up, ends ? a.r.top + a.r.height / 2 - ends.r.top - ends.r.height / 2 : 0);
    const dx = Math.max(-SIDE, Math.min(SIDE, dx0));
    // The words in the box go the same way and are gone before their bubble is clear, so nothing reads twice.
    if (over) {
      over.style.overflow = 'visible';
      const p = over;
      this.run(p, [{ opacity: 1, translate: '0 0' }, { opacity: 0, offset: .5 }, { opacity: 0, translate: `${-dx * .5}px ${-dy * .5}px` }], T.leave, E.out, () => { this.away(p); if (!this.held) this.quiet(false); });
    } else this.quiet(false);
    if (box.classList.contains('is-emoji')) return this.land(row, 1, up);
    const copy = ends && to.height < view.height * .6 && to.top >= view.top ? likeness(box) : null;
    if (!copy) { this.run(row, [{ opacity: 0, translate: `0 ${up}px` }, { opacity: 1, translate: '0 0' }], T.pane, E.out); return; }
    copy.querySelectorAll<SVGElement>('svg').forEach((s) => { s.style.opacity = '0'; });
    const p = this.put(copy, to);
    this.run(copy, [{ opacity: 0, transform: `translate(${dx}px, ${dy}px)` }, { opacity: 1, offset: .5 }, { opacity: 1, transform: 'none' }], T.pane, E.out, () => this.away(p));
    this.run(box, [{ opacity: 0 }, { opacity: 0 }], T.pane, 'linear');
    const ticks = box.querySelector('.bub-ticks');
    if (ticks) this.run(ticks, [{ opacity: 0 }, { opacity: 1 }], T.show, E.move, undefined, T.pane);
  }
  /** The recording bar draws in to its bubble. */
  private fold(from: DOMRect, box: HTMLElement, to: DOMRect, up: number) {
    const bar = box.ownerDocument.createElement('div');
    Object.assign(bar.style, { width: '100%', height: '100%', boxSizing: 'border-box', transformOrigin: '0 0', borderRadius: '14px', background: getComputedStyle(box).backgroundColor });
    const p = this.put(bar, from);
    this.run(bar, [{ opacity: 1 }, { opacity: 0, transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})` }], T.pane, E.out, () => this.away(p));
    this.run(box, [{ opacity: 0, translate: `0 ${up}px` }, { opacity: 1, translate: '0 0' }], T.pane, E.out);
  }
  /** A picture that has come after its message fades in where it is. */
  loaded(t: EventTarget) {
    if (t instanceof Element && t.matches('img') && t.closest('[data-fresh]') && !lessMotion(t)) this.run(t, [{ opacity: 0 }, { opacity: 1 }], T.move, E.move);
  }
}

/** How far down a chat's end is when everything in it is in its place. The browser's own answer also counts a message that
 *  is still on its way up: going there would go too far, and jump back. `end` is what stands last in the chat. */
export function endOf(body: HTMLElement, end: HTMLElement | null) {
  const furthest = body.scrollHeight - body.clientHeight;
  if (!end) return furthest;
  const length = end.getBoundingClientRect().bottom - body.getBoundingClientRect().top + body.scrollTop - body.clientTop + parseFloat(getComputedStyle(body).paddingBottom);
  return Math.max(0, Math.min(furthest, Math.ceil(length - body.clientHeight)));
}

/** The movements of one chat. `find` is something inside its list of messages. */
export function useMoves(find: () => HTMLElement | null) {
  const [moves] = useState(() => new Moves(find));
  useEffect(() => {
    // The room changes (a keyboard comes up, a window is made smaller): nothing flies to a place that has gone.
    const drop = () => { moves.drop(); };
    window.addEventListener('resize', drop);
    window.visualViewport?.addEventListener('resize', drop);
    return () => { window.removeEventListener('resize', drop); window.visualViewport?.removeEventListener('resize', drop); moves.end(); };
  }, [moves]);
  return moves;
}

/** Tells the movements what the page is about to become, while it is still as it was. */
export class BeforeChange extends Component<{ moves: Moves; look: Look }> {
  getSnapshotBeforeUpdate() { this.props.moves.look(this.props.look); return null; }
  componentDidMount() { this.props.moves.look(this.props.look); }
  componentDidUpdate() { /* the chat plays them, once it is scrolled */ }
  render() { return null; }
}

/** A number that has changed while it is looked at: the new one comes from the way it went. */
export function Rolling({ n }: { n: number }) {
  const el = useRef<HTMLElement>(null), was = useRef(n);
  useLayoutEffect(() => {
    const up = n > was.current, same = n === was.current;
    was.current = n;
    if (!same && el.current && !lessMotion(el.current)) el.current.animate([{ opacity: 0, transform: `translateY(${up ? 45 : -45}%)` }, { opacity: 1, transform: 'none' }], { duration: T.move, easing: E.out });
  }, [n]);
  return <b ref={el}>{n}</b>;
}
/** Says when what is shown here changes from what it was as it first came: only then is there anything to see. */
export function useChanged(what: string) {
  const first = useRef(what), changed = useRef(false);
  if (first.current !== what) changed.current = true;
  return changed.current;
}
