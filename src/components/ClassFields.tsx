import { LessonStylePicker } from './LessonStylePicker';
import type { LessonStyle } from '../lib/lessonStyle';
import { THEMES, type ThemeKey } from '../lib/themes';

export function ClassNameField({ value, onChange, autoFocus = false }: { value: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  return <label className="field"><span>Class name</span><input autoFocus={autoFocus} value={value} onChange={event => onChange(event.target.value)} maxLength={80} placeholder="For example: B1 Evening Group" /></label>;
}

export function ClassAppearanceFields({ style, onStyle, theme, onTheme }: { style: LessonStyle; onStyle: (value: LessonStyle) => void; theme: ThemeKey; onTheme: (value: ThemeKey) => void }) {
  return <><LessonStylePicker value={style} onChange={onStyle} colour={theme}/><div className="field"><span>Theme colour</span><div className="swatches" role="radiogroup" aria-label="Theme colour">{THEMES.map(colour => <button type="button" key={colour.key} role="radio" aria-checked={theme === colour.key} className="swatch" onClick={() => onTheme(colour.key)}><span className="dot" style={{background:colour.accent}}/>{colour.name}</button>)}</div><span className="hint">Used across this class. You can’t choose green or red, because those are for right and wrong answers.</span></div></>;
}
