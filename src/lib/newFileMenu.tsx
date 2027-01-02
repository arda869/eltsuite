import type { MenuItem } from '../components/ContextMenu';
import { FileIcon } from '../components/FileIcon';
import { SELF_PRACTICE } from './itemKind';
import { MODES, MODE_LABEL, type LessonMode } from './lessonMode';
import type { DocKind, SharedDoc } from './sharedDocs';
import { standsAlone } from '../tools/model';

// What + New can make, with each file’s own icon: the same rows in My Files, a shared folder and an organisation's folder.
// Recordings and videos are kept with their teacher's own files, so only My Files and Make on Home offer those (`own`). An
// organisation's folder also makes self-practice, ready to copy to a class. What an app that is off makes is left out everywhere (`on`).
type Own = { recording: () => void; video: () => void; pdf?: () => void; /** To the page where a game is chosen by its picture. */ minigame?: () => void };
export const newFileRows = (make: (k: DocKind, mode?: LessonMode) => void, { selfPractice, upload, own, on }: { selfPractice?: () => void; /** From the device, straight into this folder. */ upload?: () => void; own?: Own; on: (app: string) => boolean }): MenuItem[] => tidy([
  ...(upload ? [{ label: 'Upload files…', icon: 'upload', onClick: upload }, 'sep' as const] : []),
  ...(!on('lessons') ? [] : MODES).map((m): MenuItem => ({ label: MODE_LABEL[m], drawn: <FileIcon kind="lesson" sub={m} size={22} />, onClick: () => make('lesson', m) })),
  ...(selfPractice ? [{ label: SELF_PRACTICE, drawn: <FileIcon kind="lesson" sub="self" size={22} />, onClick: selfPractice }] : []),
  'sep',
  ...(on('collab') ? [{ label: 'Collab document', drawn: <FileIcon kind="doc" size={22} />, onClick: () => make('doc') }] : []),
  ...(on('surveys') ? [{ label: 'Survey', drawn: <FileIcon kind="survey" size={22} />, onClick: () => make('survey') }] : []),
  ...(!on('files') ? [] : [
  { label: 'Flashcards', drawn: <FileIcon kind="flash" size={22} />, onClick: () => make('flash') },
  ...(on('minigames') ? [{ label: 'Minigame', drawn: <FileIcon kind="minigame" size={22} />, onClick: own?.minigame ?? (() => make('minigame')) }] : []),
  { label: 'Writing task', drawn: <FileIcon kind="write" size={22} />, onClick: () => make('write') },
  { label: 'AI conversation', drawn: <FileIcon kind="talk" size={22} />, onClick: () => make('talk') },
  { label: 'Pronunciation practice', drawn: <FileIcon kind="say" size={22} />, onClick: () => make('say') },
  { label: 'Reading Journal', drawn: <FileIcon kind="pd" size={22} />, onClick: () => make('pd') },
  ]),
  ...(!own ? [] : ['sep' as const,
    ...(on('media') ? [{ label: 'Recording', drawn: <FileIcon kind="audio" size={22} />, onClick: own.recording }, { label: 'Video', drawn: <FileIcon kind="video" size={22} />, onClick: own.video }] : []),
    ...(own.pdf && on('pdf') ? [{ label: 'PDF', drawn: <FileIcon kind="pdf" size={22} />, onClick: own.pdf }] : [])]),
]);
/** No line above the first row, below the last, or beside another. */
function tidy(rows: MenuItem[]) { return rows.filter((r, i) => r !== 'sep' || (i > 0 && i < rows.length - 1 && rows[i + 1] !== 'sep')); }

/** What goes straight from the organisation's library to a class. A survey is added from the class, where its class and answers are chosen. */
export const schoolToClass = (d: SharedDoc) => d.kind === 'lesson' || d.kind === 'file' || (d.kind !== 'survey' && standsAlone(d.kind));

// Taking a copy of a file in the organisation's library: the same rows in its folder and wherever My Files suggests it.
export const libraryCopyRows = (d: SharedDoc, toMine: () => void, toClass?: () => void): MenuItem[] => [
  { label: 'Copy to My Files', icon: 'copyall', onClick: toMine },
  ...(toClass && schoolToClass(d) ? [{ label: 'Add to a class…', icon: 'classes', onClick: toClass }] : []),
];
