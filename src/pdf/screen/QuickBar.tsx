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
type Props = {
  editor: Editor; canEdit: boolean; canComment: boolean; pick: Pick; art?: (k: 'pic' | 'qr') => void; placing: boolean; busy: boolean; plain: boolean; /** Questions can be added here. */ asks: boolean;
  undo: { can: boolean; run: () => void }; redo: { can: boolean; run: () => void };
  finding: boolean; find: () => void; cur: number; count: number; go: (i: number) => void; zoom: ReturnType<typeof useZoom>;
};
const TOOLS: { k: PdfTool; label: string; icon: IconName; key: ShortcutId; tip: string }[] = [
  { k: 'select', label: 'Select', icon: 'select', key: 'pdfSelect', tip: 'Select: choose words, boxes and highlights' },
  { k: 'mark', label: 'Highlight', icon: 'mark', key: 'pdfHighlight', tip: 'Highlight: drag across the words' },
  { k: 'draw', label: 'Draw', icon: 'draw', key: 'pdfDraw', tip: 'Draw on the page' },
  { k: 'text', label: 'Text box', icon: 'text', key: 'pdfText', tip: 'Text box: click where it goes, then write' },
];
export const questionItems = (pick: Pick) => pdfQuestions().map((q) => ({ label: q.label, icon: q.icon ?? 'question', onClick: () => pick('text', { question: q }) }));
export function shapeItems(editor: Editor, pick: Pick) {
  const shape = (k: (typeof SHAPES)[number]['k']) => { pdfStore(editor).shape = k; pick('shape'); };
  return SHAPES.map((s) => ({ label: s.label, drawn: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: s.icon }} />, onClick: () => shape(s.k) }));
}
// What Add and the Insert menu both offer first. Questions and shapes are a list each in both.
export function addItems(editor: Editor, pick: Pick, art?: (k: 'pic' | 'qr') => void): Exclude<MenuItem, 'sep'>[] {
  return [
    ...(art ? [{ label: 'Picture', icon: 'picture', onClick: () => art('pic') }, { label: 'Sound or video as a QR code', drawn: <Ic n="qr" size={16} />, onClick: () => art('qr') }] : []),
    ...(editor.schema.nodes.media ? [{ label: 'Recording or video', drawn: <Ic n="sound" size={16} />, onClick: () => pick('text', { question: RECORDING }) }] : []),
  ];
}
const addMenu = (editor: Editor, pick: Pick, art: Props['art'], asks: boolean): MenuItem[] => [
  ...addItems(editor, pick, art),
  ...(asks ? [{ label: 'Question', icon: 'question', next: true, onClick: () => openNext(questionItems(pick)) }] : []),
  { label: 'Shape', icon: 'shape', next: true, onClick: () => openNext(shapeItems(editor, pick)) },
];
export function QuickBar({ editor, canEdit, canComment, pick, art, placing, busy, plain, asks, undo, redo, finding, find, cur, count, go, zoom }: Props) {
  const st = usePdfTool(editor);
  const hold = (e: React.MouseEvent) => e.preventDefault();
  const B = ({ n, label, run, off, on }: { n: IconName; label: string; run: () => void; off?: boolean; on?: boolean }) => <button type="button" className={'qb-i' + (on ? ' on' : '')} aria-label={label} aria-pressed={on} data-tip={label} disabled={off} onMouseDown={hold} onClick={run}><Ic n={n} /></button>;
  return (
    <div className="pdff-bar pds-quick" role="toolbar" aria-label="PDF tools">
      {canEdit && <><B n="undo" label={tipOf('Undo', 'undo')} run={undo.run} off={!undo.can || busy} /><B n="redo" label={tipOf('Redo', 'redo')} run={redo.run} off={!redo.can || busy} /><span className="qb-sep" /></>}
      <span className="qb-tools" role="radiogroup" aria-label="Tool">
        {(canEdit ? TOOLS : canComment ? TOOLS.slice(0, 1) : []).map((t) => { const on = plain && !placing && st.tool === t.k && !st.pending; return <button key={t.k} type="button" role="radio" aria-checked={on} aria-keyshortcuts={hintOf(t.key)} aria-label={t.label} className={'qb-t' + (on ? ' on' : '')} data-tip={tipOf(t.tip, t.key)} onMouseDown={hold} onClick={() => pick(t.k)}><Ic n={t.icon} /><span>{t.label}</span></button>; })}
        {canComment && <button type="button" role="radio" aria-checked={placing} className={'qb-t' + (placing ? ' on' : '')} aria-label="Comment on the page" data-tip="Comment: click where it goes" onMouseDown={hold} onClick={() => pick('comment')}><Ic n="comment" /><span>Comment</span></button>}
      </span>
      {canEdit && <button type="button" className="qb-add" aria-label="Add" aria-haspopup="menu" data-tip={asks ? 'Add a picture, a QR code, a question or a shape' : 'Add a picture, a recording or a shape'} onMouseDown={hold} onClick={(e) => openMenuAt(e.currentTarget, addMenu(editor, pick, art, asks))}><Ic n="plus" size={16} /><span>Add</span></button>}
      <span className="qb-grow" />
      <B n="search" label={tipOf('Search the PDF', 'find')} on={finding} run={find} />
      <span className="qb-sep" />
      <B n="prev" label="Page before" run={() => go(cur - 1)} off={cur <= 0} />
      <span className="qb-n" aria-live="polite"><b>{count ? cur + 1 : '–'}</b> of {count || '–'}</span>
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
export const zoomItems = (z: ReturnType<typeof useZoom>): Exclude<MenuItem, 'sep'>[] => [
  { label: 'Whole page', checked: z.zoom === 'page', onClick: () => z.set('page') },
  { label: 'Page width', checked: z.zoom === 'width', onClick: () => z.set('width') },
  ...SIZES.filter((s) => s !== 80).map((s) => ({ label: `${s}%`, checked: z.zoom === s, onClick: () => z.set(s) })),
];
