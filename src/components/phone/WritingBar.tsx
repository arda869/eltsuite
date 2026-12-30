import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { ColorSwatches } from '../../editor/TextColor';
import { Swatches } from '../../editor/Highlight';
import { holdSelection } from '../../editor/holdSelection';
import { EDITOR_COMMANDS, commandName, type EditorCommandId } from '../../lib/editorCommands';
import { Chevron } from '../Chevron';
import { Glyph } from '../CommandIcons';
import { ToolButton } from '../ToolButton';
import { drawOnLook } from '../../typing/later';
import './writing-bar.css';

/* Writing on a phone, one way in a Collab document and in the class notebook.

     <WritingBar>    one row on top of the keyboard (at the foot of the screen while it is closed): Aa, bold, list,
                     picture, +, undo and redo. `end` is the place's own button. It pushes sideways if it doesn't fit,
                     and keeps the line being written above itself.
     <TextChoices>   what Aa opens, for the inside of a phone sheet: the style, the font, the rest of the text's look. */

const ALIGN = [['left', 'Left', 'alignLeft'], ['center', 'Centre', 'alignCentre'], ['right', 'Right', 'alignRight'], ['justify', 'Justify', 'alignJustify']] as const;

/** Drawn again as the cursor moves and the text changes. */
function useEditorNow(editor: Editor | null): Editor | null {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!editor) return;
    return drawOnLook(editor, again);
  }, [editor]);
  return editor && !editor.isDestroyed ? editor : null;
}
const can = (e: Editor | null, node: string) => !!e?.schema.nodes[node] || !!e?.schema.marks[node];
const Tool = ({ id, on, off, run }: { id: EditorCommandId; on?: boolean; off?: boolean; run: () => void }) => <ToolButton label={commandName(id)} on={on} disabled={off} onClick={run}><Glyph icon={EDITOR_COMMANDS[id].icon} size={23} /></ToolButton>;

export type Undoing = { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void };
export function WritingBar({ editor, undoing, onText, textOpen, onPicture, onAdd, end }: {
  /** The text being written in. None: only what doesn't need it can be pressed. */ editor: Editor | null;
  /** The page's own undo, where one page holds several texts. */ undoing?: Undoing;
  /** Aa: opens the sheet with TextChoices. */ onText: () => void; textOpen?: boolean;
  onPicture: () => void; /** +: everything else that can be added. */ onAdd: (button: HTMLButtonElement) => void; end?: ReactNode;
}) {
  const e = useEditorNow(editor), bar = useRef<HTMLDivElement>(null);
  useLineInSight(e, bar);
  const u = undoing ?? { canUndo: !!e?.can().undo(), canRedo: !!e?.can().redo(), undo: () => e?.chain().focus().undo().run(), redo: () => e?.chain().focus().redo().run() };
  return (
    <div className="wbar" ref={bar} role="toolbar" aria-label="Writing tools" data-own-touch="">
      <button type="button" className={'tool wbar-aa' + (textOpen ? ' on' : '')} aria-label="Text" aria-haspopup="dialog" aria-expanded={!!textOpen} disabled={!e} onMouseDown={(x) => x.preventDefault()} onClick={onText}>Aa</button>
      <Tool id="bold" on={e?.isActive('bold') ?? false} off={!e} run={() => e?.chain().focus().toggleBold().run()} />
      <Tool id="bulletList" on={e?.isActive('bulletList') ?? false} off={!e} run={() => e?.chain().focus().toggleBulletList().run()} />
      <ToolButton label="Picture" onClick={onPicture}><Glyph icon="picture" size={23} /></ToolButton>
      <button type="button" className="tool" aria-label="Add" aria-haspopup="dialog" onMouseDown={(x) => x.preventDefault()} onClick={(x) => onAdd(x.currentTarget)}><Glyph icon="add" size={23} /></button>
      <Tool id="undo" off={!u.canUndo} run={u.undo} />
      <Tool id="redo" off={!u.canRedo} run={u.redo} />
      {end && <span className="wbar-end">{end}</span>}
    </div>
  );
}

/** The phone brings the cursor above its keyboard, but doesn't know the bar is there: this makes up the difference. */
function useLineInSight(e: Editor | null, bar: React.RefObject<HTMLDivElement>) {
  useEffect(() => {
    if (!e) return;
    let frame = 0;
    const look = () => {
      frame = 0;
      if (e.isDestroyed || !e.isFocused || !bar.current) return;
      const by = e.view.coordsAtPos(e.state.selection.head).bottom + 12 - (document.querySelector('body > .el-quick') ?? bar.current).getBoundingClientRect().top; // the chosen element's bar stands on this one
      if (by <= 0) return;
      let el: Element | null = e.view.dom.parentElement;
      while (el && !(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
      (el ?? document.scrollingElement)?.scrollBy({ top: by });
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(look); };
    const moved = ({ transaction: t }: { transaction: { docChanged: boolean; selectionSet: boolean } }) => { if (t.docChanged || t.selectionSet) soon(); };
    const late = () => { soon(); timer = window.setTimeout(soon, 320); }; // once the keyboard is all the way up
    let timer = 0;
    e.on('transaction', moved);
    e.on('focus', late);
    window.visualViewport?.addEventListener('resize', late);
    return () => { e.off('transaction', moved); e.off('focus', late); window.visualViewport?.removeEventListener('resize', late); cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [e, bar]);
}

export type TextStyleChoice = { k: string; label: string; heading?: boolean };
/** The inside of the Text sheet. The keyboard stays away while it is open: a press changes the text and no more. */
export function TextChoices({ editor, styles, style, onStyle, font }: { editor: Editor; styles: TextStyleChoice[]; style: string; onStyle: (k: string) => void; /** The font and its size, where the page has them. */ font?: ReactNode }) {
  const e = useEditorNow(editor), root = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState<'' | 'colour' | 'highlight' | 'align'>('');
  useEffect(() => {
    const dom = editor.view.dom as HTMLElement, was = dom.getAttribute('inputmode');
    dom.setAttribute('inputmode', 'none');
    return () => { if (was) dom.setAttribute('inputmode', was); else dom.removeAttribute('inputmode'); };
  }, [editor]);
  useEffect(() => holdSelection(editor), [editor]); // the words chosen stay marked
  // The commands put the cursor back in the text. Here the button pressed keeps the focus, so the next one is found from it.
  const stay = (x: React.MouseEvent) => {
    const b = (x.target as Element).closest<HTMLElement>('button');
    if (b) window.setTimeout(() => { if (b.isConnected && root.current?.contains(b) && document.activeElement?.closest('.ProseMirror')) b.focus({ preventScroll: true }); }, 50);
  };
  if (!e) return null;
  const go = () => e.chain().focus(), align = ALIGN.find(([a]) => a !== 'left' && e.isActive({ textAlign: a })) ?? ALIGN[0];
  const opens = (k: 'colour' | 'highlight' | 'align', label: string, children: ReactNode) => <button type="button" className={'tool' + (more === k ? ' on' : '')} aria-label={label} aria-expanded={more === k} onMouseDown={(x) => x.preventDefault()} onClick={() => setMore(more === k ? '' : k)}>{children}</button>;
  return (
    <div className="wtext" ref={root} onClick={stay}>
      <div className="wtext-row" role="radiogroup" aria-label="Style">
        {styles.map((s) => <button key={s.k} type="button" role="radio" aria-checked={style === s.k} className={'tool' + (style === s.k ? ' on' : '') + (s.heading ? ' is-heading' : '')} onMouseDown={(x) => x.preventDefault()} onClick={() => onStyle(s.k)}>{s.label}</button>)}
      </div>
      {font && <div className="wtext-row wtext-font">{font}</div>}
      <div className="wtext-row" role="group" aria-label="Letters">
        <Tool id="bold" on={e.isActive('bold')} run={() => go().toggleBold().run()} />
        <Tool id="italic" on={e.isActive('italic')} run={() => go().toggleItalic().run()} />
        <Tool id="underline" on={e.isActive('underline')} run={() => go().toggleUnderline().run()} />
        {can(e, 'textColor') && opens('colour', 'Text colour', <Glyph icon="textColour" size={23} />)}
        {can(e, 'highlight') && opens('highlight', 'Highlight', <Glyph icon="highlight" size={23} />)}
      </div>
      {more === 'colour' && <ColorSwatches editor={e} />}
      {more === 'highlight' && <Swatches editor={e} />}
      <div className="wtext-row" role="group" aria-label="Lists and alignment">
        <Tool id="bulletList" on={e.isActive('bulletList')} run={() => go().toggleBulletList().run()} />
        <Tool id="numberedList" on={e.isActive('orderedList')} run={() => go().toggleOrderedList().run()} />
        {can(e, 'taskList') && <Tool id="checklist" on={e.isActive('taskList')} run={() => go().toggleTaskList().run()} />}
        {'setTextAlign' in e.commands && opens('align', `Alignment: ${align[1].toLowerCase()}`, <><Glyph icon={align[2]} size={23} /><Chevron open={more === 'align'} size={12} /></>)}
      </div>
      {more === 'align' && <div className="wtext-row" role="radiogroup" aria-label="Alignment">
        {ALIGN.map(([a, label, icon]) => <button key={a} type="button" role="radio" aria-checked={align[0] === a} aria-label={label} className={'tool' + (align[0] === a ? ' on' : '')} onMouseDown={(x) => x.preventDefault()} onClick={() => go().setTextAlign(a).run()}><Glyph icon={icon} size={23} /></button>)}
      </div>}
    </div>
  );
}
