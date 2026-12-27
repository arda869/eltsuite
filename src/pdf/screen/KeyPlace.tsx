import type { Editor } from '@tiptap/core';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { chooseWords, nearest, rowsBetween, wordsOn } from '../markWords';
import { markChosen } from '../PdfNodes';
import type { PageSize } from '../pdfData';
import { fromStack } from '../PdfStack';

// Highlight, Text box and Comment without a mouse. With one of them on and the pages in focus, the arrows move a mark
// over the page (a word at a time for Highlight, Shift for more words) and Enter puts the thing there.
type Kind = 'mark' | 'text' | 'comment';
type At = { page: number; /** Words: from, to. */ a: number; z: number } | { fx: number; fy: number };
const isWords = (at: At): at is Extract<At, { page: number }> => 'page' in at;
export function KeyPlace({ stage, kind, editor, pages }: { stage: HTMLElement; kind: Kind; editor: Editor; pages: PageSize[] }) {
  const [at, setAt] = useState<At | null>(null), [said, say] = useState(''), now = useRef({ at, pages });
  now.current = { at, pages };
  const stack = stage.querySelector<HTMLElement>('.pdf-stack');
  // Another tool starts afresh, before the effect below looks for where.
  useEffect(() => { now.current.at = null; setAt(null); say(''); }, [kind]);
  useEffect(() => {
    if (!stack) return;
    const wraps = () => [...stack.querySelectorAll<HTMLElement>('.pdf-pagewrap')], wordsOf = (page: number) => { const w = wraps()[page]; return w ? wordsOn(w, true) : []; };
    const textOf = (page: number, a: number, z: number) => wordsOf(page).slice(Math.min(a, z), Math.max(a, z) + 1).map((w) => w.in?.n.data.slice(w.in.a, w.in.z) ?? '').join(' ');
    const seen = (top: number, bottom: number) => { const v = stage.getBoundingClientRect(); if (top < v.top + 24) stage.scrollBy({ top: top - v.top - 80 }); else if (bottom > v.bottom - 24) stage.scrollBy({ top: bottom - v.bottom + 80 }); };
    // Where it starts: the first thing in the middle of what is on the screen.
    const begin = (): At | null => {
      const v = stage.getBoundingClientRect(), r = stack.getBoundingClientRect(), x = Math.max(v.left, r.left) + Math.min(v.width, r.width) * 0.2, y = Math.max(v.top + 40, Math.min(v.bottom - 40, Math.max(r.top + 24, v.top + v.height * 0.25)));
      if (kind !== 'mark') return { fx: (x - r.left) / r.width, fy: (y - r.top) / r.height };
      const page = fromStack(now.current.pages, (x - r.left) / r.width, (y - r.top) / r.height).page, near = nearest(wordsOf(page), x, y);
      return near.at < 0 ? null : { page, a: near.at, z: near.at };
    };
    const tell = (p: At) => {
      if (isWords(p)) { const t = textOf(p.page, p.a, p.z); return say(t.length > 160 ? '…' + t.slice(-160) : t); }
      const r = stack.getBoundingClientRect(), page = fromStack(now.current.pages, p.fx, p.fy).page, words = wordsOf(page), near = nearest(words, r.left + p.fx * r.width, r.top + p.fy * r.height);
      say(`Page ${page + 1}${near.at >= 0 && near.d < 40 ? `, by “${textOf(page, near.at, near.at)}”` : ''}`);
    };
    const go = (p: At) => { setAt(p); tell(p); };
    const step = (p: At, dx: number, dy: number, more: boolean, far: boolean): At => {
      const r = stack.getBoundingClientRect();
      if (!isWords(p)) {
        const by = far ? 32 : 8, fx = Math.max(0, Math.min(1, p.fx + (dx * by) / r.width)), fy = Math.max(0, Math.min(1, p.fy + (dy * by) / r.height)), y = r.top + fy * r.height;
        seen(y - 16, y + 16);
        return { fx, fy };
      }
      const words = wordsOf(p.page);
      let page = p.page, z = p.z + dx;
      if (dy) { const w = words[p.z], x = (w.l + w.r) / 2, h = w.b - w.t, y = (w.t + w.b) / 2 + dy * h * 1.5, line = words.map((o, i) => ({ i, o })).filter(({ o }) => (dy > 0 ? (o.t + o.b) / 2 > w.b : (o.t + o.b) / 2 < w.t)), near = nearest(line.map((l) => l.o), x, y); z = near.at < 0 ? (dy > 0 ? words.length : -1) : line[near.at].i; }
      if (z < 0 || z >= words.length) {
        if (more) z = p.z; // one highlight stays on its page
        else { page += z < 0 ? -1 : 1; const next = wordsOf(page); if (!next.length) return p; z = z < 0 ? next.length - 1 : 0; }
      }
      const to = wordsOf(page)[z];
      if (to) seen(to.t, to.b);
      return { page, a: more ? p.a : z, z };
    };
    const place = (p: At) => {
      if (isWords(p)) { chooseWords(wordsOf(p.page), p.a, p.z); return markChosen(editor) ? say('Highlighted.') : undefined; }
      const r = stack.getBoundingClientRect(), x = r.left + p.fx * r.width, y = r.top + p.fy * r.height, on = kind === 'comment' ? stack.querySelector('.cx-catch') : wraps()[fromStack(now.current.pages, p.fx, p.fy).page];
      // The same press as with a mouse, so the same things happen.
      on?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, isPrimary: true, pointerType: 'mouse' }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, button: 0, isPrimary: true, pointerType: 'mouse' }));
      setAt(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.target !== stage || e.ctrlKey || e.metaKey || e.altKey) return;
      const [dx, dy] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key] ?? [0, 0], p = now.current.at;
      if (!dx && !dy && e.key !== 'Enter') return;
      e.preventDefault();
      if (!p) { const b = begin(); if (b) go(b); else say('There are no words on this page.'); return; }
      if (e.key === 'Enter') return place(p);
      go(step(p, dx, dy, e.shiftKey, e.repeat || e.shiftKey));
    };
    const blur = () => setAt(null), focus = () => { if (!now.current.at && stage.matches(':focus-visible')) { const b = begin(); if (b) go(b); } };
    stage.addEventListener('keydown', key); stage.addEventListener('blur', blur); stage.addEventListener('focus', focus);
    if (document.activeElement === stage) focus();
    return () => { stage.removeEventListener('keydown', key); stage.removeEventListener('blur', blur); stage.removeEventListener('focus', focus); };
  }, [stage, stack, kind, editor]);
  if (!stack) return null;
  const r = at && isWords(at) ? stack.getBoundingClientRect() : null;
  return createPortal(
    <span className="pdf-kp" contentEditable={false} aria-hidden={at ? undefined : true}>
      {at && !isWords(at) && <i className="pdf-kp-x" style={{ left: `${at.fx * 100}%`, top: `${at.fy * 100}%` }} />}
      {r && at && isWords(at) && rowsBetween(wordsOn(stack.querySelectorAll<HTMLElement>('.pdf-pagewrap')[at.page], true), at.a, at.z).map((w, i) => <i key={i} className="pdf-kp-w" style={{ left: `${((w.l - r.left) / r.width) * 100}%`, top: `${((w.t - r.top) / r.height) * 100}%`, width: `${((w.r - w.l) / r.width) * 100}%`, height: `${((w.b - w.t) / r.height) * 100}%` }} />)}
      <span className="sr-only" role="status">{said}</span>
    </span>, stack);
}
