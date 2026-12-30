// The app has one window. What the website opens in a new tab opens here instead: a page of ours in its place, someone
// else's in the phone's browser, and pages to print or look at in a sheet over the page, with Close and Print.
import './windows.css';
import { placeOf } from './links';
import { Paper } from './plugins';

const PT = 72 / 25.4;
const SIZES: Record<string, [number, number]> = { a4: [210, 297], letter: [215.9, 279.4], a5: [148, 210] };
/** The paper a printed page asks for in its own @page rule: points across and down. A4 when it says nothing. */
export function paperOf(css: string): [number, number] {
  const said = /@page[^{]*\{[^}]*?\bsize:\s*([^;}]+)/i.exec(css)?.[1].trim().toLowerCase() ?? '';
  const mm = /([\d.]+)mm\s+([\d.]+)mm/.exec(said), named = Object.keys(SIZES).find((k) => said.includes(k));
  let [w, h] = mm ? [Number(mm[1]), Number(mm[2])] : SIZES[named ?? 'a4'];
  if (/landscape/.test(said) && w < h) [w, h] = [h, w];
  return [Math.round(w * PT), Math.round(h * PT)];
}

/** Prints a page as it stands: already laid out, so its scripts stay behind. */
export async function printPage(doc: Document) {
  const copy = doc.documentElement.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('script').forEach((s) => s.remove());
  const base = doc.createElement('base');
  base.href = location.origin + '/';
  copy.querySelector('head')?.prepend(base);
  const [width, height] = paperOf([...doc.querySelectorAll('style')].map((s) => s.textContent).join('\n'));
  await Paper.print({ html: '<!doctype html>' + copy.outerHTML, name: doc.title || 'ELT Suite', width, height });
}

/** A sheet over the page that our code uses as the window it asked for: it writes in it, prints it and closes it. */
export function openSheet(address = ''): Window {
  const sheet = document.createElement('div'), bar = document.createElement('div'), frame = document.createElement('iframe');
  sheet.className = 'app-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'Preview');
  bar.className = 'app-sheet-bar';
  const button = (words: string, does: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small-btn'; b.textContent = words; b.onclick = does; bar.append(b); };
  let open = true;
  const close = () => { open = false; sheet.remove(); };
  button('Close', close);
  button('Print', () => frame.contentWindow!.print());
  frame.title = 'Preview';
  sheet.append(bar, frame);
  document.body.append(sheet);
  if (address) frame.src = address;
  const inner = frame.contentWindow as Window & typeof globalThis;
  // document.open() and a new address both keep or remake what we put on the window, so it is put back each time.
  const fit = () => { try {
    inner.print = () => void printPage(inner.document).catch(() => {});
    inner.close = close;
  } catch { /* a page we may not look into */ } };
  fit();
  frame.addEventListener('load', fit);
  return new Proxy(inner, {
    get: (w, key) => {
      if (key === 'closed') return !open;
      if (key === 'close') return close;
      if (key === 'focus') return () => {};
      if (key === 'document') { fit(); return w.document; }
      const v = Reflect.get(w, key, w);
      return typeof v === 'function' && !/^[A-Z]/.test(String(key)) ? v.bind(w) : v;
    },
    set: (w, key, v) => Reflect.set(w, key, v, w),
  });
}

export function startWindows(go: (place: string) => void) {
  const outside = window.open.bind(window);
  window.print = () => void printPage(document).catch(() => {});
  window.open = (url, _name, features) => {
    const address = String(url ?? '');
    if (!address || address === 'about:blank') return features ? null : openSheet(); // a window that floats has no place here
    if (/^(blob|data):/i.test(address)) return openSheet(address);
    const place = placeOf(address);
    if (!place) return outside(address, '_blank');
    go(place);
    return null;
  };
  // Links to our own site, and our own pages that open in a new tab.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    if (!a || e.defaultPrevented || a.hasAttribute('download')) return;
    const place = placeOf(a.href), ownPage = a.href.startsWith(location.origin + '/');
    if (!place || (ownPage && a.target !== '_blank')) return;
    e.preventDefault();
    go(place);
  });
}
