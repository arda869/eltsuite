// A web view can't download. In the app every “Download” writes the file for a moment and opens the phone's share window:
// Save to Files, AirDrop, Mail and the rest. Our download code is unchanged: this answers the links it presses.
import { showToast } from '../components/Window';
import { Files, Share } from './plugins';

const PART = 3 * 1024 * 1024; // a multiple of 3, so the parts of base64 join up
const FOLDER = 'shared';
const base64 = (b: Blob) => new Promise<string>((yes, no) => {
  const r = new FileReader();
  r.onload = () => yes(String(r.result).replace(/^[^,]*,/, ''));
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});
/** A name a file can have, on its own (never a way to another folder). */
export const fileName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').trim().slice(0, 120) || 'ELT Suite file';

export async function shareFile(blob: Blob, name: string) {
  const path = `${FOLDER}/${fileName(name)}`;
  await Files.rmdir({ path: FOLDER, directory: 'CACHE', recursive: true }).catch(() => {}); // the one before
  const { uri } = await Files.writeFile({ path, data: await base64(blob.slice(0, PART)), directory: 'CACHE', recursive: true });
  for (let at = PART; at < blob.size; at += PART) await Files.appendFile({ path, data: await base64(blob.slice(at, at + PART)), directory: 'CACHE' });
  await Share.share({ files: [uri] }).catch((e) => { if (!/cancel/i.test(String((e as Error)?.message))) throw e; });
}

// The phone's share window for a link. Closing it is an answer, as it is in a browser.
type Sends = { title?: string; text?: string; url?: string };
const shareLink = async ({ title, text, url }: Sends) => {
  try { await Share.share({ ...(title ? { title } : {}), ...(text ? { text } : {}), ...(url ? { url } : {}) }); }
  catch (e) { throw /cancel/i.test(String((e as Error)?.message)) ? new DOMException('Closed', 'AbortError') : e; }
};

export function startSaving() {
  Object.defineProperty(navigator, 'share', { value: shareLink, configurable: true });
  // Our code often lets go of an address as soon as it has pressed the link: the file is kept here a little longer.
  const kept = new Map<string, Blob>(), make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (b: Blob | MediaSource) => { const u = make(b); if (b instanceof Blob) kept.set(u, b); return u; };
  URL.revokeObjectURL = (u: string) => { drop(u); setTimeout(() => kept.delete(u), 5000); };
  const save = async (a: HTMLAnchorElement) => {
    try { await shareFile(kept.get(a.href) ?? (await (await fetch(a.href)).blob()), a.download || decodeURIComponent(a.pathname.split('/').pop() ?? '')); }
    catch { showToast('We couldn’t save that file just now. Try again.'); }
  };
  const press = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    // One in the page is heard below, as a finger's press is.
    if (this.hasAttribute('download') && !this.isConnected) void save(this);
    else press.call(this);
  };
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[download]');
    if (!a || e.defaultPrevented) return;
    e.preventDefault();
    void save(a);
  });
}
