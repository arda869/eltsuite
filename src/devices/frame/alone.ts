import { isHere } from '../../lib/whichApp';
import type { Line } from '../line';

// Everything a page keeps or reaches outside itself, before any of ours loads: on a device it is kept in this page's own
// memory, or isn't there. device.html also tells the browser to refuse every connection but to our own files.

const mine = (name: string, value: unknown, on: object = window) => { try { Object.defineProperty(on, name, { value, configurable: true, writable: true }); } catch { /* not in this browser */ } };
function memory(start: Record<string, string> = {}): Storage {
  const kept = new Map(Object.entries(start));
  const s = {
    get length() { return kept.size; }, key: (n: number) => [...kept.keys()][n] ?? null, getItem: (k: string) => kept.get(String(k)) ?? null,
    setItem: (k: string, v: string) => void kept.set(String(k), String(v)), removeItem: (k: string) => void kept.delete(String(k)), clear: () => kept.clear(),
  };
  return new Proxy(s, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: (_t, k) => (typeof k === 'string' && kept.has(k) ? { value: kept.get(k), enumerable: true, configurable: true } : undefined), get: (t, k) => (k in t ? Reflect.get(t, k) as unknown : typeof k === 'string' ? kept.get(k) : undefined), set: (_t, k, v) => { kept.set(String(k), String(v)); return true; }, deleteProperty: (_t, k) => { kept.delete(String(k)); return true; } }) as unknown as Storage;
}

export function alone(line: Line, theme: string | null) {
  mine('localStorage', memory(theme ? { 'll.theme': theme } : {}));
  mine('sessionStorage', memory());
  mine('indexedDB', undefined);
  mine('BroadcastChannel', class { onmessage = null; postMessage() {} close() {} addEventListener() {} removeEventListener() {} });
  mine('Notification', undefined);
  mine('RTCPeerConnection', undefined);
  mine('webkitRTCPeerConnection', undefined);
  mine('open', () => null);
  const asks = async () => { throw new DOMException('Not on a device.', 'NotAllowedError'); };
  for (const [name, value] of Object.entries({ serviceWorker: undefined, sendBeacon: (): boolean => true, share: undefined, vibrate: (): boolean => false, mediaDevices: { getUserMedia: asks, getDisplayMedia: asks, enumerateDevices: async () => [], addEventListener() {}, removeEventListener() {} } })) mine(name, value, navigator);

  // Back and Forward belong to the teacher's own tab: a device keeps its own steps, and never adds one to the tab's.
  const put = history.replaceState.bind(history);
  const steps: { state: unknown; url: string }[] = [{ state: null, url: line.path }];
  let at = 0;
  const show = () => { put(steps[at].state, '', steps[at].url); line.say('at', location.pathname + location.search); };
  const go = (by = 0) => {
    const to = at + by;
    if (!by || to < 0 || to >= steps.length) return;
    window.setTimeout(() => { at = to; show(); window.dispatchEvent(new PopStateEvent('popstate', { state: steps[at].state })); });
  };
  const address = (url?: string | URL | null) => { const u = new URL(String(url ?? location.href), location.href); return isHere(u) ? u.pathname + u.search + u.hash : location.href; };
  mine('replaceState', (state: unknown, _t: string, url?: string | URL | null) => { steps[at] = { state, url: address(url) }; show(); }, history);
  mine('pushState', (state: unknown, _t: string, url?: string | URL | null) => { steps.splice(++at, steps.length, { state, url: address(url) }); show(); }, history);
  mine('go', go, history);
  mine('back', () => go(-1), history);
  mine('forward', () => go(1), history);
  put(null, '', line.path);

  // A link that would load a page: the desk opens it again as a device. Nothing opens in another tab.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || e.defaultPrevented || a.getAttribute('href')!.startsWith('#')) return;
    e.preventDefault();
    if (isHere(a) && !a.hasAttribute('download') && !a.href.startsWith('blob:')) { history.pushState(null, '', a.href); window.dispatchEvent(new PopStateEvent('popstate', { state: null })); }
  });
  mine('print', () => {});
  // The page is drawn smaller than it is: the edge of a part that stays in place would show a line of another colour.
  style('.frame-foot{outline:1px solid transparent}');
  if (line.touch) fingers();
}
const style = (css: string) => { const el = document.createElement('style'); el.textContent = css; document.head.append(el); };

/** A phone or a tablet, on a computer with a mouse: what the page asks about the pointer is answered as there, in its
 *  code and in its styles. Its size is the frame's own. */
function fingers() {
  const said = (q: string) => q.replace(/\(\s*(any-)?(pointer:\s*coarse|hover:\s*none)\s*\)/g, '(min-width: 0px)').replace(/\(\s*(any-)?(pointer:\s*(fine|none)|hover:\s*hover)\s*\)/g, '(max-width: 0px)');
  const ask = window.matchMedia.bind(window);
  mine('matchMedia', (q: string) => ask(said(q)));
  mine('maxTouchPoints', 5, navigator);
  const done = new WeakSet<CSSStyleSheet>();
  const rules = (list: CSSRuleList) => { for (const r of list) { if (r instanceof CSSMediaRule && said(r.media.mediaText) !== r.media.mediaText) r.media.mediaText = said(r.media.mediaText); if ('cssRules' in r) rules(r.cssRules as CSSRuleList); } };
  const look = () => { for (const s of document.styleSheets) if (!done.has(s)) { try { rules(s.cssRules); done.add(s); } catch { /* not ours, or on its way */ } } };
  new MutationObserver((all) => { look(); for (const m of all) for (const n of m.addedNodes) if (n instanceof HTMLLinkElement) n.addEventListener('load', look); }).observe(document.head, { childList: true });
  style('*{scrollbar-width:none!important}');
}
