import { radioKeys } from '../lib/radioKeys';
import { byTouch } from '../lib/touch';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePhone } from '../lib/useMedia';
import { useAuth, type Reading, type TextSize } from '../lib/auth';
import { isMac } from '../lib/keys';
import { MySupportNote } from './LearnerSupport';
import { IconBtn } from './UiIcon';

// Per-person text size for tasks, saved to their profile.
export function TextSizeControl() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <span className="ts-ctl" ref={ref}>
      <IconBtn icon="textSize" label="Text size and reading" active={open} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)} />
      {open && <TextSizePanel />}
    </span>
  );
}

/** A set of choices, and one of them. A menu may hold only its own kinds of rows, so there they are announced as its rows. */
const set = (inMenu: boolean) => (inMenu ? 'group' : 'radiogroup'), one = (inMenu: boolean) => (inMenu ? 'menuitemradio' : 'radio');

// The four sizes: the same everywhere they are offered.
export function TextSizes({ inMenu = false }: { inMenu?: boolean }) {
  const { profile, setTextSize } = useAuth();
  const cur = profile?.textSize ?? 'M';
  return (
    <span className="ts-sizes" role={set(inMenu)} aria-label="Text size" onKeyDown={radioKeys}>
      {(['S', 'M', 'L', 'XL'] as TextSize[]).map((t, i) => (
        <button key={t} type="button" role={one(inMenu)} aria-checked={cur === t} tabIndex={cur === t ? 0 : -1} aria-label={{ S: 'Small', M: 'Medium', L: 'Large', XL: 'Extra large' }[t]} className={cur === t ? 'on' : ''} onClick={() => setTextSize(t)} style={{ fontSize: 12 + i * 3 }}>
          Aa
        </button>
      ))}
    </span>
  );
}

/** What the sizes change, and how to make the rest bigger: a browser does that, with keys on a computer. */
export function TextSizeSays() {
  return <span className="ts-says">{byTouch() ? 'This changes the tasks in lessons. Menus and lists stay the same size.' : <>This changes the tasks in lessons. To make everything bigger, press <kbd>{isMac ? '⌘' : 'Ctrl'}</kbd> and <kbd>+</kbd>.</>}</span>;
}

// The panel itself: in the Text size button's pop-up, or inside your menu. `more` leads to the rest in
// Settings, so your menu has only the sizes.
export function TextSizePanel({ inline = false, more }: { inline?: boolean; more?: ReactNode }) {
  const { profile, setReading } = useAuth();
  const r: Reading = profile?.reading ?? {}, phone = usePhone();
  return (
        <span className={'ts-pop' + (inline ? ' ts-inline' : '')} role={inline ? 'group' : 'dialog'} aria-label="Text size and reading">
          <span className="rd-title">{profile?.role === 'learner' ? 'Text size' : 'Text size in lessons'}</span>
          <TextSizes inMenu={inline} />
          {profile?.role !== 'learner' && <TextSizeSays />}
          {more ?? <span className="rd-opts">
            <span className="rd-title">Reading comfort</span>
            <label className="pop-check">
              <input type="checkbox" role={inline ? 'menuitemcheckbox' : undefined} className={phone ? 'switch' : undefined} checked={r.font === 'clear'} onChange={() => setReading({ font: r.font === 'clear' ? 'default' : 'clear' })} />
              Clearer font (dyslexia-friendly)
            </label>
            <label className="pop-check">
              <input type="checkbox" role={inline ? 'menuitemcheckbox' : undefined} className={phone ? 'switch' : undefined} checked={!!r.focus} onChange={() => setReading({ focus: !r.focus })} />
              Line focus ({byTouch() ? 'marks the paragraph you tap' : 'dims everything but the paragraph you point at or type in'})
            </label>
            <label className="pop-check">
              <input type="checkbox" role={inline ? 'menuitemcheckbox' : undefined} className={phone ? 'switch' : undefined} checked={!!r.contrast} onChange={() => setReading({ contrast: !r.contrast })} />
              High contrast
            </label>
            <span className="rd-row">
              Letter spacing
              <span className="seg small-seg" role={set(inline)} aria-label="Letter spacing" onKeyDown={radioKeys}>
                {(['Normal', 'Wide', 'Wider'] as const).map((l, i) => (
                  <button key={l} type="button" role={one(inline)} aria-checked={(r.letter ?? 0) === i} tabIndex={(r.letter ?? 0) === i ? 0 : -1} className={(r.letter ?? 0) === i ? 'on' : ''} onClick={() => setReading({ letter: i as 0 | 1 | 2 })}>
                    {l}
                  </button>
                ))}
              </span>
            </span>
            <span className="rd-row">
              Line spacing
              <span className="seg small-seg" role={set(inline)} aria-label="Line spacing" onKeyDown={radioKeys}>
                {(['Normal', 'Open', 'Wide'] as const).map((l, i) => (
                  <button key={l} type="button" role={one(inline)} aria-checked={(r.line ?? 0) === i} tabIndex={(r.line ?? 0) === i ? 0 : -1} className={(r.line ?? 0) === i ? 'on' : ''} onClick={() => setReading({ line: i as 0 | 1 | 2 })}>
                    {l}
                  </button>
                ))}
              </span>
            </span>
            <MySupportNote />
          </span>}
        </span>
  );
}
