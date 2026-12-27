import type { MenuItem } from '../components/ContextMenu';
import { FileIcon } from '../components/FileIcon';
import { lessonNeedsRoom } from './lessonRoom';
import { MODES, MODE_LABEL, type LessonMode } from './lessonMode';
import type { DocKind } from './sharedDocs';

// What + New can make, with each file’s own icon: the same rows in My Files, a shared folder and an organisation's folder.
// Recordings and videos are kept with their teacher's own files, so only My Files offers those.
export const newFileRows = (make: (k: DocKind, mode?: LessonMode) => void): MenuItem[] => [
  ...MODES.map((m): MenuItem => ({ label: MODE_LABEL[m], drawn: <FileIcon kind="lesson" sub={m} size={22} />, onClick: () => { if (!lessonNeedsRoom()) make('lesson', m); } })),
  'sep',
  { label: 'Collab document', drawn: <FileIcon kind="doc" size={22} />, onClick: () => make('doc') },
  { label: 'Flashcards', drawn: <FileIcon kind="flash" size={22} />, onClick: () => make('flash') },
  { label: 'Minigame', drawn: <FileIcon kind="minigame" size={22} />, onClick: () => make('minigame') },
  { label: 'Writing task', drawn: <FileIcon kind="write" size={22} />, onClick: () => make('write') },
  { label: 'Map', drawn: <FileIcon kind="map" size={22} />, onClick: () => make('map') },
  { label: 'Chart', drawn: <FileIcon kind="chart" size={22} />, onClick: () => make('chart') },
  { label: 'AI conversation', drawn: <FileIcon kind="talk" size={22} />, onClick: () => make('talk') },
  { label: 'Pronunciation practice', drawn: <FileIcon kind="say" size={22} />, onClick: () => make('say') },
  { label: 'Reading Journal', drawn: <FileIcon kind="pd" size={22} />, onClick: () => make('pd') },
];
