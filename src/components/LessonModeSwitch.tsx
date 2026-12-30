import './lessonMode.css';
import type { MenuItem } from './ContextMenu';
import { Shape } from './AppGrid';
import { FILE_LOOK } from './suiteIcons';
import { KIND_LABEL, kindOfItem, type KindKey } from '../lib/itemKind';
import { MODES, type LessonMode } from '../lib/lessonMode';

// What something in a class is, as an icon on its own colour: the three lesson types, self-practice,
// and an exam made before exams went. The same icon in every list and in search.
// A recording and a video have a shape each, and are one kind of thing in a class.
const lookFor = (kind: KindKey, video?: boolean) => FILE_LOOK[kind === 'media' ? (video ? 'video' : 'audio') : kind];
export function KindTile({ kind, video, size = 'md', label }: { kind: KindKey; video?: boolean; size?: 'sm' | 'md'; label?: boolean }) {
  return (
    <span className={'kind-tile' + (size === 'sm' ? ' small' : '')} data-kind={kind} style={{ ['--app' as string]: lookFor(kind, video).colour }} role={label ? 'img' : undefined} aria-label={label ? KIND_LABEL[kind] : undefined} aria-hidden={label ? undefined : true} data-tip={label ? KIND_LABEL[kind] : undefined}>
      <Shape icon={lookFor(kind, video).icon} size={size === 'sm' ? 18 : 25} />
    </span>
  );
}
export const ItemTile = ({ item, ...rest }: { item: { video?: unknown } & NonNullable<Parameters<typeof kindOfItem>[0]>; size?: 'sm' | 'md'; label?: boolean }) => <KindTile kind={kindOfItem(item)} video={item.video === true} {...rest} />;

// The choices, for a menu: the three lesson types, the one it is now ticked. With `self`, also
// self-practice (only in a class).
export function kindChoices(now: KindKey | null, pick: (k: LessonMode | 'self') => void, self = false): MenuItem[] {
  return [...MODES, ...(self ? (['self'] as const) : [])].map((k) => ({
    label: KIND_LABEL[k],
    drawn: <KindTile kind={k} size="sm" />,
    tone: k,
    ...(now ? { checked: now === k } : {}),
    onClick: () => pick(k),
  }));
}
