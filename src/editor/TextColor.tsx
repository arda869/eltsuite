import { PhoneTool, SwatchSheet } from '../components/phone/PhoneTool';
import { usePhone } from '../lib/useMedia';
import { Mark, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { usePopPos } from './usePopPos';
import { useEffect, useRef, useState } from 'react';
import { Glyph } from '../components/CommandIcons';
import { COLLAB_TEXT_COLORS, TEXT_COLORS, textColor } from '../lib/textColours';

// Text colour, from a short palette that sits well with the rest of the page (src/lib/textColours.ts).
export { TEXT_COLORS, textColor };
const QUICK_COLORS = ['accent', COLLAB_TEXT_COLORS[1].key, 'blue', 'green', 'red', 'grey'];
/** The swatches this editor offers: in a Collab document each is the same colour for everybody. */
export const textColorsOf = (editor: Editor) => (editor.extensionManager.extensions.find((x) => x.name === 'textColor')?.options.collab ? COLLAB_TEXT_COLORS : TEXT_COLORS);

export const TextColor = Mark.create<{ collab: boolean }>({
  name: 'textColor',
  addOptions: () => ({ collab: false }),
  addAttributes: () => ({
    color: {
      default: 'grey',
      parseHTML: (el: HTMLElement) => el.getAttribute('data-tc') || 'grey',
      renderHTML: (a: { color: string }) => ({ 'data-tc': a.color, style: `color: ${textColor(a.color)}` }),
    },
  }),
  parseHTML: () => [{ tag: 'span[data-tc]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes), 0],
});

export function ColorSwatches({ editor, onDone, compact, mixed }: { editor: Editor; onDone?: () => void; compact?: boolean; /** The selection has several: none is marked. */ mixed?: boolean }) {
  const cur = !mixed && editor.isActive('textColor') ? (editor.getAttributes('textColor').color as string) : '';
  return (
    <span className="hl-swatches" role={compact ? 'none' : 'radiogroup'} aria-label={compact ? undefined : 'Text colour'}>
      {(compact ? textColorsOf(editor).filter((t) => QUICK_COLORS.includes(t.key)) : textColorsOf(editor)).map((t) => (
        <button
          key={t.key}
          type="button"
          role={compact ? 'menuitemradio' : 'radio'}
          aria-checked={cur === t.key}
          title={t.label}
          aria-label={t.label}
          className={'tc-sw dot' + (cur === t.key ? ' on' : '')}
          style={{ background: t.c, color: t.c }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (editor.chain().focus().setMark('textColor', { color: t.key }).run(), onDone?.())}
        />
      ))}
      {!compact && <label className="custom-colour" title="Custom colour">Custom<input type="color" aria-label="Custom text colour" value={/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#2f5fa8'} onChange={(e) => editor.chain().focus().setMark('textColor', { color: e.target.value }).run()} /></label>}
      <button type="button" role={compact ? 'menuitem' : undefined} className="hl-none" title="Normal colour" onMouseDown={(e) => e.preventDefault()} onClick={() => (editor.chain().focus().unsetMark('textColor').run(), onDone?.())}>
        ×
      </button>
    </span>
  );
}

export function TextColorTool({ editor }: { editor: Editor }) {
  const phone = usePhone();
  return phone ? <PhoneTool editor={editor} label="Text colour" icon="textColour" on={editor.isActive('textColor')} bar={editor.isActive('textColor') ? textColor(editor.getAttributes('textColor').color) : 'var(--accent)'}>{(close) => <SwatchSheet editor={editor} title="Text colour" onClose={close}><ColorSwatches editor={editor} onDone={close} /></SwatchSheet>}</PhoneTool> : <ColourButton editor={editor} />;
}
function ColourButton({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const cur = editor.isActive('textColor') ? textColor(editor.getAttributes('textColor').color) : undefined;
  const popStyle = usePopPos(ref, open, 260);
  return (
    <span className="hl-tool" ref={ref}>
      <button type="button" className={'tool' + (cur ? ' on' : '')} data-tip="Text colour" aria-label="Text colour" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}>
        <Glyph icon="textColour" bar={cur ?? 'var(--accent)'} />
      </button>
      {open && (
        <span className="hl-pop" style={popStyle}>
          <ColorSwatches editor={editor} onDone={() => setOpen(false)} />
        </span>
      )}
    </span>
  );
}
