import { useContext, useMemo, useState } from 'react';
import { Extension, type Editor } from '@tiptap/core';
import { EditorClassContext } from '../../editor/context';
import { useImageSrc } from '../../editor/PackNode';
import { PictureDialog } from '../../editor/Picture';
import { NSelect } from '../../components/Select';
import type { Layout } from '../documentLayout';
import { textBlocks, type Mixed } from '../textLook';
import { ColourRow, LINE_COLOURS } from './BoxSection';
import { BORDER_LINES, canHyphenate, hasExtras, LANGUAGES, langOf, LINE_GAP, numberLines, pageSvg, readBorder, readLines, readWatermark, textLinesIn, type BorderLine } from './pageExtras';
import { usePaged } from './pageNumbers';
import '../word-tools.css';

type Sides = { top: number; bottom: number; left: number; right: number };
/** The watermark and border on each sheet of the Pages view, behind the text. */
export function useSheetSvg(layout: Layout, size: { w: number; h: number }, margin: Sides): string {
  const { classId } = useContext(EditorClassContext), src = readWatermark(layout.watermark)?.src ?? '', url = useImageSrc(classId, src);
  return useMemo(() => (hasExtras(layout) ? pageSvg(layout, size.w, size.h, margin, url ? { url } : null) : ''), [layout, size.w, size.h, margin.top, margin.bottom, margin.left, margin.right, url]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** The numbers beside the lines, in the Pages view and on the pageless page (where they go on through the document). */
export function LineNumberLayer({ layout, paper, stride }: { layout: Layout; paper: React.RefObject<HTMLElement>; /** Null when pageless. */ stride: number | null }) {
  const set = readLines(layout.lineNumbers);
  const shown = usePaged(() => {
    const el = paper.current;
    if (!el || !set) return [];
    const at = el.getBoundingClientRect(), scale = Number.parseFloat(getComputedStyle(el).zoom) || 1, root = el.querySelector('.ProseMirror:not(.pg-hf .ProseMirror), .cd-view');
    if (!root) return [];
    const lines = textLinesIn(root, (r) => ({ top: (r.top - at.top) / scale, bottom: (r.bottom - at.top) / scale, left: (r.left - at.left) / scale }));
    return numberLines(lines, stride ? set : { ...set, each: 'doc' }, (l) => (stride ? Math.floor(l.top / stride) : 0)).map((l) => [Math.round(l.top), Math.round(l.bottom - l.top), Math.round(l.left), l.n]);
  }, [layout.lineNumbers, stride]);
  if (!set) return null;
  return <div className="pg-lines" aria-hidden="true">{shown.map(([top, height, left, n], i) => <span key={i} className="pg-ln" style={{ top, height, left: left - LINE_GAP - 40 }}>{n}</span>)}</div>;
}

/** `noLines`: a paragraph left out of the line numbers. */
export const LineParts = Extension.create({
  name: 'lineParts',
  addGlobalAttributes: () => [{ types: ['paragraph', 'heading'], attributes: { noLines: { default: null, parseHTML: (el) => (el.hasAttribute('data-no-lines') ? true : null), renderHTML: (a) => (a.noLines ? { 'data-no-lines': 'true' } : {}) } } }],
});
export const noLinesNow = (editor: Editor): Mixed<boolean> => { const all = textBlocks(editor).map(({ node }) => !!node.attrs.noLines); return all.every((x) => x === all[0]) ? !!all[0] : undefined; };
export function setNoLines(editor: Editor, on: boolean) {
  editor.view.focus();
  const tr = editor.state.tr;
  for (const { node, pos } of textBlocks(editor)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, noLines: on || null });
  if (tr.docChanged) editor.view.dispatch(tr);
}

// ------------------------------------------------------------------------------------------ Page setup
type Part = { d: Layout; set: (p: Partial<Layout>) => void };
const WORDS = ['Draft', 'Sample', 'Do not copy', 'Confidential'];
export const marksAbout = (d: Layout) => { const w = readWatermark(d.watermark), all = [w?.text ? `“${w.text}”` : w ? 'Picture' : '', readBorder(d.pageBorder) ? 'Border' : ''].filter(Boolean); return all.join(', ') || 'None'; };
export function MarksPart({ d, set, mini }: Part & { mini: React.ReactNode }) {
  const mark = d.watermark ?? null, kind = mark ? (mark.src !== undefined ? 'picture' : 'text') : 'none', border = readBorder(d.pageBorder), [choosing, setChoosing] = useState(false), { classId } = useContext(EditorClassContext);
  const url = useImageSrc(classId, mark?.src ?? '');
  const pick = (k: string) => set({ watermark: k === 'text' ? { text: 'Draft' } : k === 'picture' ? { src: '' } : null });
  return <>
    <div className="ps-row ps-top">
      <fieldset className="ps-field"><legend>Watermark</legend><span className="ps-inline">
        {[['none', 'None'], ['text', 'Text'], ['picture', 'Picture']].map(([k, label]) => <label key={k} className="ps-radio"><input type="radio" name="ps-mark" checked={kind === k} onChange={() => pick(k)} />{label}</label>)}
      </span></fieldset>
      {mini}
    </div>
    <div className="ps-mark">
      {kind === 'text' && <>
        <label className="ps-field"><span>Words</span><input className="ps-text" value={mark?.text ?? ''} maxLength={60} onChange={(e) => set({ watermark: { ...mark, text: e.target.value } })} /></label>
        <div className="ps-presets">{WORDS.map((w) => <button key={w} type="button" className="ps-chip" onClick={() => set({ watermark: { ...mark, text: w } })}>{w}</button>)}</div>
        <label className="ps-check"><input type="checkbox" checked={!mark?.flat} onChange={(e) => set({ watermark: { ...mark, flat: !e.target.checked } })} />From corner to corner</label>
      </>}
      {kind === 'picture' && <div className="ps-mark-pic">
        {url ? <img src={url} alt={mark?.alt || 'The watermark picture'} /> : <p className="ps-note">Choose a picture. It shows faintly behind the text on every page.</p>}
        <button type="button" className="btn" onClick={() => setChoosing(true)}>{url ? 'Choose another picture' : 'Choose a picture'}</button>
      </div>}
      {kind === 'none' && <p className="ps-note">Faint words or a picture behind the text on every page.</p>}
    </div>
    <div className="ps-grid">
      <label className="ps-field"><span>Page border</span><NSelect className="ps-sel" aria-label="Page border" value={border?.line ?? ''} onChange={(e) => set({ pageBorder: e.target.value ? { pt: 1, color: '#262420', ...(border ?? {}), line: e.target.value as BorderLine } : null })}><option value="">None</option>{Object.entries(BORDER_LINES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</NSelect></label>
      {border && <label className="ps-field"><span>Thickness</span><NSelect className="ps-sel" aria-label="Border thickness" value={border.pt} onChange={(e) => set({ pageBorder: { ...border, pt: Number(e.target.value) } })}>{[...new Set([0.5, 1, 1.5, 2.25, 3, border.pt])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} pt</option>)}</NSelect></label>}
      {border && <div className="ps-wide"><ColourRow label="Page border colour" list={LINE_COLOURS} value={border.color} set={(color) => set({ pageBorder: { ...border, color } })} /></div>}
    </div>
    {choosing && <PictureDialog classId={classId} onClose={() => setChoosing(false)} pick={{ title: 'Watermark picture', options: null, task: true, onPick: (src, about) => { set({ watermark: { src, ...(about.alt ? { alt: about.alt } : {}), ...(about.credit ? { credit: about.credit } : {}) } }); setChoosing(false); } }} />}
  </>;
}
export const linesAbout = (d: Layout) => { const n = readLines(d.lineNumbers); return [n ? (n.each === 'page' ? 'Numbers from 1 on each page' : 'Numbers through the document') : '', d.hyphenate ? 'Long words split' : ''].filter(Boolean).join(', ') || 'Off'; };
export function LinesPart({ d, set }: Part) {
  const n = readLines(d.lineNumbers), lang = langOf(d) ?? 'en-GB', can = useMemo(() => canHyphenate(lang), [lang]);
  return <>
    <div className="ps-grid">
      <label className="ps-field"><span>Line numbers</span><NSelect className="ps-sel" aria-label="Line numbers" value={n?.each ?? ''} onChange={(e) => set({ lineNumbers: e.target.value ? { every: n?.every ?? 1, each: e.target.value as 'page' } : null })}><option value="">Off</option><option value="page">From 1 on each page</option><option value="doc">Through the document</option></NSelect></label>
      {n && <label className="ps-field"><span>Show</span><NSelect className="ps-sel" aria-label="Which line numbers show" value={n.every} onChange={(e) => set({ lineNumbers: { ...n, every: Number(e.target.value) } })}>{[...new Set([1, 5, 10, n.every])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x === 1 ? 'Every line' : `Every ${x} lines`}</option>)}</NSelect></label>}
    </div>
    <p className="ps-note">{n && !d.paged ? 'A pageless document is numbered straight through. ' : ''}Useful for a reading text, so everyone can find “line 12”. Tables, contents and notes have no numbers. To leave out a paragraph, use Page flow in the pane at the right.</p>
    <div className="ps-grid">
      <label className="ps-field"><span>Language of the text</span><NSelect className="ps-sel" aria-label="Language of the text" value={langOf(d) ?? ''} onChange={(e) => set({ language: e.target.value || null })}><option value="">Not set</option>{LANGUAGES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}{langOf(d) && !LANGUAGES.some(([k]) => k === d.language) && <option value={d.language!}>{d.language}</option>}</NSelect></label>
      <label className="ps-check"><input type="checkbox" checked={!!d.hyphenate} onChange={(e) => set({ hyphenate: e.target.checked || null, ...(e.target.checked && !langOf(d) ? { language: 'en-GB' } : {}) })} />Split long words at the end of a line</label>
    </div>
    {d.hyphenate && !can && <p className="ps-note" role="status">This browser can’t split words in this language, so they stay whole here and when you print from it. Other browsers and the Word document can split them.</p>}
  </>;
}
