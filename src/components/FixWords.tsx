import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { buzz } from '../lib/buzz';
import { useBackCloses, usePullDown } from '../lib/touch';
import { closeUnlessTyped } from '../lib/ask';
import { lineAt, wordsBox } from './FixSpot';
import { showDone } from './UndoToast';
import './fix-words.css';

// On a phone a teacher sees a lesson as learners see it, and tries its answers with a tap. Holding a finger on plain words, or
// “Correct words” in the task's •••, opens them at the foot of the screen, above the keyboard, to put a typing mistake right. For what holds answers, tables, activities and pictures there is Edit, which writes the whole task.

const REACH = 22; // half of the 44 px a finger needs

/** Whether there are words, or a picture, right under the finger. */
function onSomething(el: Element, x: number, y: number) {
  if (el.closest('img, svg, canvas, picture')) return true;
  const r = document.createRange();
  return [...el.childNodes].some((n) => { if (n.nodeType !== Node.TEXT_NODE || !n.textContent?.trim()) return false; r.selectNodeContents(n); return [...r.getClientRects()].some((b) => x >= b.left - 4 && x <= b.right + 4 && y >= b.top - 4 && y <= b.bottom + 4); });
}
function whyNot(el: Element) {
  const why = el.closest('table') ? 'This line is in a table.' : el.closest('img, svg, canvas, picture, figure') ? 'This is a picture.' : el.closest('[data-qid]') || el.closest('p, h3, li')?.querySelector('[data-qid], .example-q') ? 'This line has answers in it.' : 'This line has more than plain text.';
  return why;
}
/** The words under a finger: the plain line there, or the nearest one a finger's width away. Opened by holding a finger on
    them, or by one tap once “Correct words” was chosen in the task's ••• (`asked`). Any other tap is the task's own: a tap
    on an option chooses it. */
export function wordsAt(e: MouseEvent<HTMLElement>, open: (at: string) => void, asked = false, /** The whole task is written instead, from this height on the screen. */ onEdit: (y: number) => void = () => {}) {
  const t = e.target as Element, { clientX: x, clientY: y } = e;
  // A button's own press, from the keyboard. Holding a field or a link is the phone's, or the page's.
  if (t.closest('.fix-spot') || (asked ? e.detail === 0 : t.closest('a, button, input:not([type=radio], [type=checkbox]), textarea, select, video, audio, [contenteditable="true"], img, svg, canvas, picture'))) return;
  e.preventDefault(); e.stopPropagation();
  const go = (spot: Element) => { if (!asked) buzz('tick'); open(spot.getAttribute('data-fix')!); };
  const own = t.closest('label.opt')?.nextElementSibling;
  if (own?.matches('.fix-spot')) return go(own);
  let near: Element | null = null, by = Infinity;
  for (const spot of e.currentTarget.querySelectorAll('.fix-spot')) {
    if (lineAt(spot).contains(t) && onSomething(t, x, y)) return go(spot);
    const b = wordsBox(spot), room = Math.max(0, REACH - b.height / 2), dx = Math.max(b.left - x, x - b.right, 0), dy = Math.max(b.top - y, y - b.bottom, 0);
    if (dy <= room && dx <= REACH && dy + dx < by) { near = spot; by = dy + dx; }
  }
  if (onSomething(t, x, y)) return void showDone(whyNot(t), 'Edit this task', () => onEdit(y));
  if (near) go(near);
}

/** “Correct words” was chosen: the next tap on words opens them. */
export function FixPick({ onClose }: { onClose: () => void }) {
  useBackCloses(true, onClose);
  return <div className="fix-pick" role="status"><span>Tap the words to correct</span><button type="button" className="btn" onClick={onClose}>Cancel</button></div>;
}

export function FixSheet({ at, was, text, gone, onText, onSave, onClose }: { at: string; was: string; text: string; /** The line has changed or gone since it was opened. */ gone: boolean; onText: (t: string) => void; onSave: () => void; onClose: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null), box = useRef<HTMLFormElement>(null), ready = !!text.trim() && !gone;
  useLayoutEffect(() => {
    const f = field.current;
    if (f) { f.style.height = 'auto'; f.style.height = `${f.scrollHeight + f.offsetHeight - f.clientHeight}px`; }
  }, [text]);
  useEffect(() => { const f = field.current; f?.setSelectionRange(f.value.length, f.value.length); }, []);
  // The line stays in sight above the sheet, also when the keyboard comes up under it.
  useEffect(() => {
    const show = () => {
      const spot = document.querySelector(`.fix-spot[data-fix="${at}"]`), top = box.current?.getBoundingClientRect().top;
      if (!spot || top === undefined) return;
      for (let el = spot.parentElement; el; el = el.parentElement) {
        const page = el === document.scrollingElement;
        if (!page && !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
        el.scrollTop += Math.max(0, wordsBox(spot).bottom + 8 - (page ? top : Math.min(top, el.getBoundingClientRect().bottom)));
      }
    };
    show();
    // Again once the sheet has come to rest: while it is still moving, its top is not where it will be.
    const vv = window.visualViewport, waits = new Set<number>(), late = () => [60, 320].forEach((ms) => waits.add(window.setTimeout(show, ms)));
    const t = window.setTimeout(show, 320);
    vv?.addEventListener('resize', late); window.addEventListener('resize', late);
    return () => { window.clearTimeout(t); waits.forEach((w) => window.clearTimeout(w)); vv?.removeEventListener('resize', late); window.removeEventListener('resize', late); };
  }, [at]);
  // Back, a pull down and Escape ask first when the words were changed. Cancel says what it does.
  const leave = () => void closeUnlessTyped(text !== was, onClose);
  useBackCloses(true, leave);
  usePullDown(box, leave);
  const key = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); leave(); }
    if (e.key !== 'Tab') return;
    const all = [...box.current!.querySelectorAll<HTMLElement>('textarea, button:not(:disabled)')], i = all.indexOf(document.activeElement as HTMLElement);
    if (i === (e.shiftKey ? 0 : all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  };
  return (
    <>
      {/* A tap beside it closes it only while nothing is typed. */}
      <div className="fix-back" onClick={() => (text === was ? onClose() : field.current?.focus())} />
      <form ref={box} className="fix-sheet" role="dialog" aria-modal="true" aria-labelledby="fix-title" onKeyDown={key} onSubmit={(e) => { e.preventDefault(); if (ready) onSave(); }}>
        <h2 id="fix-title">Correct these words</h2>
        <textarea ref={field} className="fix-field" rows={1} value={text} autoFocus autoCapitalize="none" enterKeyHint="done" spellCheck aria-label="Words" aria-describedby={gone ? 'fix-gone' : undefined} onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) onSave(); } }} />
        {gone && <p id="fix-gone" className="fix-gone" role="alert">Someone else has just changed this line. Close the window, look at the line and correct it again.</p>}
        <div className="fix-acts">
          <button type="button" className="btn" onClick={onClose}>{gone ? 'Close' : 'Cancel'}</button>
          {!gone && <button type="submit" className="btn primary" disabled={!ready}>Save</button>}
        </div>
      </form>
    </>
  );
}
