import './lessonMode.css';
import type { MenuItem } from './ContextMenu';
import { UiIcon } from './UiIcon';
import { KIND_ICON, KIND_LABEL, kindOfItem, type KindKey } from '../lib/itemKind';
import { MODES, type LessonMode } from '../lib/lessonMode';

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
