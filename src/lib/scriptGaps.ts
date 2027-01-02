import { tr } from './terms';

// A recording in a task with gaps: its script says the answers. So a new recording's script waits until after listening while
// the task has gaps, and goes back when they are gone. `scriptAuto` on the recording says nobody has chosen; once the teacher
// chooses, nothing here changes it.
type Part = { type: string | { name: string }; attrs?: Record<string, unknown> | null };
const nameOf = (n: Part) => (typeof n.type === 'string' ? n.type : n.type.name);
export const isGap = (n: Part) => ['gap', 'dropgap', 'choice'].includes(nameOf(n)) || (nameOf(n) === 'pq' && n.attrs?.kind === 'gapped');
/** How the script of this recording is shown with these gaps, or null when it stays as it is. */
export const autoScript = (n: Part, gaps: boolean): 'after' | 'karaoke' | null => {
  const a = n.attrs ?? {}, want = gaps ? 'after' : 'karaoke';
  return nameOf(n) === 'media' && a.scriptAuto === true && a.kind !== 'video' && a.scriptMode !== want ? want : null;
};
/** What the teacher is told beside the choice. */
export const scriptGapsLine = (a: Record<string, unknown>, gaps: boolean): string =>
  !gaps || a.kind === 'video' ? '' : a.scriptAuto && a.scriptMode === 'after' ? tr('This task has gaps, and the script shows the answers. So learners see it after listening.')
    : a.scriptMode === 'karaoke' || a.scriptMode === 'button' ? tr('This task has gaps. Learners can find the answers in the script.') : '';
