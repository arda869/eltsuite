import type { ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { ChoicePicker, type Choice } from './TaskPane';
import { YOUNG_ICONS, YoungArt } from '../lessons/young';
import { placeChoice, type PlaceChoice } from '../communicative/paperKinds';
import type { PaperLook } from '../lib/tasks';
import { tr } from '../lib/terms';

// How a task prints, in the task's own settings in the pane at the right: the same part in the same place while
// editing and in the Paper view. Only what this task has is there: gaps, writing, an activity, a printed icon.

const svg = (inner: ReactNode) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{inner}</svg>;
const PAGE = <><path d="M7 3.5h7l4 4v13H7a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 7 3.5z" /><path d="M14 3.5V8h4" /></>;
const ICON = {
  both: svg(<><path d="M9 17.5H4.5A1.5 1.5 0 0 1 3 16V6.5A1.5 1.5 0 0 1 4.5 5h13A1.5 1.5 0 0 1 19 6.5V8" /><path d="M13 11h5.5L21 13.5V20h-8z" /></>),
  paper: svg(PAGE),
  screen: svg(<><rect x="3" y="5" width="18" height="12" rx="1.8" /><path d="M9 20h6M12 17v3" /></>),
  gaps: svg(<><path d="M3 9h5M16 9h5M3 16h9" /><path d="M10 11.5h4M14.5 18.5H21" strokeWidth="2.2" /></>),
  lines: svg(<path d="M4 7h16M4 12h16M4 17h16" />),
  none: svg(<path d="M6 12h12" />),
  sheet: svg(<><path d="M9 7.5V5a1.5 1.5 0 0 1 1.5-1.5H16l4 4v8A1.5 1.5 0 0 1 18.5 17H16" /><rect x="4" y="7.5" width="11" height="13" rx="1.5" /></>),
};

type Show = NonNullable<PaperLook['show']>;
type Gap = NonNullable<PaperLook['gap']>;
const SHOW: Choice<Show>[] = [
  { v: 'both', name: 'On paper and on screen', what: 'It prints with the lesson.', icon: ICON.both },
  { v: 'paper', name: 'Only on paper', what: 'Learners don’t see it on screen.', icon: ICON.paper },
  { v: 'screen', name: 'Only on screen', what: 'This task doesn’t print.', icon: ICON.screen },
];
const GAPS: Choice<Gap>[] = [
  { v: 'fit', name: 'Fit gaps to the answers', what: 'Each line is as long as its answer.', icon: ICON.gaps },
  { v: 'short', name: 'Short gaps', what: 'Room for a word.', icon: ICON.gaps },
  { v: 'medium', name: 'Medium gaps', what: 'Room for two or three words.', icon: ICON.gaps },
  { v: 'long', name: 'Long gaps', what: 'Room for a phrase.', icon: ICON.gaps },
];
const LINES: Choice<string>[] = [
  { v: 'auto', name: 'Lines to match the word count', what: 'Enough lines for the answer.', icon: ICON.lines },
  { v: '0', name: 'No writing lines', what: 'Learners write on their own paper.', icon: ICON.none },
  ...[4, 6, 8, 10, 12, 16, 20].map((n) => ({ v: String(n), name: `${n} writing lines`, what: '', icon: ICON.lines })),
];

const has = (n: JSONContent, ...types: string[]): boolean => types.includes(n.type ?? '') || !!n.content?.some((c) => has(c, ...types));

export function PaperSettings({ content, look, online = [], young = false, onChange, onPlace }: {
  content: JSONContent;
  look: PaperLook;
  /** What is in the task and can't print, in words. */
  online?: string[];
  /** Young learner lessons print an icon beside the instruction. */
  young?: boolean;
  onChange: (look: PaperLook) => void;
  onPlace: (place: PlaceChoice['on']) => void;
}) {
  const set = (p: Partial<PaperLook>) => onChange({ ...look, ...p });
  const place = placeChoice(content, look.place), prints = look.show !== 'screen';
  return (
    <section className="lesson-setting" data-setting="paper">
      <h3>On paper</h3>
      <ChoicePicker label="Screen or paper" value={look.show ?? 'both'} onChange={(show) => set({ show })} options={SHOW.map((o) => ({ ...o, what: tr(o.what) }))} />
      {prints && <>
        {has(content, 'gap', 'dropgap') && <ChoicePicker label="Gaps" value={look.gap ?? 'fit'} onChange={(gap) => set({ gap })} options={GAPS} />}
        {has(content, 'writing') && <ChoicePicker label="Writing space" value={look.lines === undefined || look.lines === null ? 'auto' : String(look.lines)} onChange={(v) => set({ lines: v === 'auto' ? null : Number(v) })} options={LINES.map((o) => ({ ...o, what: tr(o.what) }))} />}
        {place && <ChoicePicker label="Print the activity" value={place.on} onChange={onPlace} fixed={place.cut ? 'This task is cut out, so it needs its own page.' : undefined} options={[
          { v: 'lesson', name: 'In the lesson', what: place.tight ? 'A worksheet gives this board more space.' : 'It prints with the other tasks.', icon: ICON.paper },
          { v: 'sheet', name: 'On its own worksheet', what: 'The task prints after the lesson, with more space.', icon: ICON.sheet },
        ]} />}
        {young && <ChoicePicker label="Printed icon" value={look.icon ?? 'same'} onChange={(icon) => set({ icon })} options={[
          { v: 'same' as const, name: 'The same icon as on screen', what: '', icon: ICON.both },
          { v: 'none' as const, name: 'No icon', what: '', icon: ICON.none },
          ...YOUNG_ICONS.map((i) => ({ v: i.id, name: i.label, what: '', icon: <span data-lesson-style="young" className="tp-art"><YoungArt action={i.id} size={24} /></span> })),
        ]} />}
        {online.length > 0 && <p className="tp-note">Not printed: {online.join(', ')}.</p>}
      </>}
    </section>
  );
}
