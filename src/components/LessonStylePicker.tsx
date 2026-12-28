import { Suspense, lazy } from 'react';
import type { LessonStyle } from '../lib/lessonStyle';
import { theme, type ThemeKey } from '../lib/themes';
import './lessonStylePicker.css';

const StyleSample = lazy(() => import('../lessons/StyleSample'));

const STYLES: { value: LessonStyle; label: string }[] = [
  { value: 'adult', label: 'Adult' },
  { value: 'exam', label: 'Exam Prep' },
  { value: 'young', label: 'Young learner' },
];

/** The lesson styles, each as the same small task drawn in it (StyleSample.tsx). `colour`: the class colour being
 * chosen beside it; without one, the colour of the page. `alone`: the window's title already says what this is. */
export function LessonStylePicker({ value, onChange, colour, alone = false, note }: { value: LessonStyle; onChange: (value: LessonStyle) => void; colour?: ThemeKey; alone?: boolean; note?: string }) {
  const c = colour && theme(colour);
  return <fieldset className="lesson-style-picker" style={c ? { ['--accent' as string]: c.accent, ['--accent-text' as string]: c.text } : undefined}>
    <legend className={alone ? 'sr-only' : undefined}>Lesson style</legend>
    <div className="lesson-style-options">
      {STYLES.map((s) => <label className={`lesson-style-option${value === s.value ? ' selected' : ''}`} key={s.value}>
        <input type="radio" name="lesson-style" value={s.value} aria-label={s.label} checked={value === s.value} onChange={() => onChange(s.value)} />
        <Suspense fallback={<span className="lesson-style-sample" />}><StyleSample style={s.value} /></Suspense>
        <span className="lesson-style-option__label">{s.label}</span>
      </label>)}
    </div>
    <span className="hint">Only the look changes, on screen and on paper. The tasks stay the same.{note && ` ${note}`}</span>
  </fieldset>;
}
