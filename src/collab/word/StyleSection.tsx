import { useEffect, useState, type ReactNode } from 'react';
import { Chevron } from '../../components/Chevron';
import { Glyph } from '../../components/CommandIcons';
import { PSection } from '../../editor/ElementPanel';
import { COLLAB_TEXT_COLORS, textColor } from '../../lib/textColours';
import type { Layout, TextStyle } from '../documentLayout';
import { PX_PER_CM } from '../documentLayout';
import { PAGE_FONTS } from '../pageFonts';
import { isOwn, lookOf, SHORT_LIST, stylesOf, type StyleInfo, type StyleKey } from '../styles';
import type { Mixed } from '../textLook';
import { Amount, Pick, TEXT_ALIGN } from '../paneFields';
import type { StyleActions } from './styleActions';

// The Style part of a document's pane: the styles, each shown as it looks, and the settings of one of them.
export const previewOf = (s: StyleInfo, layout: Layout, paged = true) => {
  const own = layout.styles?.[s.k], look = lookOf(s.k, layout.styles);
  return { fontFamily: look.family || paged ? `'${look.family ?? layout.font}', Georgia, serif` : undefined, color: own?.color ? textColor(own.color) : undefined, fontWeight: look.bold === undefined ? undefined : look.bold ? 700 : 400, fontStyle: look.italic === undefined ? undefined : look.italic ? 'italic' : 'normal', textDecoration: look.underline ? 'underline' : undefined } as const;
};
export function StyleSection({ now, layout, actions, canEdit, paged, children }: { /** The rest of the pane: not there while a style is being changed. */ children: ReactNode; now: Mixed<StyleKey>; layout: Layout; actions: StyleActions; /** Can change the document's styles (not suggesting, not in a header). */ canEdit: boolean; paged: boolean }) {
  const [more, setMore] = useState(false), [editing, setEditing] = useState<StyleKey | null>(null);
  const all = stylesOf(layout.styles), short = all.filter((s) => SHORT_LIST.includes(s.k)), rest = all.filter((s) => !SHORT_LIST.includes(s.k));
  useEffect(() => { if (editing && isOwn(editing) && !layout.styles?.[editing]) setEditing(null); }, [editing, layout.styles]);
  if (editing && canEdit) return <StyleSettings k={editing} layout={layout} actions={actions} onDone={() => setEditing(null)} />;
  const card = (s: StyleInfo) => (
    <button key={s.k} type="button" role="radio" aria-checked={now === s.k} title={s.label} className={'text-style' + (now === s.k ? ' on' : '')} onClick={() => actions.use(s.k)}>
      <span className={s.cls} style={previewOf(s, layout, paged)}>{s.label}</span>
    </button>
  );
  // The style of the text is always in sight, folded or not.
  const current = !more && now && !SHORT_LIST.includes(now) ? rest.find((s) => s.k === now) : undefined, label = now && actions.label(now);
  return (<>
    <PSection title="Style">
      <div className="text-styles" role="radiogroup" aria-label="Paragraph style">{short.map(card)}{current && card(current)}{more && rest.map(card)}</div>
      <button type="button" className="text-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer styles' : 'More styles'}<Chevron open={more} size={12} /></button>
      {canEdit && <div className="text-style-do">
        <button type="button" className="btn wide" disabled={!label} onClick={actions.update}>{label ? `Update ${label} to match` : 'Update the style to match'}</button>
        <button type="button" className="btn" disabled={!now} aria-label={label ? `Change ${label}` : 'Change the style'} onClick={() => now && setEditing(now)}>Change…</button>
        <button type="button" className="btn" disabled={!now} onClick={() => void actions.make()}>Make a new style…</button>
      </div>}
    </PSection>
    {children}
  </>);
}

const LINES = [['', 'As the document'], ['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', 'Double']] as const;
const cm = (px: number) => Math.round((px / PX_PER_CM) * 100) / 100;
function StyleSettings({ k, layout, actions, onDone }: { k: StyleKey; layout: Layout; actions: StyleActions; onDone: () => void }) {
  const s = layout.styles?.[k] ?? {}, look = lookOf(k, layout.styles), label = actions.label(k), set = (p: Partial<TextStyle>) => actions.change(k, p);
  const toggle = (name: 'bold' | 'italic' | 'underline', title: string) => <button key={name} type="button" className={'tool' + (look[name] ? ' on' : '')} aria-pressed={!!look[name]} aria-label={title} data-tip={title} onClick={() => set({ [name]: !look[name] })}><Glyph icon={name} /></button>;
  const line = look.line ?? '';
  return (
    <PSection title={`Style: ${label}`}>
      <p className="hint tp-note">Every paragraph with this style changes with it.</p>
      <div className="tp-two">
        <Pick label="Font" aria="Style font" value={s.family ?? ''} options={[['', 'As the document'], ...PAGE_FONTS.map((f) => [f, f] as [string, string])]} set={(family) => set({ family: family || null })} />
        <Amount label="Size" aria="Style size" unit="pt" value={look.pt ?? null} min={6} max={96} step={0.5} set={(pt) => set({ pt })} />
      </div>
      <div className="text-tools" role="group" aria-label="Style of the words">{toggle('bold', 'Bold')}{toggle('italic', 'Italic')}{toggle('underline', 'Underline')}</div>
      <StyleColour label="Colour" value={s.color ?? ''} set={(color) => set({ color })} />
      <div className="text-tools" role="radiogroup" aria-label="Style alignment">
        {TEXT_ALIGN.map(([a, name, icon]) => <button key={a} type="button" role="radio" aria-checked={(look.align ?? 'left') === a} aria-label={name} data-tip={name} className={'tool' + ((look.align ?? 'left') === a ? ' on' : '')} onClick={() => set({ align: a })}><Glyph icon={icon} /></button>)}
      </div>
      <Pick label="Line spacing" aria="Style line spacing" value={line} options={line && !LINES.some(([v]) => v === line) ? [...LINES, [line, line]] : LINES} set={(v) => set({ line: v || null })} />
      <div className="tp-two">
        <Amount label="Space before" aria="Style space before" unit="pt" value={look.before ?? null} max={96} step={1} set={(before) => set({ before })} />
        <Amount label="Space after" aria="Style space after" unit="pt" value={look.after ?? null} max={96} step={1} set={(after) => set({ after })} />
        <Amount label="Indent left" aria="Style indent left" unit="cm" value={look.left ? cm(look.left) : 0} max={20} step={0.25} set={(v) => set({ left: Math.round((v ?? 0) * PX_PER_CM) })} />
        <Amount label="Indent right" aria="Style indent right" unit="cm" value={look.right ? cm(look.right) : 0} max={20} step={0.25} set={(v) => set({ right: Math.round((v ?? 0) * PX_PER_CM) })} />
      </div>
      <div className="text-style-do">
        <button type="button" className="btn primary wide" onClick={onDone}>Back to the styles</button>
        {isOwn(k) ? <>
          <button type="button" className="btn" onClick={() => void actions.rename(k)}>Rename…</button>
          <button type="button" className="btn danger" onClick={() => void actions.remove(k).then((gone) => { if (gone) onDone(); })}>Delete style…</button>
        </> : <button type="button" className="btn wide" disabled={!layout.styles?.[k]} onClick={() => actions.reset(k)}>{`Reset ${label}`}</button>}
      </div>
    </PSection>
  );
}
/** A colour from the app's text colours, or any other. */
export function StyleColour({ label, value, set, none = 'Automatic' }: { label: string; value: string; set: (c: string | null) => void; none?: string }) {
  return (
    <div className="el-field"><span className="el-label">{label}</span>
      <span className="el-swatches"><span className="hl-swatches" role="radiogroup" aria-label={label}>
        {COLLAB_TEXT_COLORS.map((t) => <button key={t.key} type="button" role="radio" aria-checked={value === t.key} title={t.label} aria-label={t.label} className={'tc-sw dot' + (value === t.key ? ' on' : '')} style={{ background: t.c }} onClick={() => set(t.key)} />)}
        <label className="custom-colour" title="Custom colour">Custom<input type="color" aria-label={`Custom ${label.toLowerCase()}`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#2f5fa8'} onChange={(e) => set(e.target.value)} /></label>
        <button type="button" className="hl-none" title={none} aria-label={none} onClick={() => set(null)}>×</button>
      </span></span>
    </div>
  );
}
