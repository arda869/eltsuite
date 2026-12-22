import { useSyncExternalStore } from 'react';
import type { ArchiveItem } from './archive';
import type { HandIn } from './classFiles';
import type { SharedDoc } from './sharedDocs';
import { extOf } from './fileStore';
import { newTab, type Click } from './openFile';

// Pictures in My Files open over the page, one way everywhere: My Files (its start page, folders, the
// list and the timeline), Shared with me, the organisation’s library, Home and Search. openPictures says
// which pictures and which one first; FilePictureViewer, mounted once in main.tsx, shows them.

export type PictureFile = {
  key: string;
  name: string;
  /** Its address, once it has been fetched. One made for this showing (blob:) is let go when the viewer closes. */
  load: () => Promise<string>;
  own?: boolean;
  download: () => Promise<void>;
  /** A file that can be shared: the same Share window as on every file. */
  doc?: SharedDoc;
};

/** An uploaded file that is a picture this browser can show. */
export const isImageFile = (d: Pick<SharedDoc, 'kind' | 'file'>) => d.kind === 'file' && (/^image\/(png|jpeg|webp|gif|svg\+xml|avif)$/.test(d.file?.type ?? '') || /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(d.file?.name ?? ''));

const save = (url: string, name: string) => {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
};

export const pictureOfDoc = (d: SharedDoc): PictureFile => ({
  key: 'd:' + d.id, name: d.title || 'Picture', doc: d, own: true,
  load: async () => URL.createObjectURL(await (await import('./fileStore')).loadAnyFile(d.id, d.file)),
  download: async () => {
    const x = extOf(d.file?.name ?? '');
    const name = !x || d.title.toLowerCase().endsWith('.' + x) ? d.title : `${d.title}.${x}`;
    await (await import('./fileStore')).downloadAnyFile(d.id, d.file ? { ...d.file, name } : undefined, name);
  },
});
export const pictureOfItem = (i: ArchiveItem): PictureFile => ({
  key: i.id, name: i.name || 'Picture',
  load: async () => i.link || (i.home ? await (await import('./media')).audioUrl(i.home.classId, i.home.mediaId) : ''),
  download: async () => (await import('./archive')).downloadItem(i),
});
export const pictureOfHandIn = (h: HandIn): PictureFile => {
  const url = async () => (await import('./uploads')).fileUrl(h.classId, h);
  return { key: `h:${h.classId}/${h.id}`, name: h.name, load: url, download: async () => save(await url(), h.name) };
};

type Showing = { list: PictureFile[]; at: number };
let showing: Showing | null = null;
const listeners = new Set<() => void>();
const set = (next: Showing | null) => { showing = next; listeners.forEach((f) => f()); };
export function openPictures(list: PictureFile[], key: string) {
  const at = list.findIndex((p) => p.key === key);
  if (at >= 0) set({ list, at });
}
export const closePictures = () => set(null);
export const useOpenPictures = () => useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => showing, () => null);

/** A click on a file: a picture opens over the page, with the other pictures in the same list either side,
    and this says so. Any other file, or a click that asks for a new tab, is left to open as it always does. */
export function openDocPicture(d: SharedDoc, among: SharedDoc[], e?: Click) {
  if (!isImageFile(d) || newTab(e)) return false;
  openPictures(among.filter(isImageFile).map(pictureOfDoc), 'd:' + d.id);
  return true;
}
