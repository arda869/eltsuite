// One row of colours, wherever something on a PDF gets one: the highlighter, the pen, a shape, and what is already there.
export function Swatches({ label, of, on, set, ink = true, pressed = false }: { label: string; of: { k: string; label: string; c: string; mine?: boolean }[]; /** The one it has now. */ on?: string; set: (k: string) => void; /** Full colours, not the highlighter's. */ ink?: boolean; /** Buttons that stay down, for words that may have none of them. */ pressed?: boolean }) {
  return (
    <span className="pdf-opts" role={pressed ? 'group' : 'radiogroup'} aria-label={label}>
      {of.map((c) => {
        const is = on === c.k;
        return <button key={c.k || 'own'} type="button" {...(pressed ? { 'aria-pressed': is } : { role: 'radio', 'aria-checked': is })} className={'pdf-sw' + (ink ? ' ink' : '') + (c.mine ? ' mine' : '') + (is ? ' on' : '')} style={{ background: c.c, ...(c.mine ? { color: c.c } : {}) }} aria-label={c.label} data-tip={c.mine ? 'My colour: everyone sees who drew each line' : c.label} onMouseDown={(e) => e.preventDefault()} onClick={() => set(c.k)} />;
      })}
    </span>
  );
}
