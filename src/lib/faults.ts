// When something breaks for a teacher or a learner, our own server hears of it (functions/errors), and super admins see it in
// Super Admin → Errors. What goes is where it was, what kind of mistake and the error's own words, cleaned here first
// (clean.js), so nobody's name or work leaves the page. No other company's service has a part in it.
import { inApp } from './whichApp';
import { BUILD_ID } from './build';
import { cleanWords, isFault, linesOf, placeAt, type FaultKind } from '../../functions/errors/clean.js';

const MOST = 12; // from one page, until it is opened again
const told = new Map<string, number>();
let sent = 0;

/** Tests, and the app on our own computers, tell nobody unless they ask to. */
const listening = () => import.meta.env.PROD || (window as { __tellFaults?: boolean }).__tellFaults === true;

export function browserOf(ua: string, touch = 0) {
  const [name, v] = /Edg(?:A|iOS)?\/(\d+)/.test(ua) ? ['Edge', RegExp.$1] : /(?:Firefox|FxiOS)\/(\d+)/.test(ua) ? ['Firefox', RegExp.$1] : /(?:Chrome|CriOS)\/(\d+)/.test(ua) ? ['Chrome', RegExp.$1]
    : /Version\/(\d+).*Safari/.test(ua) ? ['Safari', RegExp.$1] : inApp() ? ['Our app', ''] : ['Another browser', ''];
  const on = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'another device';
  return `${name}${v ? ` ${v.slice(0, 3)}` : ''} on ${on}`;
}
async function send(kind: FaultKind, name: string, words: string, lines: string[]) {
  if (!listening() || navigator.onLine === false) return;
  const place = placeAt(window.location.pathname), key = [kind, name, words, lines[0] ?? place].join('|'), times = told.get(key) ?? 0;
  if (sent >= MOST || times >= 3) return;
  sent += 1; told.set(key, times + 1);
  try {
    const [{ getFunctions, httpsCallable }, { app, auth }, { isLearnerEmail }] = await Promise.all([import('firebase/functions'), import('./firebase'), import('./learners')]);
    const user = auth.currentUser, who = !user ? 'visitor' : user.isAnonymous || isLearnerEmail(user.email) ? 'learner' : 'teacher';
    await httpsCallable(getFunctions(app, 'us-central1'), 'reportError', { timeout: 15_000 })({ kind, name, words, lines, place, who, browser: browserOf(navigator.userAgent, navigator.maxTouchPoints), build: Number(BUILD_ID) || 0 });
  } catch { /* the page is in trouble already: this never adds to it */ }
}
/** Something caught that the person sees as a page, or a part of one, that has gone. */
export function tellFault(kind: 'screen' | 'part' | 'code', e: unknown) {
  try {
    const err = e as { name?: string; message?: string; code?: string; stack?: string } | null, name = String(err?.code || err?.name || 'Error'), message = String(err?.message ?? e ?? '');
    if (!isFault(name, message, String(err?.code ?? '')) && kind === 'code') return;
    const lines = linesOf(err?.stack);
    // Nothing of ours in it: an add-on in the browser.
    if (kind === 'code' && !lines.length && !err?.code) return;
    void send(kind, name, cleanWords(message), lines);
  } catch { /* as above */ }
}
/** We told somebody that something didn't work: our own words, up to the first full stop. */
export function tellSaid(text: string) {
  if (/^We couldn’t |^Something went wrong/.test(text)) void send('told', '', cleanWords(text.split(/[.:]\s|\.$/)[0]), []);
}

let on = false;
/** From the first moment, before the app is drawn (main.tsx). */
export function watchFaults() {
  if (on) return;
  on = true;
  window.addEventListener('error', (e) => { if (e.error) tellFault('code', e.error); });
  window.addEventListener('unhandledrejection', (e) => tellFault('code', e.reason));
  // Our server answers 500 when one of its jobs broke, and 504 when it took too long. The job's name is the last part of its address.
  const plain = window.fetch;
  window.fetch = async (...a: Parameters<typeof fetch>) => {
    const answer = await plain.apply(window, a);
    if (answer.status === 500 || answer.status === 504) {
      const job = /^https:\/\/us-central1-[\w-]+\.cloudfunctions\.net\/(\w{1,60})$/.exec(answer.url || (typeof a[0] === 'string' ? a[0] : ''))?.[1];
      if (job && job !== 'reportError') void send('server', job, answer.status === 504 ? 'It took too long' : 'It stopped with an error', []);
    }
    return answer;
  };
}
