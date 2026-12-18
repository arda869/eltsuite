import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { yUndoPluginKey } from 'y-prosemirror';
import { NSelect } from '../components/Select';
import { PX_PER_CM } from './documentLayout';
import { indentsOf } from './DocumentStructure';
import { currentSpacing } from './docExtras';
import { currentFlow } from './paragraphFlow';
import type { PageFlow } from './pagination';
import './document-windows.css';

// Format → Paragraph, as in Word: Indents and spacing, and Line and page breaks. The same window as
// Page setup. Nothing changes until Apply, and then every paragraph in the selection changes in one
// step to undo. Only what you changed is applied, so paragraphs with different settings keep theirs.
type Align = 'left' | 'center' | 'right' | 'justify';
type Special = 'none' | 'first' | 'hanging';
type Draft = { align: Align; left: string; right: string; special: Special; by: string; before: string; after: string; line: string } & PageFlow;

const cm = (px: number) => String(Math.round((px / PX_PER_CM) * 100) / 100);
const toPx = (v: string) => { const n = Number(v.replace(',', '.')); return Number.isFinite(n) ? Math.round(Math.max(-10, Math.min(20, n)) * PX_PER_CM) : null; };
const toPt = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() === '' ? null : Number.isFinite(n) ? Math.max(0, Math.min(96, n)) : null; };

const BREAKS: { k: keyof PageFlow; label: string; note: string }[] = [
  { k: 'widowControl', label: 'Widow and orphan control', note: 'A page never starts or ends with one line of this paragraph.' },
  { k: 'keepNext', label: 'Keep with next', note: 'This paragraph stays on the same page as the next one. Headings and short instructions do this already.' },
  { k: 'keepLines', label: 'Keep lines together', note: 'The whole paragraph stays on one page.' },
  { k: 'breakBefore', label: 'Page break before', note: 'This paragraph starts a new page.' },
];

export function ParagraphDialog({ editor, initialTab = 'indents', onClose }: { editor: Editor; initialTab?: 'indents' | 'breaks'; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState(initialTab);
  const [start] = useState<Draft>(() => {
    const n = editor.state.selection.$from.parent, i = indentsOf(n.attrs), s = currentSpacing(editor), f = currentFlow(editor);
    return {
      align: (['left', 'center', 'right', 'justify'].includes(n.attrs.textAlign) ? n.attrs.textAlign : 'left') as Align,
      left: cm(i.left), right: cm(i.right), special: i.first > 0 ? 'first' : i.first < 0 ? 'hanging' : 'none', by: cm(Math.abs(i.first)),
      before: s.spaceBefore == null ? '' : String(s.spaceBefore), after: s.spaceAfter == null ? '' : String(s.spaceAfter), line: s.lineHeight ?? '', ...f,
    };
  });
  const [d, setD] = useState<Draft>(start);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  useEffect(() => { ref.current?.showModal?.(); }, []);
  const changed = (k: keyof Draft) => d[k] !== start[k];
  const apply = () => {
    // Checked again now: the document may have been locked since the window opened.
    if (!editor.isEditable) { onClose(); return; }
    const { from, to } = editor.state.selection;
    const tr = editor.state.tr;
    editor.state.doc.nodesBetween(from, to, (n, pos) => {
      if (n.type.name !== 'paragraph' && n.type.name !== 'heading') return;
      const a: Record<string, unknown> = { ...n.attrs };
      const heading = n.type.name === 'heading';
      if (changed('align')) a.textAlign = d.align === 'left' ? null : d.align;
      if (changed('left') || changed('right') || changed('special') || changed('by')) {
        const cur = indentsOf(n.attrs);
        const left = changed('left') ? toPx(d.left) ?? cur.left : cur.left;
        const right = changed('right') ? toPx(d.right) ?? cur.right : cur.right;
        const by = Math.abs(toPx(d.by) ?? 0);
        const first = changed('special') || changed('by') ? (d.special === 'first' ? by : d.special === 'hanging' ? -by : 0) : cur.first;
        Object.assign(a, { indent: 0, indentPx: Math.max(0, left), firstLine: first || null, indentRight: Math.max(0, right) || null });
      }
      if (changed('before')) a.spaceBefore = toPt(d.before);
      if (changed('after')) a.spaceAfter = toPt(d.after);
      if (changed('line')) a.lineHeight = d.line || null;
      if (changed('keepNext')) a.keepNext = d.keepNext ? (heading ? null : true) : false;
      if (changed('keepLines')) a.keepLines = d.keepLines ? null : false;
      if (changed('widowControl')) a.widowControl = d.widowControl ? null : false;
      if (changed('breakBefore')) a.breakBefore = d.breakBefore ? true : null;
      tr.setNodeMarkup(pos, undefined, a);
    });
    if (tr.docChanged) {
      const undo = yUndoPluginKey.getState(editor.state)?.undoManager;
      undo?.stopCapturing(); editor.view.dispatch(tr); undo?.stopCapturing();
    }
    onClose();
  };
  // The preview: the paragraph between two others, as it will sit on the page.
  const ind = { left: toPx(d.left) ?? 0, right: toPx(d.right) ?? 0, by: toPx(d.by) ?? 0 };
  const k = 0.32;
  const sample = 'Read the conversation and underline the phrases for making plans. Then practise it with a partner.';
  return (
    <dialog ref={ref} className="ps-dialog pgr-dialog" aria-labelledby="pd-title" onCancel={(e) => (e.preventDefault(), onClose())} onClick={(e) => e.target === ref.current && onClose()}>
      <form className="ps-form" onSubmit={(e) => (e.preventDefault(), apply())}>
        <h2 id="pd-title">Paragraph</h2>
        <div className="ps-tabs" role="tablist" aria-label="Paragraph settings">
          <button type="button" role="tab" id="pd-t1" aria-controls="pd-p" aria-selected={tab === 'indents'} className={tab === 'indents' ? 'on' : ''} onClick={() => setTab('indents')}>Indents and spacing</button>
          <button type="button" role="tab" id="pd-t2" aria-controls="pd-p" aria-selected={tab === 'breaks'} className={tab === 'breaks' ? 'on' : ''} onClick={() => setTab('breaks')}>Line and page breaks</button>
        </div>
        <div className="ps-body pgr-body" id="pd-p" role="tabpanel" aria-labelledby={tab === 'indents' ? 'pd-t1' : 'pd-t2'}>
          {/* Both pages are drawn, so the window keeps the height of the taller one. */}
          <div className="pgr-pages">
            <div className="pgr-page" hidden={tab !== 'indents'}>
              <label className="ps-field"><span>Alignment</span><NSelect className="ps-sel" aria-label="Alignment" value={d.align} onChange={(e) => set({ align: e.target.value as Align })}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option><option value="justify">Justified</option></NSelect></label>
              <fieldset className="ps-field"><legend>Indentation, in centimetres</legend>
                <div className="pgr-grid">
                  <label className="ps-side"><span>Left</span><input className="ps-num" inputMode="decimal" value={d.left} onChange={(e) => set({ left: e.target.value })} aria-label="Left indent in centimetres" /></label>
                  <label className="ps-side"><span>Right</span><input className="ps-num" inputMode="decimal" value={d.right} onChange={(e) => set({ right: e.target.value })} aria-label="Right indent in centimetres" /></label>
                  <label className="ps-side"><span>Special</span><NSelect className="ps-sel" aria-label="Special indent" value={d.special} onChange={(e) => set({ special: e.target.value as Special, by: e.target.value !== 'none' && toPx(d.by) === 0 ? '1.27' : d.by })}><option value="none">None</option><option value="first">First line</option><option value="hanging">Hanging</option></NSelect></label>
                  <label className="ps-side"><span>By</span><input className="ps-num" inputMode="decimal" disabled={d.special === 'none'} value={d.by} onChange={(e) => set({ by: e.target.value })} aria-label="Special indent in centimetres" /></label>
                </div>
              </fieldset>
              <fieldset className="ps-field"><legend>Spacing</legend>
                <div className="pgr-grid">
                  <label className="ps-side"><span>Before (pt)</span><input className="ps-num" inputMode="decimal" placeholder="Auto" value={d.before} onChange={(e) => set({ before: e.target.value })} aria-label="Space before, in points" /></label>
                  <label className="ps-side"><span>After (pt)</span><input className="ps-num" inputMode="decimal" placeholder="Auto" value={d.after} onChange={(e) => set({ after: e.target.value })} aria-label="Space after, in points" /></label>
                  <label className="ps-side pgr-wide"><span>Line spacing</span><NSelect className="ps-sel" aria-label="Line spacing" value={d.line} onChange={(e) => set({ line: e.target.value })}><option value="">As the document</option><option value="1">Single</option><option value="1.15">1.15</option><option value="1.5">1.5</option><option value="2">Double</option></NSelect></label>
                </div>
              </fieldset>
            </div>
            <div className="pgr-page" hidden={tab !== 'breaks'}>
              <fieldset className="ps-field"><legend>Pagination</legend>
                {BREAKS.map((b) => (
                  <label key={b.k} className="pgr-check"><input type="checkbox" checked={d[b.k]} onChange={(e) => set({ [b.k]: e.target.checked } as Partial<Draft>)} /><span><b>{b.label}</b><small>{b.note}</small></span></label>
                ))}
              </fieldset>
              <p className="ps-note">Pages break the same way in Pages view, when you print and in the PDF and Word downloads.</p>
            </div>
          </div>
          <div className="pgr-preview" aria-hidden="true">
            <span className="pgr-preview-label">Preview</span>
            <div className="pgr-sheet">
              {d.breakBefore && <i className="pgr-break">Page break</i>}
              <p className="pgr-other">{sample}</p>
              <p className="pgr-this" style={{ textAlign: d.align, marginLeft: ind.left * k, marginRight: ind.right * k, textIndent: d.special === 'first' ? ind.by * k : d.special === 'hanging' ? -ind.by * k : 0, paddingLeft: d.special === 'hanging' ? ind.by * k : 0, marginTop: (toPt(d.before) ?? 4) * 0.5, marginBottom: (toPt(d.after) ?? 4) * 0.5, lineHeight: d.line || undefined }}>{sample} {sample}</p>
              <p className="pgr-other">{sample}</p>
            </div>
          </div>
        </div>
        <footer className="ps-foot">
          <span />
          <span className="ps-foot-r">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary">Apply</button>
          </span>
        </footer>
      </form>
    </dialog>
  );
}
