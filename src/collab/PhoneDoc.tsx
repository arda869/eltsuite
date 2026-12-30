import { useEffect, useState } from 'react';
import { EditorContent, type Editor } from '@tiptap/react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { CommandIcon, Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { UiIcon } from '../components/UiIcon';
import { openRows } from '../components/DocumentMenuBar';
import { PhoneSheet } from '../components/phone/PhoneSheet';
import { TextChoices } from '../components/phone/WritingBar';
import { ToolSheet } from '../components/phone/ToolSheet';
import { PSection } from '../editor/ElementPanel';
import { tableItems } from '../editor/tableMenu';
import { NodeSelection } from '@tiptap/pm/state';
import { PX_PER_CM, pageMetrics, type Layout } from './documentLayout';
import { NO_IDS, isEmptyRun, type Part, type RunIds } from './running';
import { useRunEditor, type PageRun, type RunHeads } from './RunningHeads';
import { RunningOptions } from './RunningPane';
import './doc-sheet.css';

// What a document needs on a phone in place of its toolbar, its ruler and the page's own margins.

/** The writing bar's last button is for what the cursor is on: the words chosen or a table. An element has its own bar (editor/ElementBar.tsx). */
export function BarEnd({ editor, onComment }: { editor: Editor; /** The chosen words can have a comment. */ onComment?: () => void }) {
  const { selection } = editor.state, one = selection instanceof NodeSelection ? selection.node : null;
  if (onComment) return <ToolButton label="Comment on the selection" onClick={onComment}><Glyph icon="comment" size={21} /><span>Comment</span></ToolButton>;
  let inTable = one?.type.name === 'table';
  for (let d = selection.$from.depth; d > 0; d--) if (selection.$from.node(d).type.name === 'table') inTable = true;
  if (inTable) return <ToolButton label="Table" onClick={(e) => { const b = e.currentTarget; editor.commands.blur(); openRows(b, tableItems(editor)); }}><Glyph icon="table" size={21} /><span>Table</span></ToolButton>;
  return null;
}

const cm = (px: number) => Math.round((px / PX_PER_CM) * 100) / 100;
/** Tab stops, which a computer sets on the ruler. */
export function TabStops({ layout, setLayout }: { layout: Layout; setLayout: (p: Partial<Layout>) => void }) {
  const [typed, setTyped] = useState(''), tabs = [...(layout.tabs ?? [])].sort((a, b) => a - b), at = Number(typed.replace(',', '.')), page = pageMetrics(layout);
  const ok = typed.trim() !== '' && at > 0 && at * PX_PER_CM < page.w && !tabs.some((t) => Math.abs(cm(t) - at) < 0.05);
  const add = () => { if (!ok) return; setLayout({ tabs: [...tabs, Math.round(at * PX_PER_CM * 100) / 100].sort((a, b) => a - b) }); setTyped(''); };
  return <PSection title="Tab stops">
    {!tabs.length && <p className="hint">No tab stops yet. Say how far from the left margin the next one is.</p>}
    {tabs.map((t) => <div key={t} className="tab-stop"><span>{cm(t)} cm</span><button type="button" className="btn" aria-label={`Remove the tab stop at ${cm(t)} cm`} onClick={() => setLayout({ tabs: tabs.filter((x) => x !== t) })}><UiIcon name="trash" size={20} /></button></div>)}
    <form className="tab-stop" onSubmit={(e) => { e.preventDefault(); add(); }}><input inputMode="decimal" aria-label="New tab stop, in centimetres" placeholder="Centimetres" value={typed} onChange={(e) => setTyped(e.target.value)} /><button type="submit" className="btn" disabled={!ok}>Add</button></form>
  </PSection>;
}

/** Each part of the document with a header or footer of its own, as sections of the text. */
function sectionsOf(doc: PMNode): PageRun[] {
  let ids: RunIds = NO_IDS, n = -1;
  const out: PageRun[] = [{ ids, section: -1, own: { header: false, footer: false } }];
  doc.descendants((node) => {
    if (node.type.name !== 'docSection') return !node.isTextblock;
    const { headerId, footerId } = node.attrs as { headerId?: string; footerId?: string };
    ids = { header: headerId || ids.header, footer: footerId || ids.footer };
    out.push({ ids, section: ++n, own: { header: !!headerId, footer: !!footerId } });
    return true;
  });
  return out;
}

/** Headers, footers and page numbers: written by themselves, for the pages the teacher chooses. */
export function RunningSheet({ hf, body }: { hf: RunHeads; body: Editor }) {
  const { at, layout } = hf, sections = sectionsOf(body.state.doc), [section, setSection] = useState(0);
  const here = sections[Math.min(section, sections.length - 1)], shape = JSON.stringify(here);
  // The page on the phone has no pages of paper: the first, an even and an odd one stand for them.
  useEffect(() => { hf.setPages([here, here, here]); }, [shape]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!at) return null;
  const pages = [...(layout.firstDifferent ? [[0, 'First page']] as const : []), ...(layout.evenDifferent ? [[1, 'Even pages']] as const : []), [2, layout.evenDifferent ? 'Odd pages' : 'Other pages']] as const;
  const page = pages.some(([p]) => p === at.page) ? at.page : 2, part = at.part, key = hf.keyAt(part, page);
  const go = (next: { page?: number; part?: Part }) => hf.setAt({ page, part, ...next });
  return <PhoneSheet title="Headers and footers" clear className="doc-sheet run-sheet" onClose={() => hf.close(false)}>
    <div className="pho-seg" role="group" aria-label="Part of the page">{(['header', 'footer'] as const).map((p) => <button key={p} type="button" aria-pressed={part === p} onClick={() => go({ part: p })}>{p === 'header' ? 'Header' : 'Footer'}</button>)}</div>
    {pages.length > 1 && <div className="run-which" role="group" aria-label="Pages">{pages.map(([p, label]) => <button key={p} type="button" aria-pressed={page === p} onClick={() => go({ page: p })}>{label}</button>)}</div>}
    {sections.length > 1 && <div className="run-which" role="group" aria-label="Sections">{sections.map((_, i) => <button key={i} type="button" aria-pressed={section === i} onClick={() => setSection(i)}>Section {i + 1}</button>)}</div>}
    <RunText key={key} hf={hf} field={key} page={page} part={part} />
    <div className="el-win in-tab"><RunningOptions hf={hf} page={page} part={part} empty={isEmptyRun(hf.running[key])} /></div>
  </PhoneSheet>;
}
function RunText({ hf, field, page, part }: { hf: RunHeads; field: string; page: number; part: Part }) {
  const editor = useRunEditor(hf, field, page, part), [looks, setLooks] = useState(false);
  useEffect(() => {
    if (!editor) return;
    hf.setEditor(editor);
    return () => hf.setEditor((x) => (x === editor ? null : x));
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!editor) return <div className="run-text" />;
  const align = (a: string, label: string) => <ToolButton label={label} on={a === 'left' ? !['center', 'right'].some((x) => editor.isActive({ textAlign: x })) : editor.isActive({ textAlign: a })} onClick={() => editor.chain().focus().setTextAlign(a).run()}><CommandIcon label={label} icon={'align' + (a === 'center' ? 'Centre' : a[0].toUpperCase() + a.slice(1))} /></ToolButton>;
  return <>
    <div className="run-text doc cd-doc"><EditorContent editor={editor} /></div>
    <div className="run-tools" role="toolbar" aria-label="Writing tools">
      <button type="button" className="tool" aria-label="Text" aria-haspopup="dialog" onMouseDown={(e) => e.preventDefault()} onClick={() => setLooks(true)}>Aa</button>
      <ToolButton label="Bold" on={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Glyph icon="bold" size={22} /></ToolButton>
      {align('left', 'Left')}{align('center', 'Centre')}{align('right', 'Right')}
      <ToolButton label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Glyph icon="undo" size={22} /></ToolButton>
      <BarEnd editor={editor} />
    </div>
    {looks && <ToolSheet editor={editor} title="Text" onClose={() => setLooks(false)}><TextChoices editor={editor} style="" onStyle={() => {}} styles={[]} /></ToolSheet>}
  </>;
}
