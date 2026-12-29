import type { Brain } from './brain';
import type { Ctx, Offer } from './engine';
import { predictOn, touchOnly, typingOf } from './on';

// What every predicting field on the page shares, small enough to load with the editor. The predictor itself
// (engine.ts, its bank and the store) is another file, fetched when a teacher first goes to write.
export type { Ctx, Offer } from './engine';
/** Who is writing, and what about. null where nothing is predicted. */
export type Writer = { uid: string; ctx: Ctx; names?: string[]; /** For AI suggestions only: what the lesson is about, and names that must not be sent. */ about?: { topic?: string; names?: (string | undefined)[] } };
/** Another source, asked when this one has nothing sure to say. It answers with what comes next, or null; `signal` tells
 *  it the typing has gone on. It is AI, for a teacher who has turned that on (ai.ts). */
export type Elsewhere = (before: string, writer: Writer, signal: AbortSignal) => Promise<string | null>;

let brain: Brain | null = null, who = '', coming = '', ai: typeof import('./ai') | null = null, source: Elsewhere | null = null;
if (typeof window !== 'undefined') window.addEventListener('elt-typing-cleared', () => { const uid = who; brain = null; source = null; who = coming = ''; if (uid) wake(uid); });
export const wanted = (uid: string) => !!uid && !touchOnly() && predictOn(uid);
/** Gets the predictor ready, out of the way of what is happening now. */
export function wake(uid: string) {
  if (!wanted(uid) || coming === uid) return;
  coming = uid;
  const go = () => void import('./brain').then((m) => m.brainOf(uid)).then((b) => { if (coming === uid) { brain = b; who = uid; readOld(uid, b); } }).catch(() => { coming = ''; });
  if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 600 }); else setTimeout(go, 60);
}
/** Their own recent lessons and documents, once a week, well after the page has opened (own.ts). */
function readOld(uid: string, b: Brain) {
  const mine = () => brain === b && wanted(uid);
  window.setTimeout(() => { if (mine()) void import('./own').then((m) => m.readOwn(uid, b, mine)).catch(() => {}); }, 4000);
}
export const brainFor = (uid: string) => (who === uid && wanted(uid) ? brain : null);

/** Where to ask when the browser's own predictor has nothing sure to say: null unless this teacher has turned AI suggestions on. */
export function elsewhereFor(uid: string): Elsewhere | null {
  if (typingOf(uid).ai !== true) { source = null; return null; }
  if (!source && brain && who === uid) {
    const b = brain; source = async () => null;
    void import('./ai').then((m) => { ai = m; m.listen(); source = m.askAi(b); }).catch(() => { source = null; });
  }
  return source;
}
/** What became of a suggestion: one of the predictor's own teaches it how sure to be, one from AI how often to ask. */
export function became(b: Brain, o: Offer, how: 'took' | 'typed' | 'not' | 'escape') {
  if (!o.key) { ai?.became(how === 'took' || how === 'typed'); return; }
  if (how === 'took') b.p.took(o); else if (how === 'typed') b.p.cameTrue(o); else b.p.turnedDown(o, how === 'escape');
  b.touched();
}

// ------------------------------------------------------------------ said aloud
let voice: HTMLElement | null = null, saying = 0, told = '';
/** One suggestion is read out once, politely, when the typing rests: from the start of the word being typed. */
export function announce(live: { before: string; text: string } | null) {
  window.clearTimeout(saying);
  if (!live) { told = ''; if (voice?.textContent) voice.textContent = ''; return; }
  const all = live.before + live.text, text = /\S*$/.exec(live.before)![0] + live.text;
  if (all === told) return;
  saying = window.setTimeout(() => {
    if (!voice?.isConnected) { voice = document.createElement('div'); voice.className = 'sr-only'; voice.setAttribute('role', 'status'); voice.dataset.typing = ''; document.body.append(voice); }
    told = all;
    voice.textContent = `Suggestion: ${text.trim().replace(/\.$/, '')}. Press Tab to use it.`;
  }, 700);
}
/** The small Tab key is there while it is new. */
export const showsKey = (b: Brain) => b.p.hints < 6;
export function usedKey(b: Brain) { if (b.p.hints < 99) b.p.hints++; b.touched(); }
