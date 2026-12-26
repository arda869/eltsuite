import { inWords, ownEmoji } from '../../functions/emoji/teaching.js';

// What is copied from ELT Suite. Our own emoji are nothing in another program, so a copy has their words; in the HTML
// each keeps a mark, and a paste into our editors gives the emoji back.
const ANY = /[\uee10-\ueeff]/;
export const ownOut = (html: string) => (ANY.test(html)
  ? inWords(html.replace(/<[^>]*>|[\uee10-\ueeff]/g, (t) => (ownEmoji(t) ? `<span data-own-emoji="${ownEmoji(t)!.code}">${inWords(t)}</span>` : t))) : html);
export const ownIn = (html: string) => html.replace(/<span\b[^>]*\bdata-own-emoji="(ee[1-9a-f][\da-f])"[^>]*>[^<]*<\/span>/g, (all, code: string) => { const c = String.fromCharCode(parseInt(code, 16)); return ownEmoji(c) ? c : all; });

const text = (d: DataTransfer, type: string, now: string) => { if (now) d.setData(type, now); };
function onCopy(e: ClipboardEvent) {
  const d = e.clipboardData;
  if (!d) return;
  if (e.defaultPrevented) { // an editor or a page has written the copy
    const plain = d.getData('text/plain'), html = d.getData('text/html');
    if (ANY.test(plain)) text(d, 'text/plain', inWords(plain));
    if (ANY.test(html)) text(d, 'text/html', ownOut(html));
    return;
  }
  const s = (e.target as Node | null)?.ownerDocument?.getSelection?.() ?? document.getSelection(), words = s?.toString() ?? '';
  if (e.type !== 'copy' || !s?.rangeCount || !ANY.test(words) || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
  const part = document.createElement('div');
  part.append(s.getRangeAt(0).cloneContents());
  part.querySelectorAll('e-moji, e-text').forEach((x) => x.replaceWith(...x.childNodes));
  d.setData('text/plain', inWords(words));
  d.setData('text/html', ownOut(part.innerHTML));
  e.preventDefault();
}
// A tab's name and the name of a file to download are written by the browser itself: they have the words.
function named(of: object, prop: string) {
  const d = Object.getOwnPropertyDescriptor(of, prop);
  if (d?.set && d.configurable) Object.defineProperty(of, prop, { ...d, set(v) { d.set!.call(this, inWords(v)); } });
}
/** Once for the page (fields.ts): every copy, by key, menu or button. */
export function startCopy() {
  window.addEventListener('copy', onCopy);
  window.addEventListener('cut', onCopy);
  named(Document.prototype, 'title');
  named(HTMLAnchorElement.prototype, 'download');
  const c = navigator.clipboard as Clipboard | undefined;
  if (c?.writeText) { const write = c.writeText.bind(c); try { c.writeText = (t: string) => write(inWords(t)); } catch { /* a browser that keeps it as it is */ } }
}
