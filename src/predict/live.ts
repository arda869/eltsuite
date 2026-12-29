import type { Brain } from './brain';
import type { Ctx } from './engine';
import { predictOn, touchOnly } from './on';

// What every predicting field on the page shares, small enough to load with the editor. The predictor itself
// (engine.ts, its bank and the store) is another file, fetched when a teacher first goes to write.
export type { Ctx, Offer } from './engine';
/** Who is writing, and what about. null where nothing is predicted. */
export type Writer = { uid: string; ctx: Ctx; names?: string[] };
/** Another source, asked when this one has nothing sure to say. It answers with what comes next, or null; `signal` tells
 *  it the typing has gone on. Nothing gives one yet. */
export type Elsewhere = (before: string, writer: Writer, signal: AbortSignal) => Promise<string | null>;

let brain: Brain | null = null, who = '', coming = '';
if (typeof window !== 'undefined') window.addEventListener('elt-typing-cleared', () => { const uid = who; brain = null; who = coming = ''; if (uid) wake(uid); });
export const wanted = (uid: string) => !!uid && !touchOnly() && predictOn(uid);
/** Gets the predictor ready, out of the way of what is happening now. */
export function wake(uid: string) {
  if (!wanted(uid) || coming === uid) return;
  coming = uid;
  const go = () => void import('./brain').then((m) => m.brainOf(uid)).then((b) => { if (coming === uid) { brain = b; who = uid; } }).catch(() => { coming = ''; });
  if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 600 }); else setTimeout(go, 60);
}
export const brainFor = (uid: string) => (who === uid && wanted(uid) ? brain : null);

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
