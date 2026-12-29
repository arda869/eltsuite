import { fitNext, mayBeSent, topicFor } from '../../functions/ai/typing-core.js';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { currentOrg } from '../lib/admin';
import { app, auth } from '../lib/firebase';
import { rest } from './cut';
import type { Brain } from './brain';
import { peopleOf } from './own';
import type { Elsewhere, Writer } from './live';

// AI suggestions, for a teacher who has turned them on (Settings → Writing lessons). Asked only when the predictor in the
// browser has nothing sure to say and the typing rests after a word. What is sent is cut first, here and again on the
// server (functions/ai/typing-core.js). What it answers is kept while the page is open, so no place is asked about twice.
// Loaded only for those teachers.
const PAUSE = 350, KEPT = 200, QUIET = 60 * 60000;
type Ask = { text: string; kind: string; level?: string; topic?: string };
const answers = new Map<string, string | null>();
let busy: Promise<void> | null = null, quietUntil = 0, unused = 0;
const call = httpsCallable<Ask, { next: string | null }>(getFunctions(app, 'us-central1'), 'typingSuggestion', { timeout: 8000 });

/** An answer had before that still fits here, typed along with or not. undefined: not asked yet. */
function had(place: string, before: string): string | null | undefined {
  const key = place + before;
  if (answers.has(key)) return answers.get(key);
  let n = 0;
  for (const [k, text] of [...answers].reverse()) {
    if (++n > 12) break;
    if (!text || !k.startsWith(place)) continue;
    const left = rest(text, k.slice(place.length), before);
    if (left) return left;
  }
  return undefined;
}
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((go) => { const t = window.setTimeout(go, ms); signal.addEventListener('abort', () => { window.clearTimeout(t); go(); }, { once: true }); });

/** Turned on again, or the page's first: it asks from now on. */
export const listen = () => { quietUntil = 0; unused = 0; };
/** What became of one: a teacher who passes them by is asked less eagerly. */
export const became = (used: boolean) => { unused = used ? 0 : unused + 1; };

export const askAi = (brain: Brain): Elsewhere => async (before, w: Writer, signal) => {
  if (!/\S\s$/.test(before) || !['instruction', 'text', 'doc'].includes(w.ctx.kind) || Date.now() < quietUntil) return null;
  const place = w.ctx.kind + '\n', known = had(place, before);
  if (known !== undefined) return known;
  await wait(PAUSE + Math.min(unused, 8) * 150, signal);
  if (signal.aborted) return null;
  // One at a time: the last one may still be on its way, and may fit here.
  while (busy) await busy;
  if (signal.aborted) return null;
  const late = had(place, before);
  if (late !== undefined) return late;
  // Nothing is sent before the names in their classes are known.
  const people = await peopleOf(w.uid, true).catch(() => null);
  if (!people) { quietUntil = Date.now() + 30000; return null; }
  if (signal.aborted) return null;
  const all = `${w.ctx.prev ? w.ctx.prev.trim().replace(/([^.?!:])$/, '$1.') + ' ' : ''}${before}`, org = currentOrg();
  // Their own name, the learners in all their classes, their colleagues, this class, their organisation and everybody in it, and any capital word that isn't one we know.
  const names = [auth.currentUser?.displayName, org?.name, ...Object.values(org?.teachers ?? {}).map((t) => t.name), ...people, ...(w.names ?? []), ...(w.about?.names ?? []), ...brain.p.strangers(all)].filter((x): x is string => !!x);
  const text = mayBeSent(all, names);
  // The words so far have to be from this line.
  if (!text || !mayBeSent(before, names)) { keep(place + before, null); return null; }
  let next: string | null = null;
  busy = call({ text, kind: w.ctx.kind, ...(w.ctx.level ? { level: w.ctx.level } : {}), ...(w.about?.topic ? { topic: topicFor(w.about.topic, [...names, ...brain.p.strangers(w.about.topic)]) } : {}) })
    .then(({ data }) => { next = data.next ? fitNext(data.next, text) : null; keep(place + before, next); })
    // The week's AI is used up, it is off, or there is no connection: nothing is said at the cursor, and it isn't asked for a while.
    .catch((e: { code?: string }) => { quietUntil = Date.now() + (/resource-exhausted|permission-denied|failed-precondition|unauthenticated/.test(e?.code ?? '') ? QUIET : 30000); })
    .finally(() => { busy = null; });
  await busy;
  return next;
};
function keep(key: string, next: string | null) {
  answers.set(key, next);
  if (answers.size > KEPT) answers.delete(answers.keys().next().value!);
}
