import { useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import { NSelect } from '../components/Select';
import { ToolButton } from '../components/ToolButton';
import { PCheck, PSection, PSeg } from '../editor/ElementPanel';
import { Swatches } from '../editor/Highlight';
import { ColorSwatches, textColor } from '../editor/TextColor';
import { clearTextFormatting } from '../editor/formatKeys';
import { EDITOR_COMMANDS, commandName, commandTip, type EditorCommandId } from '../lib/editorCommands';
import { keyLabel } from '../lib/keys';
import { PX_PER_CM, type Layout } from './documentLayout';
import { changeIndent, indentsOf, sectionColumns, setIndents, type Indents } from './DocumentStructure';
import { PageTools } from './pages';
import { setFlow } from './paragraphFlow';
import { markMixed, paragraphNow, setParagraph, type Mixed, type StyleKey } from './textLook';
import '../editor/table.css';
import './text-pane.css';

// The first tab of a document's pane: how the text at the cursor, or in the selection, looks. It uses the commands
// and controls of the toolbar and the Format menu, shows what the text has now, and says so when it has several.
export const TEXT_STYLES: { k: StyleKey; label: string; cls: string }[] = [
  { k: 'p', label: 'Body', cls: 'sm-p' },
  { k: 'h1', label: 'Heading 1', cls: 'sm-h1' },
  { k: 'h2', label: 'Heading 2', cls: 'sm-h2' },
  { k: 'h3', label: 'Heading 3', cls: 'sm-h3' },
];
export const setTextStyle = (editor: Editor, k: StyleKey) => {
  const c = editor.chain().focus();
  (k === 'p' ? c.setParagraph() : c.setHeading({ level: Number(k.slice(1)) as 1 | 2 | 3 })).run();
};
export const TEXT_ALIGN = [['left', 'Left', 'alignLeft', 'L'], ['center', 'Centre', 'alignCentre', 'E'], ['right', 'Right', 'alignRight', 'R'], ['justify', 'Justify', 'alignJustify', 'J']] as const;
const LINES = [['', 'As the document'], ['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', 'Double']] as const;
const FLOW = [['keepNext', 'Keep with next'], ['keepLines', 'Keep lines together'], ['widowControl', 'Widow and orphan control'], ['breakBefore', 'Start on a new page']] as const;
const cm = (px: number) => Math.round((px / PX_PER_CM) * 100) / 100;

export function TextPane({ editor, layout, setLayout, canEdit, running, paged, onUpdateStyle }: { editor: Editor; layout: Layout; setLayout: (p: Partial<Layout>) => void; /** Can change the whole document (not suggesting). */ canEdit: boolean; /** A header or footer is being written. */ running: boolean; paged: boolean; onUpdateStyle: () => void }) {
  const now = paragraphNow(editor);
  if (!now) return <div className="el-win in-tab text-pane"><p className="hint text-pane-none">Click in some text to change how it looks.</p></div>;
  const tool = (id: EditorCommandId, run: () => void, on?: boolean) => <ToolButton key={id} label={commandName(id)} tip={commandTip(id)} on={on} onClick={run}><Glyph icon={EDITOR_COMMANDS[id].icon} /></ToolButton>;
  const mark = (id: 'bold' | 'italic' | 'underline' | 'strike' | 'superscript' | 'subscript') => tool(id, () => { editor.chain().focus().toggleMark(id).run(); }, editor.isActive(id));
  const style = TEXT_STYLES.find((s) => s.k === now.style), size = editor.state.selection;
  const indent = (p: Partial<Indents>) => setIndents(editor, () => p);
  const first = now.first === undefined ? 'mixed' : now.first > 0 ? 'first' : now.first < 0 ? 'hanging' : 'none';
  const columns = Number(editor.getAttributes('docSection').columns) || layout.columns || 1;
  // The buttons leave the cursor and the selection where they are; a box to type in takes them, and Escape gives them back.
  const keep = (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('input, label, select, .sel')) e.preventDefault(); };
  return (
    <div className="el-win in-tab text-pane" role="group" aria-label="Text settings" onMouseDown={keep} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); editor.commands.focus(); } }}>
      <div className="el-win-body"><div className="el-panel"><div className="el-panel-in tp-panel">
        <PSection title="Style">
          <div className="text-styles" role="radiogroup" aria-label="Paragraph style">
            {TEXT_STYLES.map((s) => { const own = layout.styles?.[s.k]; return (
              <button key={s.k} type="button" role="radio" aria-checked={now.style === s.k} className={'text-style' + (now.style === s.k ? ' on' : '')} onClick={() => setTextStyle(editor, s.k)}>
                <span className={s.cls} style={{ fontFamily: own?.family || paged ? `'${own?.family ?? layout.font}', Georgia, serif` : undefined, color: own?.color ? textColor(own.color) : undefined, fontWeight: own?.bold ? 700 : undefined }}>{s.label}</span>
              </button>); })}
          </div>
          {canEdit && !running && <button type="button" className="btn" disabled={!style} onClick={onUpdateStyle}>{style ? `Update ${style.label} to match` : 'Update the style to match'}</button>}
        </PSection>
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
        {paged && !running && <PSection title="Page flow">
          {FLOW.map(([k, label]) => <PCheck key={k} on={!!now.flow[k]} mixed={now.flow[k] === undefined} set={(on) => setFlow(editor, { [k]: on })}>{label}</PCheck>)}
          {canEdit && <PSeg label="Columns" value={String(columns)} options={[['1', '1'], ['2', '2'], ['3', '3']]} set={(v) => { if (!sectionColumns(editor, Number(v))) setLayout({ columns: Number(v) }); }} />}
        </PSection>}
      </div></div></div>
      {!size.empty && <span className="sr-only" role="status">The settings are for the text you selected.</span>}
    </div>
  );
}

function Colours({ label, mixed, children }: { label: string; mixed: boolean; children: ReactNode }) {
  return <div className="el-field"><span className="el-label">{label}{mixed && ' · Mixed'}</span><span className="el-swatches">{children}</span></div>;
}
function Pick({ label, aria = label, value, options, set }: { label: string; aria?: string; value: Mixed<string>; options: readonly (readonly [string, string])[]; set: (v: string) => void }) {
  return (
    <span className="el-field"><span className="el-label">{label}</span>
      <NSelect aria-label={aria} value={value ?? 'mixed'} onChange={(e) => set(e.target.value)}>
        {value === undefined && <option value="mixed" disabled>Mixed</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </NSelect>
    </span>
  );
}
// A number the paragraph changes to as you type it. Empty: as the document has it, or, with a selection, several.
function Amount({ label, aria = label, unit, value, max, step, disabled, set }: { label: string; aria?: string; unit: 'pt' | 'cm'; value: Mixed<number | null>; max: number; step: number; disabled?: boolean; set: (v: number | null) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="el-field"><span className="el-label">{label}</span>
      <span className="tp-cm"><input type="number" min={0} max={max} step={step} disabled={disabled} value={typed ?? value ?? ''} placeholder={value === undefined ? 'Mixed' : 'Auto'} aria-label={`${aria}, in ${unit === 'pt' ? 'points' : 'centimetres'}`}
        onChange={(e) => { const t = e.target.value; setTyped(t); if (!t.trim()) { if (unit === 'pt' && !e.target.validity.badInput) set(null); return; } const n = Number(t); if (Number.isFinite(n) && n >= 0 && n <= max) set(n); }} onBlur={() => setTyped(null)} /><i aria-hidden="true">{unit}</i></span>
    </label>
  );
}
