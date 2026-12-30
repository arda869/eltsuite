import { useCallback, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import { ToolSheet } from '../components/phone/ToolSheet';
import '../components/phone/writing-bar.css';
import { ToolButton } from '../components/ToolButton';
import { highlightBg, HighlightTool, Swatches } from '../editor/Highlight';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { ColorSwatches, textColor, TextColorTool } from '../editor/TextColor';
import { setRowOwner, useRowField } from '../editor/toolRow';
import { commandTip } from '../lib/editorCommands';
import { usePhone } from '../lib/useMedia';

// The row of text tools over a minigame's own file. It acts on the field with the cursor, as the row of a lesson does on a minigame
// in a task (src/editor/toolRow.ts): the same tools, from the same components. On a phone what a tool offers is a sheet, and the
// word and its keyboard come back when it closes. `row`: given the row, for ToolRowContext.
export default function MiniTools({ row }: { row: (el: HTMLElement | null) => void }) {
  const ed = useRowField()?.editor, box = useCallback((el: HTMLElement | null) => { setRowOwner(el); row(el); }, [row]);
  const phone = usePhone(), [sheet, setSheet] = useState<{ k: 'colour' | 'highlight' | 'grammar' | 'sounds'; ed: Editor } | null>(null);
  const opens = (k: NonNullable<typeof sheet>['k'], label: string, icon: Parameters<typeof Glyph>[0]['icon'], mark = '', bar?: string) => <ToolButton label={label} disabled={!ed} on={!!mark && !!ed?.isActive(mark)} onClick={() => ed && setSheet({ k, ed })}><Glyph icon={icon} bar={bar} /></ToolButton>;
  // A choice puts the cursor back in the word while its keyboard is held away: let go first, or the keyboard stays away.
  const close = () => { const e = sheet?.ed; setSheet(null); window.setTimeout(() => { if (e && !e.isDestroyed) { e.view.dom.blur(); e.commands.focus(); } }, 0); };
  const off = (label: string, icon: Parameters<typeof Glyph>[0]['icon']) => <ToolButton label={label} tip={`${label}. Click in a word first`} disabled onClick={() => {}}><Glyph icon={icon} /></ToolButton>;
  return (<>
    <div className="lesson-tools-row mini-tools-row" role="toolbar" aria-label="Formatting" ref={box}>
      <ToolButton label="Bold" tip={commandTip('bold')} disabled={!ed} on={!!ed?.isActive('bold')} onClick={() => ed?.chain().focus().toggleBold().run()}><Glyph icon="bold" /></ToolButton>
      <ToolButton label="Italic" tip={commandTip('italic')} disabled={!ed} on={!!ed?.isActive('italic')} onClick={() => ed?.chain().focus().toggleItalic().run()}><Glyph icon="italic" /></ToolButton>
      <ToolButton label="Underline" tip={commandTip('underline')} disabled={!ed} on={!!ed?.isActive('underline')} onClick={() => ed?.chain().focus().toggleUnderline().run()}><Glyph icon="underline" /></ToolButton>
      {phone ? <>{opens('colour', 'Text colour', 'textColour', 'textColor', ed?.isActive('textColor') ? textColor(ed.getAttributes('textColor').color) : 'var(--accent)')}{opens('highlight', 'Highlight', 'highlight', 'highlight', highlightBg(ed?.getAttributes('highlight').color))}</> : ed ? <><TextColorTool editor={ed} /><HighlightTool editor={ed} /></> : <>{off('Text colour', 'textColour')}{off('Highlight', 'highlight')}</>}
      <span className="tool-sep" aria-hidden="true" />
      {phone ? <>{opens('grammar', 'Grammar', 'labels')}{opens('sounds', 'Pronunciation', 'ipa')}</> : ed ? <><SymbolTool editor={ed} /><ProsodyTool editor={ed} /></> : <>{off('Grammar', 'labels')}{off('Pronunciation', 'ipa')}</>}
    </div>
    {sheet?.k === 'colour' && <ToolSheet editor={sheet.ed} title="Text colour" onClose={close}><div className="wtext"><ColorSwatches editor={sheet.ed} onDone={close} /></div></ToolSheet>}
    {sheet?.k === 'highlight' && <ToolSheet editor={sheet.ed} title="Highlight" onClose={close}><div className="wtext"><Swatches editor={sheet.ed} onDone={close} /></div></ToolSheet>}
    {sheet?.k === 'grammar' && <SymbolTool editor={sheet.ed} sheet={close} />}
    {sheet?.k === 'sounds' && <ProsodyTool editor={sheet.ed} sheet={close} />}
  </>);
}
