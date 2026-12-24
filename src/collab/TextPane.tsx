import { noLinesNow, setNoLines } from './word/PageExtras';
import type { ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { PCheck, PSection, PSeg } from '../editor/ElementPanel';
import { Swatches } from '../editor/Highlight';
import { ColorSwatches } from '../editor/TextColor';
import { clearTextFormatting } from '../editor/formatKeys';
import { EDITOR_COMMANDS, commandName, commandTip, type EditorCommandId } from '../lib/editorCommands';
import { keyLabel } from '../lib/keys';
import { PX_PER_CM, type Layout } from './documentLayout';
import { changeIndent, indentsOf, sectionColumns, setIndents, type Indents } from './DocumentStructure';
import { PageTools } from './pages';
import { Amount, Pick, TEXT_ALIGN } from './paneFields';
import { setFlow } from './paragraphFlow';
import { markMixed, paragraphNow, setParagraph } from './textLook';
import { StyleSection } from './word/StyleSection';
import { ListSection } from './word/ListSection';
import { CaptionSection, RefPane } from './word/RefPane';
import { selectedNode } from './word/refNodes';
import { BoxSection } from './word/BoxSection';
import type { StyleActions } from './word/styleActions';
import '../editor/table.css';
import './text-pane.css';

// The first tab of a document's pane: how the text at the cursor, or in the selection, looks. It uses the commands
// and controls of the toolbar and the Format menu, shows what the text has now, and says so when it has several.
export { TEXT_ALIGN };
const LINES = [['', 'As the document'], ['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', 'Double']] as const;
const FLOW = [['keepNext', 'Keep with next'], ['keepLines', 'Keep lines together'], ['widowControl', 'Widow and orphan control'], ['breakBefore', 'Start on a new page']] as const;
const cm = (px: number) => Math.round((px / PX_PER_CM) * 100) / 100;

export function TextPane({ editor, layout, setLayout, canEdit, running, paged, styles, onPickRef }: { /** Choose what a cross-reference points to. */ onPickRef: () => void;  editor: Editor; layout: Layout; setLayout: (p: Partial<Layout>) => void; /** Can change the whole document (not suggesting). */ canEdit: boolean; /** A header or footer is being written. */ running: boolean; paged: boolean; styles: StyleActions }) {
  const now = paragraphNow(editor, layout.styles);
  if (selectedNode(editor, 'crossRef', 'indexEntry', 'footnote', 'toc')) return <div className="el-win in-tab text-pane"><div className="el-win-body"><div className="el-panel"><div className="el-panel-in tp-panel"><RefPane editor={editor} onPick={onPickRef} /></div></div></div></div>;
  if (!now) return <div className="el-win in-tab text-pane"><p className="hint text-pane-none">Click in some text to change how it looks.</p></div>;
  const tool = (id: EditorCommandId, run: () => void, on?: boolean) => <ToolButton key={id} label={commandName(id)} tip={commandTip(id)} on={on} onClick={run}><Glyph icon={EDITOR_COMMANDS[id].icon} /></ToolButton>;
  const mark = (id: 'bold' | 'italic' | 'underline' | 'strike' | 'superscript' | 'subscript') => tool(id, () => { editor.chain().focus().toggleMark(id).run(); }, editor.isActive(id));
  const size = editor.state.selection;
  const indent = (p: Partial<Indents>) => setIndents(editor, () => p);
  const first = now.first === undefined ? 'mixed' : now.first > 0 ? 'first' : now.first < 0 ? 'hanging' : 'none';
  const columns = Number(editor.getAttributes('docSection').columns) || layout.columns || 1;
  // The buttons leave the cursor and the selection where they are; a box to type in takes them, and Escape gives them back.
  const keep = (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('input, label, select, .sel')) e.preventDefault(); };
  return (
    <div className="el-win in-tab text-pane" role="group" aria-label="Text settings" onMouseDown={keep} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); editor.commands.focus(); } }}>
      <div className="el-win-body"><div className="el-panel"><div className="el-panel-in tp-panel">
        <StyleSection now={now.style} layout={layout} actions={styles} canEdit={canEdit && !running} paged={paged}>
        <PSection title="Font">
          <PageTools editor={editor} layout={layout} setLayout={setLayout} part="fonts" />
          <div className="text-tools" role="group" aria-label="Font style">
            {(['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript'] as const).map(mark)}
            {tool('clearFormat', () => { clearTextFormatting(editor); })}
          </div>
          <Colours label="Text colour" mixed={markMixed(editor, 'textColor', 'color')}><ColorSwatches editor={editor} mixed={markMixed(editor, 'textColor', 'color')} /></Colours>
          <Colours label="Highlight" mixed={markMixed(editor, 'highlight', 'color')}><Swatches editor={editor} mixed={markMixed(editor, 'highlight', 'color')} /></Colours>
        </PSection>
        <PSection title="Paragraph">
          <div className="text-tools text-align" role="radiogroup" aria-label="Alignment">
            {TEXT_ALIGN.map(([a, label, icon, key]) => (
              <button key={a} type="button" role="radio" aria-checked={now.align === a} aria-label={label} data-tip={`${label} (${keyLabel(`Mod+Shift+${key}`)})`} className={'tool' + (now.align === a ? ' on' : '')} onClick={() => editor.chain().focus().setTextAlign(a).run()}><Glyph icon={icon} /></button>
            ))}
          </div>
          <div className="text-tools" role="group" aria-label="Lists and indents">
            {tool('bulletList', () => { editor.chain().focus().toggleBulletList().run(); }, editor.isActive('bulletList'))}
            {tool('numberedList', () => { editor.chain().focus().toggleOrderedList().run(); }, editor.isActive('orderedList'))}
            {tool('checklist', () => { editor.chain().focus().toggleTaskList().run(); }, editor.isActive('taskList'))}
            <ToolButton label="Decrease indent" onClick={() => { changeIndent(editor, -1); }}><Glyph icon="indentLess" /></ToolButton>
            <ToolButton label="Increase indent" onClick={() => { changeIndent(editor, 1); }}><Glyph icon="indentMore" /></ToolButton>
          </div>
          <Pick label="Line spacing" value={now.line} options={now.line && !LINES.some(([v]) => v === now.line) ? [...LINES, [now.line, now.line]] : LINES} set={(v) => setParagraph(editor, () => ({ lineHeight: v || null }))} />
          <div className="tp-two">
            <Amount label="Space before" unit="pt" value={now.before} max={96} step={1} set={(spaceBefore) => setParagraph(editor, () => ({ spaceBefore }))} />
            <Amount label="Space after" unit="pt" value={now.after} max={96} step={1} set={(spaceAfter) => setParagraph(editor, () => ({ spaceAfter }))} />
            <Amount label="Indent left" unit="cm" value={now.left === undefined ? undefined : cm(now.left)} max={20} step={0.25} set={(v) => indent({ left: Math.round((v ?? 0) * PX_PER_CM) })} />
            <Amount label="Indent right" unit="cm" value={now.right === undefined ? undefined : cm(now.right)} max={20} step={0.25} set={(v) => indent({ right: Math.round((v ?? 0) * PX_PER_CM) })} />
            <Pick label="Special" aria="Special indent" value={first === 'mixed' ? undefined : first} options={[['none', 'None'], ['first', 'First line'], ['hanging', 'Hanging']]} set={(v) => { const by = Math.abs(now.first ?? 0) || 48; indent({ first: v === 'none' ? 0 : v === 'first' ? by : -by }); }} />
            <Amount label="By" aria="Special indent by" unit="cm" value={now.first === undefined ? undefined : cm(Math.abs(now.first))} max={20} step={0.25} disabled={first === 'none'} set={(v) => { const by = Math.round((v ?? 0) * PX_PER_CM); setParagraph(editor, (n) => { const i = indentsOf(n.attrs); return { indent: 0, indentPx: i.left, firstLine: (i.first < 0 ? -by : by) || null }; }); }} />
          </div>
        </PSection>
        <CaptionSection editor={editor} />
        <ListSection editor={editor} layout={layout} setLayout={setLayout} canEdit={canEdit && !running} />
        <BoxSection editor={editor} />
        {/* On a page without pages these are for paper: they show when it is printed. */}
        {!running && <PSection title="Page flow">
          {FLOW.map(([k, label]) => <PCheck key={k} on={!!now.flow[k]} mixed={now.flow[k] === undefined} set={(on) => setFlow(editor, { [k]: on })}>{label}</PCheck>)}
          {paged && !!layout.lineNumbers && <PCheck on={!!noLinesNow(editor)} mixed={noLinesNow(editor) === undefined} set={(on) => setNoLines(editor, on)}>Leave out of the line numbers</PCheck>}
          {paged && canEdit && <PSeg label="Columns" value={String(columns)} options={[['1', '1'], ['2', '2'], ['3', '3']]} set={(v) => { if (!sectionColumns(editor, Number(v))) setLayout({ columns: Number(v) }); }} />}
        </PSection>}
        </StyleSection>
      </div></div></div>
      {!size.empty && <span className="sr-only" role="status">The settings are for the text you selected.</span>}
    </div>
  );
}

function Colours({ label, mixed, children }: { label: string; mixed: boolean; children: ReactNode }) {
  return <div className="el-field"><span className="el-label">{label}{mixed && ' · Mixed'}</span><span className="el-swatches">{children}</span></div>;
}
