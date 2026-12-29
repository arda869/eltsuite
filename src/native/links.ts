// Which addresses the app opens itself: its own, its side of the website, and the pages both sides share. The other side's
// go to the phone, which opens the other app, or the website if that app isn't there. Everything else is for the browser.
import { onLearnSite, isLearnerPath, isSharedPath, LEARN, MAIN } from '../lib/site';

const OURS = [MAIN, LEARN, 'https://www.eltsuite.com'];
/** The place in the app an address leads to, or '' when it isn't one of ours. */
export function placeOf(address: string, here = location.origin): string {
  try {
    const u = new URL(address, here + '/');
    if (u.origin !== here && u.protocol + '//' + u.host !== here && !OURS.includes(u.origin)) return '';
    if (OURS.includes(u.origin)) {
      const theirs = isLearnerPath(u.pathname) || (u.origin === LEARN && !isSharedPath(u.pathname));
      if (onLearnSite() ? !theirs && !isSharedPath(u.pathname) : theirs) return '';
    }
    return u.pathname + u.search + u.hash;
  } catch { return ''; }
}
