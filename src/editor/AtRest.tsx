import type { JSONContent } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { undoDepth } from '@tiptap/pm/history';
import { numberFromDecorations, type NumberSpec } from './questionNumbering';
import { createContext, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useElementForm } from './elementTabCore';
import { useElementAct } from './elementKinds';
import './element-bar.css';
import './element-tab.css';

// In a Collab document, and on a PDF file's pages, a question shows how it prints. Click it and it is chosen: it keeps the
// printed look, and its form is in its settings beside the page. The printed look is drawn by the print engine itself, so it is what prints.
// In a lesson (Classes, lesson files, the Resource Hub editor) the same thing happens on screen: away
// from a question, it shows as learners see it, with its answers filled in for the teacher. Click it
// and it is chosen: it keeps that look, and its form is in its settings beside the page (the element's tab).
// A question just added opens straight into its form.
// The question window of Messages does the same for the kinds whose settings hold their whole form (.aq-rests, messages/ask).

export type Sheet = { css: string; html: string };
let cssCache: Promise<string> | null = null;

// The house print styles for a shadow root: the page parts taken out, the type in the document's own font.
function sheetStyles() {
  cssCache ??= import('../lib/worksheetHtml').then(({ sheetCss }) =>
    sheetCss({ header: false, key: false, qr: true, paper: 'A4', columns: 1, origin: location.origin })
      .replace(/@font-face[^}]*}/g, '')
      .replace(/@page[^}]*}/g, '')
      .replace(/:root/g, ':host')
      .replace(/\bbody\b/g, ':host')
      .replace(/\bFraunces\b/g, 'inherit')
      + `
:host { display: block; color: inherit; font: inherit; line-height: 1.5; background: none !important; padding: 0 !important; margin: 0 !important; }
.doc-worksheet { padding: 2px 0; }
.doc-worksheet > :first-child { margin-top: 0; } .doc-worksheet > :last-child { margin-bottom: 0; }`,
  );
  return cssCache;
}

const paperOf = (node: NodeViewProps['node']) => paperSheet([node.toJSON()]);
/** What learners get on paper for this content: the questions without their answers. */
export async function paperSheet(content: JSONContent[]): Promise<Sheet> {
  const [{ flattenTask }, { inlineWorksheetHtml }, css] = await Promise.all([import('../lib/worksheet'), import('../lib/worksheetHtml'), sheetStyles()]);
  const task = flattenTask({ title: '', content: { type: 'doc', content } });
  return { css, html: inlineWorksheetHtml(task) };
}

export function putSheet(el: HTMLElement, sheet: Sheet) {
  const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${sheet.css}</style>${sheet.html}`;
}
export function Paper({ sheet }: { sheet: Sheet }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (ref.current) putSheet(ref.current, sheet); }, [sheet]);
  return <div ref={ref} className="ar-paper" />;
}

let pointerDown = false;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pointerDown = true; }, true);
  const up = () => { pointerDown = false; };
  window.addEventListener('mouseup', up, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
}

const inCollab = (p: NodeViewProps) => !!(p.editor.view.dom as HTMLElement).closest?.('.cd-host, .pdff-page');
const inLesson = (p: NodeViewProps) => !!(p.editor.view.dom as HTMLElement).closest?.('.lesson-task-surface, .aq-rests');

// The learner's view of one question, with its answers, drawn by the same renderer learners use.
// Its number is its number in the whole task (src/editor/questionNumbering.ts), not 1 on its own.
type Screen = (content: NodeViewProps['node'], at: NumberSpec | null) => ReactElement;
let screenCache: Promise<Screen> | null = null;
// Kept once it has arrived, so a question shows its look from its first moment: its form never flashes in the page,
// or moves to its settings while the teacher is already typing in it.
let screenReady: Screen | null = null;
function screenView() {
  // Shared parts (a board, a shared document, activities) show on their own, not live: nothing is made
  // or joined while the teacher is only looking.
  screenCache ??= Promise.all([import('../components/TaskRenderer'), import('../lib/questions'), import('../communicative/LocalActivity')]).then(([{ TaskRenderer }, { splitKey }, { LocalActivityMode }]) => (node: NodeViewProps['node'], at: NumberSpec | null) => {
    const { content, key } = splitKey({ type: 'doc', content: [node.toJSON()] }, true);
    const id = node.attrs?.id as string | undefined;
    const numberAs = id && at ? { [id]: { n: at.qnN, listed: at.qnListed } } : undefined;
    return <LocalActivityMode.Provider value={true}><TaskRenderer content={content} responses={{}} revealed={key} disabled teacher reviewAllParts numberAs={numberAs} /></LocalActivityMode.Provider>;
  }).then((v) => (screenReady = v));
  return screenCache;
}

// A part added while the teacher is working (not one that was there when the editor opened) stays
// open until they click or type somewhere else, so it doesn't fold away as soon as it appears.
const firstSeen = new WeakMap<object, number>();
export function useJustAdded(p: NodeViewProps, on: boolean) {
  const [added] = useState(() => {
    const now = Date.now();
    const seen = firstSeen.get(p.editor) ?? (firstSeen.set(p.editor, now), now);
    // Added by an edit: the editor's history has something in it, or the editor was open a while.
    let edited = false;
    try { edited = undoDepth(p.editor.state) > 0; } catch { /* no history here */ }
    return on && (edited || now - seen > 800);
  });
  const [held, setHeld] = useState(added);
  useEffect(() => {
    if (!held) return;
    const leave = (e: Event) => {
      const pos = p.getPos();
      const dom = typeof pos === 'number' ? p.editor.view.nodeDOM(pos) : null;
      // Its element bar, its settings and the list of a drop-down in its form belong to it: working there keeps it open.
      if ((e.target as Element | null)?.closest?.('.el-win, .el-rail, .el-strip, .el-bar, .el-panel, .sel-list, .pick-over')) return;
      if (!(dom instanceof Element && dom.contains(e.target as Node))) setHeld(false);
    };
    const t = window.setTimeout(() => { document.addEventListener('mousedown', leave, true); document.addEventListener('keydown', leave, true); }, 0);
    return () => { window.clearTimeout(t); document.removeEventListener('mousedown', leave, true); document.removeEventListener('keydown', leave, true); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held]);
  return held;
}

// Is the editor's cursor or selection somewhere inside this node?
function useInside(p: NodeViewProps, on: boolean) {
  const [inside, setInside] = useState(true);
  useEffect(() => {
    if (!on) return;
    const check = () => {
      const pos = p.getPos();
      if (typeof pos !== 'number') return;
      const { from, to } = p.editor.state.selection;
      setInside(from >= pos && to <= pos + p.node.nodeSize);
    };
    check();
    p.editor.on('selectionUpdate', check);
    p.editor.on('update', check);
    return () => { p.editor.off('selectionUpdate', check); p.editor.off('update', check); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, p.editor, p.node]);
  return inside;
}

const posOf = (p: NodeViewProps) => { try { const at = p.getPos(); return typeof at === 'number' ? at : -1; } catch { return -1; } };

/** Two clicks on words in a chosen item put the cursor in the box at the right that holds them (else the first box). */
function writeHere(text: string, tries = 12) {
  const fields = [...document.querySelectorAll<HTMLElement>('.el-win :is(.el-form, .el-panel) :is(input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true][role=textbox])')].filter((f) => f.offsetParent);
  const words = (f: HTMLElement) => (f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement ? f.value : f.textContent ?? '').trim();
  const field = (text && (fields.find((f) => words(f) === text) ?? fields.find((f) => words(f).includes(text)))) || fields[0];
  if (!field) { if (tries > 0) requestAnimationFrame(() => writeHere(text, tries - 1)); return; }
  const own = (field as HTMLElement & { editor?: { commands: { focus: (at: 'end') => unknown } } }).editor;
  if (own) own.commands.focus('end');
  else field.focus();
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.setSelectionRange(field.value.length, field.value.length);
  field.scrollIntoView({ block: 'nearest' });
}

/** A question block that rests as learners see it. `holdsContent`: the block has text of its own
 * (Random pick's cards), which stays in the page, hidden, while it rests. `ownPanel`: its settings panel holds
 * its whole form, so chosen it keeps its look and nothing of it is drawn into the form's place. */
/** Whether the element's own view was asked to open in the page (withRest's `inPlaceAct`). */
export const InPlace = createContext(false);

export function withRest(View: ComponentType<NodeViewProps>, label: string, { holdsContent = false, ownPanel = false, panelHas, inPlaceAct = '', empty }: { holdsContent?: boolean; ownPanel?: boolean; /** Its settings panel has all of its form as it is now: chosen, nothing more of it goes there. */ panelHas?: (n: NodeViewProps['node']) => boolean; inPlaceAct?: string; /** What a new one with nothing in it says, where learners will see it. */ empty?: (node: NodeViewProps['node']) => string } = {}) {
  return function Resting(p: NodeViewProps) {
    // `inPlaceAct`: a choice of the element (elementAct) that opens its own view in the page (Random pick's cards),
    // until the element is left.
    const [inPlace, setInPlace] = useState(false);
    const askedAt = useRef(0);
    useElementAct(inPlaceAct ? p.getPos : undefined, inPlaceAct ? { [inPlaceAct]: () => {
      if (inPlace) return;
      askedAt.current = Date.now(); setInPlace(true);
      // The cursor goes into what opened (the first card), once it is drawn; the page may move it as the view changes.
      const into = (tries: number) => requestAnimationFrame(() => {
        const pos = p.getPos();
        if (typeof pos !== 'number') return;
        const { from, to } = p.editor.state.selection;
        if (from > pos && to < pos + p.node.nodeSize) { p.editor.view.focus(); return; }
        try { p.editor.view.dispatch(p.editor.state.tr.setSelection(TextSelection.near(p.editor.state.doc.resolve(pos + 2), 1))); p.editor.view.focus(); } catch { /* stays chosen */ }
        if (tries > 0) into(tries - 1);
      });
      into(3);
    } } : {});
    const [focus, setFocus] = useState(false);
    const [sheet, setSheet] = useState<Sheet | null>(null);
    const [screen, setScreen] = useState<Screen | null>(() => screenReady);
    const collab = inCollab(p);
    const lesson = !collab && p.editor.isEditable && inLesson(p);
    const inside = useInside(p, lesson || collab);
    const justAdded = useJustAdded(p, lesson);
    // In a lesson a click only chooses the question: it keeps the look learners see, and its form is drawn in its
    // settings beside the page (the element's tab). One just added, with nothing to show yet, starts in its form.
    // An element whose settings hold its whole form (ownPanel) keeps its look from the start, new or not.
    const keeps = !inPlace && ((lesson && (ownPanel || (!justAdded && !holdsContent))) || (collab && p.editor.isEditable && (!holdsContent || ownPanel)));
    const slot = useElementForm();
    const here = keeps && !ownPanel && !panelHas?.(p.node) && slot && slot.editor === p.editor && slot.pos === posOf(p) ? slot.el : null;
    const away = !inPlace && ((collab && ((!p.selected && !focus) || keeps)) || (lesson && ((!p.selected && !focus && !inside && !justAdded) || keeps)));
    // Left: the look comes back. Just after it is asked for, the cursor is still on its way in, so look again shortly.
    const [, lookAgain] = useState(0);
    useEffect(() => {
      if (!inPlace || p.selected || focus || inside) return;
      const since = Date.now() - askedAt.current;
      if (since > 500) { setInPlace(false); return; }
      const t = window.setTimeout(() => lookAgain((n) => n + 1), 520 - since);
      return () => window.clearTimeout(t);
    });
    const at = useRef<{ x: number; y: number; text: string } | null>(null);
    // Wait for the mouse button to come up before the editor folds away, so the page doesn't move
    // under a click that is still going on.
    const [resting, setResting] = useState(away);
    useEffect(() => {
      if (!away) { setResting(false); return; }
      if (!pointerDown) { setResting(true); return; }
      let t = 0;
      const up = () => { window.clearTimeout(t); t = window.setTimeout(() => setResting(true), 0); };
      window.addEventListener('mouseup', up, { once: true });
      window.addEventListener('pointerup', up, { once: true });
      window.addEventListener('pointercancel', up, { once: true });
      return () => { window.removeEventListener('mouseup', up); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.clearTimeout(t); };
    }, [away]);
    useEffect(() => {
      if (!resting) return;
      let live = true;
      if (lesson) void screenView().then((v) => live && setScreen(() => v)).catch(() => live && setScreen(null));
      else void paperOf(p.node).then((s) => live && setSheet(s)).catch(() => live && setSheet(null));
      return () => { live = false; };
    }, [resting, p.node, lesson]);
    // Back in its editor: put the cursor (or the focus) where the teacher clicked.
    useEffect(() => {
      const point = at.current;
      if (keeps) return;
      if (resting || !point) return;
      at.current = null;
      // A field may be a card-editor field (its own small editor), which can mount a frame or two later.
      const place = (tries: number) => {
        const pos = p.getPos();
        const dom = typeof pos === 'number' ? p.editor.view.nodeDOM(pos) : null;
        // The field holding the words that were clicked, else the first field.
        if (dom instanceof HTMLElement && point.text) {
          const fields = [...dom.querySelectorAll<HTMLElement>('input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true][role=textbox]')];
          const words = (f: HTMLElement) => (f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement ? f.value : f.textContent ?? '');
          const field = fields.find((f) => words(f).trim() === point.text) || fields.find((f) => words(f).includes(point.text));
          if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) { field.focus(); field.setSelectionRange(field.value.length, field.value.length); return; }
          if (field) {
            const own = (field as HTMLElement & { editor?: { commands: { focus: (at: 'end') => unknown } } }).editor;
            if (own) own.commands.focus('end');
            else field.focus();
            return;
          }
          if (tries > 0) { requestAnimationFrame(() => place(tries - 1)); return; }
        }
        const hit = p.editor.view.posAtCoords({ left: point.x, top: point.y });
        if (!hit || typeof pos !== 'number' || hit.pos <= pos || hit.pos >= pos + p.node.nodeSize) return;
        try { p.editor.view.dispatch(p.editor.state.tr.setSelection(TextSelection.create(p.editor.state.doc, hit.pos))); p.editor.view.focus(); } catch { /* keep the node selected */ }
      };
      requestAnimationFrame(() => place(5));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resting]);
    // Typing in one of its fields keeps the editor open even when the document's selection moves.
    useEffect(() => {
      if (!collab && !lesson) return;
      const on = () => {
        const pos = p.getPos();
        const dom = typeof pos === 'number' ? p.editor.view.nodeDOM(pos) : null;
        setFocus(!!(dom instanceof Element && dom.contains(document.activeElement)));
      };
      const off = () => window.setTimeout(on, 0);
      document.addEventListener('focusin', on);
      document.addEventListener('focusout', off);
      return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [collab, lesson]);
    if (!resting || (lesson ? !screen : !sheet)) {
      return <InPlace.Provider value={inPlace}><View {...p} /></InPlace.Provider>;
    }
    const open = () => {
      const pos = p.getPos();
      if (typeof pos !== 'number' || !p.editor.isEditable) return;
      p.editor.view.dispatch(p.editor.state.tr.setSelection(NodeSelection.create(p.editor.state.doc, pos)));
      // The press was kept from the browser, so the keyboard is given to the page here: Delete, Ctrl+C and the arrows act on
      // what is chosen, not on whatever was used last (the list of tasks, whose Delete is for the whole task).
      p.editor.view.focus();
    };
    // One with nothing in it says so and how to fill it: as learners see it, it would be nothing at all.
    const nothing = lesson ? empty?.(p.node) : '';
    return (
      <NodeViewWrapper className={'ar-rest' + (lesson ? ' ar-lesson' : '')} contentEditable={false} data-drag-handle="">
        <div
          role={p.editor.isEditable ? 'button' : undefined}
          tabIndex={p.editor.isEditable ? 0 : undefined}
          aria-label={p.editor.isEditable ? `${label}. Click to choose it` : label}
          data-tip={p.editor.isEditable ? 'Click to choose it' : undefined}
          onMouseDown={(e) => { if (p.editor.isEditable) { e.preventDefault(); const words = [...e.currentTarget.querySelectorAll('.ar-screen *')].find((n) => { if (n.children.length || !n.textContent?.trim()) return false; const r = n.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
              at.current = { x: e.clientX, y: e.clientY, text: words?.textContent?.trim() ?? '' }; open(); } }}
          onDoubleClick={() => { if (keeps) writeHere(at.current?.text ?? ''); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
        >
          {nothing ? <p className="ar-empty">{nothing}</p> : lesson && screen ? <div className="ar-screen" aria-hidden="true" {...{ inert: '' }}>{screen(p.node, numberFromDecorations(p.decorations))}</div> : sheet && <Paper sheet={sheet} />}
        </div>
        {holdsContent && <NodeViewContent className="ar-held" hidden />}
        {here && createPortal(<div className="ar-form" role="group" aria-label={label}><View {...p} /></div>, here)}
      </NodeViewWrapper>
    );
  };
}
