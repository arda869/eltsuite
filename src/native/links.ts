// Which addresses the app opens itself: its own, and the website's. Everything else is for the phone's browser.
import { LEARN, MAIN } from '../lib/site';

const OURS = [MAIN, LEARN, 'https://www.eltsuite.com'];
/** The place in the app an address leads to, or '' when it isn't one of ours. */
export function placeOf(address: string, here = location.origin): string {
  try {
    const u = new URL(address, here + '/');
    if (u.origin !== here && u.protocol + '//' + u.host !== here && !OURS.includes(u.origin)) return '';
    if (u.origin === LEARN && u.pathname === '/') return '/join' + u.search; // the learners' start
    return u.pathname + u.search + u.hash;
  } catch { return ''; }
}
