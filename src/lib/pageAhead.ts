import { isHere } from './whichApp';
import { fetchFilePage, fetchPageAt } from './fetchAhead';
import { firstReads, readAhead, type Reader } from './dataAhead';
import { looksOf } from './looks';

// A page got ready while the pointer rests on its link, or as a finger touches it: its code and what it reads first, so it
// is there sooner when it is opened. A pointer: only a class, a lesson or a file. A finger: every page of the app. Nothing is written and nothing counts as opened or
// seen. Two links at most in a while, and not on a connection that saves data.

const REST = 120, AT_ONCE = 2, WHILE = 1500;
const recent: { to: string; at: number }[] = [];
/** Whether this link is got ready now. */
export function getsReady(to: string, now: number, asked: { to: string; at: number }[] = recent) {
  while (asked.length && now - asked[0].at > 20_000) asked.shift();
  if (asked.some((x) => x.to === to) || asked.filter((x) => now - x.at < WHILE).length >= AT_ONCE) return false;
  asked.push({ to, at: now });
  return true;
}
const savesData = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

function getReady(link: HTMLAnchorElement, who: Reader, finger = false) {
  if (!isHere(link) || link.target === '_blank' || link.pathname === location.pathname || savesData()) return;
  if (!finger && !/^\/(class|learn|doc)\//.test(link.pathname)) return;
  if (!firstReads(link.pathname, who).length || !getsReady(link.pathname, performance.now())) return;
  const file = /^\/doc\/([^/]+)/.exec(link.pathname)?.[1];
  if (file) fetchFilePage(looksOf.get(file)?.kind); else fetchPageAt(link.pathname, who.teacher);
  readAhead(link.pathname, link.search, who);
}

/** Watches the page's links for this person; returns what stops it. */
export function watchLinks(who: Reader) {
  let timer = 0;
  const linkOf = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null);
  const over = (e: PointerEvent) => {
    window.clearTimeout(timer);
    const link = e.pointerType === 'mouse' ? linkOf(e) : null;
    if (link) timer = window.setTimeout(() => getReady(link, who), REST);
  };
  const down = (e: PointerEvent) => { const link = linkOf(e); if (link) getReady(link, who, e.pointerType === 'touch'); };
  document.addEventListener('pointerover', over, { passive: true });
  document.addEventListener('pointerdown', down, { passive: true });
  return () => { window.clearTimeout(timer); document.removeEventListener('pointerover', over); document.removeEventListener('pointerdown', down); };
}
