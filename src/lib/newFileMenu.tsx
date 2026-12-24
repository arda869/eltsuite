import type { MenuItem } from '../components/ContextMenu';
import { FileIcon } from '../components/FileIcon';
import { MODES, MODE_LABEL, type LessonMode } from './lessonMode';
import type { DocKind } from './sharedDocs';

// What + New can make, with each file’s own icon: the same rows in My Files and in a shared folder.
export const newFileRows = (make: (k: DocKind, mode?: LessonMode) => void): MenuItem[] => [
  ...MODES.map((m): MenuItem => ({ label: MODE_LABEL[m], drawn: <FileIcon kind="lesson" sub={m} size={22} />, onClick: () => make('lesson', m) })),
  'sep',
  { label: 'Collab document', drawn: <FileIcon kind="doc" size={22} />, onClick: () => make('doc') },
  { label: 'Flashcards', drawn: <FileIcon kind="flash" size={22} />, onClick: () => make('flash') },
  { label: 'Minigame', drawn: <FileIcon kind="minigame" size={22} />, onClick: () => make('minigame') },
  { label: 'Reading Journal', drawn: <FileIcon kind="pd" size={22} />, onClick: () => make('pd') },
];
