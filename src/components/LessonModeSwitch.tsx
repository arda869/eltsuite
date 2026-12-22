import './lessonMode.css';
import { Chevron } from './Chevron';
import { openMenuAt, type MenuItem } from './ContextMenu';
import { UiIcon } from './UiIcon';
import { KIND_ICON, KIND_LABEL, kindOfItem, type KindKey } from '../lib/itemKind';
import { MODES, MODE_ABOUT, MODE_ICON, MODE_LABEL, type LessonMode } from '../lib/lessonMode';

// What something in a class is, as an icon on its own colour: the three lesson types, self-practice,
// and an exam made before exams went. The same icon in every list and in search.
export function KindTile({ kind, size = 'md', label }: { kind: KindKey; size?: 'sm' | 'md'; label?: boolean }) {
  return (
    <span className={'kind-tile' + (size === 'sm' ? ' small' : '')} data-kind={kind} role={label ? 'img' : undefined} aria-label={label ? KIND_LABEL[kind] : undefined} aria-hidden={label ? undefined : true} data-tip={label ? KIND_LABEL[kind] : undefined}>
      <UiIcon name={KIND_ICON[kind]} size={size === 'sm' ? 16 : 24} />
    </span>
  );
}
export const ItemTile = ({ item, ...rest }: { item: Parameters<typeof kindOfItem>[0]; size?: 'sm' | 'md'; label?: boolean }) => <KindTile kind={kindOfItem(item)} {...rest} />;

// The choices, for a menu: the three lesson types, the one it is now ticked. With `self`, also
// self-practice (only in a class).
export function kindChoices(now: KindKey | null, pick: (k: LessonMode | 'self') => void, self = false): MenuItem[] {
  return [...MODES, ...(self ? (['self'] as const) : [])].map((k) => ({
    label: KIND_LABEL[k],
    icon: KIND_ICON[k],
    tone: k,
    ...(now ? { checked: now === k } : {}),
    onClick: () => pick(k),
  }));
}

// In the lesson editor: one quiet line near the top saying how the lesson is taught, with Change.
// Changing it keeps everything in the lesson; only what the type offers changes.
export function LessonModeLine({ mode, onSwitch, disabled }: { mode: LessonMode; onSwitch: (to: LessonMode) => void; disabled?: boolean }) {
  return (
    <p className="lesson-mode-line" data-mode={mode} data-tip={MODE_ABOUT[mode]}>
      <UiIcon name={MODE_ICON[mode]} size={16} />
      <span>{MODE_LABEL[mode]}</span>
      {!disabled && (
        <button type="button" className="btn link small lesson-mode-line__change" aria-label="Change how this lesson is taught" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, kindChoices(mode, (to) => to !== mode && to !== 'self' && onSwitch(to)))}>
          Change <Chevron />
        </button>
      )}
    </p>
  );
}
