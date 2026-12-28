import type { MenuItem } from '../components/ContextMenu';
import { FileIcon } from '../components/FileIcon';
import { KIND_ICON, SELF_PRACTICE } from './itemKind';
import { PHONE } from './useMedia';
import { MODES, MODE_LABEL, type LessonMode } from './lessonMode';
import type { DocKind, SharedDoc } from './sharedDocs';

// What + New can make, with each file’s own icon: the same rows in My Files, a shared folder and an organisation's folder.
// Recordings and videos are kept with their teacher's own files, so only My Files and Make on Home offer those (`own`). An
// organisation's folder also makes self-practice, ready to copy to a class. Home leaves out what an app that is off makes (`on`).
type Own = { recording: () => void; video: () => void; pdf?: () => void };
export const newFileRows = (make: (k: DocKind, mode?: LessonMode) => void, { selfPractice, own, on = () => true }: { selfPractice?: () => void; own?: Own; on?: (app: string) => boolean } = {}): MenuItem[] => {
  // On a phone what can be made there comes first, and the lessons last, under the line that says why not.
  const phone = window.matchMedia(PHONE).matches;
  const lessons: MenuItem[] = [
  ...(!on('lessons') ? [] : MODES).map((m): MenuItem => ({ label: MODE_LABEL[m], disabled: phone, drawn: <FileIcon kind="lesson" sub={m} size={22} />, onClick: () => make('lesson', m) })),
  ...(selfPractice ? [{ label: SELF_PRACTICE, icon: KIND_ICON.self, disabled: phone, onClick: selfPractice }] : []),
  ];
  if (phone && lessons.length) lessons[0] = { ...(lessons[0] as Exclude<MenuItem, 'sep'>), group: 'You need a computer or a tablet to write lessons.' };
  return tidy([
  ...(phone ? [] : [...lessons, 'sep' as const]),
  ...(on('collab') ? [{ label: 'Collab document', drawn: <FileIcon kind="doc" size={22} />, onClick: () => make('doc') }] : []),
  ...(!on('files') ? [] : [
  { label: 'Flashcards', drawn: <FileIcon kind="flash" size={22} />, onClick: () => make('flash') },
  { label: 'Minigame', drawn: <FileIcon kind="minigame" size={22} />, onClick: () => make('minigame') },
  { label: 'Writing task', drawn: <FileIcon kind="write" size={22} />, onClick: () => make('write') },
  { label: 'Map', drawn: <FileIcon kind="map" size={22} />, onClick: () => make('map') },
  { label: 'Chart', drawn: <FileIcon kind="chart" size={22} />, onClick: () => make('chart') },
  { label: 'AI conversation', drawn: <FileIcon kind="talk" size={22} />, onClick: () => make('talk') },
  { label: 'Pronunciation practice', drawn: <FileIcon kind="say" size={22} />, onClick: () => make('say') },
  { label: 'Reading Journal', drawn: <FileIcon kind="pd" size={22} />, onClick: () => make('pd') },
  ]),
  ...(!own ? [] : ['sep' as const,
    ...(on('media') ? [{ label: 'Recording', drawn: <FileIcon kind="audio" size={22} />, onClick: own.recording }, { label: 'Video', drawn: <FileIcon kind="video" size={22} />, onClick: own.video }] : []),
    ...(own.pdf && on('pdf') ? [{ label: 'PDF', drawn: <FileIcon kind="pdf" size={22} />, onClick: own.pdf }] : [])]),
  ...(phone ? ['sep' as const, ...lessons] : []),
  ]);
};
/** No line above the first row, below the last, or beside another. */
function tidy(rows: MenuItem[]) { return rows.filter((r, i) => r !== 'sep' || (i > 0 && i < rows.length - 1 && rows[i + 1] !== 'sep')); }

// Taking a copy of a file in the organisation's library: the same rows in its folder and wherever My Files suggests it.
export const libraryCopyRows = (d: SharedDoc, toMine: () => void, toClass?: () => void): MenuItem[] => [
  { label: 'Copy to My Files', icon: 'copyall', onClick: toMine },
  ...(d.kind === 'lesson' && toClass ? [{ label: 'Copy to a class…', icon: 'copyall', onClick: toClass }] : []),
];
