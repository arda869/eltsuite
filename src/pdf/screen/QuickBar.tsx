import { useRef, useState } from 'react';
import { showToast } from '../../components/Window';
import { useRoving } from './roving';
import { FoldTop } from '../../components/FoldTop';
import type { Editor } from '@tiptap/core';
import { openMenuAt, openNext, type MenuItem } from '../../components/ContextMenu';
import { Chevron } from '../../components/Chevron';
import { hintOf, tipOf, type ShortcutId } from '../../lib/shortcuts';
import { SHAPES, pdfQuestions, RECORDING, pdfStore, usePdfTool, type PdfTool } from '../PdfNodes';
import { Ic, type IconName } from './ui';
import { SIZES, type useZoom } from './useZoom';

// The bar over the pages. It is the same whatever tool is chosen: nothing in it comes, goes or moves.
export type Pick = (t: PdfTool | 'comment', more?: { question?: ReturnType<typeof pdfQuestions>[number] | typeof RECORDING }) => void;
/** What Add puts on the page by itself, without a click on it. */
export type ArtKind = 'pic' | 'qr' | 'sign' | 'date';
type Props = {
  /** A learner's copy is over the pages: the tools for the teacher's own PDF give way to the red pen. */ copy?: { name: string; pen?: { on: boolean; run: () => void } };
  editor: Editor; canEdit: boolean; canComment: boolean; pick: Pick; art?: (k: ArtKind) => void; placing: boolean; busy: boolean; plain: boolean; /** Questions can be added here. */ asks: boolean; /** Edit text stands in the bar. */ edit?: boolean;
  undo: { can: boolean; run: () => void }; redo: { can: boolean; run: () => void };
  finding: boolean; find: () => void; cur: number; count: number; go: (i: number) => void; zoom: ReturnType<typeof useZoom>;
};
const TOOLS: { k: PdfTool; label: string; icon: IconName; key?: ShortcutId; tip: string }[] = [
  { k: 'select', label: 'Select', icon: 'select', key: 'pdfSelect', tip: 'Select: choose words, boxes and highlights' },
  { k: 'mark', label: 'Highlight', icon: 'mark', key: 'pdfHighlight', tip: 'Highlight: drag across the words' },
  { k: 'draw', label: 'Draw', icon: 'draw', key: 'pdfDraw', tip: 'Draw on the page' },
  { k: 'text', label: 'Text box', icon: 'text', key: 'pdfText', tip: 'Text box: click the page, then write' },
];
const EDIT: (typeof TOOLS)[number] = { k: 'edit', label: 'Edit text', icon: 'draw', tip: 'Edit text: change the PDF’s own words' };
export const questionItems = (pick: Pick) => pdfQuestions().map((q) => ({ label: q.label, icon: q.icon ?? 'question', onClick: () => pick('text', { question: q }) }));
export function shapeItems(editor: Editor, pick: Pick) {
  const shape = (k: (typeof SHAPES)[number]['k']) => { pdfStore(editor).shape = k; pick('shape'); };
  return SHAPES.map((s) => ({ label: s.label, drawn: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: s.icon }} />, onClick: () => shape(s.k) }));
}
// What Add and the Insert menu both offer first. Questions and shapes are a list each in both.
export function addItems(editor: Editor, pick: Pick, art?: (k: ArtKind) => void): Exclude<MenuItem, 'sep'>[] {
  return [
    ...(art ? [{ label: 'Picture', icon: 'picture', onClick: () => art('pic') }, { label: 'Sound or video as a QR code', drawn: <Ic n="qr" size={16} />, onClick: () => art('qr') }] : []),
    ...(editor.schema.nodes.media ? [{ label: 'Recording or video', drawn: <Ic n="sound" size={16} />, onClick: () => pick('text', { question: RECORDING }) }] : []),
  ];
}
const addMenu = (editor: Editor, pick: Pick, art: Props['art'], asks: boolean): MenuItem[] => [
  ...addItems(editor, pick, art),
  ...(asks ? [{ label: 'Question', drawn: <Ic n="ask" size={16} />, next: true, onClick: () => openNext(questionItems(pick)) }] : []),
  { label: 'Shape', drawn: <Ic n="shapes" size={16} />, next: true, onClick: () => openNext(shapeItems(editor, pick)) },
  ...(art ? ownItems(art) : []),
];
export const ownItems = (art: (k: ArtKind) => void): Exclude<MenuItem, 'sep'>[] => [{ label: 'Your signature', drawn: <Ic n="sign" size={16} />, onClick: () => art('sign') }, { label: 'Today’s date', drawn: <Ic n="date" size={16} />, onClick: () => art('date') }];
const hold = (e: React.MouseEvent) => e.preventDefault();
const B = ({ n, label, run, off, on }: { n: IconName; label: string; run: () => void; off?: boolean; on?: boolean }) => <button type="button" className={'qb-i' + (on ? ' on' : '')} aria-label={label} aria-pressed={on} data-tip={label} disabled={off} onMouseDown={hold} onClick={run}><Ic n={n} /></button>;
export function QuickBar({ copy, editor, canEdit, canComment, pick, art, placing, busy, plain, asks, edit, undo, redo, finding, find, cur, count, go, zoom }: Props) {
  const st = usePdfTool(editor), rove = useRoving('button');
  return (
    <div {...rove} className="pdff-bar pds-quick" role="toolbar" aria-label="PDF tools">
      {canEdit && <><B n="undo" label={tipOf('Undo', 'undo')} run={undo.run} off={!undo.can || busy} /><B n="redo" label={tipOf('Redo', 'redo')} run={redo.run} off={!redo.can || busy} /><span className="qb-sep" /></>}
      {copy ? <span className="qb-tools qb-copy"><b>{copy.name}’s copy</b>{copy.pen && <button type="button" className={'qb-t' + (copy.pen.on ? ' on' : '')} aria-pressed={copy.pen.on} aria-label="Red pen" data-tip={`Write on ${copy.name}’s page`} onMouseDown={hold} onClick={copy.pen.run}><Ic n="draw" /><span>Red pen</span></button>}</span> : <span className="qb-tools" role="radiogroup" aria-label="Tool">
        {(canEdit ? (edit ? [...TOOLS, EDIT] : TOOLS) : canComment ? TOOLS.slice(0, 1) : []).map((t) => { const on = plain && !placing && st.tool === t.k && !st.pending; return <button key={t.k} type="button" role="radio" aria-checked={on} aria-keyshortcuts={t.key && hintOf(t.key)} aria-label={t.label} className={'qb-t' + (on ? ' on' : '')} data-tip={t.key ? tipOf(t.tip, t.key) : t.tip} onMouseDown={hold} onClick={() => pick(t.k)}><Ic n={t.icon} /><span>{t.label}</span></button>; })}
        {canComment && <button type="button" role="radio" aria-checked={placing} className={'qb-t' + (placing ? ' on' : '')} aria-label="Comment on the page" data-tip="Comment: click the page to place it" onMouseDown={hold} onClick={() => pick('comment')}><Ic n="comment" /><span>Comment</span></button>}
        {st.pending && <button type="button" role="radio" aria-checked className="qb-t on" aria-label={st.pending.label} data-tip={`${st.pending.label}: click the page to place it. Press Escape to stop`} onMouseDown={hold} onClick={() => pick('select')}><Ic n="ask" /><span>{st.pending.label}</span></button>}
      </span>}
      {canEdit && !copy && <button type="button" className="qb-add" aria-label="Add" aria-haspopup="menu" data-tip={asks ? 'Add a picture, a question, a shape, your signature and more' : 'Add a picture, a recording or a shape'} onMouseDown={hold} onClick={(e) => openMenuAt(e.currentTarget, addMenu(editor, pick, art, asks))}><Ic n="plus" size={16} /><span>Add</span></button>}
      <span className="qb-grow" />
      <B n="search" label={tipOf('Search the PDF', 'find')} on={finding} run={find} />
      <span className="qb-sep" />
      <B n="prev" label="Previous page" run={() => go(cur - 1)} off={cur <= 0} />
      <PageNumber cur={cur} count={count} go={go} />
      <B n="next" label="Next page" run={() => go(cur + 1)} off={cur >= count - 1} />
      <span className="qb-zoom">
        <span className="qb-sep" />
        <B n="minus" label="Smaller" run={() => zoom.step(false)} off={zoom.percent <= 25} />
        <button type="button" className="qb-z" aria-haspopup="menu" aria-label={`Size: ${zoom.percent}%`} data-tip="Size of the pages" onMouseDown={hold} onClick={(e) => openMenuAt(e.currentTarget, zoomItems(zoom))}>{zoom.percent}% <Chevron size={12} /></button>
        <B n="plus" label="Bigger" run={() => zoom.step(true)} off={zoom.percent >= 400} />
      </span>
      <FoldTop />
    </div>
  );
}
// The page in view. Press it, type a number and press Enter to go there.
function PageNumber({ cur, count, go }: { cur: number; count: number; go: (i: number) => void }) {
  const [typing, setTyping] = useState(false), back = useRef<HTMLButtonElement>(null), away = useRef(false);
  const stop = () => { away.current = true; setTyping(false); window.setTimeout(() => back.current?.focus(), 0); };
  const leave = (v: string) => {
    const n = parseInt(v, 10);
    stop();
    if (!n) return;
    if (n > count) showToast(`This PDF has ${count} ${count === 1 ? 'page' : 'pages'}.`);
    go(Math.max(1, Math.min(count, n)) - 1);
  };
  if (typing) return <span className="qb-n typing"><input className="input" autoFocus inputMode="numeric" aria-label={`Go to page, 1 to ${count}`} defaultValue={cur + 1} maxLength={5} onFocus={(e) => e.target.select()} onBlur={() => { if (!away.current) setTyping(false); }}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); leave(e.currentTarget.value); } else if (e.key === 'Escape') { e.preventDefault(); stop(); } }} /> of {count}</span>;
  return <button ref={back} type="button" className="qb-n" data-tip="Go to a page" aria-label={count ? `Page ${cur + 1} of ${count}. Go to a page` : 'Pages'} disabled={!count} onClick={() => { away.current = false; setTyping(true); }}><b>{count ? cur + 1 : '–'}</b> of {count || '–'}</button>;
}
export const zoomItems = (z: ReturnType<typeof useZoom>): Exclude<MenuItem, 'sep'>[] => [
  ...(z.phone ? [{ label: 'Without the margins', checked: z.zoom === 'words', onClick: () => z.set('words') }] : []),
  { label: 'Whole page', checked: z.zoom === 'page', onClick: () => z.set('page') },
  { label: 'Page width', checked: z.zoom === 'width', onClick: () => z.set('width') },
  ...SIZES.filter((s) => s !== 80).map((s) => ({ label: `${s}%`, checked: z.zoom === s, onClick: () => z.set(s) })),
];
