import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { languageName, viewWords } from '../../functions/surveys/languages.js';
import type { Reading } from '../../functions/surveys/board.js';
import { isWritten, questionsOf } from '../../functions/surveys/model.js';
import { aiCallable, useAiAnswer } from '../lib/aiYes';
import { roundNow, type SurveyState } from './store';

// Written answers in their maker's language (functions/surveys/said.js): AI's translation first, and what was written when
// somebody asks for it. For an anonymous survey the page says what may have happened, never that it has.

const now = aiCallable<{ id: string; again?: boolean }, { done: number; why?: string }>('surveyAnswersNow', { timeout: 300000 });
type Desk = { again?: () => void; busy: boolean };
const SaidDesk = createContext<Desk>({ busy: false });
/** Translations are made a little after answers come in. Opening the answers makes them at once, where that can be done. */
export function Translating({ id, state, reading, children }: { id: string; state: SurveyState | null | undefined; reading: Reading | null; children: ReactNode }) {
  const [busy, setBusy] = useState(false), yes = useAiAnswer() === 'yes', waits = reading?.said?.waiting ?? 0, asked = useRef(''), mark = `${reading?.n}.${roundNow(state)?.count}.${state?.into ?? ''}`;
  const run = useCallback(async (again = false) => { setBusy(true); try { await now({ id, again }); } catch { /* the clock comes back to it, and the page says what waits */ } setBusy(false); }, [id]);
  useEffect(() => { if (!yes || !waits || asked.current === mark) return; asked.current = mark; void run(); }, [yes, waits, mark, run]);
  return <SaidDesk.Provider value={{ busy, again: () => void run(true) }}>{children}</SaidDesk.Provider>;
}

type From = string | number | null | undefined;
/** One written answer. `from`: what was really written, or why it isn't translated (0 it waits, 1 AI couldn't, 2 AI may not read it). */
export function Quote({ t, from }: { t: string; from?: From }) {
  const [open, setOpen] = useState(false), { again, busy } = useContext(SaidDesk);
  if (from === null || from === undefined) return <>{t}</>;
  if (typeof from === 'string') return <><span className="svd-quote">{t}</span>{open && <span className="svd-was" dir="auto">{from}</span>}<span className="svd-by">Translated by AI<button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the original' : 'Show the original'}</button></span></>;
  return <><span className="svd-quote" dir="auto">{t}</span><span className="svd-by">{from === 1 ? <>We couldn’t translate this one.{again && <button type="button" disabled={busy} onClick={again}>{busy ? 'One moment…' : 'Try again'}</button>}</> : from === 0 ? 'Not translated yet' : 'Shown as it was written'}</span></>;
}

const STOPS: Record<string, string> = {
  week: 'You’ve used all of this week’s AI, so some answers show as they were written. AI translates them when it starts again on Monday.',
  agree: 'Some answers aren’t translated, because AI is off for you. You can turn it on in Settings.',
  policy: 'Some answers aren’t translated, because your organisation has turned off AI for survey answers.',
  failed: 'We couldn’t translate some answers just now. We’ll try again soon.',
};
const STOPS_ANONYMOUS: Record<string, string> = {
  week: 'You’ve used all of this week’s AI. The written answers show when AI has translated them. It starts again on Monday.',
  agree: 'The written answers show when AI has translated them. AI is off for you. You can turn it on in Settings.',
  policy: 'The written answers show when AI has translated them, but your organisation has turned off AI for survey answers.',
  failed: 'We couldn’t translate the written answers just now. We’ll try again soon.',
};
/** What is said about languages over the answers, on a dashboard and on its paper. */
export function saidLines(r: Reading | null): string[] {
  if (!r?.all || !questionsOf(r.form).some((q) => isWritten(q) || q.other)) return [];
  const has = Object.values(r.all.questions).some((q) => [...(q.from ?? []), ...(q.otherFrom ?? [])].some((x) => typeof x === 'string')), to = r.said && languageName(r.said.to);
  if (r.anonymous) return !r.said ? (r.langs.length > 1 ? ['What people wrote in a language that fewer than five of them used isn’t shown, because it could show who wrote it.'] : [])
    : r.said.waiting ? [STOPS_ANONYMOUS[r.said.why ?? ''] ?? 'AI is translating the written answers. They show when all of them are ready.']
    : [`If an answer wasn’t in ${to}, AI translated it. An answer AI couldn’t translate isn’t shown.${has || r.said.shared ? '' : ' The originals are kept back, because they could show who wrote an answer.'}`];
  if (r.said?.shared) return [`Where what people wrote wasn’t in ${to}, AI translated it.`];
  return [has && `AI translated the answers that weren’t in ${to}.`, r.said?.waiting && (STOPS[r.said.why ?? ''] ?? `AI is translating ${r.said.waiting === 1 ? '1 answer' : `${r.said.waiting} answers`}.`)].filter(Boolean) as string[];
}
/** “English 12, Turkish 5”: with names only. */
export const spokenLine = (r: Reading | null) => (r?.spoken && Object.keys(r.spoken).length > 1 ? `Languages people answered in: ${Object.entries(r.spoken).sort((a, b) => b[1] - a[1]).map(([v, n]) => `${viewWords(v)} ${n}`).join(', ')}.` : '');
