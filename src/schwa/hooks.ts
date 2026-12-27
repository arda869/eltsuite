import { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/core';
import { notice, type About } from './store';

// One line in a screen, calling one of these: what Schwa counts there. None of them changes anything on the screen.

let printable: (() => { canPrint: boolean; canSend: boolean }) | null = null;
export const lessonOnPaper = () => printable?.() ?? null;

/** An open lesson: whether it prints (for Ctrl+P), and, when it is left, how many words its cards would have. */
export function useSchwaLesson(l: { path: string; canPrint: boolean; canSend: boolean; own: boolean; words: () => number }) {
  const now = useRef(l);
  now.current = l;
  useEffect(() => {
    printable = () => ({ canPrint: now.current.canPrint, canSend: now.current.canSend });
    return () => { printable = null; };
  }, []);
  const { path } = l;
  useEffect(() => () => {
    const { own, words } = now.current;
    if (own) try { const n = words(); if (n) notice(['lesson-left', { words: n }], { path }); } catch { /* the lesson had not opened */ }
  }, [path]);
}
/** A set of cards (n: -1 while it opens): it grew to ten while it was open, and whether it was practised or shown. */
export function useSchwaCards(set: string, n: number, open: string) {
  const had = useRef<number | null>(null);
  useEffect(() => { had.current = null; }, [set]);
  useEffect(() => {
    if (n < 0) return; // still opening
    if (had.current === null) { had.current = n; return; }
    if (had.current < 10 && n >= 10) { had.current = n; notice(['cards-made', { set }], { path: location.pathname }); }
  }, [set, n]);
  useEffect(() => { if (open) notice(['cards-used']); }, [open]);
}
/** The search window: how many searches found nothing. What was typed isn't passed on, only its length. */
let went = false;
export const searchOpened = () => { went = true; };
export function useSchwaSearch(length: number, found: number, ready: boolean) {
  const none = useRef(0), counted = useRef(0);
  useEffect(() => {
    if (!length || found || length < counted.current / 2) counted.current = 0;
    if (!length || found || !ready || counted.current) return;
    const t = window.setTimeout(() => { counted.current = length; none.current++; }, 1200);
    return () => window.clearTimeout(t);
  }, [length, found, ready]);
  useEffect(() => { went = false; return () => notice(['search-closed', { none: none.current, opened: went }]); }, []);
}
/** A lesson printed, or made into a PDF: the number of pages the preview counted. */
export function lessonPrinted(p: { dense: boolean; plain: boolean }, about?: About) {
  notice(['printed', { ...p, pages: Number(document.querySelector('.prv-at')?.textContent?.match(/(\d+)\D*$/)?.[1] ?? 0) }], about);
}
/** A word box just added by hand and still empty some seconds later, in a task whose gaps have answers. */
export function useSchwaWordBox(editor: Editor, empty: boolean) {
  const now = useRef(empty), fresh = useRef(empty && editor.isFocused);
  now.current = empty;
  useEffect(() => {
    if (!fresh.current) return;
    const t = window.setTimeout(() => {
      if (!now.current || editor.isDestroyed) return;
      let gaps = 0;
      editor.state.doc.descendants((n) => { if (n.type.name === 'gap' && String((n.attrs.answers as string[] | undefined)?.[0] ?? '').trim()) gaps++; });
      notice(['word-box', { gaps, empty: true }], { check: () => now.current && !editor.isDestroyed });
    }, 8000);
    return () => window.clearTimeout(t);
  }, [editor]);
}
