import { keyLabel } from '../../lib/keys';
import { INK_COLORS } from '../colours';
import { Swatches } from '../Swatches';
import type { Align } from '../edit/blocks';
import { Ic } from './ui';

// How words look: the same controls for a text box on the page and for the PDF's own words (Edit text).
const WHITE = { k: '#ffffff', c: '#ffffff', label: 'White' };
const ALIGN: { k: Align; label: string; d: string }[] = [
  { k: 'left', label: 'Align left', d: 'M4 6h16M4 10h10M4 14h16M4 18h8' },
  { k: 'center', label: 'Centre', d: 'M4 6h16M7 10h10M4 14h16M8 18h8' },
  { k: 'right', label: 'Align right', d: 'M4 6h16M10 10h10M4 14h16M12 18h8' },
  { k: 'justify', label: 'Justify', d: 'M4 6h16M4 10h16M4 14h16M4 18h16' },
];
type Look = { size: number; bold: boolean; italic: boolean; u: boolean; /** A colour of their own (#rrggbb). */ colour?: string; align?: Align };
type Props = { look: Look; onSize: (by: 1 | -1) => void; toggle: (k: 'b' | 'i' | 'u') => void; onColour: (c?: string) => void; onAlign?: (a: Align) => void; /** The colour they have without one of their own. */ own: { c: string; label: string } };
const keep = (e: React.MouseEvent) => e.preventDefault();
/** Two colours nobody can tell apart in a row of dots. */
const alike = (a: string, b: string) => { const n = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), x = n(a), y = n(b); return x.every((v, i) => Math.abs(v - y[i]) < 24); };
export function WordControls({ look, onSize, toggle, onColour, onAlign, own }: Props) {
  const S = (k: 'b' | 'i' | 'u', label: string, on: boolean, letter: React.ReactNode) => <button type="button" className={on ? 'on' : ''} aria-pressed={on} aria-label={label} data-tip={`${label} (${keyLabel('Mod+' + k.toUpperCase())})`} onMouseDown={keep} onClick={() => toggle(k)}>{letter}</button>;
  return (
    <>
      <div className="pte-row">
        <span className="pte-size" role="group" aria-label="Size">
          <button type="button" aria-label="Smaller" onMouseDown={keep} onClick={() => onSize(-1)}><Ic n="minus" size={14} /></button>
          <output aria-label="Size">{+look.size.toFixed(1)}</output>
          <button type="button" aria-label="Bigger" onMouseDown={keep} onClick={() => onSize(1)}><Ic n="plus" size={14} /></button>
        </span>
        <span className="pte-btns" role="group" aria-label="Style">{S('b', 'Bold', look.bold, <b>B</b>)}{S('i', 'Italic', look.italic, <i>I</i>)}{S('u', 'Underline', look.u, <u>U</u>)}</span>
      </div>
      <div className="pte-row pte-cols"><Swatches pressed label="Colour" on={look.colour ?? ''} set={(c) => onColour(c || undefined)} of={[{ k: '', ...own }, ...[...INK_COLORS.map((c) => ({ ...c, k: c.c })), WHITE].filter((c) => c.k === look.colour || !alike(c.c, own.c))]} /></div>
      {onAlign && <div className="pte-btns" role="radiogroup" aria-label="Alignment">
        {ALIGN.map((a) => <button key={a.k} type="button" role="radio" aria-checked={look.align === a.k} className={look.align === a.k ? 'on' : ''} aria-label={a.label} data-tip={a.label} onMouseDown={keep} onClick={() => onAlign(a.k)}><svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={a.d} /></svg></button>)}
      </div>}
    </>
  );
}
