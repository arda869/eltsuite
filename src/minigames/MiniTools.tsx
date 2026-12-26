import { useCallback } from 'react';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { HighlightTool } from '../editor/Highlight';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { TextColorTool } from '../editor/TextColor';
import { setRowOwner, useRowField } from '../editor/toolRow';
import { commandTip } from '../lib/editorCommands';

// The row of text tools over a minigame's own file. It acts on the field with the cursor, as the row of a lesson does on a minigame
// in a task (src/editor/toolRow.ts): the same tools, from the same components. `row`: given the row, for ToolRowContext.
export default function MiniTools({ row }: { row: (el: HTMLElement | null) => void }) {
  const ed = useRowField()?.editor, box = useCallback((el: HTMLElement | null) => { setRowOwner(el); row(el); }, [row]);
  const off = (label: string, icon: Parameters<typeof Glyph>[0]['icon']) => <ToolButton label={label} tip={`${label}. Click in a word first`} disabled onClick={() => {}}><Glyph icon={icon} /></ToolButton>;
  return (
    <div className="lesson-tools-row mini-tools-row" role="toolbar" aria-label="Formatting" ref={box}>
      <ToolButton label="Bold" tip={commandTip('bold')} disabled={!ed} on={!!ed?.isActive('bold')} onClick={() => ed?.chain().focus().toggleBold().run()}><Glyph icon="bold" /></ToolButton>
      <ToolButton label="Italic" tip={commandTip('italic')} disabled={!ed} on={!!ed?.isActive('italic')} onClick={() => ed?.chain().focus().toggleItalic().run()}><Glyph icon="italic" /></ToolButton>
      <ToolButton label="Underline" tip={commandTip('underline')} disabled={!ed} on={!!ed?.isActive('underline')} onClick={() => ed?.chain().focus().toggleUnderline().run()}><Glyph icon="underline" /></ToolButton>
      {ed ? <><TextColorTool editor={ed} /><HighlightTool editor={ed} /></> : <>{off('Text colour', 'textColour')}{off('Highlight', 'highlight')}</>}
      <span className="tool-sep" aria-hidden="true" />
      {ed ? <><SymbolTool editor={ed} /><ProsodyTool editor={ed} /></> : <>{off('Grammar', 'labels')}{off('Pronunciation', 'ipa')}</>}
    </div>
  );
}
