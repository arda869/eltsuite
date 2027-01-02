import { tapWords } from '../lib/tapWords';
import { hintOf, tipOf, type ShortcutId } from '../lib/shortcuts';
import { useContext, useEffect, useRef, useState } from 'react';
import { LearnerBox, hasQuestion } from './learnerBox';
import { useAuth } from '../lib/auth';
import { SeesAnswers } from './seesAnswers';
import { Node, mergeAttributes, type Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, useEditorState, type NodeViewProps } from '@tiptap/react';
import { NodeSelection, Plugin, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { useEditorClass } from '../editor/context';
import { openMenuAt } from '../components/ContextMenu';
import { BOX_W, PdfStack, fromStack, toStack, useSpread } from './PdfStack';
import { shapeInner } from './shapeDraw';
import { chooseWords, chosenOn, lineOf, nearest, rowsBetween, sizeNear, wordsOn } from './markWords';
import { itemAt, partsOfMark } from './pageItems';
import { Swatches } from './Swatches';
import type { PageSize } from './pdfData';
import { newMedia } from '../editor/MediaNode';
import { answerIn, clearOf, gapAt, placeAt, placeDrawn, type BoxPlace } from './answerBox';

// A PDF with notes on it: text boxes that hold anything a task can (text, IPA, gaps, choices)
// and highlights. The same nodes work in a lesson and in a PDF in Files.

export type PdfTool = 'select' | 'text' | 'mark' | 'draw' | 'shape' | 'erase' | 'edit';
export type ShapeKind = 'arrow' | 'line' | 'rect' | 'ellipse' | 'tick' | 'cross' | 'signA' | 'signB';
const STAMPS: ShapeKind[] = ['tick', 'cross', 'signA', 'signB'];
import { MARK_COLORS, INK_COLORS, inkColor } from './colours';
import { Chevron } from '../components/Chevron';
import { ArtBody, type Art } from './Art';
import { deleteWithUndo } from '../editor/deleteWithUndo';
import { elementKind, registerElement } from '../editor/elementKinds';
export { MARK_COLORS, INK_COLORS, inkColor } from './colours';
// Questions that can go on a page, given by the editor that holds the PDF.
type QCmd = { key: string; label: string; run: (e: Editor) => void };
let QUESTIONS: QCmd[] = [];
// Each kind of question has its own picture in the menu.
const Q_ICON: Record<string, string> = { gap: 'gap', lettergap: 'gap', wordform: 'textSize', radio: 'choice', dropdown: 'choice', truefalse: 'check', notgiven: 'check', match: 'link', drop: 'dragGap', order: 'task', writing: 'pen' };
export const setPdfQuestions = (list: QCmd[]) => void (QUESTIONS = list);
const markBg = (k: string) => MARK_COLORS.find((c) => c.k === k)?.bg ?? MARK_COLORS[0].bg;

type Store = { tool: PdfTool; color: string; ink: string; thick: number; shape?: ShapeKind; pending?: QCmd | null };
// Once a pen has been used, only the pen writes: a finger or a resting hand moves the page.
let penUsed = false;
export const penOnly = () => penUsed;
export const setPenOnly = (v: boolean) => { penUsed = v; window.dispatchEvent(new CustomEvent('ll:pdf-tool')); };
export const THICK = [{ k: '0.6', label: 'Thin' }, { k: '1', label: 'Medium' }, { k: '2.2', label: 'Thick' }] as const;
export const PEN_USED = 'll:pdf-pen';
/** Two fingers are on the pages: they move and size them, whatever the tool. */
export const TWO_FINGERS = 'll:pdf-two-fingers';
export const pdfStore = (e: Editor): Store => (e.storage as unknown as { pdfBlock: Store }).pdfBlock;
export function setPdfTool(e: Editor, tool: PdfTool, color?: string, pending?: QCmd | null) {
  const s = pdfStore(e);
  s.tool = tool;
  if (color && (tool === 'draw' || tool === 'shape')) s.ink = color;
  else if (color) s.color = color;
  s.pending = tool === 'text' ? pending ?? null : null;
  window.dispatchEvent(new CustomEvent('ll:pdf-tool'));
}
function useTool(e: Editor) {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    window.addEventListener('ll:pdf-tool', f);
    return () => window.removeEventListener('ll:pdf-tool', f);
  }, []);
  return pdfStore(e);
}
const pagesOf = (e: Editor, pos: number): PageSize[] => {
  try {
    return (e.state.doc.resolve(pos).parent.attrs.pages as PageSize[]) ?? [];
  } catch {
    return [];
  }
};
// The pages a note sits on, kept up to date: when pages are turned, added or removed, every note
// is drawn again on the new pages (a note's own view doesn't change by itself).
function usePagesOf(e: Editor, getPos: () => number | undefined): PageSize[] {
  const [pages, setPages] = useState<PageSize[]>(() => pagesOf(e, getPos() ?? 0));
  useEffect(() => {
    let last = JSON.stringify(pages);
    const f = () => { const next = pagesOf(e, getPos() ?? 0); const k = JSON.stringify(next); if (k !== last) { last = k; setPages(next); } };
    e.on('update', f);
    return () => void e.off('update', f);
  }, [e]); // eslint-disable-line react-hooks/exhaustive-deps
  return pages;
}
/** Nothing is chosen on the pages, and the cursor is in no box. */
export function chooseNothing(e: Editor) {
  const { state, view } = e, first = state.doc.firstChild;
  if (first?.type.name !== 'pdfBlock' || state.selection instanceof GapCursor) return;
  const tr = state.tr, empty = e.isEditable ? emptyBox(e) : null;
  if (empty) tr.delete(empty.from, empty.to); // a text box nobody wrote in
  view.dispatch(tr.setSelection(new GapCursor(tr.doc.resolve(1))));
}
/** Pressed on the pages themselves: whoever was writing in a box has stopped. */
export const PAGE_PRESSED = 'll:pdf-page-pressed';
/** The highlight, pen line or shape that is chosen: every part of it, as places in the document. */
export function chosenItem(e: Editor): { node: PMNode; at: number[] } | null {
  const sel = e.state.selection;
  if (!(sel instanceof NodeSelection) || !['pdfMark', 'pdfInk', 'pdfShape'].includes(sel.node.type.name)) return null;
  const start = sel.$from.start(), block = sel.$from.parent;
  return { node: sel.node, at: sel.node.type.name === 'pdfMark' ? partsOfMark(block, sel.from - start).map((o) => start + o) : [sel.from] };
}
export function changeItem(e: Editor, attrs: Record<string, unknown>) {
  const it = chosenItem(e);
  if (!it) return;
  const tr = e.state.tr, sel = e.state.selection.from;
  it.at.forEach((p) => tr.setNodeMarkup(p, undefined, { ...e.state.doc.nodeAt(p)!.attrs, ...attrs }));
  e.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, sel)));
}
export function deleteItem(e: Editor) {
  const it = chosenItem(e);
  if (!it) return;
  const start = e.state.selection.$from.start();
  deleteWithUndo(() => {
    const tr = e.state.tr;
    [...it.at].reverse().forEach((p) => tr.delete(p, p + (e.state.doc.nodeAt(p)?.nodeSize ?? 1)));
    e.view.dispatch(tr.setSelection(new GapCursor(tr.doc.resolve(start))));
  }, e);
}
/** Highlights the words chosen with Select, in the highlighter's colour. False when there are none. */
export function markChosen(e: Editor): boolean {
  const stack = e.view.dom.querySelector<HTMLElement>('.pdf-stack'), block = e.state.doc.firstChild;
  if (!stack || block?.type.name !== 'pdfBlock') return false;
  const pages = (block.attrs.pages as PageSize[]) ?? [], r = stack.getBoundingClientRect(), { schema } = e.state, made: PMNode[] = [], lim = (v: number) => Math.max(0, Math.min(1, v));
  stack.querySelectorAll<HTMLElement>('.pdf-pagewrap').forEach((wrap, page) => {
    const words = wordsOn(wrap, true), on = chosenOn(words);
    if (!on) return;
    const s = toStack(pages, page, 0, 0), x = (v: number) => lim((((v - r.left) / r.width) * 100 - s.pageLeft) / s.pageW), y = (v: number) => lim((((v - r.top) / r.height) * 100 - s.top) / s.pageH);
    rowsBetween(words, ...on).forEach((w) => made.push(schema.nodes.pdfMark.create({ page, x: x(w.l), y: y(w.t), w: x(w.r) - x(w.l), h: y(w.b) - y(w.t), color: pdfStore(e).color })));
  });
  if (!made.length) return false;
  const g = made.length > 1 ? Math.random().toString(36).slice(2, 9) : '';
  e.view.dispatch(e.state.tr.insert(e.state.doc.firstChild!.nodeSize - 1, made.map((n) => n.type.create({ ...n.attrs, g }))));
  window.getSelection()?.removeAllRanges();
  return true;
}
/** The words chosen on the pages with Select; '' when there are none. */
export const wordsChosen = () => { const s = window.getSelection(); return s && !s.isCollapsed && (s.anchorNode?.parentElement)?.closest('.pdff .pdf-pages') ? s.toString() : ''; };
/** What a right-click on the pages is on: something drawn there (chosen now), or words (the word under it, unless it is among words chosen already). */
export function pointAt(e: Editor, x: number, y: number): { item?: boolean; words: string; at: { page: number; x: number; y: number } } | null {
  const stack = e.view.dom.querySelector<HTMLElement>('.pdf-stack'), block = e.state.doc.firstChild;
  if (!stack || block?.type.name !== 'pdfBlock') return null;
  const pages = (block.attrs.pages as PageSize[]) ?? [], r = stack.getBoundingClientRect(), at = fromStack(pages, (x - r.left) / r.width, (y - r.top) / r.height), wrap = stack.querySelectorAll<HTMLElement>('.pdf-pagewrap')[at.page];
  const words = wrap ? wordsOn(wrap, true) : [], had = chosenOn(words), near = nearest(words, x, y), among = !!had && near.at >= had[0] && near.at <= had[1] && near.d < 24;
  if (among) return { words: wordsChosen(), at };
  const hit = e.isEditable ? itemAt(block, pages, r, x, y) : null;
  if (hit) {
    window.getSelection()?.removeAllRanges();
    e.view.dispatch(e.state.tr.setSelection(NodeSelection.create(e.state.doc, 1 + hit.off)));
    return { item: true, words: '', at };
  }
  if (near.at < 0 || near.d > 12) return null;
  chooseNothing(e);
  chooseWords(words, near.at, near.at);
  return { words: wordsChosen(), at };
}
const stackOf = (el: Element | null) => el?.closest('.pdf-stack') as HTMLElement | null;

function BlockView({ node, editor, getPos }: NodeViewProps) {
  const { classId } = useEditorClass();
  const store = useTool(editor);
  const pages = (node.attrs.pages as PageSize[]) ?? [];
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [line, setLine] = useState<{ page: number; pts: [number, number][]; color: string } | null>(null);
  const [rows, setRows] = useState<{ page: number; x: number; y: number; w: number; h: number }[]>([]);
  const [shapeDraft, setShapeDraft] = useState<ShapeAttrs | null>(null);
  const editable = editor.isEditable;
  const tool = editable ? store.tool : 'select';
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen' && !penUsed) { penUsed = true; window.dispatchEvent(new CustomEvent(PEN_USED)); }
    // The tool as it is now: on a busy computer the click can come before the page is drawn with the tool just chosen.
    const tool = editable ? pdfStore(editor).tool : 'select';
    if (!editable || tool === 'select' || tool === 'edit' || e.button !== 0) return;
    if (e.pointerType === 'touch' && (tool === 'draw' || tool === 'erase' || tool === 'mark') && (penUsed || !e.isPrimary)) return moveByFinger(e);
    if (e.pointerType === 'touch' && !e.isPrimary) return;
    if ((e.target as HTMLElement).closest(tool === 'text' && pdfStore(editor).pending ? '.pdf-box, .pdf-tools' : '.pdf-box, .pdf-mark, .pdf-tools')) return;
    // A second finger: what the first one began is let go of, not kept (screen/PhonePdf.tsx).
    let two = false;
    const second = () => { two = true; };
    window.addEventListener(TWO_FINGERS, second);
    const keep = (tr: Transaction) => { if (!two) editor.view.dispatch(tr); };
    for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => window.setTimeout(() => window.removeEventListener(TWO_FINGERS, second), 0), { once: true });
    const r = e.currentTarget.getBoundingClientRect();
    if (tool === 'erase') {
      // The line, shape or stamp at the click, or within a few pixels of it, goes.
      const hit = itemAt(node, pages, r, e.clientX, e.clientY, true, 12), start = (getPos() ?? 0) + 1;
      if (hit) { e.preventDefault(); editor.view.dispatch(editor.state.tr.delete(start + hit.off, start + hit.off + hit.size)); }
      return;
    }
    const fx = (e.clientX - r.left) / r.width;
    const fy = (e.clientY - r.top) / r.height;
    e.preventDefault();
    const end = (getPos() ?? 0) + node.nodeSize - 1;
    // A place on the screen, in the measures of one page.
    const on = (page: number, cx: number, cy: number): [number, number] => { const s = toStack(pages, page, 0, 0); return [(((cx - r.left) / r.width) * 100 - s.pageLeft) / s.pageW, (((cy - r.top) / r.height) * 100 - s.top) / s.pageH]; };
    const lim = (v: number) => Math.max(0, Math.min(1, v));
    // A question that is set in the pane is chosen, so its settings are there straight away.
    const chooseIn = (pos: number) => { const put = editor.state.doc.nodeAt(pos); if (put?.type.name === 'pdfBox') put.forEach((n, at) => { if (n.isAtom && editor.isEditable && elementKind(n.type.name)) editor.commands.setNodeSelection(pos + 1 + at); }); };
    const stack = stackOf(e.currentTarget), wrapOf = (page: number) => stack?.querySelectorAll<HTMLElement>('.pdf-pagewrap')[page];
    // One answer to write: a box that fits its place. Click the gap printed on the page, or drag to draw the box.
    const asks = store.pending?.key === 'gap' || store.pending?.key === 'writing' ? store.pending.key : null;
    if (tool === 'text' && asks) {
      const q = store.pending!, at = fromStack(pages, fx, fy), size = pages[at.page] ?? { w: 595, h: 842 };
      let to: [number, number] | null = null;
      const fs = sizeNear(wrapOf(at.page), e.clientX, e.clientY, ((toStack(pages, at.page, 0, 0).pageW / 100) * r.width) / size.w);
      const drawn = () => { const p = placeDrawn(at.page, at, { x: lim(to![0]), y: lim(to![1]) }, size); return p; };
      const move = (ev: PointerEvent) => {
        if (!to && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return;
        to = on(at.page, ev.clientX, ev.clientY);
        const p = drawn(), s = toStack(pages, p.page, p.x, p.y);
        setDraft({ x: s.left / 100, y: s.top / 100, w: (p.w * s.pageW) / 100, h: (p.h * s.pageH) / 100 });
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        setDraft(null);
        const place: BoxPlace = to ? drawn() : clearOf(placeAt(asks, at, size, fs, gapOn(wrapOf(at.page), at, fs / size.w)), at.y, editor.state.doc.nodeAt(getPos() ?? 0)?.content.content.filter((n) => n.type.name === 'pdfBox').map((n) => n.attrs as BoxPlace) ?? []);
        const { schema } = editor.state, tr = editor.state.tr.insert(end, schema.nodes.pdfBox.create({ ...place, tone: 'paper', fs }, schema.nodes.paragraph.create()));
        tr.setSelection(TextSelection.create(tr.doc, end + 2));
        editor.view.dispatch(tr);
        editor.view.focus();
        // The question stays on for the next one, until Select or Escape.
        q.run(editor);
        chooseIn(end);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return;
    }
    if (tool === 'text') {
      const at = fromStack(pages, fx, fy);
      const { schema } = editor.state;
      const fs = pages[at.page] ? sizeNear(wrapOf(at.page), e.clientX, e.clientY, ((toStack(pages, at.page, 0, 0).pageW / 100) * r.width) / pages[at.page].w) : 12;
      // Words go where they were clicked: their first line stands on the place, with its first letter there.
      if (!store.pending && pages[at.page]) { const { w, h } = pages[at.page]; at.x = Math.max(0, at.x - 10 / BOX_W); at.y = Math.max(0, at.y - ((6 / BOX_W) * w + fs * 1.05) / h); }
      const empty = emptyBox(editor);
      // Near the right edge the box is narrower, so its first letter still stands on the place.
      const box = schema.nodes.pdfBox.create(newBox(at, { w: store.pending ? (store.pending.key === 'media' ? 0.46 : 0.3) : Math.max(0.1, Math.min(0.3, 0.99 - at.x)), question: !!store.pending, fs }), schema.nodes.paragraph.create());
      const tr = editor.state.tr.insert(end, box);
      tr.setSelection(TextSelection.create(tr.doc, end + 2));
      if (empty) tr.delete(empty.from, empty.to); // nothing was written in the one before
      editor.view.dispatch(tr.scrollIntoView());
      editor.view.focus();
      // The box is drawn a moment later (longer on a slow computer): then put the cursor in it, so what you type goes there.
      const place = (tries = 0) => {
        const bodies = editor.view.dom.querySelectorAll('.pdf-box .pdf-box-body');
        const p = bodies[bodies.length - 1]?.querySelector('p');
        if (!p) return void (tries < 200 && window.setTimeout(() => place(tries + 1), 25));
        if (p.textContent) return; // typing has started: the cursor is already in it
        editor.view.focus();
        const r = document.createRange();
        r.setStart(p, 0);
        r.collapse(true);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(r);
      };
      // A question: it goes straight into the new box, and takes the cursor itself.
      const q = store.pending;
      if (!q) window.setTimeout(place, 0);
      // Text box and a question stay on for the next one, as Highlight and Draw do. A recording is chosen in a window first.
      if (!q) return;
      if (q.key === 'media') setPdfTool(editor, 'select');
      q.run(editor);
      chooseIn(end);
      return;
    }
    if (tool === 'shape') {
      const kind = store.shape ?? 'arrow';
      const a0 = fromStack(pages, fx, fy);
      const ratio = pages[a0.page] ? pages[a0.page].h / pages[a0.page].w : 1.414;
      if (STAMPS.includes(kind)) {
        // A stamp: one click places it, about 4% of the page wide.
        const w = 0.04, h = w / ratio;
        editor.view.dispatch(editor.state.tr.insert(end, editor.state.schema.nodes.pdfShape.create({ page: a0.page, kind, x1: a0.x - w / 2, y1: a0.y - h / 2, x2: a0.x + w / 2, y2: a0.y + h / 2, color: store.ink })));
        return;
      }
      // Lines, arrows, boxes and circles: drag from one corner (or end) to the other, on one page.
      const at = (cx: number, cy: number) => { const [x, y] = on(a0.page, cx, cy); return { x: lim(x), y: lim(y) }; };
      let cur = { x1: a0.x, y1: a0.y, x2: a0.x, y2: a0.y };
      const move = (ev: PointerEvent) => { const b = at(ev.clientX, ev.clientY); cur = { ...cur, x2: b.x, y2: b.y }; setShapeDraft({ page: a0.page, kind, ...cur, color: store.ink }); };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        setShapeDraft(null);
        if (Math.hypot(cur.x2 - cur.x1, (cur.y2 - cur.y1) * ratio) < 0.01) return;
        keep(editor.state.tr.insert(end, editor.state.schema.nodes.pdfShape.create({ page: a0.page, kind, ...cur, color: store.ink })));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      return;
    }
    if (tool === 'draw') {
      // Free drawing: the line follows the pointer, kept in the page's own measures.
      const at0 = fromStack(pages, fx, fy);
      const pts: [number, number][] = [];
      const id = e.pointerId;
      const add = (cx: number, cy: number) => { const [x, y] = on(at0.page, cx, cy); pts.push([+x.toFixed(4), +y.toFixed(4)]); };
      add(e.clientX, e.clientY);
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return; // a hand resting beside the pen
        add(ev.clientX, ev.clientY);
        setLine({ page: at0.page, pts: [...pts], color: store.ink });
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        setLine(null);
        if (pts.length < 2) return;
        keep(editor.state.tr.insert(end, editor.state.schema.nodes.pdfInk.create({ page: at0.page, pts: thin(pts), color: store.ink, t: store.thick })));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return;
    }
    // A highlight: across the words, line by line, when the page has words where it starts.
    const from = fromStack(pages, fx, fy).page, words = wrapOf(from) ? wordsOn(wrapOf(from)!) : [], first = nearest(words, e.clientX, e.clientY);
    if (first.at >= 0 && first.d < 40) {
      let rows: ReturnType<typeof rowsBetween> = [];
      const part = (w: (typeof rows)[number]) => { const [x, y] = on(from, w.l, w.t), [x2, y2] = on(from, w.r, w.b); return { x: lim(x), y: lim(y), w: lim(x2) - lim(x), h: lim(y2) - lim(y) }; };
      const move = (ev: PointerEvent) => { rows = rowsBetween(words, first.at, nearest(words, ev.clientX, ev.clientY).at); setRows(rows.map((w) => ({ page: from, ...part(w) }))); };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        setRows([]);
        if (!rows.length) return;
        const g = rows.length > 1 ? Math.random().toString(36).slice(2, 9) : '', { schema } = editor.state;
        keep(editor.state.tr.insert(end, rows.map((w) => schema.nodes.pdfMark.create({ page: from, ...part(w), color: store.color, g }))));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      return;
    }
    // On a photo, or away from any words, it is a box.
    const move = (ev: PointerEvent) => {
      const x2 = (ev.clientX - r.left) / r.width;
      const y2 = (ev.clientY - r.top) / r.height;
      setDraft({ x: Math.min(fx, x2), y: Math.min(fy, y2), w: Math.abs(x2 - fx), h: Math.abs(y2 - fy) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDraft(null);
      const x2 = (ev.clientX - r.left) / r.width;
      const y2 = (ev.clientY - r.top) / r.height;
      if (Math.abs(x2 - fx) < 0.01 && Math.abs(y2 - fy) < 0.003) return;
      const a = fromStack(pages, Math.min(fx, x2), Math.min(fy, y2));
      const b = fromStack(pages, Math.max(fx, x2), Math.max(fy, y2));
      const h = b.page === a.page ? b.y - a.y : 1 - a.y;
      keep(editor.state.tr.insert(end, editor.state.schema.nodes.pdfMark.create({ page: a.page, x: a.x, y: a.y, w: Math.abs(b.x - a.x), h, color: store.color })));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // In the PDF app the page is its own: Select chooses its words (drag, or press twice for a word and three times for a
  // line), and a press on a highlight, a pen line or a shape chooses that. A press on an empty place chooses nothing.
  const own = !node.attrs.inLesson, from = useRef<{ wrap: HTMLElement; at: number } | null>(null);
  const press = (e: React.MouseEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement, host = e.currentTarget.querySelector<HTMLElement>('.pdf-pages');
    if (!own || tool !== 'select' || e.button !== 0 || !host || !(host.contains(t) || t === e.currentTarget)) return;
    e.preventDefault();
    host.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent(PAGE_PRESSED));
    const r = e.currentTarget.getBoundingClientRect(), wrap = [...host.querySelectorAll<HTMLElement>('.pdf-pagewrap')].find((w) => { const b = w.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom; });
    const words = wrap ? wordsOn(wrap, true) : [], near = nearest(words, e.clientX, e.clientY), on = near.at >= 0 && near.d < 24;
    chooseNothing(editor);
    if (wrap && e.shiftKey && from.current?.wrap === wrap && near.at >= 0) return chooseWords(words, from.current.at, near.at);
    window.getSelection()?.removeAllRanges();
    if (!wrap || !on) from.current = null; else {
      from.current = { wrap, at: near.at };
      if (e.detail === 2) return chooseWords(words, near.at, near.at);
      if (e.detail > 2) return chooseWords(words, ...lineOf(words, near.at));
    }
    let moved = false;
    const move = (ev: MouseEvent) => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      moved = true;
      if (words.length && near.at >= 0 && near.d < 200) chooseWords(words, near.at, nearest(words, ev.clientX, ev.clientY).at);
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (moved || !editor.isEditable) return;
      const now = editor.state.doc.nodeAt(getPos() ?? 0), hit = now && itemAt(now, pages, r, e.clientX, e.clientY);
      if (!hit) return;
      editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, (getPos() ?? 0) + 1 + hit.off)));
      editor.view.focus();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  return (
    <NodeViewWrapper className={'pdf-block' + (editable ? ' editing' : '') + (own ? ' own' : '')} data-drag-handle="">
      {editable && node.attrs.inLesson && (
        <span className="pdf-tools" contentEditable={false}>
          <b className="pdf-tools-t">{node.attrs.title || 'PDF'}</b>
          <ToolButtons editor={editor} />
        </span>
      )}
      <PdfStack src={node.attrs.src} classId={classId} pages={pages} onDown={down} onPress={own ? press : undefined} tool={tool + (tool === 'text' && store.pending ? ' asks' : '')} first={Number(node.attrs.first) || 0} begins={Number(node.attrs.begins) || 0} rev={Number(node.attrs.rev) || 0}>
        <NodeViewContent className="pdf-layer" />
        {line && <InkSvg pages={pages} page={line.page} pts={line.pts} color={line.color} thick={store.thick} />}
        {shapeDraft && <ShapeSvg pages={pages} a={shapeDraft} />}
        {rows.map((w, i) => { const at = toStack(pages, w.page, w.x, w.y); return <span key={i} className="pdf-mark draft" style={{ left: `${at.left}%`, top: `${at.top}%`, width: `${w.w * at.pageW}%`, height: `${w.h * at.pageH}%`, background: markBg(store.color) }} />; })}
        {draft && <span className="pdf-mark draft" style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, width: `${draft.w * 100}%`, height: `${draft.h * 100}%`, background: markBg(store.color) }} />}
      </PdfStack>
    </NodeViewWrapper>
  );
}

/** The text box the cursor is in, when nothing was written in it. */
export function emptyBox(e: Editor): { from: number; to: number } | null {
  const { $from } = e.state.selection;
  for (let d = $from.depth; d > 0; d--) { const n = $from.node(d); if (n.type.name === 'pdfBox') return n.childCount === 1 && n.firstChild!.type.name === 'paragraph' && !n.firstChild!.childCount && !n.attrs.art && !n.attrs.h && !n.attrs.box ? { from: $from.before(d), to: $from.after(d) } : null; }
  return null;
}

/** The gap printed on the page at this place, in fractions of the page. */
function gapOn(wrap: HTMLElement | undefined, at: { x: number; y: number }, em: number) {
  const c = wrap?.querySelector('canvas');
  if (!c?.width || !c.height) return null;
  try {
    const got = gapAt(c.getContext('2d')!.getImageData(0, 0, c.width, c.height), at.x * c.width, at.y * c.height, em * c.width);
    return got && { left: got.left / c.width, right: got.right / c.width, y: got.y / c.height };
  } catch { return null; }
}
function moveByFinger(e: React.PointerEvent) {
  const box = e.currentTarget.closest<HTMLElement>('.pdff-page'), id = e.pointerId;
  if (!box || !e.isPrimary) return;
  let x = e.clientX, y = e.clientY;
  const move = (ev: PointerEvent) => { if (ev.pointerId !== id) return; box.scrollBy(x - ev.clientX, y - ev.clientY); x = ev.clientX; y = ev.clientY; };
  const up = (ev: PointerEvent) => { if (ev.pointerId !== id) return; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}
// A new box: words go straight on the page, as big as those round them; a question has a white box, so
// its answer lines can be read.
const newBox = (at: { page: number; x: number; y: number }, o: { w: number; question: boolean; fs: number }) => ({ page: at.page, x: Math.min(at.x, 1 - o.w), y: at.y, w: o.w, tone: o.question ? 'paper' : 'clear', fs: o.fs });

export const myColor = (e: Editor): string => ((e.storage as unknown as { collaborationCursor?: { user?: { color?: string } } }).collaborationCursor?.user?.color ?? '');
// The tools, with an icon, a short name and a key to press for each.
const Ic = ({ d }: { d: string }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
// Edit text (the PDF’s own words) is only in the PDF app: in a lesson, a PDF is a copy.
export const TOOLS: { k: PdfTool; label: string; key?: ShortcutId; tip: string; icon: string; hint: string }[] = [
  { k: 'select', label: 'Select', key: 'pdfSelect', tip: 'Select: write in boxes, or move a box by its handle', icon: 'M5 3l13 8-6 1.5L9 19z', hint: '' },
  { k: 'text', label: 'Text', key: 'pdfText', tip: 'Text box: then click the page to place it', icon: 'M5 6V4h14v2M12 4v16M9 20h6', hint: 'Click the page to place the text box.' },
  { k: 'edit', label: 'Edit text', tip: 'Edit text: change the words of the PDF itself', icon: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5zM14.5 6l3 3M12 20h8', hint: '' },
  { k: 'mark', label: 'Highlight', key: 'pdfHighlight', tip: 'Highlight: then drag across the words', icon: 'M4 20h16M7 16l2-6 7-7 3 3-7 7-6 2zM13 6l3 3', hint: 'Drag across the words you want to highlight.' },
  { k: 'draw', label: 'Draw', key: 'pdfDraw', tip: 'Draw freely on the page', icon: 'M4 20c3-1 4-4 6-7s4-7 7-8c2-1 3 1 2 3-2 4-8 6-11 9-1.5 1.5-2 3-4 3z', hint: 'Draw on the page with the mouse, a pen or your finger.' },
  { k: 'shape', label: 'Shapes', tip: 'Shapes and stamps: arrows, lines, boxes, circles, ticks, crosses and Learner A or B', icon: 'M3.5 13.5h7v7h-7zM17 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM13.5 20.5l7-7', hint: 'Drag on the page for a line, arrow, box or circle. Click once for a tick, cross or Learner sign.' },
  { k: 'erase', label: 'Eraser', key: 'pdfErase', tip: 'Eraser: click the lines you want to remove', icon: 'M8 20h12M4.5 15.5l9-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3L13 19H8.5z', hint: 'Click the lines you want to remove.' },
];
export const toolHint = (e: Editor) => {
  const s = pdfStore(e);
  if (s.pending) return tapWords(`Click the page to place the ${s.pending.label.toLowerCase()}.`) + (s.pending.key === 'media' ? '' : ' You can place more, until you choose Select.');
  return tapWords(TOOLS.find((t) => t.k === s.tool)?.hint ?? '');
};
export const usePdfTool = useTool;
export const pdfQuestions = () => QUESTIONS.map((q) => ({ ...q, icon: Q_ICON[q.key] }));
export const RECORDING: QCmd = { key: 'media', label: 'Recording', run: (e) => void e.chain().focus().insertContent(newMedia()).run() };

export function ToolButtons({ editor, options = true, labels = true, words = false }: { editor: Editor; options?: boolean; labels?: boolean; words?: boolean }) {
  const store = useTool(editor);
  return (
    <span className="pdf-tool-seg" role="radiogroup" aria-label="Tool">
      {TOOLS.filter((t) => words || t.k !== 'edit').map((t) => (
        <button key={t.k} type="button" role="radio" aria-checked={store.tool === t.k && !store.pending} aria-keyshortcuts={t.key && hintOf(t.key)} aria-label={t.label} className={'pdf-tb' + (t.k === 'edit' ? ' edit' : '') + (store.tool === t.k && !store.pending ? ' on' : '')} data-tip={t.key ? tipOf(t.tip, t.key) : t.tip} onMouseDown={(e) => e.preventDefault()} onClick={() => setPdfTool(editor, t.k)}>
          <Ic d={t.icon} />
          {labels && <span className="pdf-tb-l">{t.label}</span>}
        </button>
      ))}
      {QUESTIONS.length > 0 && (
        <button type="button" className={'pdf-tb q' + (store.pending && store.pending.key !== 'media' ? ' on' : '')} aria-haspopup="menu" aria-label={store.pending ? store.pending.label : 'Question'} data-tip="A question on the page: choose one, then click to place it" onMouseDown={(e) => e.preventDefault()} onClick={(e) => openMenuAt(e.currentTarget, QUESTIONS.map((q) => ({ label: q.label, icon: Q_ICON[q.key] ?? 'quiz', onClick: () => setPdfTool(editor, 'text', undefined, q) })))}>
          <Ic d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />
          {labels && store.pending && store.pending.key !== 'media' && <span className="pdf-tb-l">{store.pending.label}</span>}
          <Chevron className="pdf-tb-caret" size={10} />
        </button>
      )}
      {!!editor.schema.nodes.media && (
        <button type="button" className={'pdf-tb' + (store.pending?.key === 'media' ? ' on' : '')} aria-label="Recording" data-tip="A recording or video on the page: click to place it" onMouseDown={(e) => e.preventDefault()} onClick={() => setPdfTool(editor, 'text', undefined, RECORDING)}>
          <Ic d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />

        </button>
      )}
      {options && <ToolOptions editor={editor} />}
    </span>
  );
}

// The colours of the tool in use: highlighter or pen.
export function ToolOptions({ editor }: { editor: Editor }) {
  const store = useTool(editor);
  if (store.tool === 'mark' && !store.pending)
    return <Swatches label="Highlighter colour" ink={false} of={MARK_COLORS.map((c) => ({ ...c, c: c.bg.replace(/[\d.]+\)$/, '.85)') }))} on={store.color} set={(k) => setPdfTool(editor, 'mark', k)} />;
  if (store.tool === 'shape')
    return (
      <span className="pdf-opts pdf-shape-opts">
        <span role="radiogroup" aria-label="Shape" className="pdf-opts">
          {SHAPES.map((k) => (
            <button key={k.k} type="button" role="radio" aria-checked={(store.shape ?? 'arrow') === k.k} aria-label={k.label} data-tip={k.label} className={'pdf-sh' + ((store.shape ?? 'arrow') === k.k ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => { pdfStore(editor).shape = k.k; window.dispatchEvent(new CustomEvent('ll:pdf-tool')); }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: k.icon }} />
            </button>
          ))}
        </span>
        <Swatches label="Colour" of={INK_COLORS} on={store.ink ?? 'ink'} set={(k) => setPdfTool(editor, 'shape', k)} />
      </span>
    );
  if (store.tool === 'draw') {
    const mine = myColor(editor);
    return <Swatches label="Pen colour" of={[...(mine ? [{ k: mine, c: mine, label: 'My colour', mine: true }] : []), ...INK_COLORS]} on={store.ink ?? 'ink'} set={(k) => setPdfTool(editor, 'draw', k)} />;
  }
  return null;
}

const EDGES = ['top', 'right', 'bottom', 'left'] as const;
function BoxView({ node, editor, getPos, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pages = usePagesOf(editor, getPos);
  const held = node.attrs as { page: number; x: number; y: number; w: number; h?: number | null; tone: string; key?: boolean; fs?: number; box?: { ex: string } | null; art?: Art | null }, one = answerIn(node.toJSON()), a = one ? held : { ...held, h: null };
  useSpread();
  const at = toStack(pages, a.page, a.x, a.y);
  const teaches = useAuth().profile?.role === 'teacher'; // a learner makes no answer key
  const editable = editor.isEditable, asked = !useContext(SeesAnswers) && hasQuestion(node);
  // The cursor is in this box: it has the ring.
  const writing = useEditorState({ editor, selector: ({ editor: e }) => { const p = getPos(), { from, to } = e.state.selection; return e.isFocused && p !== undefined && from > p && to < p + node.nodeSize; } });
  const drag = (mode: 'move' | 'size' | 'left') => (e: React.PointerEvent) => {
    if (!editable || e.button > 0) return;
    e.preventDefault();
    e.stopPropagation();
    const st = stackOf(ref.current);
    if (!st) return;
    const r = st.getBoundingClientRect();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const start = { left: (at.left / 100) * r.width, top: (at.top / 100) * r.height, w: a.w, h: a.h ?? 0 }, page = pages[a.page] ?? { w: 595, h: 842 };
    let begun = false;
    const id = e.pointerId;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!begun && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      begun = true;
      if (mode === 'left') { const least = a.h ? 24 / page.w : 0.08, end = a.x + a.w, x = Math.max(0, Math.min(end - least, a.x + (ev.clientX - x0) / ((r.width * at.pageW) / 100))); return updateAttributes({ x, w: end - x }); }
      if (mode === 'size') return updateAttributes({ ...(a.h ? { h: Math.max(12 / page.h, Math.min(1 - a.y, start.h + (ev.clientY - y0) / ((r.height * at.pageH) / 100))) } : {}), w: Math.max(a.h ? 24 / page.w : 0.08, Math.min(1 - a.x, start.w + (ev.clientX - x0) / ((r.width * at.pageW) / 100))) });
      const p = fromStack(pages, (start.left + ev.clientX - x0) / r.width, (start.top + ev.clientY - y0) / r.height);
      updateAttributes({ page: p.page, x: Math.min(p.x, 1 - a.w), y: p.y });
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      // Pressed, moved or made wider: the box is chosen, and the pane shows what it can be.
      const pos = getPos();
      if (pos === undefined) return;
      editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
      editor.view.focus();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <NodeViewWrapper ref={ref} data-page={a.page} data-ex={a.box?.ex} className={boxClass(a) + (selected ? ' on' : '') + (writing ? ' writing' : '')} style={boxStyle(a, pages)}>
      {editable && (
        <span className="pdf-box-bar" contentEditable={false}>
          <span className="pdf-grip" onPointerDown={drag('move')} data-tip="Drag to move" role="img" aria-label="Move">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" /></svg>
          </span>
          <span className="pdf-bar-sep" />
          <span className="pdf-tones" role="radiogroup" aria-label="Look">
            {!a.h && (['paper', 'note', 'clear'] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={(a.tone || 'paper') === t} className={'pdf-tone t-' + t + ((a.tone || 'paper') === t ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => updateAttributes({ tone: t })} aria-label={t === 'paper' ? 'White box' : t === 'note' ? 'Sticky note' : 'Just the text'} data-tip={t === 'paper' ? 'White box' : t === 'note' ? 'Sticky note' : 'Just the text, no box'} />
            ))}
          </span>
          {!a.h && <span className="pdf-bar-sep" />}
          <button type="button" hidden={!!a.h || !teaches} className={'pdf-keybtn' + (a.key ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => updateAttributes({ key: !a.key })} aria-pressed={!!a.key} data-tip={a.key ? 'Only teachers see this box. Press to show the box to everyone' : 'Make the box part of the answer key: only teachers see the box'}>
            Answer key
          </button>
          <button type="button" className="pdf-x" onMouseDown={(e) => e.preventDefault()} onClick={() => deleteWithUndo(deleteNode, editor)} aria-label="Delete the box" data-tip="Delete the box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M6.5 7l1 12.5h9l1-12.5" /></svg>
          </button>
        </span>
      )}
      {a.key && <span className="pdf-keytag" contentEditable={false}>Answer key · teachers only</span>}
      {a.art && <ArtBody a={a.art} move={editable ? (dx, dy) => updateAttributes({ x: Math.max(0, Math.min(1 - a.w, a.x + dx)), y: Math.max(0, Math.min(0.98, a.y + dy)) }) : undefined} remove={() => deleteWithUndo(deleteNode, editor)} />}
      {asked ? <LearnerBox box={node} /> : <NodeViewContent className="pdf-box-body" />}
      {editable && EDGES.map((k) => <span key={k} className={'pdf-edge ' + k} onPointerDown={drag('move')} contentEditable={false} title="Drag to move" />)}
      {editable && !a.art && <span className="pdf-size left" onPointerDown={drag('left')} contentEditable={false} title="Drag to change the width" />}
      {editable && <span className={'pdf-size' + (a.h ? ' both' : '')} onPointerDown={drag('size')} contentEditable={false} title={a.h ? 'Drag to change the size' : 'Drag to change the width'} />}
    </NodeViewWrapper>
  );
}

/** Whether this is chosen, or is part of the highlight that is. */
const useChosen = (editor: Editor, getPos: () => number | undefined) => useEditorState({ editor, selector: ({ editor: e }) => { const p = getPos(); return p !== undefined && !!chosenItem(e)?.at.includes(p); } });
function MarkView({ node, editor, getPos }: NodeViewProps) {
  const selected = useChosen(editor, getPos);
  const pages = usePagesOf(editor, getPos);
  useSpread();
  const a = node.attrs as { page: number; x: number; y: number; w: number; h: number; color: string };
  const at = toStack(pages, a.page, a.x, a.y);
  return (
    <NodeViewWrapper className={'pdf-mark' + (selected ? ' on' : '')} style={{ left: `${at.left}%`, top: `${at.top}%`, width: `${a.w * at.pageW}%`, height: `${a.h * at.pageH}%`, background: markBg(a.color) }}>
      {selected && editor.isEditable && (
        <button type="button" className="pdf-x" onClick={() => deleteItem(editor)} aria-label="Remove the highlight">
          ×
        </button>
      )}
    </NodeViewWrapper>
  );
}

export const PdfBlock = Node.create({
  name: 'pdfBlock',
  group: 'block',
  content: '(pdfBox | pdfMark | pdfInk | pdfShape)*',
  isolating: true,
  draggable: false,
  // Clicking a page never selects the whole PDF (which would light up every word on it).
  selectable: false,
  addStorage: () => ({ tool: 'select' as PdfTool, color: 'yellow', ink: 'ink', thick: 1, shape: 'arrow' as ShapeKind, pending: null }),
  addAttributes: () => ({
    src: { default: '' }, // "file:<id>" in Files, "media:<id>" in a class
    suiteRef: { default: '', renderHTML: () => ({}) }, // checked source of a Class copy
    pages: { default: [] },
    title: { default: '' },
    from: { default: '' }, // the file it was copied from
    inLesson: { default: false },
    first: { default: 0 }, // the first page of the PDF shown here (a lesson can take a few pages)
    begins: { default: 0 }, // how many pages of the teacher's PDF came before these: only these are in the lesson, and they keep their page numbers
    units: { default: [] }, // a coursebook's units: { name, from, to }, pages counted from 1
    rev: { default: 0 }, // goes up when the pages change (Page tools), so everyone reads the new file
  }),
  parseHTML: () => [{ tag: 'div[data-pdf]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pdf': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(BlockView),
  addProseMirrorPlugins: () => [stayPut()],
});
// A press on the page itself gives the editor the focus, and the editor then brings its cursor into
// view: in some box pages away, or after the last page. The page stays where it was pressed; writing
// and the keyboard still bring the cursor into view.
let stillUntil = 0;
/** What happens in this moment (Undo) doesn't move the pages to wherever the cursor ends up. */
export const holdPages = () => { stillUntil = performance.now() + 300; };
const bare = ({ selection: s }: EditorState) => (s instanceof GapCursor && s.$from.parent.type.name === 'pdfBlock') || (s instanceof NodeSelection && ['pdfBox', 'pdfMark', 'pdfInk', 'pdfShape'].includes(s.node.type.name));
function stayPut() {
  let onPage = false;
  return new Plugin({
    props: {
      handleScrollToSelection: () => onPage || performance.now() < stillUntil,
      // Nothing is written over something drawn, or on the bare page. A box or a highlight that was copied can still be pasted.
      handleTextInput: (view) => bare(view.state),
      handlePaste: (view, _, slice) => bare(view.state) && !slice.content.firstChild?.type.name.startsWith('pdf'),
      // The whole highlight goes, however many lines it has.
      handleKeyDown: (view, e) => {
        if (['Backspace', 'Delete', 'Enter'].includes(e.key) && view.state.selection instanceof GapCursor && view.state.selection.$from.parent.type.name === 'pdfBlock') return true;
        const ed = (view.dom as HTMLElement & { editor?: Editor }).editor;
        if (!['Backspace', 'Delete'].includes(e.key) || !ed || !ed.isEditable || !chosenItem(ed)) return false;
        e.preventDefault();
        deleteItem(ed);
        return true;
      },
    },
    view: (view) => {
      const press = (e: Event) => { const t = e.target as HTMLElement; onPage = view.dom.contains(t) && !!t.closest('.pdf-stack') && !t.closest('.pdf-box'); }, key = () => { onPage = false; };
      window.addEventListener('pointerdown', press, true);
      window.addEventListener('keydown', key, true);
      return { destroy: () => { window.removeEventListener('pointerdown', press, true); window.removeEventListener('keydown', key, true); } };
    },
  });
}

export const PdfBox = Node.create({
  name: 'pdfBox',
  content: 'block+',
  isolating: true,
  defining: true,
  addAttributes: () => ({ page: { default: 0 }, x: { default: 0.1 }, y: { default: 0.1 }, w: { default: 0.3 }, tone: { default: 'paper' }, key: { default: false }, fs: { default: null }, h: { default: null }, sealed: { default: null, renderHTML: () => ({}) }, box: { default: null }, art: { default: null } }), // sealed: an answer key box whose words are kept apart (splitKey) · h: how tall an answer box is (answerBox.ts) · art: a picture or a QR code (Art.tsx); fs: the size of its words, in the page's points · box: the word box of an exercise (screen/MakeGaps)
  parseHTML: () => [{ tag: 'div[data-pdfbox]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pdfbox': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(BoxView),
});

export const PdfMark = Node.create({
  name: 'pdfMark',
  atom: true,
  selectable: true,
  addAttributes: () => ({ page: { default: 0 }, x: { default: 0 }, y: { default: 0 }, w: { default: 0.2 }, h: { default: 0.02 }, color: { default: 'yellow' }, g: { default: '' } }), // g: one highlight over several lines
  parseHTML: () => [{ tag: 'span[data-pdfmark]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-pdfmark': '' })],
  addNodeView: () => ReactNodeViewRenderer(MarkView),
});

// Fewer points, the same line: every point closer than a hair to the last one goes.
function thin(pts: [number, number][]) {
  const out: [number, number][] = [pts[0]];
  for (const p of pts.slice(1)) {
    const q = out[out.length - 1];
    if (Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.4) > 0.002) out.push(p);
  }
  return out;
}
const pathOf = (pts: [number, number][]) => pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join('');
// A drawn line, over its page.
// How a box stands on its page, the same where it is written and where learners see it (TaskRenderer).
type BoxLook = { page: number; x: number; y: number; w: number; /** An answer box: how tall, as a fraction of the page's height. */ h?: number | null; tone?: string; key?: boolean; fs?: number; art?: Art | null };
export const boxClass = (a: BoxLook) => 'pdf-box tone-' + (a.tone || 'paper') + (a.key ? ' is-key' : '') + (a.fs ? ' sized' : '') + (a.art ? ' has-art is-' + a.art.kind : '') + (a.h ? ' is-answer' : '');
export function boxStyle(a: BoxLook, pages: PageSize[]): React.CSSProperties {
  const at = toStack(pages, a.page, a.x, a.y), wide = pages[a.page]?.w ?? 595;
  return { left: `${at.left}%`, top: `${at.top}%`, width: `${a.w * 100}%`, ['--mm' as string]: `${(BOX_W * 2.8346) / wide}px`, ['--pdf-w' as string]: `${a.w * BOX_W}px`, ['--pdf-col' as string]: at.pageW / 100, ...(a.h ? { height: answerTall(a.h, pages[a.page]) } : {}), ...(a.fs ? { fontSize: (a.fs * BOX_W) / wide } : {}) };
}
/** How tall an answer box is, and how large the words written in it start, in the boxes' own pixels. */
const answerTall = (h: number, page?: PageSize) => h * (page ? page.h / page.w : 1.414) * BOX_W;
export const answerSize = (a: BoxLook, pages: PageSize[], kind: string) => { const page = pages[a.page], own = ((a.fs || 12) * BOX_W) / (page?.w ?? 595); return Math.round(kind === 'gap' ? Math.min(answerTall(a.h ?? 0, page) * 0.62, own * 1.6) : own * 1.1); };

export function InkSvg({ pages, page, pts, color, thick = 1, onErase }: { thick?: number; pages: PageSize[]; page: number; pts: [number, number][]; color: string; onErase?: () => void }) {
  const at = toStack(pages, page, 0, 0);
  return (
    <svg className={'pdf-ink' + (onErase ? ' erasable' : '')} style={{ top: `${at.top}%`, height: `${at.pageH}%`, left: `${at.pageLeft}%`, width: `${at.pageW}%` }} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      {onErase && <path d={pathOf(pts)} className="hit" onPointerDown={(e) => (e.preventDefault(), e.stopPropagation(), onErase())} />}
      <path d={pathOf(pts)} stroke={inkColor(color)} style={thick === 1 ? undefined : { strokeWidth: 2.4 * thick }} />
    </svg>
  );
}
function InkView({ node, editor, getPos, deleteNode }: NodeViewProps) {
  useSpread();
  const store = useTool(editor);
  const pages = usePagesOf(editor, getPos);
  const a = node.attrs as { page: number; pts: [number, number][]; color: string; t?: number }, on = useChosen(editor, getPos);
  return (
    <NodeViewWrapper as="span" className={'pdf-ink-node' + (on ? ' on' : '')} contentEditable={false}>
      <InkSvg pages={pages} page={a.page} pts={a.pts ?? []} color={a.color} thick={a.t || 1} onErase={editor.isEditable && store.tool === 'erase' ? () => deleteNode() : undefined} />
    </NodeViewWrapper>
  );
}
export const PdfInk = Node.create({
  name: 'pdfInk',
  atom: true,
  selectable: true,
  addAttributes: () => ({ page: { default: 0 }, pts: { default: [] }, color: { default: 'ink' }, t: { default: 1 } }), // t: how thick, 1 is the usual pen
  parseHTML: () => [{ tag: 'span[data-pdfink]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes({ 'data-pdfink': '' }, { 'data-page': HTMLAttributes.page })],
  addNodeView: () => ReactNodeViewRenderer(InkView),
});

// Shapes and stamps, kept in the page's own measures (fractions of its width and height).
export type ShapeAttrs = { page: number; kind: ShapeKind; x1: number; y1: number; x2: number; y2: number; color: string };
export const SHAPES: { k: ShapeKind; label: string; icon: string }[] = [
  { k: 'arrow', label: 'Arrow', icon: '<path d="M5 19 19 5M10 5h9v9"/>' },
  { k: 'line', label: 'Line', icon: '<path d="M5 19 19 5"/>' },
  { k: 'rect', label: 'Box', icon: '<rect x="4" y="6" width="16" height="12" rx="1"/>' },
  { k: 'ellipse', label: 'Circle', icon: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>' },
  { k: 'tick', label: 'Tick', icon: '<path d="M5 12.5l4.5 4.5L19 7.5"/>' },
  { k: 'cross', label: 'Cross', icon: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>' },
  { k: 'signA', label: 'Learner A sign', icon: '<rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor"/><path d="M9 16.5l3-9 3 9M10 13.5h4" stroke="#fff"/>' },
  { k: 'signB', label: 'Learner B sign', icon: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.5 7.5h3.2a2.2 2.2 0 0 1 0 4.4H9.5zM9.5 11.9h3.7a2.3 2.3 0 0 1 0 4.6H9.5z"/>' },
];
export function ShapeSvg({ pages, a }: { pages: PageSize[]; a: ShapeAttrs }) {
  const at = toStack(pages, a.page, 0, 0);
  const ratio = pages[a.page] ? pages[a.page].h / pages[a.page].w : 1.414;
  return <svg className="pdf-ink pdf-shape" style={{ top: `${at.top}%`, height: `${at.pageH}%`, left: `${at.pageLeft}%`, width: `${at.pageW}%` }} viewBox={`0 0 1 ${ratio}`} preserveAspectRatio="none" aria-hidden="true" dangerouslySetInnerHTML={{ __html: shapeInner(a, ratio, inkColor(a.color)) }} />;
}
function ShapeView({ node, editor, getPos }: NodeViewProps) {
  useSpread();
  const pages = usePagesOf(editor, getPos), on = useChosen(editor, getPos);
  return (
    <NodeViewWrapper as="span" className={'pdf-ink-node' + (on ? ' on' : '')} contentEditable={false}>
      <ShapeSvg pages={pages} a={node.attrs as ShapeAttrs} />
    </NodeViewWrapper>
  );
}
export const PdfShape = Node.create({
  name: 'pdfShape',
  atom: true,
  selectable: true,
  addAttributes: () => ({ page: { default: 0 }, kind: { default: 'arrow' }, x1: { default: 0 }, y1: { default: 0 }, x2: { default: 0.1 }, y2: { default: 0.1 }, color: { default: 'ink' } }),
  parseHTML: () => [{ tag: 'span[data-pdfshape]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes({ 'data-pdfshape': '' }, { 'data-page': HTMLAttributes.page })],
  addNodeView: () => ReactNodeViewRenderer(ShapeView),
});

export const PDF_NODES = [PdfBlock, PdfBox, PdfMark, PdfInk, PdfShape];

registerElement('pdfBlock', { name: (n) => String(n.attrs.title || 'PDF'), within: true });
