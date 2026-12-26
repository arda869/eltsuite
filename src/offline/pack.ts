import { isActivityPicture, resolveActivityPicture } from '../communicative/privatePictures';
import { audioUrl } from '../lib/media';
import { ASSET } from './package';

// What making any downloaded file needs, a lesson (export.ts) or a game on its own (gameExport.ts): fetching things and
// putting them in the file, its letters, its player, and saving it.

const MOST = 200 * 1024 * 1024;
const DATA = /^data:(image|audio|video)\//;

/** Stops the download, with words for the teacher. Anything else that goes wrong only leaves one thing out. */
export class CantDownload extends Error {}

export const dataUrl = (blob: Blob) => new Promise<string>((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result));
  r.onerror = () => fail(r.error);
  r.readAsDataURL(blob);
});
export const fetched = async (url: string) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw Error('It could not be fetched.');
  return r.blob();
};

/** The pictures and recordings of one file. tooBig: what the teacher reads when there are more than 200 MB of them. */
export function holder(tooBig: string) {
  const assets: [string, string][] = [], kept = new Map<string, Promise<string>>();
  let size = 0;
  /** Puts a picture or recording in the file, once, and gives the name the lesson uses for it. */
  const keep = (data: string) => { const name = String(assets.length + 1); assets.push([name, data]); return ASSET + name; };
  function embed(url: string, space: string): Promise<string> {
    const key = space + '|' + url;
    if (!kept.has(key)) kept.set(key, (async () => {
      const data = url.startsWith('data:') ? url : await (async () => {
        const blob = await fetched(isActivityPicture(url) ? await resolveActivityPicture(space, url) : url.startsWith('media:') ? await audioUrl(space, url.slice(6)) : url);
        size += blob.size;
        if (size > MOST) throw new CantDownload(tooBig);
        return dataUrl(blob);
      })();
      if (!DATA.test(data)) throw Error('Not a picture or a recording.');
      return keep(data);
    })());
    return kept.get(key)!;
  }
  return { assets, embed };
}

/** A part of a player made by scripts/build-offline.mjs. */
export async function part(file: string): Promise<string> {
  const text = await fetch('/offline-player/' + file).then((r) => (r.ok ? r.text() : ''), () => '');
  // A build without the player answers with the app’s own page.
  if (!text || text.trimStart().startsWith('<!')) throw new CantDownload('We couldn’t make the file just now. Refresh the page, then try again.');
  return text;
}

export const FACE = /@font-face\s*\{[^}]*\}/g;
export const face = (family: string, url: string, more = '') => `@font-face{font-family:${family};src:url('${url}');font-display:block;${more}}`;
/** Letters with their files in them: a downloaded file can’t ask the website for them. */
export const inside = async (faces: string[]) => (await Promise.all(faces.map(async (f) => {
  const url = /url\('([^']+)'\)/.exec(f)?.[1];
  if (!url) return '';
  return fetched(url).then(dataUrl).then((d) => f.replace(url, d), () => '');
}))).join('');

export const fileNameOf = (title: string, usual: string) => (title.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 100) || usual) + '.html';
export function saveOfflineFile(file: { name: string; html: string }) {
  const url = URL.createObjectURL(new Blob([file.html], { type: 'text/html;charset=utf-8' })), a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
