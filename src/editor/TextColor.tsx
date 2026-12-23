import { Mark, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { usePopPos } from './usePopPos';
import { useEffect, useRef, useState } from 'react';
import { Glyph } from '../components/CommandIcons';
import { TEXT_COLORS, textColor } from '../lib/textColours';

// Text colour, from a short palette that sits well with the rest of the page (src/lib/textColours.ts).
export { TEXT_COLORS, textColor };
const QUICK_COLORS = ['accent', 'blue', 'green', 'red', 'grey'];

export const TextColor = Mark.create({
  name: 'textColor',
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
    <span className="hl-swatches" role="radiogroup" aria-label="Text colour">
      {(compact ? TEXT_COLORS.filter((t) => QUICK_COLORS.includes(t.key)) : TEXT_COLORS).map((t) => (
        <button
          key={t.key}
          type="button"
          role="radio"
          aria-checked={cur === t.key}
          title={t.label}
          aria-label={t.label}
          className={'tc-sw' + (compact ? ' dot' : '') + (cur === t.key ? ' on' : '')}
          style={compact ? { background: t.c, color: t.c } : { color: t.c }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (editor.chain().focus().setMark('textColor', { color: t.key }).run(), onDone?.())}
        >
          {compact ? null : 'A'}
        </button>
      ))}
      {!compact && <label className="custom-colour" title="Custom colour">Custom<input type="color" aria-label="Custom text colour" value={/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#2f5fa8'} onChange={(e) => editor.chain().focus().setMark('textColor', { color: e.target.value }).run()} /></label>}
      <button type="button" className="hl-none" title="Normal colour" onMouseDown={(e) => e.preventDefault()} onClick={() => (editor.chain().focus().unsetMark('textColor').run(), onDone?.())}>
        ×
      </button>
    </span>
  );
}

export function TextColorTool({ editor }: { editor: Editor }) {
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
