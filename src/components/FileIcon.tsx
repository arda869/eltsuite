import '../icons.css';
import { FILE_LOOK, FOLD, iconMarkup, PAGE, tabIcon } from './suiteIcons';

// One look for every kind of thing you keep: a pale page with a folded corner and its shape, in the colour
// of the app that makes it. Folders are folders. Used in My Files, in shares and in messages.

export type FileKind = 'game' | 'minigame' | 'survey' | 'map' | 'chart' | 'talk' | 'write' | 'say' | 'lesson' | 'task' | 'doc' | 'slides' | 'flash' | 'pd' | 'pdf' | 'storyboard' | 'file' | 'image' | 'audio' | 'video' | 'link' | 'media';

const lookOf = (kind: FileKind, sub?: string) => (kind === 'lesson' && sub && FILE_LOOK[sub]) || FILE_LOOK[kind] || FILE_LOOK.file;
// `sub` is a lesson's type, or the ending of a file of any other kind (DOCX), which is written on its page
// where there is room: nothing else says what it is.
export function FileIcon({ kind, size = 40, sub }: { kind: FileKind; size?: number; sub?: string }) {
  const { icon, colour } = lookOf(kind, sub);
  const ending = kind === 'file' && sub && size >= 40 ? sub.toUpperCase().slice(0, 5) : '';
  const shape = ending ? 'translate(9.7 14) scale(.45)' : size <= 24 ? 'translate(4.5 13) scale(.67)' : 'translate(7 15.5) scale(.565)';
  return (
    <span className={'file-ic fk-' + kind + (sub && kind === 'lesson' ? ' ls-' + sub : '')} style={{ width: size, height: size * 1.2, ['--app' as string]: colour }} data-icon={icon} aria-hidden="true">
      <svg className="si" viewBox="0 0 40 48" width={size} height={size * 1.2} dangerouslySetInnerHTML={{ __html: `<path class="si-page" d="${PAGE}"/><path class="si-fold" d="${FOLD}"/><g transform="${shape}">${iconMarkup(icon)}</g>` }} />
      {ending && <span className="file-ic-l" style={{ fontSize: Math.max(8, size * 0.17) }}>{ending}</span>}
    </span>
  );
}

// A folder kept in step with your classes shows a padlock and a sync sign: it is changed there.
export function FolderIcon({ size = 40, open, locked }: { size?: number; open?: boolean; locked?: boolean }) {
  return (
    <span className={'folder-ic' + (open ? ' open' : '') + (locked ? ' locked' : '')} aria-hidden="true">
      <svg viewBox="0 0 48 40" width={size * 1.2} height={size}>
        <path className="fb" d="M3 7.5A3.5 3.5 0 0 1 6.5 4h11l4 4.5h20A3.5 3.5 0 0 1 45 12v22.5a3.5 3.5 0 0 1-3.5 3.5h-35A3.5 3.5 0 0 1 3 34.5z" />
        <path className="ft" d="M3 14.5A3.5 3.5 0 0 1 6.5 11h35a3.5 3.5 0 0 1 3.5 3.5v20a3.5 3.5 0 0 1-3.5 3.5h-35A3.5 3.5 0 0 1 3 34.5z" />
        {locked && size >= 24 && (
          // A class folder: a small badge with the class book, as the folder follows the class.
          <g className="fl">
            <circle cx="36" cy="30" r="8.5" />
            <path d="M31.8 26.6h3.1c.6 0 1.1.5 1.1 1.1v6.1c0-.6-.5-1.1-1.1-1.1h-3.1zM40.2 26.6h-3.1c-.6 0-1.1.5-1.1 1.1v6.1c0-.6.5-1.1 1.1-1.1h3.1z" fill="none" strokeWidth="1.4" strokeLinejoin="round" />
          </g>
        )}
      </svg>
      {locked && <span className="folder-lock">{size < 24 ? <svg width="9" height="9" viewBox="0 0 12 12"><rect x="2.5" y="5.5" width="7" height="5" rx="1.2" fill="currentColor" /><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg> : null}</span>}
    </span>
  );
}

// A kind's own colour, the same as its icon's: for small previews of a file (My Files' Home).
export const kindColour = (kind: FileKind) => lookOf(kind).colour;
// The tab's icon, drawn like the file's icon in My Files.
export function setFileFavicon(kind: FileKind) {
  const { icon, colour } = lookOf(kind);
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.append(link);
  }
  link.type = 'image/svg+xml';
  link.href = 'data:image/svg+xml,' + encodeURIComponent(tabIcon(icon, colour, true));
}
