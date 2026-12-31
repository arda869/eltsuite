import { useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { JSONContent } from '@tiptap/react';
import { app } from './firebase';
import { useAiAnswer } from './aiYes';
import { kindsIn } from './chooseInteraction';
import { splitKey } from './questions';
import { untouchedTitle } from './taskName';
import { suggestionInput, type NearTask, type Suggestion } from '../../functions/ai/suggest-core.js';

// What an empty task could be, asked for once when it is opened and kept until the tasks around it change
// (functions/ai/suggest.js). Going away and coming back asks nothing. When there is no answer, or it takes too long, the
// cards don't come, and the usual ways to start are there all the time.

type Near = { title: string; instructions: string; content: JSONContent | null | undefined };
const text = (n: JSONContent): string => n.type === 'text' ? n.text ?? '' : n.type === 'gap' ? ' ___ ' : [...(n.content ?? []).map(text), ...['options', 'left', 'right'].flatMap((k) => (Array.isArray(n.attrs?.[k]) ? (n.attrs![k] as unknown[]).filter((x) => typeof x === 'string') : []))].join(n.type === 'paragraph' ? '' : ' ');
/** What is sent. A part that names a learner in the class is left out whole, and so are the answers. */
export function nearToSend(t: Near, names: string[]): NearTask {
  const people = names.map((n) => n.trim().toLowerCase().split(/\s+/)[0]).filter((n) => n.length > 1);
  const clear = (s: string) => { const said = new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []); return people.some((p) => said.has(p)) ? '' : s; };
  const shown = t.content ? splitKey(t.content).content : null;
  return { title: untouchedTitle(t.title) ? '' : clear(t.title.slice(0, 120)), instruction: clear(t.instructions.slice(0, 300)), kinds: kindsIn(shown).slice(0, 8), text: clear((shown ? text(shown) : '').replace(/\s+/g, ' ').trim().slice(0, 500)) };
}
const LONGEST = 9000;
const call = httpsCallable<unknown, { suggestions?: Suggestion[] }>(getFunctions(app, 'us-central1'), 'taskSuggestions', { timeout: 12000 });
const asked = new Map<string, Promise<Suggestion[]>>(), had = new Map<string, Suggestion[]>();

export type SuggestAsk = { /** The empty task. */ id: string; lesson: string; level?: string; ages?: string; before: Near[]; after: Near[]; names: string[] };
/** `waiting` is true for a short while at most. */
export function useSuggestions(ask: SuggestAsk | null): { list: Suggestion[]; waiting: boolean } {
  const yes = useAiAnswer() === 'yes';
  const sent = ask && yes ? suggestionInput({ lesson: ask.names.some((n) => ask.lesson.toLowerCase().includes(n.trim().toLowerCase().split(/\s+/)[0] || '\n')) ? '' : ask.lesson, level: ask.level ?? '', ages: ask.ages ?? '', before: ask.before.slice(-3).map((t) => nearToSend(t, ask.names)), after: ask.after.slice(0, 2).map((t) => nearToSend(t, ask.names)) }) : null;
  const key = sent ? JSON.stringify(sent) : '', [, again] = useState(0), [late, setLate] = useState('');
  useEffect(() => {
    if (!key || had.has(key)) return;
    // Opened for a moment on the way to another task: nothing is asked.
    let on = true, limit = 0;
    const start = window.setTimeout(() => {
      if (!asked.has(key)) asked.set(key, call(JSON.parse(key)).then((r) => r.data.suggestions ?? [], () => []));
      limit = window.setTimeout(() => { if (on) setLate(key); }, LONGEST);
      void asked.get(key)!.then((list) => { had.set(key, list); window.clearTimeout(limit); if (on) again((n) => n + 1); });
    }, 350);
    return () => { on = false; window.clearTimeout(start); window.clearTimeout(limit); };
  }, [key]);
  if (!key) return { list: [], waiting: false };
  return late === key ? { list: [], waiting: false } : { list: had.get(key) ?? [], waiting: !had.has(key) };
}
